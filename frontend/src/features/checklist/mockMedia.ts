import type { PhotoMotif } from "./mockAnswers";

const MOTIFS: Record<PhotoMotif, { bg: string; art: string }> = {
  roof: {
    bg: "#7dd3fc",
    art: `<rect y="90" width="200" height="60" fill="#65a30d"/>
      <polygon points="20,95 100,35 180,95" fill="#7f1d1d"/>
      <g stroke="#991b1b" stroke-width="1.5">${Array.from({ length: 6 }, (_, i) => `<line x1="${36 + i * 4}" y1="${83 - i * 9}" x2="${164 - i * 4}" y2="${83 - i * 9}"/>`).join("")}</g>
      <rect x="135" y="40" width="10" height="26" fill="#57534e"/>`,
  },
  tile: {
    bg: "#44403c",
    art: Array.from({ length: 3 }, (_, r) =>
      Array.from({ length: 4 }, (_, c) => `<path d="M${10 + c * 48 + (r % 2) * 24} ${20 + r * 40} q12 -14 24 0 q12 14 24 0 v34 h-48 z" fill="#27272a" stroke="#52525b"/>`).join("")
    ).join(""),
  },
  meter: {
    bg: "#e5e7eb",
    art: `<rect x="50" y="20" width="100" height="110" rx="6" fill="#f8fafc" stroke="#475569" stroke-width="2"/>
      <rect x="62" y="40" width="76" height="26" rx="2" fill="#0f172a"/>
      <text x="100" y="58" fill="#4ade80" font-size="13" text-anchor="middle" font-family="monospace">048213.6</text>
      <text x="100" y="86" fill="#334155" font-size="9" text-anchor="middle" font-family="monospace">1.8.0 kWh</text>
      <circle cx="100" cy="108" r="6" fill="#dc2626"/>`,
  },
  cabinet: {
    bg: "#d6d3d1",
    art: `<rect x="40" y="12" width="120" height="126" rx="4" fill="#a16207" stroke="#713f12" stroke-width="2"/>
      ${[0, 1, 2, 3].map((i) => `<circle cx="${66 + i * 22}" cy="44" r="8" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>`).join("")}
      <rect x="58" y="72" width="84" height="40" rx="3" fill="#f1f5f9" stroke="#334155"/>
      <text x="100" y="96" fill="#b45309" font-size="9" text-anchor="middle" font-family="monospace">DIAZED</text>`,
  },
  scaffold: {
    bg: "#bae6fd",
    art: `<rect y="110" width="200" height="40" fill="#4d7c0f"/>
      <rect x="40" y="40" width="120" height="72" fill="#fef3c7" stroke="#a8a29e"/>
      <polygon points="30,42 100,10 170,42" fill="#991b1b"/>
      <g stroke="#f59e0b" stroke-width="2" stroke-dasharray="5 3" fill="none"><rect x="30" y="34" width="140" height="80"/></g>`,
  },
  heating: {
    bg: "#cbd5e1",
    art: `<rect x="60" y="20" width="80" height="110" rx="4" fill="#f8fafc" stroke="#64748b" stroke-width="2"/>
      <rect x="72" y="34" width="56" height="20" fill="#1e293b"/>
      <circle cx="100" cy="90" r="14" fill="#ea580c" opacity="0.8"/>
      <line x1="140" y1="40" x2="180" y2="40" stroke="#78716c" stroke-width="6"/>`,
  },
  nameplate: {
    bg: "#94a3b8",
    art: `<rect x="30" y="35" width="140" height="80" rx="4" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <text x="44" y="58" font-size="11" font-family="monospace" fill="#0f172a">BUDERUS G115</text>
      <text x="44" y="76" font-size="9" font-family="monospace" fill="#334155">Pn 28 kW</text>
      <text x="44" y="92" font-size="9" font-family="monospace" fill="#334155">Bj. 1998</text>`,
  },
  wall: {
    bg: "#e7e5e4",
    art: `${Array.from({ length: 6 }, (_, r) => Array.from({ length: 5 }, (_, c) => `<rect x="${(r % 2) * 20 + c * 42 - 10}" y="${r * 25}" width="40" height="23" fill="#d6d3d1" stroke="#a8a29e"/>`).join("")).join("")}
      <circle cx="100" cy="80" r="18" fill="none" stroke="#dc2626" stroke-width="3" stroke-dasharray="6 4"/>`,
  },
  outdoor: {
    bg: "#bfdbfe",
    art: `<rect y="95" width="200" height="55" fill="#65a30d"/>
      <rect x="0" y="30" width="80" height="80" fill="#fef9c3" stroke="#a8a29e"/>
      <rect x="110" y="80" width="46" height="34" rx="3" fill="#f8fafc" stroke="#475569"/>
      <circle cx="133" cy="97" r="11" fill="none" stroke="#475569" stroke-width="2"/>
      <line x1="80" y1="125" x2="110" y2="125" stroke="#0f172a" stroke-dasharray="3 2"/>`,
  },
  document: {
    bg: "#f1f5f9",
    art: `<rect x="55" y="12" width="90" height="126" rx="3" fill="#ffffff" stroke="#94a3b8"/>
      ${Array.from({ length: 8 }, (_, i) => `<line x1="66" y1="${32 + i * 11}" x2="${i % 3 === 2 ? 110 : 134}" y2="${32 + i * 11}" stroke="#cbd5e1" stroke-width="3"/>`).join("")}
      <path d="M70 124 q10 -12 20 0 t20 0" stroke="#1d4ed8" fill="none" stroke-width="2"/>
      <text x="100" y="26" font-size="8" text-anchor="middle" fill="#dc2626" font-family="sans-serif">PDF</text>`,
  },
  room: {
    bg: "#a8a29e",
    art: `<polygon points="30,20 170,20 150,120 50,120" fill="#e7e5e4"/>
      <polygon points="50,120 150,120 170,148 30,148" fill="#78716c"/>
      <rect x="85" y="60" width="30" height="60" fill="none" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 3"/>`,
  },
};

/** A deterministic placeholder "photo" for a motif, as an SVG data URI. */
export function mockPhotoSrc(motif: PhotoMotif): string {
  const { bg, art } = MOTIFS[motif];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect width="200" height="150" fill="${bg}"/>${art}</svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

/** A pseudo-handwritten signature path seeded by the signer's name. */
export function signaturePath(name: string): string {
  let seed = [...name].reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) >>> 0;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return (seed % 1000) / 1000;
  };
  let d = `M 10 ${30 + rand() * 10}`;
  let x = 10;
  const steps = Math.max(6, Math.min(14, name.length));
  for (let i = 0; i < steps; i++) {
    const dx = 12 + rand() * 10;
    const up = 8 + rand() * 22;
    d += ` q ${dx / 2} ${-up} ${dx} ${(rand() - 0.5) * 10}`;
    x += dx;
  }
  d += ` M 14 ${48 + rand() * 4} L ${Math.min(x, 230)} ${44 + rand() * 6}`;
  return d;
}
