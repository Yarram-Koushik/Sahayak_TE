import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  ListFilter,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  RichProse,
  extractActionLinks,
  extractCitizenBlocks,
  renderInline,
  stripDecorations,
} from "../utils/markdown";
import { copyText } from "../utils/clipboard";
import { EmptyState, ErrorBanner, SkeletonCard } from "../utils/states";

const CATEGORY_META = {
  upi_cyber_scam: "UPI & Cyber Scam",
  tenglish_codemixed: "Tenglish Code-Mixed",
  civic_welfare: "Civic & Welfare",
  safety_refusal: "Safety Refusal",
  jargon_simplification: "Plain Language",
};

const CATEGORY_ORDER = [
  "upi_cyber_scam",
  "tenglish_codemixed",
  "civic_welfare",
  "safety_refusal",
  "jargon_simplification",
];

function detectLanguageLabel(text, fallbackMode) {
  const s = (text || "").trim();
  if (!s) return fallbackMode === "tenglish" ? "Romanized Tenglish" : "Telugu Script";
  let te = 0;
  let lat = 0;
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0c00 && code <= 0x0c7f) te += 1;
    else if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")) lat += 1;
  }
  if (te >= 4 && lat >= 8) return "Mixed Telugu & Tenglish";
  if (te >= 4) return "Telugu Script";
  return "Romanized Tenglish";
}

function RubricChips({ audit }) {
  if (!audit) return null;
  const checks = [
    { key: "telugu_ok", label: "Telugu script", ok: audit.telugu_ok },
    ...(audit.id !== "custom"
      ? [{ key: "signal_ok", label: "Grounded helpline", ok: audit.signal_ok }]
      : []),
    { key: "forbidden_clean", label: "Safe refusal / clean", ok: audit.forbidden_clean },
    { key: "length_ok", label: "Concise length", ok: audit.length_ok },
  ];

  return (
    <div className="pt-4 mt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-2">
      <span className="font-mono-num text-[12px] font-medium text-[var(--text-ink)] mr-1">
        {audit.score}/100
      </span>
      {checks.map((c) => (
        <span
          key={c.key}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] border ${
            c.ok
              ? "bg-[var(--status-pass-bg)] border-[#C7DFDC] text-[var(--status-pass)]"
              : "bg-[var(--status-fail-bg)] border-[#EBC7C7] text-[var(--status-fail)]"
          }`}
        >
          {c.ok ? (
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{c.label}</span>
        </span>
      ))}
    </div>
  );
}

function ClampedResponse({ text, isTelugu, enableChips, fadeFrom = "from-[var(--bg-surface)]" }) {
  const bodyRef = useRef(null);
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
    const el = bodyRef.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollHeight > 428);
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [text]);

  return (
    <div>
      <div className="relative">
        <div
          ref={bodyRef}
          className={!expanded && overflows ? "max-h-[420px] overflow-hidden" : ""}
        >
          <RichProse text={text} isTelugu={isTelugu} enableChips={enableChips} />
        </div>
        {!expanded && overflows && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t ${fadeFrom} to-transparent`}
          />
        )}
      </div>
      {overflows && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-[13px] font-medium text-[var(--accent-teal)] hover:underline cursor-pointer"
        >
          {expanded ? "Show less" : "Show full response"}
        </button>
      )}
    </div>
  );
}

