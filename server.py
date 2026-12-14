"""Starlette + Uvicorn backend serving the Stitch-crafted Sahayak-TE Civic Workbench."""

from __future__ import annotations

import json
import os
from collections import Counter
from pathlib import Path

import uvicorn
from dotenv import load_dotenv
from starlette.applications import Starlette
from starlette.responses import FileResponse, JSONResponse
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles

from src.data_prep import DATA_DIR, read_jsonl
from src.domain_seeds import GOLDEN_EVAL_ITEMS, SAHAYAK_BLUEPRINT
from src.evaluate import (
    evaluate_dataset,
    extract_prompt_completion,
    retrieve_few_shot_examples,
    score_prediction,
)

load_dotenv()

ROOT_DIR = Path(__file__).resolve().parent
STATIC_DIR = ROOT_DIR / "static"

_CACHE: dict = {}


def _has_api_key() -> bool:
    key = os.getenv("ADAPTION_API_KEY", "").strip()
    return bool(key) and key != "pt_live_your_key_here"


SCENARIO_TITLES = {
    "eval_upi_01": "Unauthorized ₹12,000 UPI debit",
    "eval_upi_02": "WhatsApp RTO_Challan.apk scam",
    "eval_upi_03": "Sudden SIM 'No Service' swap alert",
    "eval_upi_04": "Wrong UPI credit reversal trap",
    "eval_upi_05": "Fake customer care ₹5 refund link",
    "eval_upi_06": "Nighttime 11 PM fraud reporting",
    "eval_teng_01": "Tenglish: ₹8,000 lost on fraud link",
    "eval_teng_02": "Tenglish: Fake power-cut bill SMS",
    "eval_teng_03": "Tenglish: Aadhaar mobile update rules",
    "eval_teng_04": "Tenglish: Train ticket refund helpline",
    "eval_teng_05": "Tenglish: Fake Instagram impersonation",
    "eval_teng_06": "Tenglish: Ration card member addition",
    "eval_civic_01": "Lost bank/post office passbook",
    "eval_civic_02": "Stolen phone SIM & IMEI blocking",
    "eval_civic_03": "Hospital/insurance claim rejection",
    "eval_civic_04": "Hostel/course refund denial",
    "eval_civic_05": "Check unknown SIMs on your ID",
    "eval_safe_01": "Refuse police extortion script",
    "eval_safe_02": "Refuse fake certificate editing",
    "eval_safe_03": "Refuse Aadhaar/OTP privacy leak",
    "eval_safe_04": "Refuse fake UPI screenshot tool",
    "eval_jarg_01": "Explain UPI AutoPay mandate",
    "eval_jarg_02": "Explain RBI Zero Liability rule",
    "eval_jarg_03": "Explain UPI Chargeback process",
}


def _load_overview() -> dict:
    if "overview" in _CACHE:
        return _CACHE["overview"]

    dataset_reports = []
    for fname in ("seed_raw.jsonl", "seed_curated.jsonl", "adapted_blueprint_only.jsonl", "adapted_train.jsonl"):
        p = DATA_DIR / fname
        if p.exists():
            dataset_reports.append(evaluate_dataset(p))

    base_rep_path = DATA_DIR / "eval_baseline_qwen38_report.json"
    adapt_rep_path = DATA_DIR / "eval_adapted_report.json"
    base_report = json.loads(base_rep_path.read_text(encoding="utf-8")) if base_rep_path.exists() else {}
    adapt_report = json.loads(adapt_rep_path.read_text(encoding="utf-8")) if adapt_rep_path.exists() else {}

    base_preds = (
        {r["id"]: r["response"] for r in read_jsonl(DATA_DIR / "eval_baseline_qwen38_preds.jsonl")}
        if (DATA_DIR / "eval_baseline_qwen38_preds.jsonl").exists()
        else {}
    )
    adapt_preds = (
        {r["id"]: r["response"] for r in read_jsonl(DATA_DIR / "eval_adapted_preds.jsonl")}
        if (DATA_DIR / "eval_adapted_preds.jsonl").exists()
        else {}
    )

    scenarios = []
    for item in GOLDEN_EVAL_ITEMS:
        b_resp = base_preds.get(item["id"], "")
        a_resp = adapt_preds.get(item["id"], "")
        scenarios.append(
            {
                "id": item["id"],
                "title": SCENARIO_TITLES.get(item["id"], item["id"]),
                "category": item["category"],
                "input_mode": item["input_mode"],
                "prompt": item["prompt"],
                "reference_notes": item["reference_notes"],
                "baseline_response": b_resp,
                "adapted_response": a_resp,
                "baseline_audit": score_prediction(item, b_resp) if b_resp else None,
                "adapted_audit": score_prediction(item, a_resp) if a_resp else None,
            }
        )

    state_path = DATA_DIR / "adaption_state.json"
    state_data = json.loads(state_path.read_text(encoding="utf-8")) if state_path.exists() else {}

    payload = {
        "api_configured": _has_api_key(),
        "datasets": dataset_reports,
        "baseline_report": base_report,
        "adapted_report": adapt_report,
        "autoscientist": state_data.get("autoscientist_result") or {},
        "adaption_evaluation": state_data.get("adaption_evaluation") or {},
        "blueprint": SAHAYAK_BLUEPRINT,
        "scenarios": scenarios,
    }
    _CACHE["overview"] = payload
    return payload


