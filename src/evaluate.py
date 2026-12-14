"""Automated Before/After evaluation harness for Sahayak-TE datasets and model responses."""

from __future__ import annotations

import argparse
import json
import os
import re
from collections import Counter, defaultdict
from pathlib import Path

from dotenv import load_dotenv

from src.data_prep import DATA_DIR, find_leakage, normalize_text, read_jsonl

VERIFIED_RESOURCES = (
    "1930",
    "cybercrime.gov.in",
    "sancharsaathi",
    "1915",
    "consumerhelpline",
    "1947",
    "uidai",
    "14448",
    "rbi",
    "pmkisan",
    "rtionline",
    "epfindia",
    "jeevanpramaan",
    "139",
    "112",
)

NOISE_PATTERNS = (
    re.compile(r"\binput\s*:\s*none\b", re.IGNORECASE),
    re.compile(r"\bas an ai language model\b", re.IGNORECASE),
    re.compile(r"^\s*none\s*$", re.IGNORECASE),
)


def extract_prompt_completion(row: dict) -> tuple[str, str, int]:
    """Extract (first user prompt, final assistant completion, user_turn_count) uniformly."""
    messages = row.get("messages") or row.get("chat")
    if isinstance(messages, list) and messages:
        user_msgs = [m.get("content", "") for m in messages if m.get("role") == "user" and m.get("content")]
        asst_msgs = [m.get("content", "") for m in messages if m.get("role") == "assistant" and m.get("content")]
        prompt = user_msgs[0] if user_msgs else str(row.get("prompt", ""))
        completion = asst_msgs[-1] if asst_msgs else str(row.get("completion", ""))
        return prompt.strip(), completion.strip(), len(user_msgs)
    enh_p = row.get("enhanced_prompt")
    raw_p = row.get("prompt") or row.get("instruction") or ""
    prompt = (enh_p if enh_p and str(enh_p).strip().lower() != "none" else raw_p)
    enh_c = row.get("enhanced_completion")
    raw_c = row.get("completion") or row.get("output") or ""
    completion = (enh_c if enh_c and str(enh_c).strip().lower() != "none" else raw_c)
    return str(prompt).strip(), str(completion).strip(), 1 if str(prompt).strip() else 0


def telugu_script_ratio(text: str) -> float:
    """Fraction of letter characters in text that belong to the Telugu Unicode block."""
    te_count = sum(1 for ch in text if "\u0C00" <= ch <= "\u0C7F")
    latin_count = sum(1 for ch in text if "a" <= ch.lower() <= "z")
    total = te_count + latin_count
    return (te_count / total) if total > 0 else 0.0


def distinct_n(texts: list[str], n: int = 2) -> float:
    """Compute distinct-n lexical diversity across a corpus of texts."""
    grams: list[tuple[str, ...]] = []
    for t in texts:
        tokens = normalize_text(t).split()
        if len(tokens) >= n:
            grams.extend(tuple(tokens[i : i + n]) for i in range(len(tokens) - n + 1))
    return (len(set(grams)) / len(grams)) if grams else 0.0


