import { useState } from "react";
import { AlertTriangle, Camera, Moon, ShieldAlert, Sun } from "lucide-react";
import {
  CaptureButton,
  EvidenceCard,
  StatusBadge,
  SurfaceShell,
  type StatusBadgeStatus,
} from "@/design-system";

const ALL_STATUSES: Array<{ status: StatusBadgeStatus; note: string }> = [
  { status: "filled", note: "Checklist field verified from photo or transcript" },
  { status: "missing", note: "Required photo or field still open" },
  { status: "conflict", note: "Homeowner statement disagrees with site photo" },
  { status: "needs_human", note: "Signature or planner approval required" },
  { status: "hazard", note: "VDE-AR-N 4100 / TRGS 519 / TA Laerm cost risk" },
  { status: "ok", note: "Photo quality & slot check passed" },
  { status: "offline", note: "Local basement SLM mode (zero cell signal)" },
  { status: "live", note: "Online Gemini 4-stage sync connected" },
];

const MOCK_METER_THUMB =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">
      <rect width="160" height="120" fill="#1e293b"/>
      <rect x="20" y="14" width="120" height="92" rx="6" fill="#78350f" stroke="#f59e0b" stroke-width="2"/>
      <circle cx="54" cy="46" r="10" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <circle cx="80" cy="46" r="10" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <circle cx="106" cy="46" r="10" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <rect x="44" y="72" width="72" height="20" rx="3" fill="#0f172a"/>
      <text x="80" y="86" fill="#fbbf24" font-size="9" text-anchor="middle" font-family="monospace">DIAZED 1978</text>
    </svg>`
  );

const MOCK_TANK_THUMB =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120" viewBox="0 0 160 120">
      <rect width="160" height="120" fill="#f1f5f9"/>
      <rect x="24" y="16" width="48" height="88" rx="6" fill="#cbd5e1" stroke="#475569" stroke-width="2"/>
      <rect x="88" y="24" width="44" height="80" rx="18" fill="#0f766e" stroke="#134e4a" stroke-width="2"/>
      <text x="110" y="68" fill="#ffffff" font-size="10" text-anchor="middle" font-family="monospace">160L</text>
    </svg>`
  );

