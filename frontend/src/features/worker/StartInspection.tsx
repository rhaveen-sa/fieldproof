import { useId, useState } from "react";
import { CaptureButton } from "@/design-system";
import { cn } from "@/lib/utils";

export interface StartInspectionProps {
  embedded?: boolean;
  starting?: boolean;
  onStart: (withRecording: boolean) => void;
}

const STEPS = ["Answer and take photos", "Check flagged points", "Send to the office"];

/** First screen of a site visit: one headline, one consent checkbox, one button. */
export function StartInspection({
  embedded = false,
  starting = false,
  onStart,
}: StartInspectionProps) {
  const consentId = useId();
  const [consent, setConsent] = useState(false);

  return (
    <div
      className={cn(
        "flex flex-col",
        embedded ? "min-h-[32rem]" : "min-h-[calc(100dvh-9rem)]"
      )}
    >
      <div className="flex flex-1 flex-col justify-center">
        <span aria-hidden="true" className="mb-6 block h-2 w-16 bg-accent" />
        <p className="fp-label flex items-center gap-2 text-ink-muted">
          <span aria-hidden="true" className="inline-block h-2.5 w-2.5 bg-accent" />
          Site visit
        </p>
        <h1 className="fp-display mt-3 text-[3.5rem] text-ink">
          Start
          <br />
          inspection<span className="text-accent">.</span>
        </h1>
        <p className="mt-5 max-w-[22rem] text-base leading-snug text-ink-muted">
          Talk through the site and take photos. FieldProof fills in the checklist from what you
          say.
        </p>
        <ol className="mt-8 grid grid-cols-3 border-t-2 border-accent">
          {STEPS.map((step, i) => (
            <li key={step} className="border-r border-border-subtle pr-2 pt-3 last:border-r-0 [&:not(:first-child)]:pl-3">
              <span className="font-mono text-sm font-semibold tabular-nums text-accent-text">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="mt-1 block text-sm leading-snug text-ink">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-4 pb-2 pt-8">
        <label
          htmlFor={consentId}
          className="flex min-h-[48px] cursor-pointer items-start gap-3 text-base leading-snug text-ink"
        >
          <input
            id={consentId}
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--fp-accent)]"
          />
          <span>The customer agrees to a voice recording of this visit.</span>
        </label>

        <CaptureButton
          label={starting ? "Starting" : "Start recording"}
          busy={starting}
          disabled={!consent}
          onClick={() => onStart(true)}
          className="min-h-[72px] w-full text-sm"
        />

        <button
          type="button"
          disabled={starting}
          onClick={() => onStart(false)}
          className="fp-action block min-h-[44px] w-full py-2 text-center text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          Continue without recording
        </button>
      </div>
    </div>
  );
}
