import React, { useCallback, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, Search, X } from "lucide-react";
import { RichProse } from "../utils/markdown";
import { copyText } from "../utils/clipboard";
import { EmptyState, ErrorBanner, SkeletonCard } from "../utils/states";

const PAGE_SIZE = 25;
const LICENSE_COLORS = ["#0E5A56", "#6B675E", "#C27803", "#3B6978"];

function parseBlueprint(raw) {
  const lines = String(raw || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const intro = [];
  const rules = [];
  for (const line of lines) {
    const m = line.match(/^(\d+)\.\s+(.*)$/);
    if (m) rules.push({ num: m[1], text: m[2] });
    else intro.push(line);
  }
  return { intro, rules };
}

function hasTelugu(str) {
  return /[\u0C00-\u0C7F]/.test(str || "");
}

export function CorpusView({ overview }) {
  const [split, setSplit] = useState("adapted_train.jsonl");
  const [category, setCategory] = useState("ALL");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [corpusData, setCorpusData] = useState({
    rows: [],
    categories: [],
    licenses: {},
    total_rows: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const [blueprintCopied, setBlueprintCopied] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [drawerCopied, setDrawerCopied] = useState(false);

  const loadCorpus = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(
        `/api/corpus?split=${encodeURIComponent(split)}&category=${encodeURIComponent(
          category
        )}&q=${encodeURIComponent(query)}&limit=100`
      );
      if (!res.ok) throw new Error(`Failed to load ${split} (${res.status}).`);
      const data = await res.json();
      setCorpusData(data);
      setPage(1);
    } catch (err) {
      setErrorMsg(err.message || "Error loading corpus rows.");
    } finally {
      setLoading(false);
    }
  }, [split, category, query]);

  useEffect(() => {
    loadCorpus();
  }, [loadCorpus]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") setSelectedRow(null);
    }
    if (selectedRow) {
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
  }, [selectedRow]);

  const { intro, rules } = parseBlueprint(overview.blueprint);
  const licenseEntries = Object.entries(corpusData.licenses || {});
  const totalLic = licenseEntries.reduce((acc, [, cnt]) => acc + cnt, 0) || 1;

  const allMatched = corpusData.rows || [];
  const totalPages = Math.max(1, Math.ceil(allMatched.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = allMatched.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function copyBlueprint() {
    const ok = await copyText(overview.blueprint || "");
    setBlueprintCopied(ok);
    if (ok) setTimeout(() => setBlueprintCopied(false), 1800);
  }

  async function copySelectedRow() {
    if (!selectedRow) return;
    const ok = await copyText(
      `Prompt:\n${selectedRow.prompt}\n\nResponse:\n${selectedRow.completion}`
    );
    setDrawerCopied(ok);
    if (ok) setTimeout(() => setDrawerCopied(false), 1800);
  }

  function clearFilters() {
    setCategory("ALL");
    setQuery("");
  }

  const hasActiveFilters = category !== "ALL" || query.trim() !== "";

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Top 2-Col Blueprint & Provenance with align-items: start */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-6 items-start">
        {/* 4a: Blueprint Card */}
        <section className="min-[900px]:col-span-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--border-hairline)]">
            <div>
              <span className="inline-block font-mono-num text-[12px] font-semibold uppercase tracking-wider text-[var(--text-meta)]">
                SYSTEM PROMPT
              </span>
              <h1 className="font-heading text-[22px] text-[var(--text-ink)] mt-0.5">
                Adaption Blueprint Specification
              </h1>
              <span className="text-[13px] text-[var(--text-meta)]">
                Brand &amp; safety governance
              </span>
            </div>
            <button
              type="button"
              onClick={copyBlueprint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[13px] font-medium text-[var(--text-ink)] cursor-pointer transition-colors"
            >
              {blueprintCopied ? (
                <Check className="w-3.5 h-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{blueprintCopied ? "Copied" : "Copy"}</span>
            </button>
          </div>

          <div className="max-w-[72ch] space-y-3 text-[14.5px] leading-[1.7] text-[var(--text-body)]">
            {intro.map((line, i) => (
              <p key={i} className="font-medium text-[var(--text-ink)]">
                {line}
              </p>
            ))}

            {/* Hanging numerals for rules */}
            <ol className="list-none p-0 m-0 space-y-2.5">
              {rules.map((rule) => (
                <li key={rule.num} className="grid grid-cols-[24px_1fr] gap-2 items-baseline">
                  <span className="font-mono-num text-[13px] font-semibold text-[var(--accent-teal)] text-right">
                    {rule.num}.
                  </span>
                  <span>{rule.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4b: Open License Provenance Card (align-items: start, stacked proportional bar) */}
        <section className="min-[900px]:col-span-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div>
            <h2 className="font-heading text-[20px] text-[var(--text-ink)]">
              Open License Provenance
            </h2>
            <p className="text-[13px] text-[var(--text-meta)] mt-0.5">
              {corpusData.total_rows.toLocaleString()} total rows in{" "}
              <span className="font-mono-num text-[var(--text-ink)]">{split}</span>
            </p>
          </div>

          {/* Single stacked proportional bar */}
          <div className="space-y-3">
            <div
              className="h-3.5 w-full rounded-md overflow-hidden flex bg-[var(--bg-muted)]"
              role="img"
              aria-label="License distribution bar"
            >
              {licenseEntries.map(([lic, cnt], idx) => (
                <div
                  key={lic}
                  style={{
                    width: `${(cnt / totalLic) * 100}%`,
                    backgroundColor: LICENSE_COLORS[idx % LICENSE_COLORS.length],
                  }}
                  title={`${lic}: ${cnt}`}
                />
              ))}
            </div>

            <ul className="list-none p-0 m-0 space-y-2">
              {licenseEntries.map(([lic, cnt], idx) => {
                const pct = ((cnt / totalLic) * 100).toFixed(1);
                return (
                  <li key={lic} className="flex items-center justify-between text-[13px]">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: LICENSE_COLORS[idx % LICENSE_COLORS.length] }}
                        aria-hidden="true"
                      />
                      <span className="font-mono-num font-medium text-[var(--text-ink)]">{lic}</span>
                    </span>
                    <span className="font-mono-num text-[var(--text-meta)]">
                      {cnt.toLocaleString()} ({pct}%)
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Zero-overlap callout */}
          <div className="p-3.5 rounded-lg border-l-[3px] border-l-[var(--accent-teal)] bg-[var(--bg-paper)] text-[13px] leading-relaxed text-[var(--text-body)]">
            <strong className="text-[var(--text-ink)] font-semibold">Zero eval overlap: </strong>
            All training rows pass character 3-gram Jaccard filtering (&lt; 0.70) against{" "}
            <span className="font-mono-num">golden_eval.jsonl</span>.
          </div>
        </section>
      </div>

      {/* 4c: Full-Width Dataset Explorer (no nested table scrolling) */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        {/* Sticky Filters & Search Toolbar */}
        <div className="sticky top-16 z-20 rounded-t-xl border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-[20px] text-[var(--text-ink)]">Dataset Explorer</h2>
            <p className="text-[12px] font-mono-num text-[var(--text-meta)] mt-0.5">
              {corpusData.total_rows.toLocaleString()} rows /{" "}
              {allMatched.length === 100 ? "100+ matching (showing first 100)" : `${allMatched.length} matching`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Dataset split"
              value={split}
              onChange={(e) => {
                setSplit(e.target.value);
                setCategory("ALL");
              }}
              className="text-[13px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] py-2 px-3 text-[var(--text-ink)]"
            >
              <option value="adapted_train.jsonl">adapted_train.jsonl (1,374)</option>
              <option value="seed_curated.jsonl">seed_curated.jsonl (604)</option>
              <option value="seed_raw.jsonl">seed_raw.jsonl (604)</option>
              <option value="golden_eval.jsonl">golden_eval.jsonl (24)</option>
            </select>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="text-[13px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] py-2 px-3 text-[var(--text-ink)]"
            >
              <option value="ALL">All categories</option>
              {(corpusData.categories || []).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--text-meta)] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Telugu or Tenglish..."
                aria-label="Search Telugu or Tenglish"
                className="text-[13px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] py-2 pl-8 pr-3 w-56 text-[var(--text-ink)] placeholder:text-[var(--text-meta)]"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[13px] text-[var(--text-ink)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Body: Loading / Error / Empty / Full-width Table (>= 900px) & Cards (< 900px) */}
        {loading ? (
          <div className="p-6">
            <SkeletonCard lines={6} />
          </div>
        ) : errorMsg ? (
          <div className="p-6">
            <ErrorBanner message={errorMsg} onRetry={loadCorpus} />
          </div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            title="No matching rows found"
            description="No prompts or responses matched your current category or Telugu/Tenglish search."
            action={
              hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] text-[13px] font-medium cursor-pointer"
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Desktop Full-Width Table >= 900px */}
            <table className="hidden min-[900px]:table w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-[136px] z-10 bg-[var(--bg-muted)] border-b border-[var(--border-hairline)] text-[12px] font-mono-num text-[var(--text-meta)] uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">License</th>
                  <th className="px-4 py-3 font-medium">Prompt</th>
                  <th className="px-4 py-3 font-medium">Response</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] align-top">
                {pageRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedRow(row)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedRow(row);
                      }
                    }}
                    className="hover:bg-[var(--bg-paper)] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5 font-mono-num text-[12px] text-[var(--text-meta)] whitespace-nowrap">
                      {row.id}
                    </td>
                    <td className="px-4 py-3.5 text-[12px] text-[var(--text-body)] whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="px-4 py-3.5 font-mono-num text-[12px] text-[var(--accent-teal)] whitespace-nowrap">
                      {row.license}
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <div
                        lang={hasTelugu(row.prompt) ? "te" : undefined}
                        className="line-clamp-2 text-[var(--text-ink)]"
                      >
                        {row.prompt}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 max-w-md">
                      <div
                        lang={hasTelugu(row.completion) ? "te" : undefined}
                        className="line-clamp-2 text-[var(--text-body)]"
                      >
                        {row.completion.replace(/\*\*/g, "").replace(/^#+\s*/gm, "")}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Mobile Card List < 900px */}
            <div className="min-[900px]:hidden divide-y divide-[var(--border-hairline)]">
              {pageRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => setSelectedRow(row)}
                  className="w-full text-left p-4 hover:bg-[var(--bg-paper)] space-y-2 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px] font-mono-num">
                    <span className="text-[var(--text-meta)]">{row.id}</span>
                    <span className="text-[var(--accent-teal)]">{row.license}</span>
                  </div>
                  <div
                    lang={hasTelugu(row.prompt) ? "te" : undefined}
                    className="line-clamp-2 text-[14px] font-medium text-[var(--text-ink)]"
                  >
                    {row.prompt}
                  </div>
                  <div
                    lang={hasTelugu(row.completion) ? "te" : undefined}
                    className="line-clamp-2 text-[13px] text-[var(--text-meta)]"
                  >
                    {row.completion.replace(/\*\*/g, "").replace(/^#+\s*/gm, "")}
                  </div>
                </button>
              ))}
            </div>

            {/* Pagination Footer (25 rows/page) */}
            <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-paper)] rounded-b-xl flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span className="font-mono-num text-[12px] text-[var(--text-meta)]">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, allMatched.length)} of {allMatched.length}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] disabled:opacity-45 text-[12px] font-medium cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                {Array.from({ length: totalPages }).map((_, idx) => {
                  const pNum = idx + 1;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => setPage(pNum)}
                      className={`w-8 h-8 rounded-lg font-mono-num text-[12px] font-medium cursor-pointer ${
                        pNum === safePage
                          ? "bg-[var(--accent-teal)] text-white"
                          : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-ink)]"
                      }`}
                    >
                      {pNum}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] disabled:opacity-45 text-[12px] font-medium cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Right-Side Detail Drawer */}
      {selectedRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Corpus row details"
          className="fixed inset-0 z-50 flex justify-end bg-black/35"
          onClick={() => setSelectedRow(null)}
        >
          <div
            className="w-full max-w-xl bg-[var(--bg-surface)] border-l border-[var(--border-hairline)] h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
              <div>
                <div className="font-mono-num text-[12px] text-[var(--text-meta)]">
                  {selectedRow.id} · {selectedRow.category} · {selectedRow.license}
                </div>
                <h3 className="font-heading text-[20px] text-[var(--text-ink)] mt-0.5">
                  Corpus Record
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={copySelectedRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-paper)] hover:bg-[var(--bg-muted)] text-[13px] font-medium cursor-pointer"
                >
                  {drawerCopied ? (
                    <Check className="w-3.5 h-3.5 text-[var(--accent-teal)]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{drawerCopied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRow(null)}
                  aria-label="Close drawer"
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-muted)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              <div>
                <div className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)] mb-2">
                  Prompt
                </div>
                <div
                  lang={hasTelugu(selectedRow.prompt) ? "te" : undefined}
                  className="telugu-prose text-[var(--text-ink)] p-4 rounded-xl bg-[var(--bg-paper)] border border-[var(--border-hairline)] whitespace-pre-wrap"
                >
                  {selectedRow.prompt}
                </div>
              </div>

              <div>
                <div className="text-[12px] font-mono-num uppercase tracking-wider text-[var(--text-meta)] mb-2">
                  Response
                </div>
                <div className="p-4 rounded-xl bg-[var(--bg-paper)] border border-[var(--border-hairline)] text-[var(--text-ink)]">
                  <RichProse
                    text={selectedRow.completion}
                    isTelugu={hasTelugu(selectedRow.completion)}
                    enableChips={true}
                  />
                </div>
              </div>

              <div className="text-[12px] text-[var(--text-meta)] pt-2 border-t border-[var(--border-hairline)]">
                Source: <span className="font-mono-num text-[var(--text-body)]">{selectedRow.source}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
