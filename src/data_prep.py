"""Build open-licensed seed datasets (raw + curated) and held-out golden eval set for Sahayak-TE."""

from __future__ import annotations

import json
import random
import re
from collections import Counter
from pathlib import Path

from datasets import load_dataset

from src.domain_seeds import DOMAIN_SEED_ITEMS, GOLDEN_EVAL_ITEMS, SAHAYAK_BLUEPRINT

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"

ALPACAS_REPO = "Telugu-LLM-Labs/telugu_alpaca_yahma_cleaned_filtered_romanized"
AYA_PARAPHRASE_REPO = "SuryaKrishna02/aya-telugu-paraphrase"


def normalize_text(text: str) -> str:
    """Lowercase and collapse whitespace for deterministic duplicate/leakage checks."""
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def char_ngram_set(text: str, n: int = 3) -> set[str]:
    """Return character n-grams for script-agnostic similarity checks (Telugu + Tenglish)."""
    norm = normalize_text(text)
    if len(norm) < n:
        return {norm} if norm else set()
    return {norm[i : i + n] for i in range(len(norm) - n + 1)}


def char_ngram_jaccard(a: str, b: str, n: int = 3) -> float:
    """Compute Jaccard similarity between character n-gram sets of two strings."""
    sa, sb = char_ngram_set(a, n), char_ngram_set(b, n)
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / len(sa | sb)


def find_leakage(
    train_prompts: list[str],
    eval_prompts: list[str],
    threshold: float = 0.70,
) -> list[tuple[int, int, float]]:
    """Return (train_idx, eval_idx, similarity) pairs exceeding leakage threshold."""
    eval_grams = [char_ngram_set(p) for p in eval_prompts]
    leaks: list[tuple[int, int, float]] = []
    for ti, tp in enumerate(train_prompts):
        tg = char_ngram_set(tp)
        if not tg:
            continue
        for ei, eg in enumerate(eval_grams):
            if not eg:
                continue
            sim = len(tg & eg) / len(tg | eg)
            if sim >= threshold:
                leaks.append((ti, ei, round(sim, 4)))
    return leaks


def _has_telugu_script(text: str, min_chars: int = 10) -> bool:
    return sum(1 for ch in text if "\u0C00" <= ch <= "\u0C7F") >= min_chars


def _format_alpaca_prompt(instruction: str, extra_input: str, keep_none_noise: bool) -> str:
    instr = (instruction or "").strip()
    inp = (extra_input or "").strip()
    if keep_none_noise:
        return f"{instr}\nInput: {inp}" if inp else instr
    if inp and inp.lower() != "none":
        return f"{instr}\n\nసందర్భం: {inp}"
    return instr


def _to_record(
    row_id: str,
    prompt: str,
    completion: str,
    category: str,
    input_mode: str,
    source: str,
    license_name: str,
) -> dict:
    return {
        "id": row_id,
        "prompt": prompt,
        "completion": completion,
        "messages": [
            {"role": "system", "content": SAHAYAK_BLUEPRINT},
            {"role": "user", "content": prompt},
            {"role": "assistant", "content": completion},
        ],
        "category": category,
        "input_mode": input_mode,
        "source": source,
        "license": license_name,
    }


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")


