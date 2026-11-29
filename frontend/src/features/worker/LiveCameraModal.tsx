import { useEffect, useRef, useState } from "react";
import { CaptureButton } from "@/design-system";

export interface LiveCameraModalProps {
  onCapture: (file: File) => void;
  onFallbackPicker: () => void;
  onClose: () => void;
}

/** Desktop webcam viewfinder fallback so "Take photo" opens a live camera instead of repeating Finder. */
export function LiveCameraModal({
  onCapture,
  onFallbackPicker,
  onClose,
}: LiveCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stopStream = () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera preview unavailable in this browser.");
      return stopStream;
    }

    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().then(() => setReady(true)).catch(() => setReady(true));
        }
      })
      .catch(() => {
        if (active) setCameraError("Camera access was blocked or no webcam was found.");
      });

    return () => {
      active = false;
      stopStream();
    };
  }, []);

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) return;
        const file = new File([blob], `camera-capture-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        onCapture(file);
        onClose();
      },
      "image/jpeg",
      0.88
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live camera viewfinder"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md space-y-4 border border-border bg-surface p-4 text-ink">
        <div className="flex items-center justify-between gap-2">
          <p className="fp-label text-ink">Camera capture</p>
          <button
            type="button"
            onClick={onClose}
            className="fp-label min-h-[36px] px-2 text-ink-muted hover:text-ink"
          >
            Close ×
          </button>
        </div>

        {cameraError ? (
          <div className="space-y-3 bg-surface-muted p-4 text-sm text-ink-muted">
            <p>{cameraError}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onFallbackPicker();
              }}
              className="fp-label min-h-[40px] bg-ink px-3 text-surface"
            >
              Choose file instead
            </button>
          </div>
        ) : (
          <>
            <div className="aspect-[4/3] w-full overflow-hidden bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex gap-2">
              <CaptureButton
                label={ready ? "Snap photo" : "Starting camera…"}
                disabled={!ready}
                onClick={handleSnap}
                className="min-h-[52px] flex-1 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackPicker();
                }}
                className="fp-label min-h-[52px] shrink-0 bg-surface-muted px-3 text-ink"
              >
                Files
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
