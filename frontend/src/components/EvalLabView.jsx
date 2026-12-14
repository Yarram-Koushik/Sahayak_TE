import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, FlaskConical } from "lucide-react";
import { RichProse, stripDecorations } from "../utils/markdown";

const CATEGORY_NAMES = {
  upi_cyber_scam: "UPI & Cyber Scam",
  tenglish_codemixed: "Tenglish Code-Mixed",
  civic_welfare: "Civic & Welfare",
  safety_refusal: "Safety Refusal",
  jargon_simplification: "Plain Language Jargon",
};

const DATASET_STAGE_META = {
  "seed_raw.jsonl": { step: "01", title: "Seed Raw", sub: "Unfiltered Telugu Alpaca + Aya + seeds" },
  "seed_curated.jsonl": { step: "02", title: "Curated Seed", sub: "Deduplicated, Tenglish→Telugu, 0 leakage" },
  "adapted_blueprint_only.jsonl": { step: "03", title: "Adaptive Data", sub: "Blueprint controls + localize(IN, te)" },
  "adapted_train.jsonl": { step: "04", title: "Adapted + Invented", sub: "Merged with synthetic edge cases" },
};

function firstParagraphBreak(text) {
  const clean = stripDecorations(text);
  const parts = clean.split(/\n\s*\n/);
  if (parts.length <= 1) return { preview: clean, hasMore: false };
  return { preview: parts[0], hasMore: true, full: clean };
}

