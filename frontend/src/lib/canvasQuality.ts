/**
 * Real in-browser HTML5 <canvas> photo quality analyzer.
 * Matches backend/app/services/vision_tagger.py thresholds:
 *   - 320x240 grayscale resize
 *   - 3x3 discrete Laplacian variance (blur_ok >= 45.0)
 *   - Blown highlight glare ratio (% pixels >= 250, glare_ok <= 0.22)
 *   - Mean brightness (30.0 <= brightness_mean <= 230.0)
 * Typically executes in 3-15 ms (< 30 ms budget).
 */

export interface CanvasQualityResult {
  blur_score: number;
  glare_ratio: number;
  brightness_mean: number;
  blur_ok: boolean;
  glare_ok: boolean;
  brightness_ok: boolean;
  usable: boolean;
  issues: string[];
  duration_ms: number;
  preview_data_url: string;
}

const TARGET_WIDTH = 320;
const TARGET_HEIGHT = 240;

const BLUR_THRESHOLD = 45.0;
const GLARE_PIXEL_LEVEL = 250;
const GLARE_RATIO_MAX = 0.22;
const BRIGHTNESS_MIN = 30.0;
const BRIGHTNESS_MAX = 230.0;

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * Analyze a File or Blob on an HTML5 canvas for blur, glare, and brightness.
 */
export async function analyzePhotoQualityInBrowser(
  file: Blob
): Promise<CanvasQualityResult> {
  const img = await loadImageFromBlob(file);
  const t0 = performance.now();

  const canvas = document.createElement("canvas");
  canvas.width = TARGET_WIDTH;
  canvas.height = TARGET_HEIGHT;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("2D canvas context unavailable in this browser.");
  }

  ctx.drawImage(img, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
  const { data } = ctx.getImageData(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

  const totalPixels = TARGET_WIDTH * TARGET_HEIGHT;
  const gray = new Float32Array(totalPixels);

  let brightSum = 0;
  let glareCount = 0;

  for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
    const y = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = y;
    brightSum += y;
    if (y >= GLARE_PIXEL_LEVEL) {
      glareCount++;
    }
  }

  // 3x3 discrete Laplacian convolution on inner pixels: up + down + left + right - 4 * center
  const innerCount = (TARGET_WIDTH - 2) * (TARGET_HEIGHT - 2);
  let lapSum = 0;
  let lapSqSum = 0;

  for (let row = 1; row < TARGET_HEIGHT - 1; row++) {
    const rowOffset = row * TARGET_WIDTH;
    for (let col = 1; col < TARGET_WIDTH - 1; col++) {
      const idx = rowOffset + col;
      const lap =
        gray[idx - TARGET_WIDTH] +
        gray[idx + TARGET_WIDTH] +
        gray[idx - 1] +
        gray[idx + 1] -
        4.0 * gray[idx];
      lapSum += lap;
      lapSqSum += lap * lap;
    }
  }

  const lapMean = lapSum / innerCount;
  const blurVariance = Math.max(0, lapSqSum / innerCount - lapMean * lapMean);
  const glareRatio = glareCount / totalPixels;
  const brightnessMean = brightSum / totalPixels;

  const blur_ok = blurVariance >= BLUR_THRESHOLD;
  const glare_ok = glareRatio <= GLARE_RATIO_MAX;
  const brightness_ok =
    brightnessMean >= BRIGHTNESS_MIN && brightnessMean <= BRIGHTNESS_MAX;

  const issues: string[] = [];
  if (!blur_ok) issues.push("blur");
  if (!glare_ok) issues.push("glare");
  if (!brightness_ok) {
    issues.push(brightnessMean < BRIGHTNESS_MIN ? "too_dark" : "overexposed");
  }

  const duration_ms = Math.round((performance.now() - t0) * 100) / 100;
  const preview_data_url = canvas.toDataURL("image/jpeg", 0.82);

  return {
    blur_score: Math.round(blurVariance * 100) / 100,
    glare_ratio: Math.round(glareRatio * 10000) / 10000,
    brightness_mean: Math.round(brightnessMean * 100) / 100,
    blur_ok,
    glare_ok,
    brightness_ok,
    usable: blur_ok && glare_ok && brightness_ok,
    issues,
    duration_ms,
    preview_data_url,
  };
}

export type SyntheticSampleKind =
  | "diazed_sharp"
  | "cabinet_blurry"
  | "hak_glare"
  | "basement_dark"
  | "eternit_roof"
  | "gas_boiler_tank";

/**
 * Generates a realistic synthetic JPEG File in-browser so demos can run
 * real HTML5 <canvas> quality checks and uploads with zero external files.
 */