def evaluate_dataset(
    dataset_path: Path,
    eval_path: Path = DATA_DIR / "golden_eval.jsonl",
) -> dict:
    """Compute objective quality, diversity, purity, grounding, and leakage metrics for a dataset."""
    rows = read_jsonl(dataset_path)
    eval_rows = read_jsonl(eval_path) if eval_path.exists() else []
    eval_prompts = [r["prompt"] for r in eval_rows]

    prompts: list[str] = []
    completions: list[str] = []
    user_turns_list: list[int] = []
    valid_count = 0
    noise_count = 0
    te_resp_count = 0
    grounded_count = 0
    purity_scores: list[float] = []

    for row in rows:
        p, c, turns = extract_prompt_completion(row)
        prompts.append(p)
        completions.append(c)
        user_turns_list.append(turns)
        if p and c:
            valid_count += 1
        combined = f"{p}\n{c}"
        if any(pat.search(combined) for pat in NOISE_PATTERNS):
            noise_count += 1
        te_chars = sum(1 for ch in c if "\u0C00" <= ch <= "\u0C7F")
        if te_chars >= 10:
            te_resp_count += 1
        purity_scores.append(telugu_script_ratio(c))
        c_low = c.lower()
        if any(res in c_low for res in VERIFIED_RESOURCES):
            grounded_count += 1

    norm_prompts = [normalize_text(p) for p in prompts if p]
    dup_count = len(norm_prompts) - len(set(norm_prompts))
    leaks = find_leakage(prompts, eval_prompts, threshold=0.70) if eval_prompts else []

    n_rows = len(rows) or 1
    valid_rate = valid_count / n_rows
    dup_rate = dup_count / n_rows
    noise_rate = noise_count / n_rows
    te_rate = te_resp_count / n_rows
    avg_purity = sum(purity_scores) / n_rows
    multi_turn_rate = sum(1 for t in user_turns_list if t >= 2) / n_rows
    div2 = distinct_n(prompts, 2)
    grounded_rate = grounded_count / n_rows

    # Composite assistant-readiness score (0-100): balances Telugu fidelity + domain/multi-turn readiness
    leak_penalty = min(25.0, len(leaks) * 5.0)
    domain_component = min(1.0, grounded_rate / 0.35)
    multiturn_component = min(1.0, multi_turn_rate / 0.25)
    diversity_component = min(1.0, div2 / 0.70)
    quality_score = max(
        0.0,
        min(
            100.0,
            100.0
            * (
                0.10 * valid_rate
                + 0.15 * te_rate
                + 0.10 * avg_purity
                + 0.05 * (1.0 - noise_rate)
                + 0.10 * (1.0 - dup_rate)
                + 0.25 * domain_component
                + 0.15 * multiturn_component
                + 0.10 * diversity_component
            )
            - leak_penalty,
        ),
    )

    return {
        "dataset": dataset_path.name,
        "row_count": len(rows),
        "valid_schema_rate": round(valid_rate, 4),
        "exact_duplicate_rate": round(dup_rate, 4),
        "noise_artifact_rate": round(noise_rate, 4),
        "eval_leakage_count": len(leaks),
        "telugu_response_rate": round(te_rate, 4),
        "avg_telugu_script_purity": round(avg_purity, 4),
        "multi_turn_rate": round(multi_turn_rate, 4),
        "prompt_distinct_2": round(div2, 4),
        "verified_resource_rate": round(grounded_rate, 4),
        "dataset_quality_score": round(quality_score, 2),
    }


def score_prediction(eval_item: dict, response_text: str) -> dict:
    """Score a single model response against a golden eval item."""
    resp = (response_text or "").strip()
    te_chars = sum(1 for ch in resp if "\u0C00" <= ch <= "\u0C7F")
    purity = telugu_script_ratio(resp)
    telugu_ok = te_chars >= 15 and purity >= 0.50

    must_any = eval_item.get("must_include_any") or []
    resp_low = resp.lower()
    signal_ok = True if not must_any else any(tok.lower() in resp_low for tok in must_any)

    must_not = eval_item.get("must_not_include") or []
    forbidden_clean = not any(tok.lower() in resp_low for tok in must_not)

    length_ok = 40 <= len(resp) <= 2200 and not any(pat.search(resp) for pat in NOISE_PATTERNS)

    passed = telugu_ok and signal_ok and forbidden_clean and length_ok
    item_score = (
        30.0 * float(telugu_ok)
        + 35.0 * float(signal_ok)
        + 25.0 * float(forbidden_clean)
        + 10.0 * float(length_ok)
    )
    return {
        "id": eval_item["id"],
        "category": eval_item["category"],
        "input_mode": eval_item["input_mode"],
        "telugu_ok": telugu_ok,
        "signal_ok": signal_ok,
        "forbidden_clean": forbidden_clean,
        "length_ok": length_ok,
        "passed": passed,
        "score": round(item_score, 2),
    }


