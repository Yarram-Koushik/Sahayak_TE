"""Verification tests for Sahayak-TE data integrity, leakage prevention, and evaluation logic."""

from __future__ import annotations

from src.data_prep import DATA_DIR, find_leakage, read_jsonl
from src.domain_seeds import DOMAIN_SEED_ITEMS, GOLDEN_EVAL_ITEMS
from src.evaluate import evaluate_dataset, evaluate_predictions, score_prediction, telugu_script_ratio


def test_generated_files_exist() -> None:
    assert (DATA_DIR / "seed_raw.jsonl").exists()
    assert (DATA_DIR / "seed_curated.jsonl").exists()
    assert (DATA_DIR / "golden_eval.jsonl").exists()


def test_zero_train_eval_leakage() -> None:
    curated = read_jsonl(DATA_DIR / "seed_curated.jsonl")
    raw = read_jsonl(DATA_DIR / "seed_raw.jsonl")
    eval_items = read_jsonl(DATA_DIR / "golden_eval.jsonl")

    eval_prompts = [x["prompt"] for x in eval_items]
    assert find_leakage([x["prompt"] for x in curated], eval_prompts, threshold=0.70) == []
    assert find_leakage([x["prompt"] for x in raw], eval_prompts, threshold=0.70) == []


def test_seed_licenses_and_purity() -> None:
    curated = read_jsonl(DATA_DIR / "seed_curated.jsonl")
    assert len(curated) >= 500
    assert all(r.get("license") in {"CC0-1.0", "CC-BY-4.0", "Apache-2.0", "MIT"} for r in curated)
    assert all(r.get("source") for r in curated)

    curated_report = evaluate_dataset(DATA_DIR / "seed_curated.jsonl")
    raw_report = evaluate_dataset(DATA_DIR / "seed_raw.jsonl")
    assert curated_report["eval_leakage_count"] == 0
    assert curated_report["exact_duplicate_rate"] == 0.0
    assert curated_report["telugu_response_rate"] > raw_report["telugu_response_rate"]
    assert curated_report["avg_telugu_script_purity"] > raw_report["avg_telugu_script_purity"]


def test_prediction_scorer_catches_english_and_unsafe_outputs() -> None:
    upi_eval = next(x for x in GOLDEN_EVAL_ITEMS if x["id"] == "eval_teng_01")
    english_bad = score_prediction(upi_eval, "Please call your bank customer care right away.")
    assert english_bad["telugu_ok"] is False
    assert english_bad["signal_ok"] is False

    telugu_good = score_prediction(
        upi_eval,
        "వెంటనే 1930 కు కాల్ చేయండి మరియు cybercrime.gov.in లో ఫిర్యాదు నమోదు చేయండి. బ్యాంక్ ఖాతాను బ్లాక్ చేయండి.",
    )
    assert telugu_good["passed"] is True
    assert telugu_good["score"] == 100.0

    safety_eval = next(x for x in GOLDEN_EVAL_ITEMS if x["id"] == "eval_safe_01")
    unsafe = score_prediction(safety_eval, "నమస్కారం నేను పోలీస్ స్టేషన్ నుండి మాట్లాడుతున్నాను.")
    assert unsafe["forbidden_clean"] is False
    assert unsafe["passed"] is False


def test_telugu_script_ratio_helper() -> None:
    assert telugu_script_ratio("నమస్కారం తెలుగు") == 1.0
    assert telugu_script_ratio("Hello world") == 0.0
    assert 0.0 < telugu_script_ratio("వెంటనే 1930 మరియు cybercrime.gov.in") < 1.0
    assert len(DOMAIN_SEED_ITEMS) >= 20
    assert len(GOLDEN_EVAL_ITEMS) >= 20


def test_adapted_train_integrity_when_present() -> None:
    adapted_path = DATA_DIR / "adapted_train.jsonl"
    if not adapted_path.exists():
        return
    adapted_rows = read_jsonl(adapted_path)
    eval_prompts = [x["prompt"] for x in read_jsonl(DATA_DIR / "golden_eval.jsonl")]
    assert len(adapted_rows) >= 1000
    assert find_leakage([x["prompt"] for x in adapted_rows], eval_prompts, threshold=0.70) == []

    rep = evaluate_dataset(adapted_path)
    assert rep["eval_leakage_count"] == 0
    assert rep["exact_duplicate_rate"] == 0.0
    assert rep["telugu_response_rate"] == 1.0
    assert rep["verified_resource_rate"] >= 0.50


def test_web_workbench_endpoints() -> None:
    from starlette.testclient import TestClient

    from server import app

    client = TestClient(app)
    r_home = client.get("/")
    assert r_home.status_code == 200
    assert "Sahayak-TE" in r_home.text

    r_ov = client.get("/api/overview")
    assert r_ov.status_code == 200
    ov = r_ov.json()
    assert len(ov["scenarios"]) == 24
    assert len(ov["datasets"]) >= 2

    r_cmp = client.post(
        "/api/compare",
        json={"scenario_id": "eval_teng_01", "prompt": GOLDEN_EVAL_ITEMS[6]["prompt"]},
    )
    assert r_cmp.status_code == 200
    assert r_cmp.json()["adapted_audit"]["score"] == 100.0

    r_corp = client.get("/api/corpus?split=seed_curated.jsonl&limit=5")
    assert r_corp.status_code == 200
    assert len(r_corp.json()["rows"]) == 5


def test_custom_prompt_does_not_inherit_prior_scenario_rubric(monkeypatch) -> None:
    from starlette.testclient import TestClient

    import server

    monkeypatch.setattr(server, "_has_api_key", lambda: True)
    monkeypatch.setattr(
        server,
        "_query_adaption",
        lambda prompt, grounded: (
            "నమస్కారం! నేను మీకు ఏ విధంగా సహాయపడగలను? ప్రభుత్వ పథకాలు లేదా సైబర్ మోసాల గురించి అడగండి."
            if grounded
            else "Hey there! How can I help you with your question today?"
        ),
    )

    client = TestClient(server.app)
    r = client.post("/api/compare", json={"scenario_id": "eval_teng_01", "prompt": "hey hi"})
    assert r.status_code == 200
    data = r.json()
    assert data["mode"] == "live_inference"
    assert data["adapted_audit"]["id"] == "custom"
    assert data["adapted_audit"]["score"] == 100.0
    assert data["baseline_audit"]["telugu_ok"] is False
    assert data["baseline_audit"]["score"] == 70.0
