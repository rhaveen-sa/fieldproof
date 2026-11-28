/**
 * Browser & Capacitor voice-note recorder using MediaRecorder -> Gradium STT (/api/voice/transcribe),
 * with automatic offline Web Speech API fallback (Chrome, Edge, iOS Safari / Capacitor).
 */

export interface RecordedAudio {
  blob: Blob;
  filename: string;
  mimeType: string;
}

export interface BrowserSpeechHandle {
  stop: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

const PREFERRED_MIME_TYPES: ReadonlyArray<{ mime: string; ext: string }> = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/webm", ext: "webm" },
  { mime: "audio/mp4", ext: "mp4" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
  { mime: "audio/wav", ext: "wav" },
];

export function pickSupportedAudioMime(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return { mimeType: "audio/webm", ext: "webm" };
  }
  for (const candidate of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(candidate.mime)) {
      return { mimeType: candidate.mime.split(";")[0], ext: candidate.ext };
    }
  }
  return { mimeType: "audio/webm", ext: "webm" };
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined"
  );
}

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export class VoiceRecorder {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private chunks: BlobPart[] = [];
  private picked = pickSupportedAudioMime();

  async start(): Promise<void> {
    if (!isMediaRecorderSupported()) {
      throw new Error("MediaRecorder or microphone access is unavailable in this browser.");
    }
    this.chunks = [];
    this.picked = pickSupportedAudioMime();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const options: MediaRecorderOptions = MediaRecorder.isTypeSupported(this.picked.mimeType)
      ? { mimeType: this.picked.mimeType }
      : {};
    this.recorder = new MediaRecorder(this.stream, options);
    this.recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };
    this.recorder.start(250);
  }

  async stop(): Promise<RecordedAudio> {
    const rec = this.recorder;
    const stream = this.stream;
    this.recorder = null;
    this.stream = null;

    if (!rec) {
      stream?.getTracks().forEach((t) => t.stop());
      throw new Error("Voice recorder is not active.");
    }

    const blob = await new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        const mime = rec.mimeType || this.picked.mimeType || "audio/webm";
        resolve(new Blob(this.chunks, { type: mime.split(";")[0] }));
      };
      if (rec.state !== "inactive") {
        rec.stop();
      } else {
        const mime = rec.mimeType || this.picked.mimeType || "audio/webm";
        resolve(new Blob(this.chunks, { type: mime.split(";")[0] }));
      }
    });

    stream?.getTracks().forEach((t) => t.stop());
    const cleanMime = (blob.type || this.picked.mimeType).split(";")[0];
    const ext = cleanMime.includes("mp4")
      ? "mp4"
      : cleanMime.includes("ogg")
      ? "ogg"
      : cleanMime.includes("wav")
      ? "wav"
      : this.picked.ext;
    return {
      blob,
      mimeType: cleanMime,
      filename: `field-note-${Date.now()}.${ext}`,
    };
  }
}

/**
 * Fallback live speech recognizer using browser Web Speech API when offline or mic blob fails.
 */
export function startBrowserSpeechRecognition(params: {
  lang?: string;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): BrowserSpeechHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = params.lang ?? "de-DE";
  recognition.continuous = true;
  recognition.interimResults = true;

  let accumulated = "";
  recognition.onresult = (ev) => {
    let interim = "";
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i];
      const chunk = res[0]?.transcript ?? "";
      if (res.isFinal) {
        accumulated = `${accumulated} ${chunk}`.trim();
      } else {
        interim = `${interim} ${chunk}`.trim();
      }
    }
    const combined = [accumulated, interim].filter(Boolean).join(" ").trim();
    if (combined) {
      params.onTranscript(combined, interim.length === 0);
    }
  };
  recognition.onerror = (ev) => {
    params.onError?.(ev.error ?? "speech_recognition_error");
  };
  recognition.onend = () => {
    params.onEnd?.();
  };
  recognition.start();
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore already-stopped recognition instance
      }
    },
  };
}
