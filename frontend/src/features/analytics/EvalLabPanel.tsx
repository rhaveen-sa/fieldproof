import { useEffect, useState } from "react";
import { BarChart3, Database, RefreshCw } from "lucide-react";
import { StatusBadge } from "@/design-system";
import { fetchEvalOverrides, fetchEvalSummary } from "@/lib/api";
import type { EvalSummaryResponse, OverrideDiffRecord } from "@/lib/types";
import { plainPhotoText } from "@/lib/utils";

/** Plain text for an override value: a signature shows as "Signature", long data is cut, photo names are hidden. */
function plainValue(v: string | null | undefined): string {
  if (!v) return "—";
  if (/signature_data_url|data:image\//.test(v)) return "Signature";
  const s = plainPhotoText(v);
  return s.length > 120 ? `${s.slice(0, 117)}...` : s;
}


const pct = (v: number) => `${Math.round(v * 100)}%`;

export function EvalLabPanel() {
  const [summary, setSummary] = useState<EvalSummaryResponse | null>(null);
  const [overrides, setOverrides] = useState<OverrideDiffRecord[]>([]);
  const [source, setSource] = useState<"live" | "mock_fallback">("live");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [sumRes, ovRes] = await Promise.all([fetchEvalSummary(), fetchEvalOverrides(30)]);
      setSummary(sumRes.data);
      setOverrides(ovRes.data);
      setSource(sumRes.source);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-fp-lg border border-border-subtle bg-surface-elevated p-4">
        <div className="flex items-center gap-2.5">
          <Database className="h-5 w-5 text-ink-muted" />
          <div>
            <h2 className="text-base font-semibold text-ink">ClickHouse / chDB Eval Lab</h2>
            <p className="text-xs text-ink-muted">
              Engine: <code>{summary?.engine ?? "loading..."}</code> • Override diffs:{" "}
              <strong>{summary?.total_override_diffs ?? 0}</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge
            status={source === "live" ? "live" : "offline"}
            label={source === "live" ? "ClickHouse Live" : "Offline Snapshot"}
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-fp border border-border-subtle bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <section className="rounded-fp-lg border border-border-subtle bg-surface-elevated p-4 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-ink-muted" />
          <h3 className="text-sm font-semibold text-ink">Model Benchmark Comparison</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-subtle text-[11px] uppercase text-ink-muted">
                <th className="py-2 pr-3">Model</th>
                <th className="py-2 pr-3">Variant</th>
                <th className="py-2 pr-3">Runs</th>
                <th className="py-2 pr-3">Slot Acc</th>
                <th className="py-2 pr-3">Hazard Recall</th>
                <th className="py-2 pr-3">Conflict Recall</th>
                <th className="py-2 pr-3">JSON Valid</th>
                <th className="py-2">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {(summary?.by_model ?? []).map((row) => (
                <tr key={`${row.model_name}-${row.model_variant}`} className="text-ink">
                  <td className="py-2 pr-3 font-sans font-medium">{row.model_name}</td>
                  <td className="py-2 pr-3">
                    <StatusBadge
                      status={
                        row.model_variant === "distilled" || row.model_variant === "gemini_live"
                          ? "ok"
                          : "offline"
                      }
                      label={row.model_variant}
                    />
                  </td>
                  <td className="py-2 pr-3">{row.runs}</td>
                  <td className="py-2 pr-3 font-semibold">{pct(row.avg_slot_accuracy)}</td>
                  <td className="py-2 pr-3">{pct(row.avg_hazard_recall)}</td>
                  <td className="py-2 pr-3">{pct(row.avg_conflict_recall)}</td>
                  <td className="py-2 pr-3">{pct(row.avg_json_valid_rate)}</td>
                  <td className="py-2">{Math.round(row.avg_latency_ms)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-fp-lg border border-border-subtle bg-surface-elevated p-4 space-y-3">
        <h3 className="text-sm font-semibold text-ink">
          Planner & Homeowner Override Diffs ({overrides.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border-subtle text-[11px] uppercase text-ink-muted">
                <th className="py-2 pr-3">Visit</th>
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Before</th>
                <th className="py-2 pr-3">After</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Editor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {overrides.map((ov, idx) => (
                <tr key={`${ov.visit_id}-${ov.item_id}-${idx}`} className="text-ink">
                  <td className="py-2 pr-3 font-mono">{ov.visit_id}</td>
                  <td className="py-2 pr-3 font-mono">{ov.item_id}</td>
                  <td className="py-2 pr-3 text-ink-muted">{plainValue(ov.previous_value)}</td>
                  <td className="py-2 pr-3 font-medium">{plainValue(ov.new_value)}</td>
                  <td className="py-2 pr-3 font-mono">
                    {ov.previous_status} → {ov.new_status}
                  </td>
                  <td className="py-2">{ov.editor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