def read_jsonl(path: Path) -> list[dict]:
    with path.open("r", encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def build_datasets(
    alpaca_te_count: int = 340,
    alpaca_tenglish_count: int = 140,
    aya_count: int = 100,
    seed: int = 42,
) -> dict[str, int]:
    """Download open-licensed Telugu datasets, build raw/curated seeds and golden eval."""
    rng = random.Random(seed)
    alpaca_ds = load_dataset(ALPACAS_REPO, split="train")
    aya_ds = load_dataset(AYA_PARAPHRASE_REPO, split="train")

    alpaca_indices = list(range(len(alpaca_ds)))
    rng.shuffle(alpaca_indices)
    aya_indices = list(range(len(aya_ds)))
    rng.shuffle(aya_indices)

    eval_prompts = [item["prompt"] for item in GOLDEN_EVAL_ITEMS]
    eval_grams = [char_ngram_set(p) for p in eval_prompts]

    def _is_near_eval(prompt: str) -> bool:
        pg = char_ngram_set(prompt)
        return any((len(pg & eg) / len(pg | eg)) >= 0.70 for eg in eval_grams if pg and eg)

    # 1. Build seed_raw.jsonl (unfiltered baseline: preserves "None" noise, raw quality, some dupes)
    raw_rows: list[dict] = []
    for idx in alpaca_indices[:alpaca_te_count]:
        r = alpaca_ds[idx]
        p = _format_alpaca_prompt(r.get("telugu_instruction", ""), r.get("telugu_input", ""), keep_none_noise=True)
        c = (r.get("telugu_output") or "").strip()
        if p and c and not _is_near_eval(p):
            raw_rows.append(_to_record(f"raw_alp_te_{idx}", p, c, "general_instruct", "telugu", ALPACAS_REPO, "CC-BY-4.0"))

    for idx in alpaca_indices[alpaca_te_count : alpaca_te_count + alpaca_tenglish_count]:
        r = alpaca_ds[idx]
        p = _format_alpaca_prompt(
            r.get("telugu_transliterated_instruction", ""),
            r.get("telugu_transliterated_input", ""),
            keep_none_noise=True,
        )
        # Raw baseline often echoes romanized output rather than clean Telugu script
        c = (r.get("telugu_transliterated_output") or "").strip()
        if p and c and not _is_near_eval(p):
            raw_rows.append(_to_record(f"raw_alp_teng_{idx}", p, c, "general_instruct", "tenglish", ALPACAS_REPO, "CC-BY-4.0"))

    for idx in aya_indices[:aya_count]:
        r = aya_ds[idx]
        p = (r.get("inputs") or "").strip()
        c = (r.get("targets") or "").strip()
        if p and c and not _is_near_eval(p):
            raw_rows.append(_to_record(f"raw_aya_{idx}", p, c, "paraphrase", "telugu", AYA_PARAPHRASE_REPO, "Apache-2.0"))

    for item in DOMAIN_SEED_ITEMS:
        raw_rows.append(
            _to_record(
                f"raw_{item['id']}",
                item["prompt"],
                item["completion"],
                item["category"],
                item["input_mode"],
                item["source"],
                item["license"],
            )
        )

    # 2. Build seed_curated.jsonl (cleaned, deduplicated, Tenglish->Telugu normalized, leakage-free)
    curated_rows: list[dict] = []
    seen_prompts: set[str] = set()

    def _try_add(row: dict) -> bool:
        norm = normalize_text(row["prompt"])
        if not norm or norm in seen_prompts or _is_near_eval(row["prompt"]):
            return False
        if not _has_telugu_script(row["completion"], min_chars=8):
            return False
        seen_prompts.add(norm)
        curated_rows.append(row)
        return True

    # Domain Civic, Welfare & Scam-Defense seeds first
    for item in DOMAIN_SEED_ITEMS:
        _try_add(
            _to_record(
                item["id"],
                item["prompt"].strip(),
                item["completion"].strip(),
                item["category"],
                item["input_mode"],
                item["source"],
                item["license"],
            )
        )

    # Clean Telugu-script general instruction rows
    added_te = 0
    for idx in alpaca_indices:
        if added_te >= alpaca_te_count:
            break
        r = alpaca_ds[idx]
        p = _format_alpaca_prompt(r.get("telugu_instruction", ""), r.get("telugu_input", ""), keep_none_noise=False)
        c = (r.get("telugu_output") or "").strip()
        if len(c) < 20 or len(c) > 2500:
            continue
        if _try_add(_to_record(f"cur_alp_te_{idx}", p, c, "general_instruct", "telugu", ALPACAS_REPO, "CC-BY-4.0")):
            added_te += 1

    # Cross-script Tenglish prompt -> clean Telugu script response rows
    added_teng = 0
    for idx in reversed(alpaca_indices):
        if added_teng >= alpaca_tenglish_count:
            break
        r = alpaca_ds[idx]
        p = _format_alpaca_prompt(
            r.get("telugu_transliterated_instruction", ""),
            r.get("telugu_transliterated_input", ""),
            keep_none_noise=False,
        )
        c = (r.get("telugu_output") or "").strip()
        if len(p) < 12 or len(c) < 20 or len(c) > 2500:
            continue
        if _try_add(_to_record(f"cur_alp_teng_{idx}", p, c, "cross_script_instruct", "tenglish", ALPACAS_REPO, "CC-BY-4.0")):
            added_teng += 1

    # Apache-2.0 Aya Telugu paraphrase rows
    added_aya = 0
    for idx in aya_indices:
        if added_aya >= aya_count:
            break
        r = aya_ds[idx]
        p = (r.get("inputs") or "").strip()
        c = (r.get("targets") or "").strip()
        if len(p) < 10 or len(c) < 10:
            continue
        if _try_add(_to_record(f"cur_aya_{idx}", p, c, "paraphrase", "telugu", AYA_PARAPHRASE_REPO, "Apache-2.0")):
            added_aya += 1

    leaks = find_leakage([r["prompt"] for r in curated_rows], eval_prompts)
    if leaks:
        raise RuntimeError(f"Leakage detected between seed_curated and golden_eval: {leaks[:3]}")

    write_jsonl(DATA_DIR / "seed_raw.jsonl", raw_rows)
    write_jsonl(DATA_DIR / "seed_curated.jsonl", curated_rows)
    write_jsonl(DATA_DIR / "golden_eval.jsonl", GOLDEN_EVAL_ITEMS)

    return {
        "seed_raw": len(raw_rows),
        "seed_curated": len(curated_rows),
        "golden_eval": len(GOLDEN_EVAL_ITEMS),
        "licenses": dict(Counter(r["license"] for r in curated_rows)),
        "categories": dict(Counter(r["category"] for r in curated_rows)),
    }


if __name__ == "__main__":
    summary = build_datasets()
    print(json.dumps(summary, indent=2, ensure_ascii=False))
