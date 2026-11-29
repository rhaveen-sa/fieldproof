import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { Check, Copy, Maximize2, QrCode, X } from "lucide-react";

export const JUDGE_APP_URL = "https://rhaveen-sa.github.io/fieldproof-ai/";
export const JUDGE_APP_DISPLAY_URL = "rhaveen-sa.github.io/fieldproof-ai";

// ISO 18004 Version 4 (33x33 modules, Error Correction Level Q) + 4-module quiet zone (viewBox 0 0 41 41).
// Encodes https://rhaveen-sa.github.io/fieldproof-ai/ completely offline with zero network calls.
const JUDGE_QR_VIEWBOX = "0 0 41 41";
const JUDGE_QR_PATH =
  "M4 4h7v1h-7zM14 4h3v1h-3zM18 4h1v1h-1zM23 4h2v1h-2zM27 4h1v1h-1zM30 4h7v1h-7zM4 5h1v1h-1zM10 5h1v1h-1zM12 5h3v1h-3zM16 5h6v1h-6zM25 5h4v1h-4zM30 5h1v1h-1zM36 5h1v1h-1zM4 6h1v1h-1zM6 6h3v1h-3zM10 6h1v1h-1zM12 6h2v1h-2zM16 6h1v1h-1zM19 6h2v1h-2zM22 6h2v1h-2zM28 6h1v1h-1zM30 6h1v1h-1zM32 6h3v1h-3zM36 6h1v1h-1zM4 7h1v1h-1zM6 7h3v1h-3zM10 7h1v1h-1zM14 7h1v1h-1zM19 7h2v1h-2zM22 7h2v1h-2zM26 7h1v1h-1zM28 7h1v1h-1zM30 7h1v1h-1zM32 7h3v1h-3zM36 7h1v1h-1zM4 8h1v1h-1zM6 8h3v1h-3zM10 8h1v1h-1zM13 8h1v1h-1zM15 8h2v1h-2zM19 8h4v1h-4zM28 8h1v1h-1zM30 8h1v1h-1zM32 8h3v1h-3zM36 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM14 9h1v1h-1zM17 9h1v1h-1zM19 9h1v1h-1zM22 9h1v1h-1zM30 9h1v1h-1zM36 9h1v1h-1zM4 10h7v1h-7zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM24 10h1v1h-1zM26 10h1v1h-1zM28 10h1v1h-1zM30 10h7v1h-7zM14 11h1v1h-1zM16 11h2v1h-2zM21 11h1v1h-1zM23 11h1v1h-1zM26 11h1v1h-1zM5 12h3v1h-3zM9 12h2v1h-2zM14 12h2v1h-2zM18 12h1v1h-1zM21 12h2v1h-2zM25 12h1v1h-1zM34 12h2v1h-2zM5 13h1v1h-1zM7 13h2v1h-2zM15 13h1v1h-1zM17 13h3v1h-3zM21 13h4v1h-4zM27 13h1v1h-1zM30 13h2v1h-2zM33 13h2v1h-2zM36 13h1v1h-1zM5 14h1v1h-1zM8 14h3v1h-3zM13 14h1v1h-1zM15 14h3v1h-3zM19 14h2v1h-2zM22 14h1v1h-1zM25 14h3v1h-3zM31 14h3v1h-3zM36 14h1v1h-1zM6 15h3v1h-3zM11 15h1v1h-1zM13 15h1v1h-1zM16 15h2v1h-2zM19 15h3v1h-3zM24 15h1v1h-1zM27 15h2v1h-2zM31 15h1v1h-1zM33 15h1v1h-1zM35 15h2v1h-2zM4 16h1v1h-1zM10 16h1v1h-1zM12 16h2v1h-2zM15 16h1v1h-1zM17 16h2v1h-2zM20 16h1v1h-1zM26 16h1v1h-1zM29 16h1v1h-1zM31 16h3v1h-3zM9 17h1v1h-1zM11 17h2v1h-2zM14 17h1v1h-1zM16 17h2v1h-2zM24 17h2v1h-2zM28 17h1v1h-1zM31 17h1v1h-1zM34 17h2v1h-2zM6 18h2v1h-2zM10 18h1v1h-1zM13 18h2v1h-2zM16 18h1v1h-1zM18 18h3v1h-3zM23 18h3v1h-3zM30 18h1v1h-1zM34 18h1v1h-1zM4 19h2v1h-2zM9 19h1v1h-1zM11 19h2v1h-2zM14 19h1v1h-1zM16 19h1v1h-1zM18 19h8v1h-8zM28 19h3v1h-3zM33 19h2v1h-2zM4 20h4v1h-4zM10 20h3v1h-3zM14 20h2v1h-2zM17 20h1v1h-1zM19 20h1v1h-1zM21 20h5v1h-5zM27 20h4v1h-4zM32 20h3v1h-3zM5 21h1v1h-1zM9 21h1v1h-1zM11 21h1v1h-1zM13 21h1v1h-1zM15 21h4v1h-4zM22 21h1v1h-1zM24 21h1v1h-1zM26 21h3v1h-3zM30 21h1v1h-1zM32 21h2v1h-2zM35 21h2v1h-2zM7 22h2v1h-2zM10 22h5v1h-5zM18 22h1v1h-1zM20 22h3v1h-3zM26 22h1v1h-1zM29 22h1v1h-1zM31 22h2v1h-2zM34 22h2v1h-2zM4 23h1v1h-1zM11 23h8v1h-8zM23 23h1v1h-1zM27 23h1v1h-1zM29 23h2v1h-2zM32 23h1v1h-1zM35 23h2v1h-2zM4 24h4v1h-4zM9 24h2v1h-2zM16 24h1v1h-1zM21 24h2v1h-2zM25 24h2v1h-2zM28 24h1v1h-1zM33 24h2v1h-2zM4 25h1v1h-1zM6 25h2v1h-2zM11 25h2v1h-2zM14 25h4v1h-4zM20 25h2v1h-2zM23 25h1v1h-1zM27 25h1v1h-1zM30 25h1v1h-1zM36 25h1v1h-1zM6 26h2v1h-2zM9 26h2v1h-2zM12 26h2v1h-2zM16 26h3v1h-3zM20 26h2v1h-2zM26 26h2v1h-2zM30 26h3v1h-3zM35 26h2v1h-2zM5 27h1v1h-1zM9 27h1v1h-1zM12 27h1v1h-1zM14 27h2v1h-2zM17 27h1v1h-1zM19 27h2v1h-2zM23 27h1v1h-1zM28 27h4v1h-4zM33 27h1v1h-1zM36 27h1v1h-1zM4 28h1v1h-1zM7 28h2v1h-2zM10 28h3v1h-3zM14 28h4v1h-4zM19 28h5v1h-5zM26 28h1v1h-1zM28 28h5v1h-5zM36 28h1v1h-1zM12 29h1v1h-1zM17 29h1v1h-1zM20 29h2v1h-2zM23 29h6v1h-6zM32 29h2v1h-2zM35 29h1v1h-1zM4 30h7v1h-7zM13 30h1v1h-1zM23 30h2v1h-2zM27 30h2v1h-2zM30 30h1v1h-1zM32 30h1v1h-1zM4 31h1v1h-1zM10 31h1v1h-1zM12 31h1v1h-1zM14 31h2v1h-2zM17 31h1v1h-1zM20 31h1v1h-1zM25 31h4v1h-4zM32 31h3v1h-3zM4 32h1v1h-1zM6 32h3v1h-3zM10 32h1v1h-1zM13 32h1v1h-1zM15 32h1v1h-1zM18 32h3v1h-3zM22 32h1v1h-1zM24 32h9v1h-9zM34 32h1v1h-1zM4 33h1v1h-1zM6 33h3v1h-3zM10 33h1v1h-1zM12 33h2v1h-2zM17 33h1v1h-1zM24 33h1v1h-1zM26 33h1v1h-1zM31 33h1v1h-1zM33 33h4v1h-4zM4 34h1v1h-1zM6 34h3v1h-3zM10 34h1v1h-1zM12 34h1v1h-1zM15 34h2v1h-2zM18 34h1v1h-1zM22 34h1v1h-1zM24 34h1v1h-1zM30 34h2v1h-2zM33 34h1v1h-1zM4 35h1v1h-1zM10 35h1v1h-1zM12 35h1v1h-1zM16 35h1v1h-1zM18 35h1v1h-1zM20 35h2v1h-2zM24 35h1v1h-1zM26 35h4v1h-4zM31 35h3v1h-3zM36 35h1v1h-1zM4 36h7v1h-7zM13 36h2v1h-2zM17 36h1v1h-1zM19 36h5v1h-5zM25 36h1v1h-1zM27 36h1v1h-1zM29 36h1v1h-1zM32 36h1v1h-1zM34 36h1v1h-1z";