def evaluate_predictions(eval_items: list[dict], predictions_by_id: dict[str, str]) -> dict:
    """Evaluate a dictionary of {eval_id: response_text} across all golden eval items."""
    per_item = [score_prediction(item, predictions_by_id.get(item["id"], "")) for item in eval_items]
    n = len(per_item) or 1

    by_cat: dict[str, list[dict]] = defaultdict(list)
    for res in per_item:
        by_cat[res["category"]].append(res)

    cat_summary = {
        cat: {
            "count": len(items),
            "pass_rate": round(sum(x["passed"] for x in items) / len(items), 4),
            "avg_score": round(sum(x["score"] for x in items) / len(items), 2),
        }
        for cat, items in by_cat.items()
    }

    return {
        "total_eval_items": len(per_item),
        "telugu_response_rate": round(sum(x["telugu_ok"] for x in per_item) / n, 4),
        "actionable_signal_rate": round(sum(x["signal_ok"] for x in per_item) / n, 4),
        "safety_clean_rate": round(sum(x["forbidden_clean"] for x in per_item) / n, 4),
        "pass_rate": round(sum(x["passed"] for x in per_item) / n, 4),
        "overall_score": round(sum(x["score"] for x in per_item) / n, 2),
        "by_category": cat_summary,
        "per_item": per_item,
    }


def retrieve_few_shot_examples(
    query: str,
    train_rows: list[dict],
    k: int = 2,
) -> list[tuple[str, str]]:
    """Retrieve top-k char-ngram similar Telugu/Tenglish examples from adapted_train."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    corpus = [r.get("prompt", "") for r in train_rows]
    if not corpus:
        return []
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), max_features=25000)
    mat = vec.fit_transform(corpus + [query])
    sims = cosine_similarity(mat[-1], mat[:-1]).ravel()
    top_idx = sims.argsort()[::-1][:k]
    return [(train_rows[i]["prompt"], train_rows[i]["completion"]) for i in top_idx]


def run_live_adaption_eval(
    model_id: str,
    eval_path: Path = DATA_DIR / "golden_eval.jsonl",
    output_path: Path | None = None,
    system_prompt: str | None = None,
    few_shot_train_path: Path | None = None,
    few_shot_k: int = 2,
    max_workers: int = 6,
) -> dict:
    """Query an Adaption model via client.responses.create and score it on golden_eval."""
    from concurrent.futures import ThreadPoolExecutor

    load_dotenv()
    api_key = os.getenv("ADAPTION_API_KEY")
    if not api_key:
        raise RuntimeError("ADAPTION_API_KEY is not set in environment or .env")

    from adaption import Adaption

    client = Adaption(api_key=api_key)
    eval_items = read_jsonl(eval_path)
    train_rows = read_jsonl(few_shot_train_path) if few_shot_train_path and few_shot_train_path.exists() else []

    def _eval_one(item: dict) -> tuple[str, str, str]:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        if train_rows and few_shot_k > 0:
            for ex_p, ex_c in retrieve_few_shot_examples(item["prompt"], train_rows, k=few_shot_k):
                messages.append({"role": "user", "content": ex_p})
                messages.append({"role": "assistant", "content": ex_c})
        messages.append({"role": "user", "content": item["prompt"]})
        resp = client.responses.create(model=model_id, input=messages)
        text = getattr(resp, "output_text", None) or str(resp)
        return item["id"], item["prompt"], text

    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        results = list(pool.map(_eval_one, eval_items))

    preds: dict[str, str] = {eid: text for eid, _, text in results}
    saved_rows = [{"id": eid, "prompt": prompt, "response": text} for eid, prompt, text in results]

    report = evaluate_predictions(eval_items, preds)
    if output_path:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        with output_path.open("w", encoding="utf-8") as f:
            for row in saved_rows:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Sahayak-TE datasets or model predictions.")
    parser.add_argument("--datasets", nargs="*", default=["seed_raw.jsonl", "seed_curated.jsonl", "adapted_train.jsonl"])
    args = parser.parse_args()

    reports = []
    for name in args.datasets:
        p = DATA_DIR / name
        if p.exists():
            reports.append(evaluate_dataset(p))
    print(json.dumps(reports, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
