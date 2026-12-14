import React, { useRef, useState } from "react";
import { Info } from "lucide-react";

const TABS = [
  { id: "assistant", label: "Assistant" },
  { id: "evaluation", label: "Research & Eval" },
  { id: "corpus", label: "Dataset & Blueprint" },
];

export function TopNav({ activeTab, onTabChange, adaptedCount, winRate }) {
  const tabRefs = useRef([]);
  const [tooltipHover, setTooltipHover] = useState(false);
  const [tooltipPinned, setTooltipPinned] = useState(false);
  const tooltipOpen = tooltipHover || tooltipPinned;

  function handleTabKeyDown(e, idx) {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;

    e.preventDefault();
    onTabChange(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  return (
    <header
      className="sticky top-0 z-40 h-16 border-b border-[var(--border-hairline)] bg-[var(--bg-paper)]"
      style={{ backgroundColor: "#faf8f3" }}
    >
      <div className="max-w-[1240px] mx-auto px-3 sm:px-6 h-full flex items-center justify-between gap-3 sm:gap-4">
        {/* Brand mark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="1" y="1" width="26" height="26" rx="6" fill="#0E5A56" />
            <path
              d="M8.5 14.5C8.5 11.4624 10.9624 9 14 9C17.0376 9 19.5 11.4624 19.5 14.5C19.5 17.5376 17.0376 20 14 20"
              stroke="#FAF8F3"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="14" cy="14.5" r="2.1" fill="#D97706" />
          </svg>
          <div className="flex items-baseline gap-2">
            <span className="font-heading text-[17px] sm:text-[18px] leading-none text-[var(--text-ink)] tracking-tight">
              Sahayak-TE
            </span>
            <span
              lang="te"
              className="hidden min-[900px]:inline font-semibold text-[17px] leading-none text-[var(--text-meta)]"
              style={{ fontFamily: "'Noto Sans Telugu', sans-serif" }}
            >
              సహాయక్-TE
            </span>
          </div>
        </div>

        {/* Keyboard-accessible horizontal scrollable tabs; active 2px underline sits on the 1px border */}
        <nav
          role="tablist"
          aria-label="Workspace sections"
          className="flex items-stretch gap-4 sm:gap-6 h-full overflow-x-auto"
        >
          {TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-btn-${tab.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                aria-controls={`tab-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => onTabChange(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`relative h-full shrink-0 flex items-center text-[13px] sm:text-[14px] px-0.5 whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? "text-[var(--accent-teal)] font-semibold"
                    : "text-[var(--text-meta)] hover:text-[var(--text-ink)] font-medium"
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--accent-teal)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Plain-language header chip with AutoScientist tooltip */}
        <div className="relative hidden min-[900px]:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px] text-[var(--text-body)] shrink-0">
          <span className="w-2 h-2 rounded-full bg-[var(--accent-teal)]" aria-hidden="true" />
          <span className="font-mono-num font-medium">
            {adaptedCount ? adaptedCount.toLocaleString() : "1,374"}
          </span>
          <span>training pairs</span>
          <span className="text-[var(--border-hairline)]" aria-hidden="true">·</span>
          <span className="font-mono-num font-medium text-[var(--accent-teal)]">
            {winRate ? `${(winRate * 100).toFixed(1)}%` : "57.4%"}
          </span>
          <span>AutoScientist win rate</span>
          <button
            type="button"
            aria-label="What is AutoScientist?"
            aria-describedby="autoscientist-tooltip"
            aria-expanded={tooltipOpen}
            onMouseEnter={() => setTooltipHover(true)}
            onMouseLeave={() => setTooltipHover(false)}
            onFocus={() => setTooltipHover(true)}
            onBlur={() => {
              setTooltipHover(false);
              setTooltipPinned(false);
            }}
            onClick={() => setTooltipPinned((v) => !v)}
            className="inline-flex items-center justify-center w-4 h-4 rounded-full text-[var(--text-meta)] hover:text-[var(--accent-teal)] cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          {tooltipOpen && (
            <div
              id="autoscientist-tooltip"
              role="tooltip"
              className="absolute right-0 top-[calc(100%+8px)] w-72 p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[12px] leading-relaxed text-[var(--text-body)] z-50"
            >
              <strong className="text-[var(--text-ink)] font-semibold">AutoScientist</strong> is Adaption’s
              automated LoRA fine-tuning and hyperparameter loop. Here it ran a separate 2-iteration
              experiment on <span className="font-mono-num">Qwen/Qwen3.5-4B</span> using 800 invented pairs.
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