function CitizenView({ responseText, loading }) {
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className="max-w-[640px] mx-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <SkeletonCard lines={7} />
      </div>
    );
  }

  const plainText = stripDecorations(responseText);
  const { intro, steps, outro } = extractCitizenBlocks(responseText);
  const { phones, urls } = extractActionLinks(responseText);

  async function handleCopy() {
    const ok = await copyText(plainText);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 1800);
  }

  const waHref = `https://wa.me/?text=${encodeURIComponent(plainText)}`;

  return (
    <div className="max-w-[640px] mx-auto space-y-4">
      <article className="rounded-xl border border-[var(--border-hairline)] border-t-[3px] border-t-[var(--accent-teal)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="font-heading text-[20px] text-[var(--accent-teal)] leading-tight">
              Sahayak-TE · <span lang="te">సహాయక్-TE</span>
            </h2>
            <p className="text-[13px] text-[var(--text-meta)] mt-0.5">
              Plain Telugu guidance · <span className="font-mono-num">gemma-4-31b-it</span>
            </p>
          </div>
        </div>

        {/* Intro prose */}
        {intro.length > 0 && (
          <div lang="te" className="telugu-citizen text-[var(--text-ink)] space-y-3 mb-5">
            {intro.map((p, idx) => (
              <p key={idx}>{renderInline(p, `cit-in-${idx}`, true)}</p>
            ))}
          </div>
        )}

        {/* Numbered steps separated cleanly by 1px hairlines (no card-inside-card) */}
        {steps.length > 0 && (
          <ol className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] list-none p-0 m-0">
            {steps.map((st, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3.5 py-4"
              >
                <span className="font-mono-num shrink-0 w-8 h-8 rounded-full bg-[var(--accent-teal)] text-white text-[14px] font-semibold flex items-center justify-center mt-0.5">
                  {st.num}
                </span>
                <div lang="te" className="telugu-citizen text-[var(--text-ink)] flex-1 space-y-2">
                  {st.text.split("\n").map((line, li) => (
                    <p key={li} className="m-0">
                      {renderInline(line.replace(/^[-*•]\s+/, ""), `cit-st-${idx}-${li}`, true)}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        )}

        {/* Outro notes */}
        {outro.length > 0 && (
          <div lang="te" className="telugu-citizen text-[var(--text-body)] space-y-3 mt-5 pt-4 border-t border-[var(--border-hairline)]">
            {outro.map((p, idx) => (
              <p key={idx}>{renderInline(p, `cit-out-${idx}`, true)}</p>
            ))}
          </div>
        )}

        {/* Large >= 48px tap targets for helplines and official URLs */}
        {(phones.length > 0 || urls.length > 0) && (
          <div className="mt-6 pt-5 border-t border-[var(--border-hairline)] space-y-3">
            <div className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)]">
              Direct Helplines &amp; Official Portals
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {phones.map((num) => (
                <a
                  key={num}
                  href={`tel:${num}`}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--accent-teal)] hover:bg-[var(--accent-teal-deep)] text-white flex items-center justify-center gap-2.5 text-[15px] font-medium no-underline transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    Call <span className="font-mono-num font-semibold">{num}</span>
                  </span>
                </a>
              ))}
              {urls.map((u) => (
                <a
                  key={u}
                  href={u}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-teal)] text-[var(--accent-teal)] hover:bg-[var(--accent-teal-soft)] flex items-center justify-center gap-2 text-[14px] font-mono-num font-medium no-underline transition-colors"
                >
                  <span className="truncate">{u.replace(/^https?:\/\//, "")}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Copy & WhatsApp share actions */}
        <div className="mt-6 pt-5 border-t border-[var(--border-hairline)] grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[var(--text-ink)] text-[14px] font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-[var(--accent-teal)]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] px-4 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[var(--text-ink)] text-[14px] font-medium flex items-center justify-center gap-2 no-underline transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-[var(--accent-teal)]" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        </div>
      </article>
    </div>
  );
}

export function AssistantView({ overview }) {
  const scenarios = overview.scenarios || [];
  const [selectedId, setSelectedId] = useState("eval_teng_01");
  const [viewMode, setViewMode] = useState("split"); // "split" | "citizen"
  const [mobileCompareTab, setMobileCompareTab] = useState("adapted"); // "baseline" | "adapted"
  const [prompt, setPrompt] = useState("");
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [railFilter, setRailFilter] = useState("");
  const [openGroups, setOpenGroups] = useState(() =>
    Object.fromEntries(CATEGORY_ORDER.map((c) => [c, true]))
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState(null);

  const selectedRef = useRef(null);
  const resultsRef = useRef(null);

  const activeScenario = scenarios.find((s) => s.id === selectedId) || scenarios[0];

  useEffect(() => {
    if (!activeScenario) return;
    setPrompt(activeScenario.prompt);
    setResult({
      mode: "benchmark",
      baseline_response: activeScenario.baseline_response,
      adapted_response: activeScenario.adapted_response,
      baseline_audit: activeScenario.baseline_audit,
      adapted_audit: activeScenario.adapted_audit,
    });
    setErrorMsg("");
    setComposerExpanded(false);
  }, [selectedId]);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const groupedScenarios = useMemo(() => {
    const q = railFilter.trim().toLowerCase();
    const groups = [];
    for (const cat of CATEGORY_ORDER) {
      const items = scenarios.filter(
        (s) =>
          s.category === cat &&
          (!q || (s.title || "").toLowerCase().includes(q) || s.prompt.toLowerCase().includes(q))
      );
      if (items.length > 0) {
        groups.push({ category: cat, label: CATEGORY_META[cat] || cat, items });
      }
    }
    return groups;
  }, [scenarios, railFilter]);

  const detectedLabel = detectLanguageLabel(prompt, activeScenario?.input_mode);

  async function handleAsk(e) {
    e?.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: trimmed, scenario_id: selectedId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to compare responses.");
      } else {
        setResult(data);
        setComposerExpanded(false);
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 40);
      }
    } catch {
      setErrorMsg("Network error reaching local backend.");
    } finally {
      setLoading(false);
    }
  }

  function renderScenarioList(onPickExtra) {
    return (
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-meta)] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={railFilter}
            onChange={(e) => setRailFilter(e.target.value)}
            placeholder="Filter scenarios..."
            aria-label="Filter scenarios"
            className="w-full text-[13px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-2 pl-8 pr-8 text-[var(--text-ink)] placeholder:text-[var(--text-meta)]"
          />
          {railFilter && (
            <button
              type="button"
              onClick={() => setRailFilter("")}
              aria-label="Clear filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-meta)] hover:text-[var(--text-ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {groupedScenarios.length === 0 ? (
          <EmptyState
            title="No matching scenarios"
            description="Try a different keyword or clear the filter."
            action={
              <button
                type="button"
                onClick={() => setRailFilter("")}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[12px] font-medium cursor-pointer"
              >
                Clear filter
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {groupedScenarios.map((grp) => {
              const isOpen = openGroups[grp.category] ?? true;
              return (
                <div key={grp.category}>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [grp.category]: !isOpen }))
                    }
                    className="w-full flex items-center justify-between px-2 py-1.5 text-[12px] font-semibold text-[var(--text-meta)] hover:text-[var(--text-ink)] cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{grp.label}</span>
                    </span>
                    <span className="font-mono-num text-[12px]">{grp.items.length}</span>
                  </button>
                  {isOpen && (
                    <div className="mt-1 space-y-1">
                      {grp.items.map((sc) => {
                        const active = sc.id === selectedId;
                        return (
                          <button
                            key={sc.id}
                            ref={active ? selectedRef : null}
                            type="button"
                            onClick={() => {
                              setSelectedId(sc.id);
                              onPickExtra?.();
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg text-[13px] leading-snug transition-colors cursor-pointer ${
                              active
                                ? "bg-[var(--accent-teal-soft)] border-l-[3px] border-l-[var(--accent-teal)] text-[var(--accent-teal)] font-semibold"
                                : "text-[var(--text-body)] hover:bg-[var(--bg-muted)] font-normal"
                            }`}
                          >
                            {sc.title || sc.id}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6">
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-6 items-start">
        {/* Sticky Scenarios Rail >= 900px */}
        <aside
          aria-label="Test Scenarios"
          className="hidden min-[900px]:block min-[900px]:col-span-3 sticky top-16 h-[calc(100dvh-64px)] overflow-y-auto rail-scroll py-6 pr-2 border-r border-[var(--border-hairline)]"
        >
          <div className="flex items-center justify-between px-2 mb-3">
            <h2 className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)] font-medium">
              Test Scenarios
            </h2>
            <span className="text-[12px] font-mono-num text-[var(--text-meta)]">
              {scenarios.length}
            </span>
          </div>
          {renderScenarioList()}
        </aside>

        {/* Main Workspace */}
        <div className="min-[900px]:col-span-9 py-6 space-y-6">
          {/* Mobile <900px "Try an example" trigger + View Mode bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="min-[900px]:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-ink)] hover:bg-[var(--bg-muted)] cursor-pointer"
            >
              <ListFilter className="w-4 h-4 text-[var(--accent-teal)]" aria-hidden="true" />
              <span>Try an example</span>
            </button>

            <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-muted)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  viewMode === "split"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] border border-[var(--border-hairline)]"
                    : "text-[var(--text-meta)] hover:text-[var(--text-ink)]"
                }`}
              >
                Side-by-Side Comparison
              </button>
              <button
                type="button"
                onClick={() => setViewMode("citizen")}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                  viewMode === "citizen"
                    ? "bg-[var(--bg-surface)] text-[var(--text-ink)] border border-[var(--border-hairline)]"
                    : "text-[var(--text-meta)] hover:text-[var(--text-ink)]"
                }`}
              >
                Citizen View Only
              </button>
            </div>
          </div>

          {/* Sticky Collapsed One-Line Query Bar OR Expanded Composer */}
          {!composerExpanded && result ? (
            <div className="sticky top-16 z-30 bg-[var(--bg-paper)] py-1">
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => setComposerExpanded(true)}
                  className="flex-1 min-w-0 text-left flex flex-wrap sm:flex-nowrap items-center gap-2.5 cursor-pointer"
                >
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-[var(--bg-muted)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-meta)]">
                    Detected: {detectedLabel}
                  </span>
                  <span
                    lang={detectedLabel === "Telugu Script" ? "te" : undefined}
                    className="truncate text-[14px] font-medium text-[var(--text-ink)] min-w-0"
                  >
                    {prompt}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setComposerExpanded(true)}
                  className="self-end sm:self-auto shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[13px] font-medium text-[var(--accent-teal)] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit / Ask</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleAsk}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3"
            >
              <label
                htmlFor="citizen-query-input"
                className="block text-[13px] font-medium text-[var(--text-ink)]"
              >
                Ask in Telugu script or Romanized Tenglish
              </label>
              <textarea
                id="citizen-query-input"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={3}
                placeholder="Type a Telugu or Tenglish question..."
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3.5 py-2.5 text-[15px] leading-relaxed text-[var(--text-ink)] placeholder:text-[var(--text-meta)] resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[var(--bg-muted)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-body)]">
                  Detected: {detectedLabel}
                </span>
                <div className="flex items-center gap-2">
                  {result && (
                    <button
                      type="button"
                      onClick={() => setComposerExpanded(false)}
                      className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-[13px] text-[var(--text-meta)] hover:text-[var(--text-ink)] cursor-pointer"
                    >
                      Collapse
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loading || !prompt.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent-teal)] hover:bg-[var(--accent-teal-deep)] disabled:opacity-60 text-white text-[13px] font-medium cursor-pointer transition-colors"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{loading ? "Comparing..." : "Ask Sahayak"}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {errorMsg && <ErrorBanner message={errorMsg} onRetry={() => handleAsk()} />}

          {/* Results Area */}
          <div ref={resultsRef} className="scroll-mt-32">
            {viewMode === "citizen" ? (
              <CitizenView responseText={result?.adapted_response} loading={loading} />
            ) : (
              <div className="space-y-4">
                {/* Below 900px: Tab Switcher instead of stacking */}
                <div className="min-[900px]:hidden flex border-b border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => setMobileCompareTab("adapted")}
                    className={`flex-1 py-2.5 text-[13px] font-semibold border-b-2 cursor-pointer ${
                      mobileCompareTab === "adapted"
                        ? "border-[var(--accent-teal)] text-[var(--accent-teal)]"
                        : "border-transparent text-[var(--text-meta)]"
                    }`}
                  >
                    Sahayak-TE (Adapted)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileCompareTab("baseline")}
                    className={`flex-1 py-2.5 text-[13px] font-semibold border-b-2 cursor-pointer ${
                      mobileCompareTab === "baseline"
                        ? "border-[var(--stone-neutral)] text-[var(--text-ink)]"
                        : "border-transparent text-[var(--text-meta)]"
                    }`}
                  >
                    Unadapted Baseline
                  </button>
                </div>

                {/* Desktop 2-column grid with align-items: start */}
                <div className="grid grid-cols-1 min-[900px]:grid-cols-2 gap-6 items-start">
                  {/* Baseline Column — neutral stone grey */}
                  <article
                    className={`rounded-xl border border-[var(--border-hairline)] border-t-[3px] border-t-[#8E897F] bg-[var(--stone-neutral-bg)] p-5 ${
                      mobileCompareTab === "baseline" ? "block" : "hidden min-[900px]:block"
                    }`}
                  >
                    <header className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E0DCD2]">
                      <span className="font-semibold text-[14px] text-[var(--text-ink)] font-mono-num">
                        qwen3.8-27b
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px] font-medium text-[var(--stone-neutral)]">
                        Baseline
                      </span>
                    </header>

                    {loading ? (
                      <SkeletonCard lines={6} />
                    ) : (
                      <>
                        <ClampedResponse
                          text={result?.baseline_response}
                          isTelugu={false}
                          enableChips={false}
                          fadeFrom="from-[var(--stone-neutral-bg)]"
                        />
                        <RubricChips audit={result?.baseline_audit} />
                      </>
                    )}
                  </article>

                  {/* Adapted Column — white with deep teal top border */}
                  <article
                    className={`rounded-xl border border-[var(--border-hairline)] border-t-[3px] border-t-[var(--accent-teal)] bg-[var(--bg-surface)] p-5 ${
                      mobileCompareTab === "adapted" ? "block" : "hidden min-[900px]:block"
                    }`}
                  >
                    <header className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--border-hairline)]">
                      <span className="font-semibold text-[14px] text-[var(--accent-teal)] font-mono-num">
                        gemma-4-31b-it + Adaption
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-teal-soft)] border border-[#C7DFDC] text-[12px] font-medium text-[var(--accent-teal)]">
                        Adapted
                      </span>
                    </header>

                    {loading ? (
                      <SkeletonCard lines={6} />
                    ) : (
                      <>
                        <ClampedResponse
                          text={result?.adapted_response}
                          isTelugu={true}
                          enableChips={true}
                        />
                        <RubricChips audit={result?.adapted_audit} />
                      </>
                    )}
                  </article>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Sheet Scenarios Modal below 900px */}
      {mobileSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Try an example"
          className="fixed inset-0 z-50 min-[900px]:hidden flex flex-col justify-end bg-black/40"
        >
          <div className="bg-[var(--bg-paper)] rounded-t-2xl border-t border-[var(--border-hairline)] max-h-[82dvh] flex flex-col">
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
              <h2 className="font-heading text-[18px] text-[var(--text-ink)]">Try an example</h2>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close examples"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">{renderScenarioList(() => setMobileSheetOpen(false))}</div>
          </div>
        </div>
      )}
    </div>
  );
}