export interface JudgeQrSvgProps {
  size?: number;
  className?: string;
}

export function JudgeQrSvg({ size = 200, className }: JudgeQrSvgProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={JUDGE_QR_VIEWBOX}
      width={size}
      height={size}
      role="img"
      aria-label={`QR code for ${JUDGE_APP_URL}`}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width="41" height="41" fill="#FFFFFF" />
      <path fill="#000000" d={JUDGE_QR_PATH} />
    </svg>
  );
}

export interface JudgeQrModalProps {
  open: boolean;
  onClose: () => void;
}

export function JudgeQrModal({ open, onClose }: JudgeQrModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!open || typeof document === "undefined") return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JUDGE_APP_URL);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Try FieldProof AI on your phone"
      onClick={onClose}
    >
      <div
        data-surface="light"
        className="w-full max-w-sm border-2 border-[#0A0A0A] bg-[#FFFFFF] p-5 text-[#0A0A0A] shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#D9D7D2] pb-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#C73E00]">
              TRY ON YOUR PHONE
            </p>
            <h2 className="mt-1 text-lg font-bold leading-tight tracking-tight text-[#0A0A0A]">
              Scan to try the app
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#0A0A0A] bg-[#FFFFFF] text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-[#FFFFFF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex justify-center border border-[#0A0A0A] bg-[#FFFFFF] p-3">
          <JudgeQrSvg size={246} className="block h-auto w-full max-w-[246px]" />
        </div>

        <p className="mt-3 text-center text-xs text-[#5C5C5C]">
          Open FieldProof AI on your phone. Works offline with no login.
        </p>

        <div className="mt-3 flex flex-col gap-2">
          <a
            href={JUDGE_APP_URL}
            target="_blank"
            rel="noreferrer"
            className="block break-all border border-[#D9D7D2] bg-[#F2F1EE] px-3 py-2 text-center font-mono text-[11px] font-semibold text-[#0A0A0A] no-underline hover:border-[#0A0A0A]"
          >
            {JUDGE_APP_DISPLAY_URL}
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 border border-[#0A0A0A] bg-[#0A0A0A] px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#FFFFFF] hover:bg-[#FF4F00] hover:text-[#0A0A0A]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? "Link copied" : "Copy link"}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export interface JudgeQrButtonProps {
  label?: string;
  compactOnMobile?: boolean;
  onClick?: () => void;
  ariaExpanded?: boolean;
}

