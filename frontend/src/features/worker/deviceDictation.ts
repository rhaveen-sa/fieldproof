import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { SpeechRecognition } from "@capgo/capacitor-speech-recognition";
import type { TranscriptSegment } from "@/lib/types";

/**
 * Phone-native offline dictation (iOS Speech / Android SpeechRecognizer) used when
 * Gradium can't be reached. Native recognizers stop after pauses (and iOS after ~1 min),
 * so we restart them until stop() and turn every finished session into one transcript line.
 */

export type DictationLanguage = "de" | "en";

const LOCALES: Record<DictationLanguage, string> = { de: "de-DE", en: "en-US" };

/** Trade vocabulary to bias the recognizer (iOS contextualStrings). */
const TRADE_TERMS = [
  "Diazed",
  "SLS",
  "HAK",
  "APZ",
  "ZSK",
  "PAS",
  "Eternit",
  "Leerrohr",
  "Steuerbox",
  "Zählerschrank",
  "Hausanschlusskasten",
  "Wallbox",
  "Wärmepumpe",
];

export async function isDeviceDictationAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    return (await SpeechRecognition.available()).available;
  } catch {
    return false;
  }
}

export class DeviceDictation {
  private active = false;
  private readonly language: DictationLanguage;
  private segments: TranscriptSegment[] = [];
  private pending = "";
  private sessionStartedAt = 0;
  private handles: PluginListenerHandle[] = [];
  error: string | null = null;

  /** @param recordingStartedAt epoch ms of the overall recording, so timestamps line up with Gradium's. */
  constructor(
    language: DictationLanguage,
    private readonly recordingStartedAt: number
  ) {
    this.language = language;
  }

  async start(): Promise<boolean> {
    try {
      const perm = await SpeechRecognition.requestPermissions();
      if (perm.speechRecognition !== "granted") {
        this.error = "Speech recognition permission denied";
        return false;
      }
      this.handles.push(
        await SpeechRecognition.addListener("partialResults", (e) => {
          const text =
            e.accumulatedText ?? [e.accumulated, e.matches?.[0]].filter(Boolean).join(" ");
          if (text) this.pending = text;
        }),
        await SpeechRecognition.addListener("listeningState", (e) => {
          const stopped = e.state === "stopped" || e.status === "stopped";
          if (!stopped) return;
          this.commit();
          if (this.active) window.setTimeout(() => void this.listen(), 250);
        })
      );
      this.active = true;
      await this.listen();
      return true;
    } catch (err) {
      this.error = err instanceof Error ? err.message : "Device dictation unavailable";
      await this.teardown();
      return false;
    }
  }

  private async listen(): Promise<void> {
    if (!this.active) return;
    const locale = LOCALES[this.language];
    let onDevice = false;
    try {
      onDevice = (await SpeechRecognition.isOnDeviceRecognitionAvailable({ language: locale })).available;
    } catch {
      /* older OS: fall back to the default recognizer */
    }
    this.sessionStartedAt = Date.now();
    try {
      await SpeechRecognition.start({
        language: locale,
        partialResults: true,
        addPunctuation: true,
        useOnDeviceRecognition: onDevice,
        contextualStrings: TRADE_TERMS,
        keepListeningMs: 10 * 60 * 1000,
        popup: false,
      });
    } catch (err) {
      this.error = err instanceof Error ? err.message : "Device dictation failed";
    }
  }

  private commit(): void {
    const text = this.pending.trim();
    this.pending = "";
    if (!text) return;
    this.segments.push({
      text: text.charAt(0).toUpperCase() + text.slice(1),
      start_s: Math.max(0, (this.sessionStartedAt - this.recordingStartedAt) / 1000),
      stop_s: (Date.now() - this.recordingStartedAt) / 1000,
      source: "device",
    });
  }

  async stop(): Promise<TranscriptSegment[]> {
    this.active = false;
    await SpeechRecognition.stop().catch(() => undefined);
    await new Promise((r) => window.setTimeout(r, 300));
    this.commit();
    await this.teardown();
    return this.segments;
  }

  private async teardown(): Promise<void> {
    this.active = false;
    await Promise.all(this.handles.map((h) => h.remove().catch(() => undefined)));
    this.handles = [];
  }
}
