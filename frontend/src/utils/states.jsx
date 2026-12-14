import React from "react";
import { AlertCircle, RefreshCw, Inbox } from "lucide-react";

export function SkeletonCard({ lines = 5 }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading content">
      <div className="h-4 w-2/5 rounded bg-[var(--bg-tint)]" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className="h-3.5 rounded bg-[var(--bg-muted)]"
          style={{ width: `${Math.max(55, 95 - idx * 10)}%` }}
        />
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[var(--status-fail-bg)] border border-[#EBC7C7] text-[13px] text-[var(--status-fail)]"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[#DFB3B3] text-[var(--status-fail)] text-[12px] font-medium hover:bg-[#FAF0F0] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center gap-2 text-[var(--text-meta)]">
      <Inbox className="w-6 h-6 text-[var(--text-meta)]" aria-hidden="true" />
      <p className="text-[14px] font-medium text-[var(--text-ink)]">{title}</p>
      {description && <p className="text-[13px] max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