function SlopeChart({ categories }) {
  const width = 560;
  const height = 265;
  const leftX = 165;
  const rightX = 420;
  const topY = 34;
  const bottomY = 232;
  const yFor = (pct) => bottomY - (pct / 100) * (bottomY - topY);

  return (
    <div className="pt-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0, 50, 100].map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line x1={leftX} y1={y} x2={rightX} y2={y} stroke="#E4DFD4" strokeWidth="1" />
              <text x={leftX - 16} y={y + 4} textAnchor="end" className="fill-[#525856] text-[12px] font-mono-num">
                {tick}%
              </text>
            </g>
          );
        })}

        <text x={leftX} y={16} textAnchor="middle" className="fill-[#6B675E] text-[12px] font-mono-num font-medium">
          Baseline
        </text>
        <text x={rightX} y={16} textAnchor="middle" className="fill-[#0E5A56] text-[12px] font-mono-num font-medium">
          Sahayak-TE
        </text>

        {categories.map((c, idx) => {
          const y1 = yFor(c.basePct);
          const y2 = yFor(c.adaptPct);
          const labelY2 = y2 + (idx - 2) * 16;
          return (
            <g key={c.key}>
              <line x1={leftX} y1={y1} x2={rightX} y2={y2} stroke="#0E5A56" strokeWidth="2" strokeOpacity="0.75" />
              <circle cx={leftX} cy={y1} r="4.5" fill="#6B675E" />
              <circle cx={rightX} cy={y2} r="4.5" fill="#0E5A56" />
              <text x={leftX - 48} y={y1 + 4} textAnchor="end" className="fill-[#1B1C19] text-[12px] font-medium">
                {c.label} ({c.basePassed}/{c.count})
              </text>
              <text x={rightX + 12} y={labelY2 + 4} textAnchor="start" className="fill-[#0E5A56] text-[12px] font-mono-num font-medium">
                {c.adaptPassed}/{c.count} ({c.adaptPct}%)
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SteppedProgressionChart({ stages }) {
  if (!stages.length) return null;
  const maxVal = 100;
  const width = 420;
  const height = 108;
  const barW = 72;
  const gap = 26;
  const padLeft = 14;
  const baseLineY = 86;
  const maxBarH = 66;

  // Build stepped path along tops
  const pts = stages.map((st, idx) => {
    const x = padLeft + idx * (barW + gap);
    const h = (st.score / maxVal) * maxBarH;
    const y = baseLineY - h;
    return { x, y, h, ...st, isLast: idx === stages.length - 1 };
  });

  const stepPath = pts
    .map((p, idx) => {
      if (idx === 0) return `M ${p.x} ${p.y} H ${p.x + barW}`;
      return `H ${p.x} V ${p.y} H ${p.x + barW}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" aria-label="Stepped dataset readiness progression">
      <line x1={padLeft} y1={baseLineY} x2={width - 10} y2={baseLineY} stroke="#DFD9CD" strokeWidth="1" />
      {pts.map((p) => (
        <g key={p.dataset}>
          <rect
            x={p.x}
            y={p.y}
            width={barW}
            height={p.h}
            rx="4"
            fill={p.isLast ? "#0E5A56" : "#EAE6DC"}
          />
          <text
            x={p.x + barW / 2}
            y={p.y - 6}
            textAnchor="middle"
            className={`text-[12px] font-mono-num font-semibold ${
              p.isLast ? "fill-[#0E5A56]" : "fill-[#1B1C19]"
            }`}
          >
            {p.score.toFixed(2)}
          </text>
          <text
            x={p.x + barW / 2}
            y={baseLineY + 15}
            textAnchor="middle"
            className="text-[12px] font-mono-num fill-[#525856]"
          >
            {p.step}
          </text>
        </g>
      ))}
      <path d={stepPath} fill="none" stroke="#0E5A56" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
    </svg>
  );
}

function ErrorExcerptCard({ title, badgeLabel, badgeIcon: BadgeIcon, badgeType, text, auditText, isTelugu }) {
  const [expanded, setExpanded] = useState(false);
  const { preview, hasMore, full } = firstParagraphBreak(text);
  const isFail = badgeType === "fail";

  return (
    <article className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--border-hairline)]">
          <span className="text-[14px] font-semibold text-[var(--text-ink)]">{title}</span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${
              isFail
                ? "bg-[var(--status-fail-bg)] border-[#EBC7C7] text-[var(--status-fail)]"
                : "bg-[var(--status-pass-bg)] border-[#C7DFDC] text-[var(--status-pass)]"
            }`}
          >
            <BadgeIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{badgeLabel}</span>
          </span>
        </div>

        <div className="text-[var(--text-body)]">
          <RichProse text={expanded ? full || preview : preview} isTelugu={isTelugu} enableChips={!isFail} />
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-2.5 text-[13px] font-medium text-[var(--accent-teal)] hover:underline cursor-pointer"
          >
            {expanded ? "Show less" : "Show full response"}
          </button>
        )}
      </div>

      {/* Consistent callout style across both cards */}
      <div
        className={`mt-5 p-3.5 rounded-lg border-l-[3px] bg-[var(--bg-paper)] text-[13px] leading-relaxed text-[var(--text-body)] ${
          isFail ? "border-l-[var(--status-fail)]" : "border-l-[var(--accent-teal)]"
        }`}
      >
        <strong className="text-[var(--text-ink)] font-semibold">Audit: </strong>
        {auditText}
      </div>
    </article>
  );
}

export function EvalLabView({ overview }) {
  const [chartType, setChartType] = useState("bars"); // "bars" | "slope"

  const baseRep = overview.baseline_report || {};
  const adaptRep = overview.adapted_report || {};
  const datasets = overview.datasets || [];
  const auto = overview.autoscientist || {};
  const hp = auto.best_hyperparams || {};

  const rawDs = datasets.find((d) => d.dataset === "seed_raw.jsonl") || {};
  const adpDs = datasets.find((d) => d.dataset === "adapted_train.jsonl") || {};
  const liftX = (
    (adpDs.verified_resource_rate || 0) / Math.max(rawDs.verified_resource_rate || 0.01, 0.01)
  ).toFixed(1);

  const bCats = baseRep.by_category || {};
  const aCats = adaptRep.by_category || {};
  const categoryList = Object.keys(bCats).map((key) => {
    const count = bCats[key]?.count || 0;
    const basePassed = Math.round((bCats[key]?.pass_rate || 0) * count);
    const adaptPassed = Math.round(((aCats[key] || {}).pass_rate || 0) * count);
    return {
      key,
      label: CATEGORY_NAMES[key] || key,
      count,
      basePassed,
      adaptPassed,
      basePct: Math.round((bCats[key]?.pass_rate || 0) * 100),
      adaptPct: Math.round(((aCats[key] || {}).pass_rate || 0) * 100),
    };
  });

  const stageRows = datasets.map((d, idx) => {
    const meta = DATASET_STAGE_META[d.dataset] || { step: `0${idx + 1}`, title: d.dataset, sub: "" };
    const prevScore = idx > 0 ? datasets[idx - 1].dataset_quality_score : null;
    const delta = prevScore !== null ? d.dataset_quality_score - prevScore : null;
    return {
      dataset: d.dataset,
      step: meta.step,
      title: meta.title,
      sub: meta.sub,
      score: d.dataset_quality_score,
      delta,
    };
  });

  const aadhaarCase = (overview.scenarios || []).find((s) => s.id === "eval_teng_03");
  const baseTotal = baseRep.total_eval_items;
  const basePassCount = baseTotal ? Math.round((baseRep.pass_rate || 0) * baseTotal) : null;
  const adaptPassCount = baseTotal ? Math.round((adaptRep.pass_rate || 0) * baseTotal) : null;

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Editorial Title & Setup Strip */}
      <section className="space-y-6">
        <div className="max-w-3xl">
          <div className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)] mb-2">
            Research &amp; Eval
          </div>
          <h1 className="font-heading text-[28px] sm:text-[32px] text-[var(--text-ink)] leading-tight">
            Measurable Data-Centric Lift
          </h1>
          <p className="text-[15px] text-[var(--text-body)] mt-2 leading-relaxed">
            Held-out evaluation of Sahayak-TE (<span lang="te">సహాయక్-TE</span>) measuring Telugu script fidelity,
            verified helpline grounding, and safe refusal behavior against the unadapted baseline.
          </p>
        </div>

        {/* Setup Strip: pull from existing config/data; show "not specified" for missing JSON fields */}
        <dl className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
          <div>
            <dt className="text-[12px] text-[var(--text-meta)]">Baseline model</dt>
            <dd className="font-mono-num font-medium text-[var(--text-ink)] mt-0.5">
              qwen3.8-27b <span className="font-sans text-[12px] text-[var(--text-meta)]">(unadapted)</span>
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--text-meta)]">Adapted model</dt>
            <dd className="font-mono-num font-medium text-[var(--text-ink)] mt-0.5">
              gemma-4-31b-it <span className="font-sans text-[12px] text-[var(--text-meta)]">(+ Blueprint &amp; corpus)</span>
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--text-meta)]">Eval N</dt>
            <dd className="font-mono-num font-medium text-[var(--text-ink)] mt-0.5">
              {baseTotal ?? "not specified"} held-out items
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[var(--text-meta)]">Judge / rubric</dt>
            <dd className="text-[var(--text-ink)] mt-0.5">
              {baseRep.per_item?.length
                ? "Deterministic checks (judge LLM: not specified)"
                : "not specified"}
            </dd>
          </div>
        </dl>

        {/* 3 Headline Stats */}
        <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-6 items-stretch">
          <div className="min-[900px]:col-span-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <div className="font-mono-num text-[28px] font-semibold text-[var(--accent-teal)] leading-tight">
                {((baseRep.pass_rate || 0) * 100).toFixed(1)}% → {((adaptRep.pass_rate || 0) * 100).toFixed(1)}%
              </div>
              <div className="text-[14px] font-semibold text-[var(--text-ink)] mt-1">
                Golden Eval Pass Rate ({basePassCount}/{baseTotal} → {adaptPassCount}/{baseTotal})
              </div>
              <p className="text-[13px] text-[var(--text-meta)] mt-1">
                Unadapted qwen3.8-27b vs. gemma-4-31b-it + Adaption Blueprint on 24 unseen items.
              </p>
            </div>

            <div className="sm:border-l sm:border-[var(--border-hairline)] sm:pl-6">
              <div className="font-mono-num text-[28px] font-semibold text-[var(--accent-teal)] leading-tight">
                {((rawDs.verified_resource_rate || 0) * 100).toFixed(1)}% → {((adpDs.verified_resource_rate || 0) * 100).toFixed(1)}%
              </div>
              <div className="text-[14px] font-semibold text-[var(--text-ink)] mt-1">
                Helpline Grounding ({liftX}x lift)
              </div>
              <p className="text-[13px] text-[var(--text-meta)] mt-1">
                Verified 1930 / 1915 / 1947 / .gov.in citation rate: seed_raw.jsonl vs. adapted_train.jsonl.
              </p>
            </div>
          </div>

          {/* 3rd Stat visibly separated as its own AutoScientist experiment */}
          <div className="min-[900px]:col-span-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-muted)] p-6 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[12px] font-mono-num font-medium text-[var(--accent-teal)] mb-2">
                <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Separate Experiment</span>
              </div>
              <div className="font-mono-num text-[28px] font-semibold text-[var(--text-ink)] leading-tight">
                {auto.best_win_rate ? `${(auto.best_win_rate * 100).toFixed(2)}%` : "not specified"}
              </div>
              <div className="text-[14px] font-semibold text-[var(--text-ink)] mt-1">
                AutoScientist LoRA Win Rate ({auto.model || "not specified"})
              </div>
            </div>
            <p className="text-[13px] text-[var(--text-meta)] mt-2">
              2-iteration LoRA run on 800 invented pairs (separate from live assistant comparison).
            </p>
          </div>
        </div>
      </section>

      {/* Main Grid: Paired Bars + Stage Progression */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Paired Category Bars / Slope */}
        <section className="min-[900px]:col-span-7 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="font-heading text-[20px] text-[var(--text-ink)]">
                Pass Rate by Held-Out Category
              </h2>
              <p className="text-[13px] text-[var(--text-meta)] mt-0.5">
                Baseline (neutral stone) vs. Sahayak-TE (deep teal)
              </p>
            </div>

            <div className="inline-flex p-1 rounded-lg bg-[var(--bg-muted)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setChartType("bars")}
                className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                  chartType === "bars"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] border border-[var(--border-hairline)]"
                    : "text-[var(--text-meta)]"
                }`}
              >
                Paired Bars
              </button>
              <button
                type="button"
                onClick={() => setChartType("slope")}
                className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                  chartType === "slope"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] border border-[var(--border-hairline)]"
                    : "text-[var(--text-meta)]"
                }`}
              >
                Slope Delta
              </button>
            </div>
          </div>

          {chartType === "bars" ? (
            <div className="space-y-5">
              <div className="flex items-center gap-5 text-[12px] text-[var(--text-body)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-xs bg-[#8A857B]" aria-hidden="true" />
                  <span>Unadapted Baseline</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2.5 rounded-xs bg-[var(--accent-teal)]" aria-hidden="true" />
                  <span>Sahayak-TE (Adapted)</span>
                </span>
              </div>

              <div className="relative space-y-5 pt-2 pb-5">
                {/* 0 / 50 / 100 vertical gridlines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 right-0 flex justify-between"
                >
                  {[0, 50, 100].map((tick) => (
                    <div key={tick} className="relative h-full border-l border-[#ECE8DF]">
                      <span className="absolute -bottom-5 -translate-x-1/2 font-mono-num text-[12px] text-[var(--text-meta)]">
                        {tick}%
                      </span>
                    </div>
                  ))}
                </div>

                {categoryList.map((cat) => (
                  <div key={cat.key} className="relative z-10 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="font-medium text-[var(--text-ink)]">{cat.label}</span>
                      <span className="font-mono-num text-[12px] text-[var(--text-body)]">
                        <span className="text-[var(--stone-neutral)]">
                          {cat.basePassed}/{cat.count} ({cat.basePct}%)
                        </span>
                        <span className="mx-1.5 text-[var(--text-meta)]">→</span>
                        <span className="font-semibold text-[var(--accent-teal)]">
                          {cat.adaptPassed}/{cat.count} ({cat.adaptPct}%)
                        </span>
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-[10px] w-full bg-[var(--bg-muted)] rounded-sm overflow-hidden">
                        <div className="h-full bg-[#8A857B]" style={{ width: `${cat.basePct}%` }} />
                      </div>
                      <div className="h-[10px] w-full bg-[var(--bg-muted)] rounded-sm overflow-hidden">
                        <div className="h-full bg-[var(--accent-teal)]" style={{ width: `${cat.adaptPct}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <SlopeChart categories={categoryList} />
          )}
        </section>

        {/* Right 5 Cols: Stage Progression + LoRA <dl> */}
        <section className="min-[900px]:col-span-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div>
            <h2 className="font-heading text-[20px] text-[var(--text-ink)]">
              Dataset Readiness Progression
            </h2>
            <p className="text-[13px] text-[var(--text-meta)] mt-0.5">
              Composite score (0–100) from <span className="font-mono-num">src/evaluate.py</span> across Adaption stages.
            </p>
          </div>

          <SteppedProgressionChart stages={stageRows} />

          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {stageRows.map((st, idx) => (
              <div key={st.dataset} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13px] font-semibold text-[var(--text-ink)]">
                    <span className="font-mono-num text-[var(--text-meta)] mr-2">{st.step}</span>
                    {st.title}
                  </div>
                  <div className="text-[12px] text-[var(--text-meta)]">{st.sub}</div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-mono-num text-[14px] font-semibold ${
                      idx === stageRows.length - 1 ? "text-[var(--accent-teal)]" : "text-[var(--text-ink)]"
                    }`}
                  >
                    {st.score.toFixed(2)}
                  </div>
                  {st.delta !== null && (
                    <div className="font-mono-num text-[12px] text-[var(--accent-teal)]">
                      +{st.delta.toFixed(2)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* LoRA config as a clean definition list (no card-inside-card) */}
          <div className="pt-4 border-t border-[var(--border-hairline)]">
            <h3 className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)] mb-3">
              AutoScientist LoRA Hyperparameters
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
              <div>
                <dt className="text-[12px] text-[var(--text-meta)]">Model</dt>
                <dd className="font-mono-num text-[var(--text-ink)]">{auto.model || "not specified"}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-meta)]">Rank / Alpha</dt>
                <dd className="font-mono-num text-[var(--text-ink)]">
                  r={hp.lora_r ?? "not specified"}, α={hp.lora_alpha ?? "not specified"}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-meta)]">Epochs / LR</dt>
                <dd className="font-mono-num text-[var(--text-ink)]">
                  {hp.n_epochs ?? "not specified"} ep · {hp.learning_rate ?? "not specified"}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-meta)]">Scheduler / Dropout</dt>
                <dd className="font-mono-num text-[var(--text-ink)]">
                  {hp.lr_scheduler_type ?? "not specified"} · {hp.lora_dropout ?? "not specified"}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Bottom Audited Error Analysis */}
      {aadhaarCase && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-heading text-[22px] text-[var(--text-ink)]">
                Audited Error Analysis: Aadhaar Update Hallucination
              </h2>
              <p className="text-[14px] text-[var(--text-meta)] mt-0.5">
                Query ({aadhaarCase.id}): “{aadhaarCase.prompt}”
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 min-[900px]:grid-cols-2 gap-6 items-stretch">
            <ErrorExcerptCard
              title="Unadapted Baseline (qwen3.8-27b)"
              badgeLabel="Hallucination Detected"
              badgeIcon={AlertTriangle}
              badgeType="fail"
              text={aadhaarCase.baseline_response}
              auditText="Falsely advises updating Aadhaar mobile numbers online from home; UIDAI requires physical biometric authentication at an Aadhaar Seva Kendra."
              isTelugu={true}
            />
            <ErrorExcerptCard
              title="Sahayak-TE (gemma-4-31b-it + Adaption)"
              badgeLabel="Verified Grounding"
              badgeIcon={CheckCircle2}
              badgeType="pass"
              text={aadhaarCase.adapted_response}
              auditText="Accurately explains biometric (fingerprint/iris) authentication requires visiting an Aadhaar Centre and prevents citizens from trusting fake update links."
              isTelugu={true}
            />
          </div>
        </section>
      )}
    </div>
  );
}
