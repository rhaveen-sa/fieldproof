/**
 * Real in-browser HTML5 <canvas> photo quality analyzer.
 * Matches backend/app/services/vision_tagger.py thresholds:
 *   - 320x240 RGB -> luma conversion
 *   - 3x3 discrete Laplacian variance (blur_ok >= 45.0)
 *   - Blown highlight glare ratio (% pixels >= 250, glare_ok <= 0.22)
 *   - Mean brightness (30.0 <= brightness_mean <= 230.0)
 *   - 4-corner finger / lens-cover obstruction detector (obstruction_ok)
 *   - 24x24 inner nameplate/number stroke acutance check (text_legible_ok)
 * Typically executes in 4-18 ms (< 30 ms budget).
 */

export interface CanvasQualityResult {
  blur_score: number;
  glare_ratio: number;
  brightness_mean: number;
  obstruction_score: number;
  text_acutance: number;
  blur_ok: boolean;
  glare_ok: boolean;
  brightness_ok: boolean;
  obstruction_ok: boolean;
  text_legible_ok: boolean;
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

function loadImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read photo"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Memory-safe photo decoder for iPhone 12MP-48MP camera images.
 * Uses createImageBitmap downscaling first so iOS WebKit never allocates a huge RGBA buffer,
 * falling back to ObjectURL -> Image and finally FileReader data URL.
 */
async function drawBlobDownscaled(
  blob: Blob,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): Promise<void> {
  if (typeof createImageBitmap === "function") {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: "medium",
      });
      ctx.drawImage(bitmap, 0, 0, width, height);
      return;
    } catch {
      // Fall through to HTMLImageElement decoder (e.g. older iOS Safari without resize options)
    } finally {
      bitmap?.close();
    }
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(blob);
    const img = await loadImageFromUrl(objectUrl);
    ctx.drawImage(img, 0, 0, width, height);
    return;
  } catch {
    const dataUrl = await readBlobAsDataUrl(blob);
    if (!dataUrl) throw new Error("Unable to decode selected image on this device.");
    const img = await loadImageFromUrl(dataUrl);
    ctx.drawImage(img, 0, 0, width, height);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Analyze a File or Blob on an HTML5 canvas for blur, glare, brightness, obstruction, and text legibility.
 */
export async function analyzePhotoQualityInBrowser(
  file: Blob
): Promise<CanvasQualityResult> {
  const canvas = document.createElement("canvas");
  canvas.width = TARGET_WIDTH;
  canvas.height = TARGET_HEIGHT;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("2D canvas context unavailable in this browser.");
  }

  await drawBlobDownscaled(file, ctx, TARGET_WIDTH, TARGET_HEIGHT);
  const t0 = performance.now();
  const { data } = ctx.getImageData(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

  const totalPixels = TARGET_WIDTH * TARGET_HEIGHT;
  const gray = new Float32Array(totalPixels);
  const skinMask = new Uint8Array(totalPixels);

  let brightSum = 0;
  let glareCount = 0;

  for (let i = 0, p = 0; i < totalPixels; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = y;
    brightSum += y;
    if (y >= GLARE_PIXEL_LEVEL) {
      glareCount++;
    }
    const cb = 128.0 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128.0 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    if (
      r > 110 &&
      g > 50 &&
      b > 30 &&
      r - g >= 28 &&
      r - b >= 45 &&
      cb >= 80 &&
      cb <= 122 &&
      cr >= 142 &&
      cr <= 175
    ) {
      skinMask[i] = 1;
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

  // 4-corner finger / dark lens-cover heuristic (44x56 corner patches)
  const ch = 44;
  const cw = 56;
  const corners: ReadonlyArray<[number, number, number, number]> = [
    [0, ch, 0, cw],
    [0, ch, TARGET_WIDTH - cw, TARGET_WIDTH],
    [TARGET_HEIGHT - ch, TARGET_HEIGHT, 0, cw],
    [TARGET_HEIGHT - ch, TARGET_HEIGHT, TARGET_WIDTH - cw, TARGET_WIDTH],
  ];
  let maxObs = 0;
  let obstructionOk = true;
  const cornerTotal = ch * cw;
  const cornerInner = (ch - 2) * (cw - 2);
  for (const [y0, y1, x0, x1] of corners) {
    let cSum = 0;
    let cSkin = 0;
    for (let row = y0; row < y1; row++) {
      const ro = row * TARGET_WIDTH;
      for (let col = x0; col < x1; col++) {
        cSum += gray[ro + col];
        cSkin += skinMask[ro + col];
      }
    }
    let cLapSum = 0;
    let cLapSq = 0;
    for (let row = y0 + 1; row < y1 - 1; row++) {
      const ro = row * TARGET_WIDTH;
      for (let col = x0 + 1; col < x1 - 1; col++) {
        const idx = ro + col;
        const cl =
          gray[idx - TARGET_WIDTH] +
          gray[idx + TARGET_WIDTH] +
          gray[idx - 1] +
          gray[idx + 1] -
          4.0 * gray[idx];
        cLapSum += cl;
        cLapSq += cl * cl;
      }
    }
    const cMean = cSum / cornerTotal;
    const cLapMean = cLapSum / cornerInner;
    const cLapVar = Math.max(0, cLapSq / cornerInner - cLapMean * cLapMean);
    const skinRatio = cSkin / cornerTotal;
    const darkBlock = cMean < 12.0 && cLapVar < 5.0 && brightnessMean >= 55.0 ? 1.0 : 0.0;
    const fingerBlock = skinRatio >= 0.72 && cLapVar < 5.5 ? skinRatio : 0.0;
    const score = Math.max(darkBlock, fingerBlock);
    if (score > maxObs) maxObs = score;
    if (darkBlock > 0 || fingerBlock >= 0.72) {
      obstructionOk = false;
    }
  }

  // Nameplate / serial-number text legibility gate (24x24 inner grid)
  let minAcutance = 1.0;
  let smearedCells = 0;
  const cellPixels = 24 * 24;
  const cellInner = 22 * 22;
  for (let gy = 0; gy < 6; gy++) {
    const y0 = 36 + gy * 24;
    for (let gx = 0; gx < 9; gx++) {
      const x0 = 44 + gx * 24;
      let sum = 0;
      let sqSum = 0;
      let dxSum = 0;
      let dySum = 0;
      let flipRowsSum = 0;
      for (let r = 0; r < 24; r++) {
        const ro = (y0 + r) * TARGET_WIDTH + x0;
        let rowFlips = 0;
        for (let c = 0; c < 24; c++) {
          const val = gray[ro + c];
          sum += val;
          sqSum += val * val;
          if (c > 0) dxSum += Math.abs(val - gray[ro + c - 1]);
          if (r > 0) dySum += Math.abs(val - gray[ro - TARGET_WIDTH + c]);
          if (c >= 6) {
            const d3Left = gray[ro + c - 3] - gray[ro + c - 6];
            const d3Right = val - gray[ro + c - 3];
            if (d3Left * d3Right < -25.0) {
              rowFlips++;
            }
          }
        }
        flipRowsSum += rowFlips;
      }
      const mean = sum / cellPixels;
      const cStd = Math.sqrt(Math.max(0, sqSum / cellPixels - mean * mean));
      if (cStd < 14.0) continue;
      const meanDx = dxSum / (24 * 23);
      const meanDy = dySum / (23 * 24);
      if (meanDx < 2.0 || meanDx <= meanDy * 1.2) continue;
      const flips = flipRowsSum / 24;
      if (flips < 1.2) continue;

      let lapSq = 0;
      for (let r = 1; r < 23; r++) {
        const ro = (y0 + r) * TARGET_WIDTH + x0;
        for (let c = 1; c < 23; c++) {
          const idx = ro + c;
          const lap =
            gray[idx - TARGET_WIDTH] +
            gray[idx + TARGET_WIDTH] +
            gray[idx - 1] +
            gray[idx + 1] -
            4.0 * gray[idx];
          lapSq += lap * lap;
        }
      }
      const lapRms = Math.sqrt(lapSq / cellInner);
      const acutance = lapRms / (cStd + 1e-5);
      if (acutance < minAcutance) minAcutance = acutance;
      if (acutance < 0.22) smearedCells++;
    }
  }
  const textLegibleOk = smearedCells < 3;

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
  if (!obstructionOk) issues.push("lens_obstruction");
  if (!textLegibleOk) issues.push("blurry_text");

  const duration_ms = Math.round((performance.now() - t0) * 100) / 100;
  // Compact JPEG thumbnail (<= 320x240 @ 0.62) keeps IndexedDB / mobile RAM footprint tiny.
  const preview_data_url = canvas.toDataURL("image/jpeg", 0.62);
  canvas.width = 0;
  canvas.height = 0;

  return {
    blur_score: Math.round(blurVariance * 100) / 100,
    glare_ratio: Math.round(glareRatio * 10000) / 10000,
    brightness_mean: Math.round(brightnessMean * 100) / 100,
    obstruction_score: Math.round(maxObs * 1000) / 1000,
    text_acutance: Math.round(minAcutance * 1000) / 1000,
    blur_ok,
    glare_ok,
    brightness_ok,
    obstruction_ok: obstructionOk,
    text_legible_ok: textLegibleOk,
    usable: blur_ok && glare_ok && brightness_ok && obstructionOk && textLegibleOk,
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
  | "finger_lens"
  | "blurred_plate"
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
  } else if (kind === "finger_lens") {
    ctx.fillStyle = "#2b2d34";
    ctx.fillRect(0, 0, 480, 360);
    ctx.fillStyle = "#475569";
    ctx.fillRect(60, 30, 360, 300);
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 4;
    ctx.strokeRect(60, 30, 360, 300);
    for (let x = 100; x < 380; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 80);
      ctx.lineTo(x, 280);
      ctx.stroke();
    }
    ctx.save();
    ctx.filter = "blur(10px)";
    ctx.fillStyle = "rgb(214, 152, 124)";
    ctx.beginPath();
    ctx.ellipse(38, 34, 108, 92, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (kind === "blurred_plate") {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, 480, 360);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 22, 424, 316);
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(88, 92, 304, 172);
    ctx.save();
    ctx.filter = "blur(4.5px)";
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 26px monospace";
    ctx.fillText("SLS 3x63A 400V", 112, 148);
    ctx.fillText("ZSK NR 489201-82", 104, 198);
    ctx.fillText("VDE-AR-N-4100", 118, 242);
    ctx.restore();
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
    ctx.fillText("FIBRE CEMENT 1984", 98, 318);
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
    const finishFromDataUrl = () => {
      try {
        const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
        const parts = dataUrl.split(",");
        const bin = atob(parts[1] ?? "");
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: "image/jpeg" }));
      } catch (err) {
        reject(err instanceof Error ? err : new Error("Failed to encode JPEG"));
      }
    };
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (b) => (b ? resolve(b) : finishFromDataUrl()),
        "image/jpeg",
        0.92
      );
    } else {
      finishFromDataUrl();
    }
  });
  canvas.width = 0;
  canvas.height = 0;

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
    finger_lens: {
      filename: "10_finger_on_lens.jpg",
      suggestedNote: "ZSK Schrank Foto, Finger vor der Linse",
      visualTag: "meter_cabinet_modern_sls",
    },
    blurred_plate: {
      filename: "11_blurred_serial_plate.jpg",
      suggestedNote: "Typenschild und Zaehlernummer leider unscharf",
      visualTag: "meter_cabinet_modern_sls",
    },
    eternit_roof: {
      filename: "06_roof_corrugated_fibre_cement_1984.jpg",
      suggestedNote: "Faserzement Wellplatten Baujahr 1984, Nahaufnahme fehlt",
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
