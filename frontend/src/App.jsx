import React, { useCallback, useEffect, useState } from "react";
import { TopNav } from "./components/TopNav";
import { AssistantView } from "./components/AssistantView";
import { EvalLabView } from "./components/EvalLabView";
import { CorpusView } from "./components/CorpusView";
import { ErrorBanner, SkeletonCard } from "./utils/states";

const TAB_ORDER = ["assistant", "evaluation", "corpus"];

export default function App() {
  const [activeTab, setActiveTab] = useState("assistant");
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleGlobalKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "1") setActiveTab("assistant");
      else if (e.key === "2") setActiveTab("evaluation");
      else if (e.key === "3") setActiveTab("corpus");
      else if (e.key === "[") {
        setActiveTab((cur) => TAB_ORDER[(TAB_ORDER.indexOf(cur) - 1 + TAB_ORDER.length) % TAB_ORDER.length]);
      } else if (e.key === "]") {
        setActiveTab((cur) => TAB_ORDER[(TAB_ORDER.indexOf(cur) + 1) % TAB_ORDER.length]);
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/overview");
      if (!res.ok) throw new Error(`Server returned ${res.status} loading overview.`);
      const data = await res.json();
      setOverview(data);
    } catch (err) {
      setError(err.message || "Failed to load workbench overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const adaptedDs = (overview?.datasets || []).find((d) => d.dataset === "adapted_train.jsonl");
  const winRate = overview?.autoscientist?.best_win_rate;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-paper)] text-[var(--text-ink)]">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        adaptedCount={adaptedDs?.row_count}
        winRate={winRate}
      />

      <main className="flex-1">
        {loading ? (
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 min-[900px]:grid-cols-12 gap-6">
            <div className="min-[900px]:col-span-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <SkeletonCard lines={6} />
            </div>
            <div className="min-[900px]:col-span-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
              <SkeletonCard lines={8} />
            </div>
          </div>
        ) : error ? (
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8">
            <ErrorBanner message={error} onRetry={loadOverview} />
          </div>
        ) : (
          <>
            {activeTab === "assistant" && (
              <div id="tab-panel-assistant" role="tabpanel" aria-labelledby="tab-btn-assistant">
                <AssistantView overview={overview} />
              </div>
            )}
            {activeTab === "evaluation" && (
              <div id="tab-panel-evaluation" role="tabpanel" aria-labelledby="tab-btn-evaluation">
                <EvalLabView overview={overview} />
              </div>
            )}
            {activeTab === "corpus" && (
              <div id="tab-panel-corpus" role="tabpanel" aria-labelledby="tab-btn-corpus">
                <CorpusView overview={overview} />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
