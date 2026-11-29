import { useId, useState } from "react";
import { CaptureButton } from "@/design-system";
import { cn } from "@/lib/utils";
import type { DictationLanguage } from "./deviceDictation";

const LANGUAGE_OPTIONS: Array<{ value: DictationLanguage; label: string }> = [
  { value: "de", label: "Deutsch" },
  { value: "en", label: "English" },
];

export interface StartInspectionProps {
  embedded?: boolean;
  starting?: boolean;
  language: DictationLanguage;
  onLanguageChange: (language: DictationLanguage) => void;
  onStart: (withRecording: boolean) => void;
}

/** First screen of a site visit: one headline, one consent checkbox, one button. */
export function StartInspection({
  embedded = false,
  starting = false,
  language,
  onLanguageChange,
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
        <p className="fp-label text-ink-muted">Site visit</p>
        <h1 className="fp-display mt-3 text-[3.5rem] text-ink">
          Start
          <br />
          inspection
        </h1>
        <p className="mt-5 max-w-[22rem] text-base leading-snug text-ink-muted">
          Talk through the site and take photos. FieldProof fills in the checklist from what you
          say.
        </p>
      </div>

      <div className="space-y-4 pb-2">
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

        <div>
          <p id="fp-visit-language" className="fp-label text-ink-muted">
            Conversation language
          </p>
          <div
            role="radiogroup"
            aria-labelledby="fp-visit-language"
            className="mt-2 grid grid-cols-2 gap-1 bg-surface-muted p-1"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onLanguageChange(opt.value)}
                  className={cn(
                    "min-h-[56px] text-lg font-semibold tracking-[-0.01em] transition-colors duration-150",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]",
                    active ? "bg-ink text-surface" : "text-ink-muted hover:text-ink"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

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
          className="fp-label block w-full py-2 text-center text-ink-muted underline-offset-4 hover:text-ink hover:underline"
        >
          Continue without recording
        </button>
      </div>
    </div>
  );
}