export async function createSyntheticDemoPhoto(
  kind: SyntheticSampleKind
): Promise<{ file: File; suggestedNote: string; visualTag: string }> {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context unavailable");
  }

  if (kind === "diazed_sharp") {
    ctx.fillStyle = "#2b2d34";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#7c4a21";
    ctx.fillRect(60, 30, 360, 300);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 4;
    ctx.strokeRect(60, 30, 360, 300);
    for (let i = 0; i < 4; i++) {
      const cx = 135 + i * 70;
      ctx.fillStyle = "#f1f5f9";
      ctx.beginPath();
      ctx.arc(cx, 120, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(cx, 120, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#111827";
    ctx.fillRect(100, 185, 280, 105);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    for (let x = 115; x < 370; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 195);
      ctx.lineTo(x, 280);
      ctx.stroke();
    }
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 20px monospace";
    ctx.fillText("ZSK DIAZED 1978 - NO SLS", 96, 316);
  } else if (kind === "cabinet_blurry") {
    const grad = ctx.createLinearGradient(0, 0, 480, 360);
    grad.addColorStop(0, "#5b6472");
    grad.addColorStop(0.5, "#6b7482");
    grad.addColorStop(1, "#555e6c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "rgba(200, 210, 220, 0.25)";
    ctx.beginPath();
    ctx.arc(240, 180, 95, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "hak_glare") {
    ctx.fillStyle = "#475569";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(80, 40, 320, 280);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(60, 30, 360, 215);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 3;
    ctx.strokeRect(80, 40, 320, 280);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 18px monospace";
    ctx.fillText("HAK COVER FLASH GLARE", 125, 290);
  } else if (kind === "basement_dark") {
    ctx.fillStyle = "#0c0e12";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#161920";
    ctx.fillRect(100, 70, 280, 210);
  } else if (kind === "eternit_roof") {
    ctx.fillStyle = "#64748b";
    ctx.fillRect(0, 0, 480, 360);
    for (let x = 0; x < 480; x += 24) {
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(x, 0, 12, 360);
      ctx.fillStyle = "#334155";
      ctx.fillRect(x + 12, 0, 12, 360);
    }
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(70, 290, 340, 44);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 18px monospace";
    ctx.fillText("ETERNIT CORRUGATED 1984", 98, 318);
  } else {
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(70, 50, 130, 240);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.strokeRect(70, 50, 130, 240);
    ctx.fillStyle = "#0f766e";
    ctx.fillRect(250, 65, 145, 235);
    ctx.strokeRect(250, 65, 145, 235);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px monospace";
    ctx.fillText("160L TANK", 262, 185);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px monospace";
    ctx.fillText("GAS BOILER", 85, 165);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to encode JPEG"))),
      "image/jpeg",
      0.92
    );
  });

  const meta: Record<
    SyntheticSampleKind,
    { filename: string; suggestedNote: string; visualTag: string }
  > = {
    diazed_sharp: {
      filename: "01_meter_cabinet_old_diazed.jpg",
      suggestedNote: "ZSK alt, Diazed Schraubsicherungen auf Holzplatte, kein SLS, kein APZ",
      visualTag: "meter_cabinet_old_diazed_wood_backing",
    },
    cabinet_blurry: {
      filename: "03_meter_cabinet_blurry.jpg",
      suggestedNote: "Zaehlerschrank im dunklen Keller aufgenommen",
      visualTag: "meter_cabinet_modern_sls",
    },
    hak_glare: {
      filename: "04_hak_closed_cover_glare.jpg",
      suggestedNote: "HAK verplombt, Deckel zu, Blitzlicht reflektiert",
      visualTag: "house_connection_box_closed_cover",
    },
    basement_dark: {
      filename: "09_basement_too_dark.jpg",
      suggestedNote: "Keller Beleuchtung defekt, zu dunkel",
      visualTag: "unknown",
    },
    eternit_roof: {
      filename: "06_roof_corrugated_eternit_1984.jpg",
      suggestedNote: "Eternit Wellplatten Baujahr 1984, Nahaufnahme fehlt",
      visualTag: "corrugated_fibre_cement_roof",
    },
    gas_boiler_tank: {
      filename: "07_gas_boiler_with_tank.jpg",
      suggestedNote: "Homeowner says only a small under-sink Durchlauferhitzer, but 160L tank visible",
      visualTag: "gas_boiler_with_tank",
    },
  };

  const entry = meta[kind];
  const file = new File([blob], entry.filename, { type: "image/jpeg" });
  return { file, suggestedNote: entry.suggestedNote, visualTag: entry.visualTag };
}