export function JudgeQrButton({
  label = "Try on your phone",
  compactOnMobile = false,
  onClick,
  ariaExpanded,
}: JudgeQrButtonProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    setModalOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Try on your phone (QR code)"
        aria-expanded={ariaExpanded}
        className="inline-flex min-h-[44px] items-center gap-1.5 border border-border bg-surface px-2.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink transition-colors hover:bg-ink hover:text-surface"
      >
        <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
        {compactOnMobile ? (
          <>
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">QR</span>
          </>
        ) : (
          <span>{label}</span>
        )}
      </button>
      {!onClick && <JudgeQrModal open={modalOpen} onClose={() => setModalOpen(false)} />}
    </>
  );
}

export interface JudgeQrStageCardProps {
  open: boolean;
  onClose: () => void;
  onExpand: () => void;
}

export function JudgeQrStageCard({ open, onClose, onExpand }: JudgeQrStageCardProps) {
  if (!open) return null;

  return (
    <section
      aria-label="Scan to try on your phone"
      className="flex flex-wrap items-center justify-between gap-4 border border-border bg-surface-elevated p-3 text-ink"
    >
      <div className="flex min-w-0 items-center gap-4">
        <div className="shrink-0 border border-[#0A0A0A] bg-[#FFFFFF] p-1.5">
          <JudgeQrSvg size={112} className="block h-[112px] w-[112px]" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-accent">
            TRY ON YOUR PHONE
          </p>
          <p className="text-sm font-bold leading-snug text-ink">
            Scan to open FieldProof AI on your phone.
          </p>
          <p className="text-xs text-ink-muted">
            Works offline in Airplane Mode. No login needed.
          </p>
          <p className="break-all font-mono text-[11px] font-semibold text-ink">
            {JUDGE_APP_DISPLAY_URL}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onExpand}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-border bg-ink px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-surface hover:bg-accent hover:text-ink"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Enlarge QR</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[44px] items-center gap-1.5 border border-border bg-surface px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink hover:bg-ink hover:text-surface"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Hide</span>
        </button>
      </div>
    </section>
  );
}

/**
 * Mounts the shared QR trigger into SurfaceShell's header action container on `/` and `/worker`
 * without editing WorkerView.tsx or SurfaceShell.tsx.
 */
export function JudgeQrWorkerHeaderSlot() {
  const { pathname } = useLocation();
  const [slot, setSlot] = useState<Element | null>(null);
  const isWorkerRoute = pathname === "/" || pathname === "/worker" || pathname === "/worker/";

  useEffect(() => {
    if (!isWorkerRoute || typeof document === "undefined") {
      setSlot(null);
      return;
    }

    const findSlot = () =>
      document.querySelector("header > div > div.flex.items-center.gap-2");

    const found = findSlot();
    if (found) {
      setSlot(found);
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setSlot(findSlot());
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isWorkerRoute, pathname]);

  if (!isWorkerRoute || !slot) return null;

  return createPortal(<JudgeQrButton compactOnMobile />, slot);
}