export function DesignPreview() {
  const [surface, setSurface] = useState<"light" | "dark">("light");
  const [simulatedBusy, setSimulatedBusy] = useState(false);
  const [resolutionChoice, setResolutionChoice] = useState<"unresolved" | "photo" | "owner">(
    "unresolved"
  );

  const triggerBusy = () => {
    setSimulatedBusy(true);
    window.setTimeout(() => setSimulatedBusy(false), 900);
  };

  return (
    <SurfaceShell
      mode="design-preview"
      surfaceOverride={surface}
      title="Design System Sandbox (/design-preview)"
      subtitle="Zero-backend playground for @simonlampertcreativellc. Edit src/design-system/* and watch every state update live."
      status="offline"
      statusLabel="Sandbox Mock Data"
      headerActions={
        <button
          type="button"
          onClick={() => setSurface((s) => (s === "light" ? "dark" : "light"))}
          className="inline-flex items-center gap-1.5 rounded-fp border border-border bg-surface-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          {surface === "light" ? (
            <>
              <Moon className="h-3.5 w-3.5" />
              <span>Preview Basement Dark</span>
            </>
          ) : (
            <>
              <Sun className="h-3.5 w-3.5" />
              <span>Preview Daylight Light</span>
            </>
          )}
        </button>
      }
    >
      <div className="space-y-8">
        {/* 1. StatusBadge gallery */}
        <section className="rounded-fp-lg border border-border bg-surface-elevated p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">1. StatusBadge</h2>
              <p className="text-xs text-ink-muted">
                All 8 semantic states used across Worker, Planner, Customer Pass, and Eval Lab.
              </p>
            </div>
            <code className="rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-ink-muted">
              src/design-system/StatusBadge.tsx
            </code>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ALL_STATUSES.map(({ status, note }) => (
              <div
                key={status}
                className="flex flex-col justify-between gap-2 rounded-fp border border-border bg-surface p-3"
              >
                <div>
                  <StatusBadge status={status} />
                </div>
                <p className="text-xs text-ink-muted">{note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 2. EvidenceCard gallery */}
        <section className="rounded-fp-lg border border-border bg-surface-elevated p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">2. EvidenceCard</h2>
              <p className="text-xs text-ink-muted">
                Photo observations, verbatim transcript citations, and VDE / TRGS / TA Laerm compliance rules.
              </p>
            </div>
            <code className="rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-ink-muted">
              src/design-system/EvidenceCard.tsx
            </code>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <EvidenceCard
              sourceType="photo"
              title="01_meter_cabinet_old_diazed.jpg"
              detail="Detected legacy Diazed screw fuses on wooden backing board with no SLS main switch or APZ field."
              confidence={0.94}
              thumbnailUrl={MOCK_METER_THUMB}
            />
            <EvidenceCard
              sourceType="transcript"
              title="Segment #4 — Homeowner (Markus Weber)"
              detail='Verbatim: "Wir haben eigentlich nur einen kleinen Durchlauferhitzer unter der Spuele." (certainty: homeowner_guess)'
              confidence={0.72}
            />
            <EvidenceCard
              sourceType="rule"
              title="VDE-AR-N 4100 — Meter Cabinet Upgrade"
              detail="Continuous-load PV + heat pump requires SLS breaker, SPD surge protection, APZ field, and equipotential bonding (est. EUR 2,500)."
              citationUrl="https://www.vde.com/de/fnn/arbeitsgebiete/tar/tar-niederspannung-vde-ar-n-4100"
            />
          </div>
        </section>

        {/* 3. CaptureButton states */}
        <section className="rounded-fp-lg border border-border bg-surface-elevated p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-ink">3. CaptureButton</h2>
              <p className="text-xs text-ink-muted">
                One-thumb mobile capture controls and planner action triggers.
              </p>
            </div>
            <code className="rounded bg-surface-muted px-2 py-1 font-mono text-[11px] text-ink-muted">
              src/design-system/CaptureButton.tsx
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <CaptureButton label="Capture Meter Cabinet" variant="primary" onClick={triggerBusy} />
            <CaptureButton label="Ask Owner via Link" variant="secondary" onClick={triggerBusy} />
            <CaptureButton label="Retake Blurry Photo" variant="danger" onClick={triggerBusy} />
            <CaptureButton label="Auditing Locally..." variant="primary" busy />
            <CaptureButton label="Simulate Busy State" variant="secondary" busy={simulatedBusy} onClick={triggerBusy} />
            <CaptureButton label="Locked Signature" variant="secondary" disabled />
          </div>
        </section>

        {/* 4. Composite domain states for design polish */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Homeowner Said vs Photo Shows */}
          <section className="rounded-fp-lg border border-border bg-surface-elevated p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-status-conflict" />
                <h2 className="text-base font-semibold text-ink">
                  Homeowner Said vs Photo Shows
                </h2>
              </div>
              <StatusBadge
                status={resolutionChoice === "unresolved" ? "conflict" : "filled"}
                label={
                  resolutionChoice === "unresolved"
                    ? "Conflict: hot_water_supply"
                    : resolutionChoice === "photo"
                    ? "Resolved: Photo Fact Locked"
                    : "Sent to Customer Check Link"
                }
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <EvidenceCard
                sourceType="transcript"
                title="Homeowner Said (Seg #4)"
                detail='"Wir haben eigentlich nur einen kleinen Durchlauferhitzer unter der Spuele."'
                confidence={0.68}
              />
              <EvidenceCard
                sourceType="photo"
                title="Photo Shows (07_gas_boiler)"
                detail="Standing 160 L hot water storage cylinder next to basement gas boiler."
                confidence={0.96}
                thumbnailUrl={MOCK_TANK_THUMB}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <CaptureButton
                label="Use Photo (Hot water tank)"
                variant="primary"
                onClick={() => setResolutionChoice("photo")}
              />
              <CaptureButton
                label="Ask Owner"
                variant="secondary"
                onClick={() => setResolutionChoice("owner")}
              />
              {resolutionChoice !== "unresolved" && (
                <CaptureButton
                  label="Reset Demo Card"
                  variant="secondary"
                  onClick={() => setResolutionChoice("unresolved")}
                />
              )}
            </div>
          </section>

          {/* Blurry Photo Warning + Basement Exit Gate */}
          <section className="rounded-fp-lg border border-border bg-surface-elevated p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-status-hazard" />
                <h2 className="text-base font-semibold text-ink">
                  Basement Quality Gate & Hazard Preview
                </h2>
              </div>
              <StatusBadge status="hazard" label="EUR 2,500 Risk" />
            </div>

            <div className="rounded-fp border border-border bg-surface p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">03_meter_cabinet_blurry.jpg</span>
                <StatusBadge status="missing" label="RETAKE_PHOTO" />
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded border border-border bg-surface-elevated p-2">
                  <div className="text-ink-muted">Blur Var</div>
                  <div className="font-semibold text-status-conflict">18.4 (FAIL)</div>
                </div>
                <div className="rounded border border-border bg-surface-elevated p-2">
                  <div className="text-ink-muted">Glare %</div>
                  <div className="font-semibold text-status-ok">4.2% (OK)</div>
                </div>
                <div className="rounded border border-border bg-surface-elevated p-2">
                  <div className="text-ink-muted">Brightness</div>
                  <div className="font-semibold text-status-ok">112 (OK)</div>
                </div>
              </div>
              <p className="text-xs text-ink-muted">
                Spoken prompt: &ldquo;Photo failed quality check; hold steady, improve light and retake now.&rdquo;
              </p>
            </div>

            <div className="flex items-start gap-2.5 rounded-fp border border-border bg-surface p-3.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-status-hazard" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-ink">
                  Exit Gate: 3 / 5 required slots captured — 2 missing before leaving basement
                </div>
                <p className="text-ink-muted">
                  Missing dependent photos triggered by VDE-AR-N 4100: <code>photo_house_connection_box</code>,{" "}
                  <code>photo_equipotential_bonding</code>.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </SurfaceShell>
  );
}
