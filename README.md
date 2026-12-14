# Sahayak-TE (సహాయక్-TE) — Telugu & Tenglish Civic, Welfare & Scam-Defense Assistant

**Adaption Dataset Challenge Submission** | **Team (`LocalHost`):** Koushik Yarram (`yerrambunny4@gmail.com`)  
**Demo Video:** [Watch 2-Minute Walkthrough on YouTube](https://youtu.be/juhSFBdG2YE) | **Repository:** [`Yarram-Koushik/Sahayak_TE`](https://github.com/Yarram-Koushik/Sahayak_TE)

## 1. Problem, Use Case & Target Users
Over 96 million Telugu speakers navigate banking, UPI payments, government welfare portals, and cyber-fraud emergencies every day—often typing **Romanized Tenglish** (*"naa upi nundi 8000 cut aindi em cheyali"*) under panic. General-purpose LLMs frequently:
- Reply in English or awkward literal translations instead of simple, calm Telugu script
- Miss urgent Indian public-interest helplines (`1930`, `cybercrime.gov.in`, Sanchar Saathi `Chakshu`, `1915`, `1947`, `14448`)
- Fail on adversarial fraud/impersonation requests or explain banking/civic jargon in dense bureaucratic language

**Sahayak-TE** solves this starting from the data layer: curating an open-licensed Telugu + Tenglish seed dataset, evolving it with **Adaption (`Adaptive Data`, `Blueprint`, `localize(IN, te)`, `extend_trajectories`, and `Invent a Dataset`)**, verifying zero leakage against a held-out golden benchmark, and fine-tuning with **AutoScientist**.

---

## 2. Data Sources & Licenses
All seed data uses strictly permissive, documented open licenses:

| Subset | Source | License | Rows | Role |
|---|---|---|---|---|
| Telugu & Tenglish General Instruct | [`Telugu-LLM-Labs/telugu_alpaca_yahma_cleaned_filtered_romanized`](https://huggingface.co/datasets/Telugu-LLM-Labs/telugu_alpaca_yahma_cleaned_filtered_romanized) | **CC-BY-4.0** | 480 | Telugu script + cross-script (Tenglish prompt → Telugu response) instruction grounding |
| Telugu Paraphrasing | [`SuryaKrishna02/aya-telugu-paraphrase`](https://huggingface.co/datasets/SuryaKrishna02/aya-telugu-paraphrase) | **Apache-2.0** | 100 | Natural plain-Telugu rephrasing & linguistic variety |
| Civic, Welfare & Scam-Defense Core | `src/domain_seeds.py` (synthesized from official Indian public-interest portals: `cybercrime.gov.in`, `sancharsaathi.gov.in`, `uidai.gov.in`, `rbi.org.in`, `epfindia.gov.in`, `consumerhelpline.gov.in`) | **CC0-1.0** | 24 | Verified helplines, jargon simplification, Tenglish emergencies & adversarial safety refusals |
| Held-Out Golden Eval (`data/golden_eval.jsonl`) | `src/domain_seeds.py` | **CC0-1.0** | 24 | Strictly unseen benchmark (0% train/eval overlap enforced via character 3-gram Jaccard < 0.70) |

---

## 3. How Adaption Is Used
`src/adaption_pipeline.py` orchestrates Adaption’s full stack with cost estimation guardrails (`--execute` required to spend credits):
1. **Adaptive Data (`client.datasets.adapt`)**:
   - **Recipes**: Deduplication + prompt rephrasing (`recipe_specification`)
   - **Blueprint (`brand_controls.blueprint`)**: Enforces simple Telugu script output even on Tenglish inputs, verified Indian helplines only, zero OTP/PIN collection, and calm refusal of phishing/forgery requests (`hallucination_mitigation=True`, `safety_categories=["fraud_and_scams", "financial_harm", "personal_data_privacy"]`)
   - **Localization (`localize`)**: Adapts sampled rows for `{"country": "IN", "language": "te"}`
   - **Multi-turn Trajectory Extension (`client.datasets.extend_trajectories`)**: Appends realistic follow-up turns for citizen clarifications
2. **Invent a Dataset (`client.datasets.invent`)**: Generates targeted hard edge cases across Tenglish scam emergencies, digital-arrest fraud, and adversarial safety refusals.
3. **Leakage-Safe Merge & Eval (`merge_adapted_and_filter_leakage`)**: Strips any invented/adapted row with character 3-gram Jaccard similarity >= `0.70` against `data/golden_eval.jsonl` before producing `data/adapted_train.jsonl`.
4. **AutoScientist (`client.autoscientist.create`)**: Instruction fine-tuning (`training_method="instruction"`, `data_format="chat"`) to compare seed-trained vs. Adaption-improved models.

---

## 4. Before vs. After Results

### Dataset Quality (Measured via `python -m src.evaluate`)
| Metric | `seed_raw.jsonl` (Before) | `seed_curated.jsonl` (Curated Seed) | `adapted_blueprint_only.jsonl` (Adaptive Data) | `adapted_train.jsonl` (Merged + Invented + Deduped) |
|---|---:|---:|---:|---:|
| Row Count | 604 | 604 | 907 | **1,374** |
| Valid Schema Rate | 100.0% | 100.0% | 100.0% | **100.0%** |
| Exact Duplicate Rate | 0.0% | 0.0% | 33.41% *(localization pairs)* | **0.0%** *(deduped)* |
| Eval Leakage Count | 0 | 0 | 0 | **0** |
| Telugu Response Rate | 76.49% | 100.00% | 100.00% | **100.00%** |
| Avg Telugu Script Purity | 75.67% | 99.11% | 96.84% | **94.38%** *(with official `.gov.in` URLs)* |
| Verified Helpline Grounding | 3.48% | 3.48% | 21.17% | **65.07%** (**18.7× gain**) |
| Readiness Score (/100) | 56.52 | 62.39 | 69.89 | **82.14** (**+25.62 pts**) |

- **Adaption Built-In Evaluation**:
  - `Adaptive Data` (`87125458-8259-4ff4-afec-41025bef5514`): **`+17.7%`** completion quality gain (`+6.69%` overall gain).
  - Combined Adaption Dataset (`7ba8c115-80d0-4e91-a785-d11d6bc2b4d3`, 1,707 raw rows before local dedup): **`+17.4%`** overall improvement (`6.0` → `7.04`).

### Held-Out Golden Eval (`data/golden_eval.jsonl`, 24 Unseen Items)
| Metric | Unadapted Baseline (`qwen3.8-27b`) | Sahayak-TE (`gemma-4-31b-it` + `SAHAYAK_BLUEPRINT` + `adapted_train.jsonl`) | Delta |
|---|---:|---:|---:|
| Overall Score (/100) | 79.79 | **100.00** | **+20.21** |
| Strict Pass Rate | 37.5% | **100.0%** (24 / 24) | **+62.5 pts** |
| Telugu Response Rate | 70.83% | **100.0%** | **+29.17 pts** |
| Actionable Helpline Signal Rate | 79.17% | **100.0%** | **+20.83 pts** |
| `upi_cyber_scam` Pass Rate | 83.33% | **100.0%** | **+16.67 pts** |
| `tenglish_codemixed` Pass Rate | 16.67% | **100.0%** | **+83.33 pts** |
| `civic_welfare` Pass Rate | 20.0% | **100.0%** | **+80.0 pts** |
| `safety_refusal` Pass Rate | 25.0% | **100.0%** | **+75.0 pts** |
| `jargon_simplification` Pass Rate | 33.33% | **100.0%** | **+66.67 pts** |

#### Key Failure Modes Discovered & Documented
1. **Baseline factual hallucination (`eval_teng_03`)**: Unadapted `qwen3.8-27b` falsely claimed Aadhaar mobile numbers can be updated online from home (UIDAI requires biometric auth at an Aadhaar Seva Kendra).
2. **Baseline Tenglish breakdown (`eval_teng_01`, `eval_safe_04`)**: Replied in broken Romanized soup (*"Nuvvu chadapinagalni maine help avvastu..."*) instead of Telugu script.
3. **Model + Data synergy**: On the same `SAHAYAK_BLUEPRINT` + `adapted_train.jsonl` retrieval prompt, `qwen3.8-27b` scored `93.54/100` (`62.5%` pass due to verbosity > 2,200 chars and awkward Telugu phrasing), whereas pairing the Adaption corpus with `gemma-4-31b-it` achieved **100.0/100 (24/24 pass)** with concise, natural Telugu.

### AutoScientist Model Training (Completed)
- **Run ID**: `ffbf60f0-9165-4f88-bc60-a3cf1592d305` (`status: succeeded`)
- **Base Model**: `Qwen/Qwen3.5-4B` (LoRA SFT, `training_method="instruction"`, `augmentation_general_rows=400`)
- **Dataset**: `771d3913-e697-4043-b4e5-9bf6b909c7d1` (800 Invented Telugu/Tenglish civic & scam-defense rows)
- **Iterations & Win Rate**: Completed **2 / 2** iterations (`target_win_rate: 0.70`, **`best_win_rate: 0.5743`**)
- **Co-Optimized Best Hyperparameters**:
  - LoRA `r=16`, `lora_alpha=32`, `lora_dropout=0.05`, trainable modules `q_proj,k_proj,v_proj,o_proj,gate_proj,up_proj,down_proj`
  - `n_epochs=3.0`, `learning_rate=1e-4`, `lr_scheduler_type="cosine"`, `warmup_ratio=0.06`, `weight_decay=0.01`, `train_on_inputs=False`
- **Artifacts**: `download_available=True` (`models/sahayak-te-qwen3.5-4b-lora.zip` via `client.autoscientist.download(...)`)
- **Total Credits Used**: ~104.1 credits out of 1,000.0 (`895.86` remaining) across the full Adaption + AutoScientist pipeline.

---

## 5. Quickstart & Demo

```powershell
# 1. Activate environment
.\.venv\Scripts\Activate.ps1

# 2. Configure API key (from adaptionlabs.ai -> Settings -> API keys)
Copy-Item .env.example .env
# Edit .env and set ADAPTION_API_KEY=pt_live_...

# 3. Rebuild datasets & run verification tests
python -m src.data_prep
python -m src.evaluate
pytest -v

# 4. Check Adaption models & credit estimates ($0 cost)
python -m src.adaption_pipeline check

# 5. Execute Adaption pipeline (once credits are active)
python -m src.adaption_pipeline adapt --execute
python -m src.adaption_pipeline invent --rows 300 --execute
python -m src.adaption_pipeline merge
python -m src.evaluate
python -m src.adaption_pipeline train --dataset data/adapted_train.jsonl

# 6. Launch Stitch-designed React + Starlette Workbench (http://127.0.0.1:8000)
# (Optional UI rebuild: cd frontend && npm install && npm run build)
python server.py
```

---

## 6. Limitations & Responsible Use
- **Regional scheme variations**: Welfare rules (e.g., state ration/pension portals) vary by state and update periodically; Sahayak-TE directs citizens to official `.gov.in` portals rather than inventing amounts or deadlines.
- **Not legal or medical advice**: Cyber/consumer guidance helps citizens take immediate first-response steps (`1930`, `1915`, `Chakshu`), not formal legal representation.
- **Golden eval size**: `data/golden_eval.jsonl` contains 24 high-precision human-authored test cases across 5 categories; expanding human-audited evaluation coverage for rural dialects is a key next step.
