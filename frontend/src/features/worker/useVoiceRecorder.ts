import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Site-visit voice recorder.
 * Captures raw mic PCM via Web Audio, downsamples on the fly to 24 kHz mono 16-bit
 * (Gradium's native STT rate) and returns a WAV blob on stop.
 * Works in the Capacitor WebView (needs mic permission in the native project).
 */

const TARGET_RATE = 24000;

type RecorderStatus = "idle" | "recording" | "error";

export interface VoiceRecording {
  audio: Blob | null;
  durationMs: number;
}

function encodeWav(chunks: Int16Array[], sampleRate: number): Blob {
  const length = chunks.reduce((n, c) => n + c.length, 0);
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    new Int16Array(buffer, offset, chunk.length).set(chunk);
    offset += chunk.length * 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export function useVoiceRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nodeRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Int16Array[]>([]);
  const startedAtRef = useRef(0);
  // Fractional read position carried across buffers for the linear-interpolation resampler.
  const resamplePosRef = useRef(0);
  const lastSampleRef = useRef(0);

  useEffect(() => {
    if (status !== "recording") return;
    const id = window.setInterval(() => setElapsedMs(Date.now() - startedAtRef.current), 250);
    return () => window.clearInterval(id);
  }, [status]);

  const cleanup = useCallback(() => {
    nodeRef.current?.disconnect();
    nodeRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  /** onChunk receives each 24 kHz s16le PCM buffer as it is captured (for live streaming). */
  const start = useCallback(async (onChunk?: (pcm: Int16Array) => void): Promise<boolean> => {
    setError(null);
    chunksRef.current = [];
    resamplePosRef.current = 0;
    lastSampleRef.current = 0;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      ctxRef.current = ctx;
      // Don't block on resume(): without a user gesture it can stay pending forever.
      void ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const node = ctx.createScriptProcessor(4096, 1, 1);
      const ratio = ctx.sampleRate / TARGET_RATE;

      node.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        const out: number[] = [];
        let pos = resamplePosRef.current;
        while (pos < input.length - 1) {
          const i = Math.floor(pos);
          const frac = pos - i;
          // pos may start in [-1, 0): interpolate from the previous buffer's last sample.
          const a = i < 0 ? lastSampleRef.current : input[i];
          const sample = a + (input[i + 1] - a) * frac;
          const clamped = Math.max(-1, Math.min(1, sample));
          out.push(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff);
          pos += ratio;
        }
        resamplePosRef.current = pos - input.length;
        lastSampleRef.current = input[input.length - 1];
        const pcm = Int16Array.from(out);
        chunksRef.current.push(pcm);
        onChunk?.(pcm);
      };

      source.connect(node);
      // ScriptProcessor only runs while connected to the destination; output stays silent.
      node.connect(ctx.destination);
      nodeRef.current = node;
    } catch {
      cleanup();
      setStatus("error");
      setError("Microphone unavailable. Inspection continues without recording.");
      return false;
    }

    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setStatus("recording");
    return true;
  }, [cleanup]);

  const stop = useCallback(async (): Promise<VoiceRecording> => {
    const durationMs = Date.now() - startedAtRef.current;
    cleanup();
    const chunks = chunksRef.current;
    chunksRef.current = [];
    setStatus("idle");
    const audio = chunks.length ? encodeWav(chunks, TARGET_RATE) : null;
    return { audio, durationMs };
  }, [cleanup]);

  return { status, error, elapsedMs, start, stop };
}
