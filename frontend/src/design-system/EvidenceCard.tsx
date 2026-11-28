import { useState } from "react";
import { Camera, ExternalLink, MessageSquareQuote, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

export type EvidenceSourceType = "photo" | "transcript" | "rule";

export interface EvidenceCardProps {
  sourceType: EvidenceSourceType;
  title: string;
  detail: string;
  confidence?: number;
  thumbnailUrl?: string;
  citationUrl?: string;
  className?: string;
}

const SOURCE_META: Record<
  EvidenceSourceType,
  {
    badge: string;
    Icon: typeof Camera;
  }
> = {
  photo: { badge: "Photo", Icon: Camera },
  transcript: { badge: "Transcript", Icon: MessageSquareQuote },
  rule: { badge: "Compliance Rule", Icon: Scale },
};

export function EvidenceCard({
  sourceType,
  title,
  detail,
  confidence,
  thumbnailUrl,
  citationUrl,
  className,
}: EvidenceCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { badge, Icon } = SOURCE_META[sourceType];
  const pct =
    typeof confidence === "number" ? Math.round(Math.max(0, Math.min(1, confidence)) * 100) : null;

  return (
    <article
      data-source-type={sourceType}
      className={cn(
        "flex gap-3 rounded-fp border border-border bg-surface-elevated p-3 text-ink",
        className
      )}
    >
      {thumbnailUrl && !imgFailed ? (
        <img
          src={thumbnailUrl}
          alt={title}
          onError={() => setImgFailed(true)}
          className="h-16 w-20 shrink-0 rounded-md border border-border object-cover bg-surface-muted"
        />
      ) : (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface-muted text-ink-muted">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
              {badge}
            </span>
            <h4 className="truncate text-sm font-semibold text-ink">{title}</h4>
          </div>
          {pct !== null && (
            <span className="font-mono text-xs text-ink-muted">{pct}% conf</span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-ink-muted">{detail}</p>

        {citationUrl && (
          <a
            href={citationUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-status-live hover:underline"
          >
            <span>Open citation</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}
      </div>
    </article>
  );
}
