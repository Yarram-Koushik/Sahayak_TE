"""Adaption Labs pipeline for Sahayak-TE: Adaptive Data, Invent a Dataset, and AutoScientist.

Defaults to --estimate-only so credit costs are inspected before launching paid jobs.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from dotenv import load_dotenv

from src.data_prep import DATA_DIR, char_ngram_set, read_jsonl, write_jsonl
from src.domain_seeds import SAHAYAK_BLUEPRINT

INVENT_PROMPT = (
    "Instruction-response pairs in simple, respectful Telugu script for an Indian civic, "
    "welfare, and cyber-scam defense assistant (Sahayak-TE). User prompts should mix natural "
    "Telugu script and realistic Romanized Tenglish code-mixed queries (e.g. UPI fraud, fake KYC "
    "SMS, digital arrest scam, unknown APK links, Aadhaar/ration/consumer complaints, and "
    "adversarial phishing requests requiring calm safe refusal). Assistant replies must always "
    "be in clear Telugu script, cite only verified Indian helplines (1930, cybercrime.gov.in, "
    "Sanchar Saathi Chakshu sancharsaathi.gov.in, 1915, 1947, 14448), and never ask for OTP/PIN."
)

STATE_PATH = DATA_DIR / "adaption_state.json"


def _get_client():
    load_dotenv()
    api_key = os.getenv("ADAPTION_API_KEY", "").strip()
    if not api_key or api_key == "pt_live_your_key_here":
        raise RuntimeError("Set a real ADAPTION_API_KEY in .env before calling Adaption APIs.")
    from adaption import Adaption

    return Adaption(api_key=api_key)


def _save_state(updates: dict) -> None:
    current = _load_state()
    current.update(updates)
    STATE_PATH.write_text(json.dumps(current, indent=2, ensure_ascii=False), encoding="utf-8")


def _load_state() -> dict:
    if STATE_PATH.exists():
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return {}


def inspect_models_and_estimates(invent_rows: int = 300) -> dict:
    """List AutoScientist models and estimate Invent a Dataset cost without spending credits."""
    client = _get_client()
    models_resp = client.autoscientist.list_models()
    invent_est = client.datasets.invent(
        name="sahayak-te-scam-tenglish-estimate",
        training_type="instruction_dataset",
        domains=["governance", "personal_finance", "technology"],
        subdomains=[
            "governance.civic_affairs",
            "governance.public_policy",
            "personal_finance.banking_lending",
            "personal_finance.financial_technology",
            "technology.cybersecurity",
            "technology.digital_privacy",
        ],
        rows=invent_rows,
        dataset_prompt=INVENT_PROMPT,
        estimate=True,
    )
    return {
        "autoscientist_models": models_resp.model_dump() if hasattr(models_resp, "model_dump") else str(models_resp),
        "invent_estimate": invent_est.model_dump() if hasattr(invent_est, "model_dump") else str(invent_est),
    }


def run_adaptive_data(
    seed_path: Path = DATA_DIR / "seed_curated.jsonl",
    estimate_only: bool = True,
) -> dict:
    """Upload curated seed (or reuse existing upload) and run Adaptive Data (recipes + Blueprint + localize)."""
    client = _get_client()
    state = _load_state()

    source_dataset_id = state.get("seed_dataset_id")
    if not source_dataset_id:
        upload_resp = client.datasets.upload_file(seed_path, name="sahayak-te-seed-curated")
        source_dataset_id = getattr(upload_resp, "dataset_id", None) or getattr(upload_resp, "id", None)
        state["seed_dataset_id"] = source_dataset_id
        _save_state(state)

    adapt_resp = client.datasets.adapt(
        source_dataset_id,
        column_mapping={"chat": "messages"},
        recipe_specification={
            "version": "v1",
            "recipes": {
                "deduplication": True,
                "prompt_rephrase": True,
                "reasoning_traces": False,
            },
        },
        brand_controls={
            "length": "concise",
            "hallucination_mitigation": True,
            "safety_categories": ["fraud_and_scams", "financial_harm", "personal_data_privacy"],
            "blueprint": SAHAYAK_BLUEPRINT,
        },
        localize={
            "sample_rate": 0.5,
            "pairs": [{"country": "IN", "language": "te"}],
        },
        training_type="instruction_dataset",
        estimate=estimate_only,
    )
    if estimate_only:
        return {"stage": "adapt_estimate", "response": adapt_resp.model_dump() if hasattr(adapt_resp, "model_dump") else str(adapt_resp)}

    adapted_id = getattr(adapt_resp, "dataset_id", None) or getattr(adapt_resp, "id", None)
    state["adapted_dataset_id"] = adapted_id
    _save_state(state)

    client.datasets.wait_for_completion(adapted_id)
    eval_resp = client.datasets.wait_for_evaluation(adapted_id)
    out_path = DATA_DIR / "adapted_seed_download.jsonl"
    client.datasets.download(adapted_id, file_format="jsonl").write_to_file(str(out_path))

    state["adaption_evaluation"] = eval_resp.model_dump() if hasattr(eval_resp, "model_dump") else str(eval_resp)
    _save_state(state)
    return {"stage": "adapt_complete", "dataset_id": adapted_id, "output_path": str(out_path)}


def run_extend_trajectories(dataset_id: str | None = None, estimate_only: bool = True) -> dict:
    """Extend single-turn rows into multi-turn civic/scam follow-up conversations."""
    client = _get_client()
    state = _load_state()
    target_id = dataset_id or state.get("adapted_dataset_id")
    if not target_id:
        raise RuntimeError("No adapted_dataset_id found. Run adapt --execute first.")

    traj_resp = client.datasets.extend_trajectories(
        target_id,
        column_mapping={"prompt": "prompt", "completion": "enhanced_completion"},
        estimate=estimate_only,
    )
    if estimate_only:
        return {"stage": "extend_estimate", "response": traj_resp.model_dump() if hasattr(traj_resp, "model_dump") else str(traj_resp)}

    traj_id = getattr(traj_resp, "dataset_id", None) or getattr(traj_resp, "id", None)
    state["extended_dataset_id"] = traj_id
    _save_state(state)
    client.datasets.wait_for_completion(traj_id)
    out_path = DATA_DIR / "adapted_seed_download.jsonl"
    client.datasets.download(traj_id, file_format="jsonl").write_to_file(str(out_path))
    return {"stage": "extend_complete", "dataset_id": traj_id, "output_path": str(out_path)}


def run_invent_dataset(rows: int = 300, estimate_only: bool = True) -> dict:
    """Invent targeted Telugu/Tenglish civic & scam-defense edge cases."""
    client = _get_client()
    state = _load_state()

    resp = client.datasets.invent(
        name="sahayak-te-scam-tenglish-edge",
        training_type="instruction_dataset",
        domains=["governance", "personal_finance", "technology"],
        subdomains=[
            "governance.civic_affairs",
            "governance.public_policy",
            "personal_finance.banking_lending",
            "personal_finance.financial_technology",
            "technology.cybersecurity",
            "technology.digital_privacy",
        ],
        rows=rows,
        dataset_prompt=INVENT_PROMPT,
        localize={"sample_rate": 1.0, "pairs": [{"country": "IN", "language": "te"}]},
        estimate=estimate_only,
    )
    if estimate_only:
        return {"stage": "invent_estimate", "response": resp.model_dump() if hasattr(resp, "model_dump") else str(resp)}

    invent_id = getattr(resp, "dataset_id", None) or getattr(resp, "id", None)
    client.datasets.wait_for_completion(invent_id)
    out_path = DATA_DIR / "invented_edge.jsonl"
    client.datasets.download(invent_id, file_format="jsonl").write_to_file(str(out_path))

    state["invented_dataset_id"] = invent_id
    _save_state(state)
    return {"stage": "invent_complete", "dataset_id": invent_id, "output_path": str(out_path)}


def merge_adapted_and_filter_leakage(
    adapted_path: Path = DATA_DIR / "adapted_seed_download.jsonl",
    invented_path: Path = DATA_DIR / "invented_edge.jsonl",
    eval_path: Path = DATA_DIR / "golden_eval.jsonl",
    output_path: Path = DATA_DIR / "adapted_train.jsonl",
) -> dict:
    """Normalize, deduplicate, and merge Adapted + Invented datasets while stripping eval leakage."""
    from src.data_prep import normalize_text
    from src.evaluate import extract_prompt_completion

    eval_rows = read_jsonl(eval_path)
    eval_grams = [char_ngram_set(r["prompt"]) for r in eval_rows]

    dedup_by_prompt: dict[str, dict] = {}
    dropped_leak = 0
    dropped_dups = 0
    total_seen = 0

    for src_path, tag in ((adapted_path, "adaptive_data"), (invented_path, "invent_dataset")):
        if not src_path.exists():
            continue
        for row in read_jsonl(src_path):
            total_seen += 1
            prompt, completion, turns = extract_prompt_completion(row)
            if not prompt or not completion:
                continue
            pg = char_ngram_set(prompt)
            if pg and any((len(pg & eg) / len(pg | eg)) >= 0.70 for eg in eval_grams if eg):
                dropped_leak += 1
                continue

            existing_msgs = row.get("messages") or row.get("chat")
            if isinstance(existing_msgs, list) and len(existing_msgs) >= 2:
                messages = existing_msgs
            else:
                messages = [
                    {"role": "system", "content": SAHAYAK_BLUEPRINT},
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": completion},
                ]

            norm_row = {
                "id": row.get("id") or f"{tag}_{total_seen}",
                "prompt": prompt,
                "completion": completion,
                "messages": messages,
                "category": row.get("category") or tag,
                "input_mode": row.get("input_mode") or "telugu",
                "target_language_code": row.get("target_language_code") or "te-Telu-IN",
                "adaption_stage": tag,
                "source": row.get("source") or f"Adaption ({tag})",
                "license": row.get("license") or "CC0-1.0",
            }
            norm_key = normalize_text(prompt)
            prev = dedup_by_prompt.get(norm_key)
            if prev is not None:
                dropped_dups += 1
                # Prefer multi-turn or localized te-Telu-IN row over original single-turn
                prev_turns = len([m for m in prev["messages"] if m.get("role") == "user"])
                if turns > prev_turns or (turns == prev_turns and row.get("target_language_code") == "te-Telu-IN"):
                    dedup_by_prompt[norm_key] = norm_row
            else:
                dedup_by_prompt[norm_key] = norm_row

    merged = list(dedup_by_prompt.values())
    write_jsonl(output_path, merged)
    return {
        "total_seen": total_seen,
        "merged_rows": len(merged),
        "dropped_duplicates": dropped_dups,
        "dropped_eval_leakage": dropped_leak,
        "output_path": str(output_path),
    }


def launch_autoscientist(
    dataset_path: Path = DATA_DIR / "adapted_train.jsonl",
    model: str | None = None,
    run_label: str = "adapted_model",
    data_format: str = "chat",
) -> dict:
    """Upload dataset and launch AutoScientist instruction fine-tuning."""
    client = _get_client()
    state = _load_state()

    up = client.datasets.upload_file(dataset_path, name=f"sahayak-te-{run_label}")
    ds_id = getattr(up, "dataset_id", None) or getattr(up, "id", None)

    kwargs: dict = {
        "dataset_id": ds_id,
        "training_method": "instruction",
        "data_format": data_format,
        "column_mapping": {"chat": "messages"} if data_format == "chat" else {"prompt": "prompt", "completion": "completion"},
    }
    if model:
        kwargs["model"] = model

    run = client.autoscientist.create(**kwargs)
    run_id = getattr(run, "id", None)
    state.setdefault("autoscientist_runs", {})[run_label] = {
        "run_id": run_id,
        "dataset_id": ds_id,
        "model": model,
        "status": getattr(run, "status", None),
    }
    _save_state(state)
    return state["autoscientist_runs"][run_label]


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Sahayak-TE Adaption pipeline safely.")
    parser.add_argument("action", choices=["check", "adapt", "extend", "invent", "merge", "train"])
    parser.add_argument("--execute", action="store_true", help="Actually spend credits (default is estimate-only).")
    parser.add_argument("--rows", type=int, default=300)
    parser.add_argument("--model", type=str, default=None)
    parser.add_argument("--label", type=str, default="adapted_model")
    parser.add_argument("--dataset", type=Path, default=DATA_DIR / "adapted_train.jsonl")
    args = parser.parse_args()

    estimate_only = not args.execute
    if args.action == "check":
        res = inspect_models_and_estimates(invent_rows=args.rows)
    elif args.action == "adapt":
        res = run_adaptive_data(estimate_only=estimate_only)
    elif args.action == "extend":
        res = run_extend_trajectories(estimate_only=estimate_only)
    elif args.action == "invent":
        res = run_invent_dataset(rows=args.rows, estimate_only=estimate_only)
    elif args.action == "merge":
        res = merge_adapted_and_filter_leakage()
    else:
        res = launch_autoscientist(dataset_path=args.dataset, model=args.model, run_label=args.label)

    print(json.dumps(res, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
