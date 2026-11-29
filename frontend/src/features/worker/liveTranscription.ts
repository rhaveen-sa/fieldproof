import { getApiBase } from "@/lib/api";
import type { TranscriptSegment, VoiceTranscribeResponse } from "@/lib/types";

/**
 * Streams mic PCM to the backend (/api/voice/stream), which relays it to Gradium live.
 * The recorder keeps a local WAV regardless; if the stream fails at any point,
 * finish() resolves to null and the caller uploads that WAV instead.
 */
export class LiveTranscriptionStream {
  private ws: WebSocket | null = null;
  private queue: ArrayBuffer[] = [];
  private failed = false;
  private finalResult: VoiceTranscribeResponse | null = null;
  private finalWaiters: Array<(r: VoiceTranscribeResponse | null) => void> = [];
  error: string | null = null;

  constructor(
    private readonly options: {
      language?: string;
      visitId?: string;
      /** Called with each finalised-so-far text segment (not rendered; used as photo-audit context). */
      onSegment?: (segment: TranscriptSegment) => void;
      /** Fired once when the stream can't reach/keep Gradium (caller switches to offline capture). */
      onError?: (message: string) => void;
    } = {}
  ) {}

  start(): void {
    const url = new URL(`${getApiBase().replace(/^http/, "ws")}/api/voice/stream`);
    url.searchParams.set("language", this.options.language ?? "any");
    if (this.options.visitId) url.searchParams.set("visit_id", this.options.visitId);

    let ws: WebSocket;
    try {
      ws = new WebSocket(url.toString());
    } catch (err) {
      this.fail(err instanceof Error ? err.message : "WebSocket unavailable");
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;

    ws.onopen = () => {
      for (const buf of this.queue) ws.send(buf);
      this.queue = [];
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") return;
      const msg = JSON.parse(e.data) as { type: string; message?: string } & VoiceTranscribeResponse;
      if (msg.type === "segment" && msg.text) {
        const seg = msg as unknown as TranscriptSegment;
        this.options.onSegment?.({ text: seg.text, start_s: seg.start_s, stop_s: seg.stop_s });
      }
      if (msg.type === "error") this.fail(msg.message ?? "Gradium stream error");
      if (msg.type === "final") this.resolveFinal(msg);
    };
    ws.onerror = () => this.fail("Live transcription connection failed");
    ws.onclose = () => {
      if (!this.finalResult) this.fail(this.error ?? "Live transcription connection closed");
    };
  }

  send(pcm: Int16Array): void {
    if (this.failed) return;
    const buf = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) as ArrayBuffer;
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(buf);
    else this.queue.push(buf);
  }

  /** Ends the stream and waits for the full transcript. Null = stream incomplete, use fallback. */
  async finish(timeoutMs = 30000): Promise<VoiceTranscribeResponse | null> {
    if (this.failed) return null;
    if (this.finalResult) return this.finalResult;
    const done = new Promise<VoiceTranscribeResponse | null>((resolve) => {
      this.finalWaiters.push(resolve);
      window.setTimeout(() => {
        this.error = this.error ?? "Timed out waiting for transcript";
        resolve(null);
      }, timeoutMs);
    });
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "stop" }));
    } else {
      this.fail("Live transcription never connected");
    }
    return done;
  }

  private resolveFinal(result: VoiceTranscribeResponse & { complete?: boolean }) {
    if (result.complete === false) {
      this.fail(result.error ?? "Live transcript incomplete");
      return;
    }
    this.finalResult = result;
    this.finalWaiters.forEach((r) => r(result));
    this.finalWaiters = [];
  }

  private fail(message: string) {
    if (this.failed || this.finalResult) return;
    this.failed = true;
    this.error = message;
    this.options.onError?.(message);
    this.queue = [];
    this.finalWaiters.forEach((r) => r(null));
    this.finalWaiters = [];
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
  }
}
