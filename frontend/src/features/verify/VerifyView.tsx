import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import SignatureCanvas from "react-signature-canvas";
import { Camera, CheckCircle2, Eraser, PenTool, ShieldCheck } from "lucide-react";
import { CaptureButton, StatusBadge, SurfaceShell } from "@/design-system";
import { fetchCustomerCheck, postCustomerPhotoCheck, submitCustomerCheck } from "@/lib/api";
import {
  analyzePhotoQualityInBrowser,
  createSyntheticDemoPhoto,
  type CanvasQualityResult,
} from "@/lib/canvasQuality";
import type {
  CustomerCheckItem,
  CustomerCheckLinkResponse,
  CustomerPhotoCheckResponse,
  VisitAuditResult,
} from "@/lib/types";

interface PhotoCheckState {
  quality: CanvasQualityResult;
  response: CustomerPhotoCheckResponse;
  filename: string;
}

export function VerifyView() {
  const { token = "demo" } = useParams();
  // Test photo buttons are for rehearsals only. Open the page with ?test=1 to show them.
  const showTestButtons = new URLSearchParams(window.location.search).has("test");
  const sigRef = useRef<SignatureCanvas | null>(null);
  const [link, setLink] = useState<CustomerCheckLinkResponse | null>(null);
  const [source, setSource] = useState<"live" | "mock_fallback">("live");
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  // Items the homeowner really answered. Only these go back as "confirmed by homeowner".
  // The pre-filled draft values stay on screen but are never sent as the homeowner's answer.
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const setAnswer = (itemId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [itemId]: value }));
    setTouched((prev) => new Set(prev).add(itemId));
  };
  const [photoChecks, setPhotoChecks] = useState<Record<string, PhotoCheckState>>({});
  const [checkingSlot, setCheckingSlot] = useState<string | null>(null);
  const [signerName, setSignerName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedVisit, setSubmittedVisit] = useState<VisitAuditResult | null>(null);
  const [submittedWithSignature, setSubmittedWithSignature] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchCustomerCheck(token).then((res) => {
      if (!active) return;
      setLink(res.data);
      setSource(res.source);
      setSignerName(res.data.customer_name);
      const initial: Record<string, unknown> = {};
      res.data.pending_items.forEach((item) => {
        if (item.current_value !== undefined && item.current_value !== null) {
          initial[item.item_id] = item.current_value;
        }
      });
      setAnswers(initial);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [token]);

  const handlePhotoSelect = async (slotId: string, file: File) => {
    setCheckingSlot(slotId);
    try {
      const quality = await analyzePhotoQualityInBrowser(file);
      const res = await postCustomerPhotoCheck(token, file, quality, slotId);
      setPhotoChecks((prev) => ({
        ...prev,
        [slotId]: { quality, response: res.data, filename: file.name },
      }));
      if (res.data.accepted) {
        setAnswer(slotId, file.name);
      }
    } finally {
      setCheckingSlot(null);
    }
  };

  const handleDemoPhoto = async (slotId: string, sharp: boolean) => {
    const { file } = await createSyntheticDemoPhoto(sharp ? "diazed_sharp" : "cabinet_blurry");
    await handlePhotoSelect(slotId, file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasDrawn = sigRef.current ? !sigRef.current.isEmpty() : false;
    const cleanName = signerName.trim();
    const capturedHumanSig = hasDrawn || Boolean(cleanName);

    setSubmitting(true);
    try {
      const signatureDataUrl = hasDrawn
        ? sigRef.current?.toDataURL("image/png") ?? null
        : null;
      const homeownerAnswers = Object.fromEntries(
        Object.entries(answers).filter(([itemId]) => touched.has(itemId))
      );
      const res = await submitCustomerCheck(token, {
        answers: homeownerAnswers,
        signature_name: capturedHumanSig ? cleanName || link?.customer_name || "Homeowner" : null,
        signature_data_url: signatureDataUrl,
      });
      setSubmittedWithSignature(capturedHumanSig);
      setSubmittedVisit(res.data);
    } finally {
      setSubmitting(false);
    }
  };

  const skippedCount = link
    ? link.pending_items.filter((item) => {
        const val = answers[item.item_id];
        return (
          val === undefined ||
          val === null ||
          val === "" ||
          (Array.isArray(val) && val.length === 0)
        );
      }).length
    : 0;

  const renderItem = (item: CustomerCheckItem) => {
    const val = answers[item.item_id];

    if (item.type === "Image") {
      const check = photoChecks[item.item_id];
      const busy = checkingSlot === item.item_id;
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-fp border border-border bg-accent px-3 py-2 text-xs font-medium text-accent-foreground hover:opacity-90">
              <Camera className="h-3.5 w-3.5" />
              <span>{busy ? "Checking Photo..." : "Take / Upload Photo"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handlePhotoSelect(item.item_id, file);
                  e.target.value = "";
                }}
                className="hidden"
              />
            </label>
            {showTestButtons && (<>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDemoPhoto(item.item_id, true)}
              className="min-h-[44px] rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink hover:bg-surface-muted"
            >
              Test Sharp Photo
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDemoPhoto(item.item_id, false)}
              className="min-h-[44px] rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink hover:bg-surface-muted"
            >
              Test Blurry Photo
            </button>
            </>)}
          </div>

          {check && (
            <div className="rounded-fp border border-border bg-surface p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={check.quality.preview_data_url}
                    alt={check.filename}
                    className="h-12 w-14 rounded border border-border object-cover"
                  />
                  <div className="min-w-0 text-xs">
                    <div className="truncate font-semibold text-ink">{check.filename}</div>
                    <div
                      className="text-[11px] text-ink-muted"
                      title={`Blur ${check.quality.blur_score} · Glare ${(check.quality.glare_ratio * 100).toFixed(1)}% · Brightness ${check.quality.brightness_mean}`}
                    >
                      {check.response.accepted ? "Photo is sharp and clear" : "Photo is unclear. Please take it again."}
                    </div>
                  </div>
                </div>
                <StatusBadge
                  status={check.response.accepted ? "ok" : "conflict"}
                  label={check.response.accepted ? "Accepted" : check.response.audit.photo_action}
                />
              </div>
              <p className="text-xs text-ink-muted">{check.response.audit.spoken_prompt}</p>
            </div>
          )}
        </div>
      );
    }

    if (item.type === "Radio" && item.options.length > 0) {
      return (
        <div className="flex flex-wrap gap-2">
          {item.options.map((opt) => {
            const active = val === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswer(item.item_id, opt)}
                className={`min-h-[44px] rounded-fp border px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-ink hover:bg-surface-muted"
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    if (item.type === "Checkbox" && item.options.length > 0) {
      const selected = Array.isArray(val) ? val.map(String) : [];
      return (
        <div className="flex flex-wrap gap-2">
          {item.options.map((opt) => {
            const checked = selected.includes(opt);
            const next = checked ? selected.filter((v) => v !== opt) : [...selected, opt];
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setAnswer(item.item_id, next)}
                className={`min-h-[44px] rounded-fp border px-3 py-2 text-sm font-medium transition-colors ${
                  checked
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-ink hover:bg-surface-muted"
                }`}
              >
                {checked ? "✓ " : ""}
                {opt}
              </button>
            );
          })}
        </div>
      );
    }

    return (
      <input
        type="text"
        value={typeof val === "string" ? val : ""}
        onChange={(e) => setAnswer(item.item_id, e.target.value)}
        placeholder="Type your answer..."
        className="w-full rounded-fp border border-border bg-surface px-3 py-2 text-sm text-ink"
      />
    );
  };

  return (
    <SurfaceShell
      mode="verify"
      title="Homeowner check"
      subtitle="Answer the open questions, add a missing photo and sign. It takes about 2 minutes."
      status={source === "live" ? "live" : "offline"}
      statusLabel={`${link?.pending_items?.length ?? 0} open`}
    >
      <div className="mx-auto max-w-lg space-y-4">
        {loading || !link ? (
          <div className="rounded-fp-lg border border-border bg-surface-elevated p-6 text-center text-sm text-ink-muted">
            Loading your check pass...
          </div>
        ) : submittedVisit ? (
          <section className="rounded-fp-lg border border-border bg-surface-elevated p-6 text-center space-y-3">
            <CheckCircle2 className="mx-auto h-10 w-10 text-status-ok" />
            <h2 className="text-lg font-semibold text-ink">
              Thank you, {signerName.trim() || link.customer_name}!
            </h2>
            <p className="text-sm text-ink-muted">
              Your submitted answers
              {submittedWithSignature ? " and human signature" : " (signature still pending)"} have
              been recorded for <strong>{link.address}</strong>. Your planner&apos;s visit readiness
              is now <strong>{submittedVisit.readiness_score}%</strong>.
            </p>
            <StatusBadge
              status={submittedWithSignature ? "filled" : "needs_human"}
              label={submittedWithSignature ? "Verified & Signed" : "Submitted · Signature Pending"}
            />
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">{link.customer_name}</h2>
                <StatusBadge
                  status="needs_human"
                  label={`${link.pending_items.length} Questions`}
                />
              </div>
              <p className="text-xs text-ink-muted">{link.address}</p>
            </section>

            {link.pending_items.map((item) => (
              <section
                key={item.item_id}
                className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{item.label}</h3>
                    <p className="mt-0.5 text-xs text-ink-muted">{item.question}</p>
                  </div>
                  <StatusBadge status={item.status === "untouched" ? "missing" : item.status} />
                </div>
                {renderItem(item)}
              </section>
            ))}

            {link.requires_signature && (
              <section className="rounded-fp-lg border border-border bg-surface-elevated p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <PenTool className="h-4 w-4 text-status-human" />
                    <h3 className="text-sm font-semibold text-ink">Human Confirmation Signature</h3>
                  </div>
                  <StatusBadge status="needs_human" label="Human Only" />
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-muted">Full Name</span>
                  <input
                    type="text"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                    className="w-full rounded-fp border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>Sign inside the box below</span>
                    <button
                      type="button"
                      onClick={() => sigRef.current?.clear()}
                      className="inline-flex items-center gap-1 text-xs text-ink hover:underline"
                    >
                      <Eraser className="h-3 w-3" /> Clear
                    </button>
                  </div>
                  <div className="overflow-hidden rounded-fp border border-border bg-white">
                    <SignatureCanvas
                      ref={sigRef}
                      penColor="#0f172a"
                      canvasProps={{
                        className: "h-36 w-full touch-none",
                        "aria-label": "Homeowner signature pad",
                      }}
                    />
                  </div>
                </div>
              </section>
            )}

            {skippedCount > 0 && (
              <p className="rounded-fp border border-border bg-surface-elevated p-3 text-xs text-ink-muted">
                Advisory: {skippedCount} question{skippedCount === 1 ? "" : "s"} skipped — you can
                still submit your answers now and fill the rest later.
              </p>
            )}

            <CaptureButton
              type="submit"
              label={
                submitting
                  ? "Submitting Pass..."
                  : skippedCount > 0
                  ? `Submit Answers Now (${skippedCount} skipped)`
                  : "Confirm & Submit Check Pass"
              }
              busy={submitting}
              className="w-full"
            />

            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>AI never signs on your behalf — human confirmation only.</span>
            </p>
          </form>
        )}
      </div>
    </SurfaceShell>
  );
}
