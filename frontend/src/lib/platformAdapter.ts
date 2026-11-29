import { Capacitor } from "@capacitor/core";

export type FieldProofRuntimePlatform =
  | "capacitor-ios"
  | "capacitor-android"
  | "ios-safari"
  | "android-chrome"
  | "desktop-browser";

export interface PlatformCapabilities {
  appId: string;
  platform: FieldProofRuntimePlatform;
  isNative: boolean;
  isIos: boolean;
  isAndroid: boolean;
  isStandalonePwa: boolean;
  supportsServiceWorker: boolean;
  supportsMediaRecorder: boolean;
  supportsSpeechSynthesis: boolean;
  supportsShare: boolean;
}

const APP_ID = "ai.fieldproof.app";

export function detectRuntimePlatform(): FieldProofRuntimePlatform {
  if (typeof window === "undefined") return "desktop-browser";

  if (Capacitor.isNativePlatform()) {
    const nativePlatform = Capacitor.getPlatform();
    if (nativePlatform === "ios") return "capacitor-ios";
    if (nativePlatform === "android") return "capacitor-android";
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const isIosUa =
    /iPhone|iPad|iPod/i.test(ua) ||
    (typeof navigator !== "undefined" &&
      navigator.platform === "MacIntel" &&
      navigator.maxTouchPoints > 1);
  if (isIosUa) return "ios-safari";
  if (/Android/i.test(ua)) return "android-chrome";
  return "desktop-browser";
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  if (Capacitor.isNativePlatform()) return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.("(display-mode: standalone)").matches === true
  );
}

export function getPlatformCapabilities(): PlatformCapabilities {
  const platform = detectRuntimePlatform();
  const isNative = platform === "capacitor-ios" || platform === "capacitor-android";
  const isIos = platform === "capacitor-ios" || platform === "ios-safari";
  const isAndroid = platform === "capacitor-android" || platform === "android-chrome";
  const hasWindow = typeof window !== "undefined";
  const hasNav = typeof navigator !== "undefined";

  return {
    appId: APP_ID,
    platform,
    isNative,
    isIos,
    isAndroid,
    isStandalonePwa: isStandaloneDisplayMode(),
    supportsServiceWorker: !isNative && hasNav && "serviceWorker" in navigator,
    supportsMediaRecorder: hasWindow && typeof MediaRecorder !== "undefined",
    supportsSpeechSynthesis: hasWindow && "speechSynthesis" in window,
    supportsShare: hasNav && typeof navigator.share === "function",
  };
}

export function safeReadStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeWriteStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore restricted sessionStorage
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore restricted localStorage
  }
}

export function safeClearStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function triggerLightHaptic(): void {
  if (typeof navigator === "undefined") return;
  try {
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(12);
    }
  } catch {
    // Ignore on unsupported browsers (iOS Safari)
  }
}

export function resolvePublicAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  const base = import.meta.env.BASE_URL || "/";
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}${clean}`;
}
