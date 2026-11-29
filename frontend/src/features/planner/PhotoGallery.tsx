import { useEffect, useState } from "react";
import { X } from "lucide-react";

export interface GalleryPhoto {
  src: string;
  name: string;
}

/**
 * Small thumbnail grid, 5 per row on wide screens, tiles flush with 1px white
 * lines between them. Click opens a full view.
 */
export function PhotoGallery({ photos, headClassName }: { photos: GalleryPhoto[]; headClassName: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const shown = photos.filter((p) => !failed.has(p.src));

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : (i + 1) % shown.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : (i - 1 + shown.length) % shown.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, shown.length]);

  if (shown.length === 0) return null;
  const current = open !== null ? shown[open] : null;

  return (
    <section className="space-y-3" aria-label="Site photos">
      <div className={headClassName}>
        <span>Site photos</span>
        <span className="tabular-nums">{shown.length}</span>
      </div>
      {/* Flush tiles. 1px white lines between them, no gaps. */}
      <ul className="grid grid-cols-4 gap-px bg-surface sm:grid-cols-5">
        {shown.map((p, i) => (
          <li key={p.src}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="block w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              aria-label={`Open photo ${i + 1} of ${shown.length}`}
            >
              <img
                src={p.src}
                alt={`Site photo ${i + 1}`}
                loading="lazy"
                onError={() => setFailed((prev) => new Set(prev).add(p.src))}
                className="block aspect-square w-full bg-surface-muted object-cover transition-opacity duration-150 hover:opacity-80"
              />
            </button>
          </li>
        ))}
      </ul>

      {current && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Site photo"
          onClick={() => setOpen(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#0a0a0a]/90 p-4"
        >
          <button
            type="button"
            onClick={() => setOpen(null)}
            className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center text-[#f5f4f0] hover:opacity-80"
            aria-label="Close"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={current.src}
            alt={`Site photo ${(open ?? 0) + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-full object-contain"
          />
          <p className="fp-micro text-[#9a9a9a]">
            {(open ?? 0) + 1} / {shown.length} · {current.name}
          </p>
        </div>
      )}
    </section>
  );
}