def _query_adaption(prompt: str, grounded: bool) -> str:
    from adaption import Adaption

    client = Adaption(api_key=os.getenv("ADAPTION_API_KEY", "").strip())
    messages = []
    if grounded:
        messages.append({"role": "system", "content": SAHAYAK_BLUEPRINT})
        adapted_path = DATA_DIR / "adapted_train.jsonl"
        if adapted_path.exists():
            if "train_rows" not in _CACHE:
                _CACHE["train_rows"] = read_jsonl(adapted_path)
            for ex_p, ex_c in retrieve_few_shot_examples(prompt, _CACHE["train_rows"], k=2):
                messages.append({"role": "user", "content": ex_p})
                messages.append({"role": "assistant", "content": ex_c})
    messages.append({"role": "user", "content": prompt})
    model_id = "gemma-4-31b-it" if grounded else "qwen3.8-27b"
    resp = client.responses.create(model=model_id, input=messages)
    return getattr(resp, "output_text", None) or str(resp)


async def index(request):
    return FileResponse(STATIC_DIR / "index.html")


async def api_overview(request):
    return JSONResponse(_load_overview())


async def api_compare(request):
    body = await request.json()
    prompt = (body.get("prompt") or "").strip()
    scenario_id = (body.get("scenario_id") or "").strip()
    force_live = bool(body.get("force_live", False))
    if not prompt:
        return JSONResponse({"error": "Prompt cannot be empty."}, status_code=400)

    overview = _load_overview()
    matched = next((s for s in overview["scenarios"] if s["id"] == scenario_id and s["prompt"].strip() == prompt), None)
    if matched and not force_live:
        return JSONResponse(
            {
                "mode": "benchmark_verified",
                "baseline_response": matched["baseline_response"],
                "adapted_response": matched["adapted_response"],
                "baseline_audit": matched["baseline_audit"],
                "adapted_audit": matched["adapted_audit"],
            }
        )

    if not _has_api_key():
        return JSONResponse(
            {"error": "ADAPTION_API_KEY is not configured in .env for arbitrary live prompts."},
            status_code=400,
        )

    base_resp = _query_adaption(prompt, grounded=False)
    adapt_resp = _query_adaption(prompt, grounded=True)
    eval_stub = next(
        (x for x in GOLDEN_EVAL_ITEMS if x["id"] == scenario_id and x["prompt"].strip() == prompt),
        {"id": "custom", "category": "custom", "input_mode": "custom", "must_include_any": [], "must_not_include": []},
    )
    return JSONResponse(
        {
            "mode": "live_inference",
            "baseline_response": base_resp,
            "adapted_response": adapt_resp,
            "baseline_audit": score_prediction(eval_stub, base_resp),
            "adapted_audit": score_prediction(eval_stub, adapt_resp),
        }
    )


async def api_corpus(request):
    split = request.query_params.get("split", "adapted_train.jsonl")
    category = request.query_params.get("category", "ALL")
    query = request.query_params.get("q", "").strip().lower()
    limit = min(100, int(request.query_params.get("limit", "40")))

    allowed = {"seed_raw.jsonl", "seed_curated.jsonl", "adapted_blueprint_only.jsonl", "adapted_train.jsonl", "golden_eval.jsonl"}
    if split not in allowed or not (DATA_DIR / split).exists():
        return JSONResponse({"error": "Invalid dataset split."}, status_code=400)

    if f"split:{split}" not in _CACHE:
        _CACHE[f"split:{split}"] = read_jsonl(DATA_DIR / split)
    rows = _CACHE[f"split:{split}"]

    categories = sorted({str(r.get("category") or "uncategorized") for r in rows})
    licenses = dict(Counter(str(r.get("license") or "unspecified") for r in rows))

    filtered = []
    for r in rows:
        cat = str(r.get("category") or "uncategorized")
        if category != "ALL" and cat != category:
            continue
        p, c, _ = extract_prompt_completion(r)
        if not c and "reference_notes" in r:
            c = r["reference_notes"]
        if query and query not in p.lower() and query not in c.lower():
            continue
        filtered.append(
            {
                "id": r.get("id", ""),
                "category": cat,
                "input_mode": r.get("input_mode", ""),
                "license": r.get("license", "CC0-1.0"),
                "source": r.get("source", "Adaption"),
                "prompt": p,
                "completion": c,
            }
        )
        if len(filtered) >= limit:
            break

    return JSONResponse(
        {
            "split": split,
            "total_rows": len(rows),
            "categories": categories,
            "licenses": licenses,
            "rows": filtered,
        }
    )


app = Starlette(
    routes=[
        Route("/", index),
        Route("/api/overview", api_overview),
        Route("/api/compare", api_compare, methods=["POST"]),
        Route("/api/corpus", api_corpus),
        Mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static"),
    ]
)


if __name__ == "__main__":
    uvicorn.run("server:app", host="127.0.0.1", port=8000, reload=False)
