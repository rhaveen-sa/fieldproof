import { Camera, Images } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChecklistAnswer, LiveChecklistItem } from "./liveChecklist";

export interface SiteVisitFormSection {
  blockTitle: string;
  items: LiveChecklistItem[];
}

export interface SiteVisitFormProps {
  sections: SiteVisitFormSection[];
  answers: Record<string, ChecklistAnswer>;
  onAnswer: (itemId: string, value: ChecklistAnswer) => void;
  onTakePhoto: (itemId: string) => void;
  onPickPhoto: (itemId: string) => void;
  signed: boolean;
  onSignedChange: (signed: boolean) => void;
}

/** One question or photo per row, grouped like the Reonic checklist. */
export function SiteVisitForm({
  sections,
  answers,
  onAnswer,
  onTakePhoto,
  onPickPhoto,
  signed,
  onSignedChange,
}: SiteVisitFormProps) {
  return (
    <div className="space-y-10" data-testid="site-visit-form">
      {sections.map((section) => (
        <section key={section.blockTitle} aria-label={section.blockTitle} className="space-y-1">
          <h2 className="fp-label border-b-2 border-ink pb-2 text-ink">{section.blockTitle}</h2>
          <ul className="divide-y divide-border-subtle">
            {section.items.map((item) => (
              <li
                key={item.id}
                id={`fp-item-${item.id}`}
                tabIndex={-1}
                data-status={item.status}
                className="scroll-mt-24 py-4 outline-none"
              >
                <FormItem
                  item={item}
                  answer={answers[item.id]}
                  onAnswer={(v) => onAnswer(item.id, v)}
                  onTakePhoto={() => onTakePhoto(item.id)}
                  onPickPhoto={() => onPickPhoto(item.id)}
                  signed={signed}
                  onSignedChange={onSignedChange}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function FormItem({
  item,
  answer,
  onAnswer,
  onTakePhoto,
  onPickPhoto,
  signed,
  onSignedChange,
}: {
  item: LiveChecklistItem;
  answer: ChecklistAnswer | undefined;
  onAnswer: (value: ChecklistAnswer) => void;
  onTakePhoto: () => void;
  onPickPhoto: () => void;
  signed: boolean;
  onSignedChange: (signed: boolean) => void;
}) {
  if (item.type === "Image") {
    return <PhotoItem item={item} onTakePhoto={onTakePhoto} onPickPhoto={onPickPhoto} />;
  }

  if (item.type === "Signature") {
    return (
      <label className="flex min-h-[48px] cursor-pointer items-start gap-3 text-base leading-snug text-ink">
        <input
          type="checkbox"
          checked={signed}
          onChange={(e) => onSignedChange(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--fp-accent)]"
        />
        <span>
          <span className="block font-semibold">{item.label}</span>
          <span className="mt-0.5 block text-sm text-ink-muted">
            The customer checked the findings and signed. Only a person can tick this.
          </span>
        </span>
      </label>
    );
  }

  // A value from a photo or note counts as a suggestion until the consultant answers.
  const suggestion = !item.fromAnswer && item.value ? item.value : null;
  const suggestionIsOption = suggestion !== null && item.options.includes(suggestion);

  return (
    <fieldset className="min-w-0">
      <legend className="text-base font-semibold leading-snug text-ink">
        {item.label}
        {item.required && <span className="ml-1 text-accent-text" aria-label="required">*</span>}
      </legend>
      {item.description && <p className="mt-0.5 text-sm leading-snug text-ink-muted">{item.description}</p>}

      {suggestion && (
        <p
          className={cn(
            "mt-2 text-sm leading-snug",
            item.status === "conflict" ? "text-status-conflict" : "text-ink-muted"
          )}
        >
          {item.status === "conflict" ? "≠ Check: " : "From your photos and notes: "}
          <span className="font-medium text-ink">{suggestion}</span>
          {suggestionIsOption && item.status !== "conflict" && " (pick to confirm or change)"}
        </p>
      )}

      {item.type === "Radio" && (
        <OptionChips
          options={item.options}
          selected={typeof answer === "string" ? [answer] : suggestionIsOption ? [suggestion!] : []}
          suggested={!answer && suggestionIsOption}
          onToggle={(opt) => onAnswer(opt)}
        />
      )}

      {item.type === "Checkbox" && (
        <OptionChips
          options={item.options}
          selected={Array.isArray(answer) ? answer : suggestionIsOption ? [suggestion!] : []}
          suggested={!answer && suggestionIsOption}
          multiple
          onToggle={(opt) => {
            const current = Array.isArray(answer) ? answer : suggestionIsOption ? [suggestion!] : [];
            onAnswer(current.includes(opt) ? current.filter((o) => o !== opt) : [...current, opt]);
          }}
        />
      )}

      {item.type !== "Radio" && item.type !== "Checkbox" && (
        <input
          type="text"
          aria-label={item.label}
          value={typeof answer === "string" ? answer : ""}
          placeholder={suggestion ?? "Type the answer"}
          onChange={(e) => onAnswer(e.target.value)}
          className="mt-3 h-12 w-full bg-surface-muted px-3 text-base text-ink placeholder:text-ink-muted focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--fp-accent)]"
        />
      )}
    </fieldset>
  );
}

function OptionChips({
  options,
  selected,
  suggested,
  multiple = false,
  onToggle,
}: {
  options: string[];
  selected: string[];
  suggested: boolean;
  multiple?: boolean;
  onToggle: (option: string) => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" role={multiple ? "group" : "radiogroup"}>
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={active}
            onClick={() => onToggle(opt)}
            className={cn(
              "min-h-[44px] px-3 text-sm transition-colors duration-150",
              active && !suggested && "bg-ink text-surface",
              active && suggested && "border border-dashed border-ink bg-surface text-ink",
              !active && "bg-surface-muted text-ink hover:bg-border-subtle"
            )}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

function PhotoItem({
  item,
  onTakePhoto,
  onPickPhoto,
}: {
  item: LiveChecklistItem;
  onTakePhoto: () => void;
  onPickPhoto: () => void;
}) {
  const done = item.status === "filled";
  const analyzing = item.status === "analyzing";
  return (
    <div className="flex items-center gap-3">
      {item.thumb ? (
        <img src={item.thumb} alt={item.label} className="h-14 w-14 shrink-0 object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center border border-dashed border-border text-ink-muted"
        >
          <Camera className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold leading-snug text-ink">{item.label}</p>
        <p className={cn("mt-0.5 text-sm", done ? "text-status-filled" : "text-ink-muted")}>
          {analyzing ? "Checking photo…" : done ? `■ ${item.value ?? "Photo added"}` : "Photo needed"}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={onTakePhoto}
          aria-label={`${done ? "Retake" : "Take"} photo: ${item.label}`}
          className={cn(
            "fp-label inline-flex min-h-[44px] items-center gap-1.5 px-3 transition-colors duration-150",
            done ? "bg-surface-muted text-ink" : "bg-ink text-surface"
          )}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>{done ? "Retake" : "Photo"}</span>
        </button>
        <button
          type="button"
          onClick={onPickPhoto}
          aria-label={`Choose from library: ${item.label}`}
          className="inline-flex min-h-[44px] items-center bg-surface-muted px-2.5 text-ink transition-colors duration-150 active:bg-ink active:text-surface"
        >
          <Images className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
