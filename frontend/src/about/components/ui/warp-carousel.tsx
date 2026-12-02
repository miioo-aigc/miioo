// Warp Carousel by Louis Studios (https://studios.lou15.com/?ref=21st-code).
// Extended with per-card video textures: set `video` on a WarpCard and its frames are streamed into the card texture.

import * as React from "react";

/** The small graphic under each numeral. */
type WarpCardDetail = "slider" | "ring" | "wave" | "cross" | "none";

/** One card on the ring. */
export interface WarpCard {
  /** Two-line title, top left. Use "\n" for the line break. */
  title: string;
  /** The big thin numeral, for example "25". Ignored on video cards. */
  value: string;
  /** Small superscript unit after the numeral, for example "%". */
  unit?: string;
  /** Small label at the bottom left. */
  footer?: string;
  /** Mesh gradient: 42 colours, a 6 by 7 grid read row by row from the top left. Also the placeholder behind a video until it loads. */
  mesh?: string[];
  /** Numeral fill, left to right. */
  numeral?: [string, string];
  /** Colour of the glow this card casts onto the top and bottom edges while it faces the viewer. */
  glow?: string;
  /** The small graphic under the numeral. */
  detail?: WarpCardDetail;
  /** Detail accent colour. */
  accent?: string;
  /** Labels for the detail. */
  labels?: string[];
  /** Video source. When set, the card shows the video (cover-fit, muted, looping) instead of the numeral. */
  video?: string;
  /** Poster image shown until the video can play. */
  poster?: string;
  /** Prompt shown at the bottom of a video card: one truncated line by default, expands upward on hover. */
  prompt?: string;
}

interface WarpCarouselProps {
  cards?: WarpCard[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  autoplay?: boolean;
  interval?: number;
  step?: number;
  background?: string;
  glow?: string;
  warp?: number;
  /** Vertical layout inside the box. "center": stage centred, glows near the stage edges. "hero": cards sit in the lower two thirds (top third left for overlaid copy), sized to fit, with the glows pinned to the top and bottom edges of the box. */
  align?: "center" | "hero";
  /** Multiplies the card size. Above 1 the stage grows wider than the box, so the outer lens flare is cropped by the edges. */
  scale?: number;
  /** Top/bottom edge glow cast by the facing cards. Defaults to true; set false to remove the coloured glow bands. */
  edgeGlow?: boolean;
  /** Hero layout only: CSS px from the top of the box where the overlaid copy ends. The cards are centred between this line and the bottom glow. Defaults to a third of the box. */
  topInset?: number;
  font?: string;
  seconds?: number;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_FONT =
  '"Inter", "SF Pro Display", "SF Pro Text", -apple-system, BlinkMacSystemFont, system-ui, "Helvetica Neue", Arial, sans-serif';

export const WARP_CAROUSEL_CARDS: WarpCard[] = [
  {
    title: "Motion budget\nper page",
    value: "25",
    unit: "%",
    footer: "Tuned per screen",
    detail: "slider",
    labels: ["Calm", "Lively"],
    numeral: ["#3ad2ff", "#8cf6ff"],
    accent: "#7fe8ff",
    glow: "#12b0e8",
    mesh: ["#022852", "#031e3f", "#031934", "#021831", "#021b36", "#022246", "#022345", "#020e1e", "#01040f", "#000416", "#020b31", "#021c57", "#01172f", "#01010c", "#03001d", "#0a0f4c", "#112383", "#0b36af", "#021142", "#050b47", "#0c2e8f", "#165bd4", "#1675fd", "#167bff", "#03288e", "#0438af", "#0d66e7", "#107eec", "#30afff", "#71dcff", "#0356e8", "#0259ec", "#0945b0", "#001a49", "#3f7c9d", "#d4ffff", "#0365ff", "#0256ea", "#052a87", "#00001f", "#1f4c7b", "#9ee7ff"],
  },
  {
    title: "Loop length\nseconds",
    value: "20",
    unit: "s",
    footer: "Seamless on every loop",
    detail: "cross",
    labels: ["Preview", "in", "out"],
    numeral: ["#e2a6ff", "#fff6ff"],
    accent: "#d9a8ff",
    glow: "#62bce8",
    mesh: ["#4c2d5f", "#3b2245", "#3e285b", "#33204f", "#381844", "#572571", "#644096", "#4f3688", "#8358f6", "#8d54f3", "#5e20ac", "#6e24b7", "#482e6d", "#261b48", "#825bf6", "#d48cff", "#d07bff", "#b359ff", "#2d1837", "#140a1b", "#2c1d66", "#3a2383", "#693bca", "#8b42ef", "#411c5b", "#300753", "#3b006e", "#500f79", "#7e31c1", "#9541f3", "#44245a", "#3f0c69", "#6f15b9", "#d17cff", "#e2a3ff", "#a668ff", "#4b2f60", "#4d2172", "#6819aa", "#9b48dc", "#965dc9", "#7745c4"],
  },
  {
    title: "Frame rate\nsteady",
    value: "95",
    unit: "fps",
    footer: "Smooth on every screen",
    detail: "ring",
    numeral: ["#f4eeb6", "#c4c688"],
    accent: "#f6efc0",
    glow: "#dacbe9",
    mesh: ["#ff623e", "#f57337", "#e49435", "#fba03f", "#ef6b36", "#f14c36", "#f29a3e", "#a0a92e", "#a2ba36", "#fffe65", "#ffd852", "#f2863b", "#a5b12e", "#46821d", "#6a6127", "#b88b44", "#b6bd41", "#c4b838", "#7e9f27", "#3b5a19", "#412c10", "#0d1700", "#255b0c", "#98ad28", "#a5b232", "#3e7c1e", "#002800", "#00300f", "#5b9745", "#c1b833", "#f3983b", "#b3b431", "#6fa31f", "#9bc976", "#edd896", "#fd8c3d", "#ff5f3b", "#ff7d47", "#ffa880", "#ffc1d8", "#ff8d99", "#ff5438"],
  },
  {
    title: "Components\nin the kit",
    value: "72",
    footer: "Made by hand",
    detail: "wave",
    numeral: ["#fffdf8", "#e8603f"],
    accent: "#ff6a3d",
    glow: "#6cc0ea",
    mesh: ["#48001c", "#400119", "#41011d", "#4b021e", "#47021a", "#480019", "#7e0036", "#8c0033", "#4b0120", "#10000c", "#1f010b", "#390116", "#e84396", "#ff568c", "#dc433c", "#0e0705", "#090004", "#2f0213", "#ff9fd9", "#ff6f90", "#a53625", "#190d05", "#050002", "#2f0110", "#ff67b5", "#b11348", "#000000", "#11000c", "#3e021b", "#8a0c31", "#e31771", "#5d0027", "#3a0021", "#620030", "#640627", "#dc184a", "#c10b5f", "#920245", "#ab054f", "#910041", "#650226", "#c01240"],
  },
];

/* ------------------------------------------------------------------ */
/* Geometry: measured from the reference and fitted frame by frame.    */
/* Stage units: the stage is 720 units wide; a card is 256 by 320.     */
/* ------------------------------------------------------------------ */

const CW = 256;
const CH = 320;
const CR = 10;
/** The card is shown 16:9 at unchanged height: the whole scene is stretched horizontally by KX. Geometry stays in the original 256 x 320 units. */
const KX = ((16 / 9) * CH) / CW;
/** Card width in screen-stretched units (texture space). */
const CWT = CW * KX;
const FOCAL = 734.103;
const G = {
  qA: 0.46401,
  XLA: 165.774,
  zA: 35.354,
  psiA: 1.44638,
  a1: 1.31454,
  a2: 1.10948,
  qB: 0.74999,
  XB: 204.525,
  ZB: 355.405,
  bB: 0.69311,
  bE: 0.04614,
  vC: 203.134,
  aC: 229.26,
  kB: 0.01087,
  bP: 0.99129,
  qPR: 1.01828,
  bPL: 1.0092,
  qPL: 1.07139,
};

type Pose = [number, number, number];

/** Pose of a card at ring offset q (0 front, +1 right, -1 left): centre x, depth behind the front plane, yaw. */
function poseAt(q0: number): Pose {
  let q = q0;
  if (Math.abs(q) < 1) q -= G.kB * Math.sin(Math.PI * q) ** 2;
  const s = q < 0 ? -1 : 1;
  const a = Math.abs(q);
  const half = CW / 2;
  if (a <= G.qA) {
    const t = a / G.qA;
    const xl = -half + (G.XLA + half) * Math.pow(t, G.a1);
    const zl = G.zA * t ** 4;
    const psi = G.psiA * Math.pow(t, G.a2);
    return [s * (xl + half * Math.cos(psi)), zl + half * Math.sin(psi), s * psi];
  }
  const dXL = ((G.XLA + half) * G.a1) / G.qA;
  const dZL = (G.zA * 4) / G.qA;
  const dps = (G.psiA * G.a2) / G.qA;
  // hinge (the edge away from the centre)
  let Hx: number;
  let Hz: number;
  if (a <= G.qB) {
    const L = G.qB - G.qA;
    const t = (a - G.qA) / L;
    const hx = G.XLA + CW * Math.cos(G.psiA);
    const hz = G.zA + CW * Math.sin(G.psiA);
    const dhx = dXL - CW * Math.sin(G.psiA) * dps;
    const dhz = dZL + CW * Math.cos(G.psiA) * dps;
    const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
    const h10 = t ** 3 - 2 * t ** 2 + t;
    const h01 = -2 * t ** 3 + 3 * t ** 2;
    const h11 = t ** 3 - t ** 2;
    Hx = h00 * hx + h10 * L * dhx * G.bB + h01 * G.XB + h11 * L * G.vC * G.bE;
    Hz = h00 * hz + h10 * L * dhz * G.bB + h01 * G.ZB;
  } else {
    const d = a - G.qB;
    Hx = G.XB + G.vC * d + G.aC * d * d;
    Hz = G.ZB;
  }
  // yaw finishes later on the outgoing side, as in the reference
  const qP = s < 0 ? G.qPL : G.qPR;
  const bP = s < 0 ? G.bPL : G.bP;
  const LP = qP - G.qA;
  const tp = Math.min(1, (a - G.qA) / LP);
  const psi = (2 * tp ** 3 - 3 * tp ** 2 + 1) * G.psiA + (tp ** 3 - 2 * tp ** 2 + tp) * LP * dps * bP + (-2 * tp ** 3 + 3 * tp ** 2) * Math.PI;
  return [s * (Hx - half * Math.cos(psi)), Hz - half * Math.sin(psi), s * psi];
}

/* Spin curve: ring progress over one autoplay step, in reference frames (30 fps). */
const TK = [0, 3, 6, 8, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 45, 55, 70, 88, 110];
const TB = [0, 0.02175, 0.12069, 0.22549, 0.35493, 0.43254, 0.51436, 0.5952, 0.6751, 0.83199, 0.9709, 1.12669, 1.27958, 1.40975, 1.53561, 1.68385, 1.79183, 1.89191, 1.95233, 2];
const DRIFT = 0.06511; // the ring keeps creeping past rest by this much before the next spin
const REST_PHASE = 81.828; // where reference frame 1 sits inside a step, in frames
const STEP_FRAMES = 110;

const SLOPES = (() => {
  const n = TK.length;
  const h = TK.slice(1).map((x, i) => x - TK[i]);
  const dl = h.map((hi, i) => (TB[i + 1] - TB[i]) / hi);
  const d = new Array(n).fill(0);
  for (let k = 1; k < n - 1; k++) {
    if (dl[k - 1] * dl[k] <= 0) d[k] = 0;
    else {
      const w1 = 2 * h[k] + h[k - 1];
      const w2 = h[k] + 2 * h[k - 1];
      d[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k]);
    }
  }
  const v = (dl[0] + dl[n - 2]) / 2;
  d[0] = v;
  d[n - 1] = v;
  return d;
})();

/** Normalised spin curve over 110 reference frames: 0 at the start, 1 at the end, with the reference's slow creep at both ends. */
function spin(frames: number): number {
  if (frames <= 0) return 0;
  if (frames >= STEP_FRAMES) return 1;
  let i = 0;
  while (i < TK.length - 2 && frames > TK[i + 1]) i++;
  const h = TK[i + 1] - TK[i];
  const t = (frames - TK[i]) / h;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  return (h00 * TB[i] + h10 * h * SLOPES[i] + h01 * TB[i + 1] + h11 * h * SLOPES[i + 1]) / 2;
}

/** The spin curve fitted into `n` frames: the fast part keeps its timing, only the slow tail stretches. */
function spinN(frames: number, n: number): number {
  if (n <= STEP_FRAMES + 0.5) return spin((frames * STEP_FRAMES) / Math.max(1, n));
  const knee = 80;
  if (frames <= knee) return spin(frames);
  return spin(knee + ((frames - knee) * (STEP_FRAMES - knee)) / (n - knee));
}

const LEAD = (STEP_FRAMES - REST_PHASE) / 30;

/** Ring progress for pure autoplay at time t (seconds) after mount, starting on card `start`. Matches the live loop. */
function autoplayProgress(t: number, start: number, step: number, interval: number): number {
  if (t < LEAD) return start - step + DRIFT + step * spin(REST_PHASE + t * 30);
  const k = Math.floor((t - LEAD) / interval);
  const tau = (t - LEAD - k * interval) * 30;
  return start + k * step + DRIFT + step * spinN(tau, interval * 30);
}

/* ------------------------------------------------------------------ */
/* Colour helpers                                                      */
/* ------------------------------------------------------------------ */

function parseColor(c: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const s = (c || "").trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length <= 4) h = h.split("").map((x) => x + x).join("");
    const n = parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (m) {
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map((x) => parseFloat(x));
    return [p[0] || 0, p[1] || 0, p[2] || 0];
  }
  if (typeof document !== "undefined" && s) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d");
    if (cx) {
      cx.fillStyle = s;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    }
  }
  return fallback;
}

function rgba(c: [number, number, number], a: number) {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
}

/* ------------------------------------------------------------------ */
/* Card painter                                                        */
/* ------------------------------------------------------------------ */

function bspline(t: number, out: number[]) {
  const it = 1 - t;
  out[0] = (it * it * it) / 6;
  out[1] = (3 * t * t * t - 6 * t * t + 4) / 6;
  out[2] = (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
  out[3] = (t * t * t) / 6;
}

function meshGrid(mesh: string[] | undefined): [number, number, number][] {
  const fallback = ["#1d1d3a", "#3b2f8f", "#2a6fd6", "#0d0d24"];
  const src = mesh && mesh.length ? mesh : fallback;
  const cols = src.map((c) => parseColor(c));
  const out: [number, number, number][] = [];
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 6; i++) {
      if (cols.length === 42) out.push(cols[j * 6 + i]);
      else {
        const k = Math.min(cols.length - 1, Math.round(((j * 6 + i) / 41) * (cols.length - 1)));
        out.push(cols[k]);
      }
    }
  return out;
}

function paintMesh(ctx: CanvasRenderingContext2D, w: number, h: number, mesh: string[] | undefined) {
  const grid = meshGrid(mesh);
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const wx = new Float32Array(w * 4);
  const ix = new Int32Array(w * 4);
  const tmp = [0, 0, 0, 0];
  for (let x = 0; x < w; x++) {
    const u = ((x + 0.5) / w) * 5;
    const i = Math.floor(u);
    bspline(u - i, tmp);
    for (let k = 0; k < 4; k++) {
      wx[x * 4 + k] = tmp[k];
      ix[x * 4 + k] = Math.min(5, Math.max(0, i - 1 + k));
    }
  }
  const row = new Float32Array(6 * 3);
  let seed = 1234567;
  for (let y = 0; y < h; y++) {
    const v = ((y + 0.5) / h) * 6;
    const j = Math.floor(v);
    bspline(v - j, tmp);
    row.fill(0);
    for (let k = 0; k < 4; k++) {
      const jj = Math.min(6, Math.max(0, j - 1 + k));
      const wy = tmp[k];
      for (let i = 0; i < 6; i++) {
        const c = grid[jj * 6 + i];
        row[i * 3] += c[0] * wy;
        row[i * 3 + 1] += c[1] * wy;
        row[i * 3 + 2] += c[2] * wy;
      }
    }
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = 0; k < 4; k++) {
        const wgt = wx[x * 4 + k];
        const i3 = ix[x * 4 + k] * 3;
        r += row[i3] * wgt;
        g += row[i3 + 1] * wgt;
        b += row[i3 + 2] * wgt;
      }
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const n = (seed / 0x7fffffff - 0.5) * 1.6;
      const o = (y * w + x) * 4;
      d[o] = r + n;
      d[o + 1] = g + n;
      d[o + 2] = b + n;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function fontStr(weight: number, px: number, family: string) {
  return `${weight} ${px}px ${family}`;
}

/** Font size whose digit cap height equals `cap` pixels. */
function sizeForCap(ctx: CanvasRenderingContext2D, weight: number, family: string, cap: number, sample = "0") {
  ctx.font = fontStr(weight, 100, family);
  const m = ctx.measureText(sample);
  const asc = m.actualBoundingBoxAscent || 71;
  return (cap / asc) * 100;
}

/** Any drawable image source with a known size (video frame or poster). */
type Frame = { el: CanvasImageSource; w: number; h: number };

function drawCover(ctx: CanvasRenderingContext2D, f: Frame) {
  const s = Math.max(CWT / f.w, CH / f.h);
  const dw = f.w * s;
  const dh = f.h * s;
  ctx.drawImage(f.el, (CWT - dw) / 2, (CH - dh) / 2, dw, dh);
}

/** Title and footer, drawn over the card at stage scale (the context is already scaled by k). */
function paintLabels(ctx: CanvasRenderingContext2D, card: WarpCard, family: string) {
  const white: [number, number, number] = [255, 255, 255];
  const small = sizeForCap(ctx, 300, family, 7.9, "H");
  ctx.font = fontStr(300, small, family);
  ctx.fillStyle = rgba(white, 0.9);
  const lines = (card.title || "").split("\n").filter(Boolean);
  lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, 17, 37 + i * 14));
  if (card.footer) {
    ctx.fillStyle = rgba(white, 0.88);
    ctx.fillText(card.footer, 17, 295);
  }
}

/** Wrap `text` to `maxW` px (ctx.font must be set): break anywhere in CJK, keep Latin words whole. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const segs = text.match(/[⺀-鿿　-〿＀-￯가-힯]|[^\s⺀-鿿　-〿＀-￯가-힯]+|\s+/g) || [];
  const lines: string[] = [];
  let line = "";
  for (const seg of segs) {
    if (line === "" || ctx.measureText(line + seg).width <= maxW) {
      line += seg;
      continue;
    }
    lines.push(line.replace(/\s+$/, ""));
    line = /\s/.test(seg) ? "" : seg;
  }
  if (line.trim() !== "") lines.push(line.replace(/\s+$/, ""));
  return lines.length ? lines : [""];
}

/** Trim `text` with a trailing ellipsis so it fits one line of `maxW` px (ctx.font must be set). */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
  return s.replace(/\s+$/, "") + "…";
}

/**
 * Bottom prompt on a video card. Collapsed (reveal 0) it shows one truncated line; as `reveal` goes to 1 the
 * block slides up and the remaining lines fade in — the hover reveal used on the Feature01 cards, drawn into
 * the card texture so it survives the card's flip. Coordinates are the stretched card space (CWT x CH).
 */
function paintPrompt(ctx: CanvasRenderingContext2D, prompt: string, family: string, reveal: number) {
  const padX = 18;
  const padBottom = 18;
  const maxW = CWT - 2 * padX;
  const px = sizeForCap(ctx, 350, family, 7, "H");
  const lineH = px * 1.34;
  ctx.font = fontStr(350, px, family);
  ctx.textBaseline = "alphabetic";
  const lines = wrapText(ctx, prompt, maxW);
  const r = Math.max(0, Math.min(1, reveal));

  // Collapsed: a single truncated line with a slim scrim behind it.
  if (lines.length <= 1 || r < 0.015) {
    const text = lines.length > 1 ? ellipsize(ctx, prompt, maxW) : lines[0];
    const top = CH - padBottom - lineH * 1.15;
    const sc = ctx.createLinearGradient(0, top, 0, CH);
    sc.addColorStop(0, "rgba(0,0,0,0)");
    sc.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = sc;
    ctx.fillRect(0, top, CWT, CH - top);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(text, padX, CH - padBottom);
    return;
  }

  // Expanded: whole block rises by (n-1) line heights at reveal 1; lines fade in as they emerge.
  const slideUp = (lines.length - 1) * lineH * r;
  const firstBaseline = CH - padBottom - slideUp;
  const scrimTop = firstBaseline - lineH * 1.05;
  const sc = ctx.createLinearGradient(0, scrimTop, 0, CH);
  sc.addColorStop(0, "rgba(0,0,0,0)");
  sc.addColorStop(0.25, "rgba(0,0,0,0.45)");
  sc.addColorStop(1, "rgba(0,0,0,0.72)");
  ctx.fillStyle = sc;
  ctx.fillRect(0, scrimTop, CWT, CH - scrimTop);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, scrimTop - 1, CWT, CH - padBottom + lineH * 0.3 - (scrimTop - 1));
  ctx.clip();
  lines.forEach((ln, i) => {
    const baseline = firstBaseline + i * lineH;
    if (baseline > CH - padBottom + 0.5) return;
    const alpha = i === 0 ? 0.92 : 0.9 * Math.max(0, Math.min(1, (slideUp - (i - 1) * lineH) / lineH));
    if (alpha <= 0.01) return;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillText(ln, padX, baseline);
  });
  ctx.restore();
}

function paintCard(cv: HTMLCanvasElement, card: WarpCard, family: string, frame?: Frame | null, reveal = 0) {
  const w = cv.width;
  const h = cv.height;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const k = w / CWT;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // video cards: the video (or its poster) fills the card, the mesh is only the placeholder
  if (card.video) {
    if (frame) {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      drawCover(ctx, frame);
      const sc = ctx.createLinearGradient(0, 0, 0, CH);
      sc.addColorStop(0, "rgba(0,0,0,0.38)");
      sc.addColorStop(0.28, "rgba(0,0,0,0)");
      sc.addColorStop(0.78, "rgba(0,0,0,0)");
      sc.addColorStop(1, "rgba(0,0,0,0.42)");
      ctx.fillStyle = sc;
      ctx.fillRect(0, 0, CWT, CH);
    } else {
      paintMesh(ctx, w, h, card.mesh);
      ctx.setTransform(k, 0, 0, k, 0, 0);
    }
    ctx.textBaseline = "alphabetic";
    // bottom prompt (one line, expands upward on hover)
    if (card.prompt) paintPrompt(ctx, card.prompt, family, reveal);
    return;
  }

  paintMesh(ctx, w, h, card.mesh);
  // the numeral layouts were drawn for a 256 wide card: centre them on the wider card
  ctx.setTransform(k, 0, 0, k, ((CWT - CW) / 2) * k, 0);
  ctx.textBaseline = "alphabetic";
  const white: [number, number, number] = [255, 255, 255];
  const accent = parseColor(card.accent || "#ffffff");

  paintLabels(ctx, card, family);

  // numeral
  const big = sizeForCap(ctx, 300, family, 50);
  const unitPx = big * 0.31;
  ctx.font = fontStr(300, big, family);
  const value = card.value || "";
  const vw = ctx.measureText(value).width;
  ctx.font = fontStr(300, unitPx, family);
  const uw = card.unit ? ctx.measureText(card.unit).width + 4 : 0;
  const detail = card.detail || "none";
  const centre = detail === "wave" ? 112 : detail === "cross" ? 106 : 127;
  const x0 = centre - (vw + uw) / 2 + (detail === "cross" ? uw / 2 : 0);
  const n0 = parseColor((card.numeral && card.numeral[0]) || "#ffffff");
  const n1 = parseColor((card.numeral && card.numeral[1]) || "#ffffff");
  const grad = ctx.createLinearGradient(x0, 0, x0 + vw, 0);
  grad.addColorStop(0, rgba(n0, 1));
  grad.addColorStop(1, rgba(n1, 1));

  // detail under the numeral (drawn first so the numeral sits on top)
  if (detail === "ring") {
    const cx0 = 126;
    const cy0 = 156;
    for (let i = 0; i < 132; i++) {
      const a = (i / 132) * Math.PI * 2 - Math.PI / 2;
      const seedLen = 0.5 + 0.5 * Math.sin(i * 12.9898) * Math.sin(i * 4.1414 + 1.3);
      const top = 0.5 + 0.5 * Math.cos(a + Math.PI / 2);
      const len = 4 + 4.5 * Math.abs(seedLen) + 2 * top;
      const fade = 0.22 + 0.5 * top * top;
      ctx.strokeStyle = rgba(accent, fade);
      ctx.lineWidth = 1.0 + 0.7 * top;
      const r1 = 68;
      ctx.beginPath();
      ctx.moveTo(cx0 + Math.cos(a) * r1, cy0 + Math.sin(a) * r1);
      ctx.lineTo(cx0 + Math.cos(a) * (r1 + len), cy0 + Math.sin(a) * (r1 + len));
      ctx.stroke();
    }
  } else if (detail === "slider") {
    const pct = Math.max(0, Math.min(100, parseFloat(value) || 0)) / 100;
    const xa = 24;
    const xb = 232;
    const y = 197.5;
    const kx = xa + 4 + (xb - xa - 8) * pct * 0.86;
    const lg = ctx.createLinearGradient(xa, 0, xb, 0);
    lg.addColorStop(0, rgba(accent, 0.15));
    lg.addColorStop(Math.max(0.01, (kx - xa) / (xb - xa)), rgba(accent, 0.85));
    lg.addColorStop(1, rgba(accent, 0.35));
    ctx.fillStyle = lg;
    ctx.fillRect(xa, y - 0.6, xb - xa, 1.2);
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.95);
    ctx.shadowBlur = 9 * k;
    ctx.fillStyle = rgba(white, 1);
    ctx.beginPath();
    ctx.arc(kx, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const lab = card.labels || [];
    const lpx = sizeForCap(ctx, 400, family, 5.2, "H");
    ctx.font = fontStr(400, lpx, family);
    ctx.fillStyle = rgba(white, 0.6);
    if (lab[0]) ctx.fillText(lab[0], 14, 208);
    if (lab[1]) {
      ctx.textAlign = "right";
      ctx.fillText(lab[1], 230, 208);
      ctx.textAlign = "left";
    }
  } else if (detail === "wave") {
    ctx.fillStyle = "rgba(20, 0, 8, 0.32)";
    ctx.beginPath();
    ctx.arc(27, 157, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(white, 0.75);
    ctx.lineWidth = 0.9;
    const plus = (px: number, py: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r, py);
      ctx.moveTo(px, py - r);
      ctx.lineTo(px, py + r);
      ctx.stroke();
    };
    plus(27, 157, 3);
    plus(199, 157, 3);
    for (let i = 0; i < 56; i++) {
      const x = 43 + i * 3;
      const r1 = Math.abs(Math.sin(i * 1.7 + 0.4) * Math.cos(i * 0.53));
      const hh = 1.5 + 6.5 * r1;
      const mark = i === 23;
      ctx.fillStyle = mark ? rgba(accent, 0.95) : rgba(white, 0.3);
      ctx.fillRect(x, 204 - (mark ? 8 : hh), mark ? 1.4 : 0.9, mark ? 16 : hh * 2);
    }
  } else if (detail === "cross") {
    ctx.fillStyle = rgba(white, 0.28);
    ctx.fillRect(105.5, 66, 0.8, 182);
    ctx.fillRect(12, 156.5, 186, 0.8);
    const lab = card.labels || [];
    // ghost numeral
    ctx.font = fontStr(300, big * 0.72, family);
    ctx.fillStyle = rgba(white, 0.07);
    ctx.textAlign = "center";
    ctx.fillText(String(Math.max(0, (parseFloat(value) || 0) - 8)), 106, 122);
    ctx.textAlign = "left";
    const badge = (x: number, y: number, t: string) => {
      ctx.fillStyle = "rgba(10, 0, 30, 0.35)";
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(white, 0.7);
      ctx.font = fontStr(500, 4.2, family);
      ctx.textAlign = "center";
      ctx.fillText(t, x, y + 1.5);
      ctx.textAlign = "left";
    };
    if (lab[1]) badge(28, 137, lab[1]);
    if (lab[2]) badge(181, 170, lab[2]);
    if (lab[0]) {
      ctx.font = fontStr(400, 5.2, family);
      const tw = ctx.measureText(lab[0]).width;
      const px = 208 - tw - 10;
      ctx.fillStyle = rgba(white, 0.1);
      ctx.beginPath();
      ctx.roundRect(px, 25, tw + 10, 11, 3);
      ctx.fill();
      ctx.fillStyle = rgba(white, 0.55);
      ctx.fillText(lab[0], px + 5, 32.5);
    }
  }

  ctx.save();
  ctx.shadowColor = rgba(n1, 0.35);
  ctx.shadowBlur = 10 * k;
  ctx.font = fontStr(300, big, family);
  ctx.fillStyle = grad;
  ctx.fillText(value, x0, 186);
  if (card.unit) {
    ctx.font = fontStr(300, unitPx, family);
    ctx.fillStyle = rgba(n1, 1);
    ctx.fillText(card.unit, x0 + vw + 4, 186 - 50 + unitPx * 0.72);
  }
  ctx.restore();
}

/**
 * The glow a card casts above and below the ring, as one whole soft ellipse: [centre u, half width, strength].
 */
function glowShape(pose: Pose): [number, number, number] {
  const [px, pz, ps] = pose;
  const c = Math.cos(ps);
  const sn = Math.sin(ps);
  if (c <= 0.02) return [0, 1, 0];
  const A = px;
  const B = FOCAL + pz;
  const tNear = B - 0.5 * CW * Math.abs(sn);
  let m = 0;
  let mx = 0;
  let mxx = 0;
  for (let u = -360; u <= 360; u += 3) {
    const h = Math.exp(-((Math.abs(u - 9) / 138) ** 4));
    if (h < 0.003) continue;
    const k = u / 1.8 / FOCAL;
    const den = sn * k - c;
    if (Math.abs(den) < 1e-4) continue;
    const s = (A - B * k) / den;
    const t = B + s * sn;
    if (t < 4) continue;
    if ((u / 1.8 / FOCAL) * t * sn - t * c >= 0) continue;
    const dsdk = (B * c - A * sn) / (den * den);
    const soft = Math.min(Math.abs(dsdk / FOCAL) * 2.2, 40) + 0.5;
    const cov = Math.max(0, Math.min(1, (CW * 0.5 - Math.abs(s)) / soft + 0.5));
    if (cov <= 0) continue;
    const near = Math.min(1, FOCAL / t);
    const rel = Math.exp(-((Math.max(t - tNear, 0) / 36) ** 1.5));
    const w = cov * near * near * rel * c * h;
    m += w;
    mx += w * u;
    mxx += w * u * u;
  }
  if (m < 0.5) return [0, 1, 0];
  const mu = mx / m;
  const sd = Math.sqrt(Math.max(1, mxx / m - mu * mu));
  // exp(-(x/r)^4) has standard deviation 0.581 r and area 1.813 r
  const r = Math.max(6, sd / 0.581);
  return [mu, r, (m * 3) / (1.813 * r)];
}

/* ------------------------------------------------------------------ */
/* WebGL renderer                                                      */
/* ------------------------------------------------------------------ */

const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray uTex;
uniform vec2 uRes;
uniform float uUnit;
uniform vec4 uPose[8];
uniform vec3 uGlowCol[8];
uniform vec3 uGlowShape[8];
uniform vec3 uBg;
uniform float uWarp;
uniform float uMix;
uniform float uCy;
uniform float uHalfH;
uniform float uGlowTop;
uniform float uGlowBot;
out vec4 outColor;

const float F = ${FOCAL.toFixed(2)};
const float CW = ${CW.toFixed(1)};
const float CH = ${CH.toFixed(1)};
const float CR = ${CR.toFixed(1)};
const float KX = ${KX.toFixed(5)};

// horizontal lens: output |u| -> source |u|. Past the start of the flare the slope collapses and then
// turns back, so the outer flare is a hugely stretched (and folded) strip of the card just past |u| = 232
float lensH(float a){
  if (a <= 232.0) return a;
  float k[9] = float[9](232.0, 238.0, 245.0, 253.0, 262.0, 275.0, 295.0, 325.0, 360.0);
  float d[9] = float[9](1.1759, 1.0671, 1.0156, 1.0965, 0.6487, 0.2700, -0.1991, -0.4782, -0.0318);
  float s = 232.0;
  for (int i = 0; i < 8; i++){
    if (a <= k[i]) break;
    float x = min(a, k[i+1]);
    float t = (x - k[i]) / (k[i+1] - k[i]);
    s += (x - k[i]) * mix(1.0, mix(d[i], d[i+1], t * 0.5), uWarp);
  }
  if (a > 360.0) s += (a - 360.0) * mix(1.0, d[8], uWarp);
  return s;
}
float lensS(float a){
  float t = clamp((a - 262.0) / 93.0, 0.0, 2.0);
  return 1.0 + uWarp * (0.42 * pow(t, 1.5) + 0.045 * smoothstep(320.0, 360.0, a));
}

float sdRound(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// premultiplied colour of one card along a source ray
vec4 shadeCard(vec4 pose, vec2 ps, float fx, float fy, out float depth){
  depth = 1e9;
  if (pose.w < 0.0) return vec4(0.0);
  float k = ps.x / F;
  float c = cos(pose.z), sn = sin(pose.z);
  float den = sn * k - c;
  if (abs(den) < 1e-5) return vec4(0.0);
  float A = pose.x, B = F + pose.y;
  float s = (A - B * k) / den;
  float t = B + s * sn;
  if (t < 4.0) return vec4(0.0);
  float y = t * ps.y / F;
  float dsdk = (B * c - A * sn) / (den * den);
  float fs = min(abs(dsdk / F) * fx, 48.0);
  float fyc = min(t / F * fy, 48.0);
  // the scene is stretched horizontally by KX, so measure the outline in stretched card space:
  // that keeps the 16:9 card's corners circular (radius CR) instead of stretched ellipses
  vec2 p = vec2(s * KX, y);
  vec2 hb = vec2(CW * KX, CH) * 0.5;
  float d = sdRound(p, hb, CR);
  vec2 q = abs(p) - hb + CR;
  vec2 n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  if (q.x > 0.0 && q.y > 0.0) n = normalize(q);
  float fp = length(vec2(fs * KX * n.x, fyc * n.y)) + 1e-4;
  if (d > fp) return vec4(0.0);
  float cov = clamp(0.5 - d / fp, 0.0, 1.0);
  if (cov <= 0.0) return vec4(0.0);
  vec2 uv = vec2(s / CW + 0.5, 0.5 - y / CH);
  vec4 tex = textureGrad(uTex, vec3(uv, pose.w), vec2(fs / CW, 0.0), vec2(0.0, fyc / CH));
  depth = t;
  return vec4(tex.rgb, 1.0) * cov;
}

vec4 scene(vec2 ps, float fx, float fy, int base){
  vec4 col[4];
  float dep[4];
  for (int i = 0; i < 4; i++) col[i] = shadeCard(uPose[base + i], ps, fx, fy, dep[i]);
  // sort by depth (4 entries)
  for (int i = 0; i < 3; i++)
    for (int j = 0; j < 3; j++)
      if (j < 3 - i && dep[j] > dep[j+1]) {
        float td = dep[j]; dep[j] = dep[j+1]; dep[j+1] = td;
        vec4 tc = col[j]; col[j] = col[j+1]; col[j+1] = tc;
      }
  vec4 acc = vec4(0.0);
  for (int i = 0; i < 4; i++) acc += (1.0 - acc.a) * col[i];
  return acc;
}

// the top and bottom glows: every card that faces the viewer lays one whole soft ellipse of its glow
// colour (centre, half width and strength come from glowShape on the CPU)
vec4 glowAt(vec2 pu, float halfH, int base){
  vec4 sum = vec4(0.0);
  float gH = min(halfH, 288.0);
  float dy = min(abs(uGlowTop - pu.y), abs(pu.y - uGlowBot));
  if (dy > 40.0) return sum;
  for (int i = 0; i < 4; i++){
    vec3 sh = uGlowShape[base + i];
    if (sh.z <= 0.0) continue;
    float E = exp(-pow(abs(pu.x - sh.x) / sh.y, 4.0));
    if (E < 0.002) continue;
    float v = exp(-pow(dy / (18.5 * (0.45 + 0.55 * sqrt(E))), 3.0));
    float w = sh.z * E * v;
    sum += vec4(uGlowCol[base + i] * w, w);
  }
  return sum;
}

vec3 stage(vec2 pu, float halfH, int base){
  vec4 g = glowAt(pu, halfH, base);
  if (g.a <= 0.0) return uBg;
  float I = clamp(g.a, 0.0, 1.0);
  vec3 drop = uBg - g.rgb / g.a;
  return uBg - drop * pow(vec3(I), vec3(0.8, 1.6, 1.0));
}

vec3 render(vec2 pu, float halfH, int base){
  float au = min(abs(pu.x), 360.0);
  float pxy = 1.0 / uUnit;
  float pxx = pxy / KX;
  vec3 bg = stage(pu, halfH, base);
  if (au < 236.0 || uWarp <= 0.0) {
    vec4 c = scene(pu, pxx, pxy, base);
    return c.rgb + (1.0 - c.a) * bg;
  }
  float e = 0.064 * uWarp * smoothstep(275.0, 360.0, au);
  float S0 = lensS(au);
  float sg = pu.x < 0.0 ? -1.0 : 1.0;
  float blur = 1.0 + 30.0 * pow(smoothstep(240.0, 340.0, au), 1.5) * uWarp;
  float fyb = 1.0 + 15.0 * smoothstep(280.0, 352.0, au) * uWarp;
  float gain = 1.0 + 0.17 * smoothstep(285.0, 350.0, au) * uWarp;
  vec3 acc;
  for (int ch = 0; ch < 3; ch++){
    float off = uWarp * (ch == 0 ? -20.92 : (ch == 1 ? 0.0 : 11.91));
    float h = lensH(au) + off * smoothstep(289.8, 344.9, au);
    float h0 = lensH(au - 0.5) + off * smoothstep(289.8, 344.9, au - 0.5);
    float h1 = lensH(au + 0.5) + off * smoothstep(289.8, 344.9, au + 0.5);
    float fx = pxx * max(abs(h1 - h0), 0.02) * blur;
    float S = S0 * (ch == 0 ? 1.0 + e : (ch == 1 ? 1.0 : 1.0 - e));
    vec4 c = scene(vec2(sg * h, pu.y / S), fx, pxy / S * fyb, base);
    c.rgb = min(c.rgb * gain, vec3(c.a));
    acc[ch] = (c.rgb + (1.0 - c.a) * bg)[ch];
  }
  return acc;
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 pu = vec2((fc.x - 0.5 * uRes.x) / (uUnit * KX), (fc.y - uCy) / uUnit);
  float halfH = uHalfH;
  vec3 col = render(pu, halfH, 0);
  if (uMix > 0.0) col = mix(col, render(pu, halfH, 4), uMix);
  outColor = vec4(col, 1.0);
}`;

interface GLState {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  tex: WebGLTexture;
  loc: Record<string, WebGLUniformLocation | null>;
  layers: number;
  texW: number;
  aniso: { TEXTURE_MAX_ANISOTROPY_EXT: number } | null;
}

function createGL(canvas: HTMLCanvasElement): GLState | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT);
  const fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(prog));
    return null;
  }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture()!;
  const loc: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ["uTex", "uRes", "uUnit", "uPose", "uGlowCol", "uGlowShape", "uBg", "uWarp", "uMix", "uCy", "uHalfH", "uGlowTop", "uGlowBot"]) loc[n] = gl.getUniformLocation(prog, n);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic") as GLState["aniso"];
  return { gl, prog, tex, loc, layers: 0, texW: 0, aniso };
}

function uploadCards(st: GLState, canvases: HTMLCanvasElement[]) {
  const { gl, tex } = st;
  const w = canvases[0].width;
  const h = canvases[0].height;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, w, h, canvases.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  canvases.forEach((cv, i) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (st.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, st.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  st.layers = canvases.length;
  st.texW = w;
}

/** Re-upload only the layers whose canvas changed (video frames), then rebuild the mip chain once. */
function updateLayers(st: GLState, canvases: HTMLCanvasElement[], layers: number[]) {
  if (!layers.length) return;
  const { gl, tex } = st;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  for (const i of layers) {
    const cv = canvases[i];
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, cv.width, cv.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}

/* ------------------------------------------------------------------ */
/* Canvas 2D fallback: per-strip affine approximation, no lens blur.   */
/* ------------------------------------------------------------------ */

function drawFallback(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  unit: number,
  poses: { pose: Pose; layer: number }[],
  canvases: HTMLCanvasElement[],
  bg: string,
  glows: [number, number, number][],
  cy: number,
  topY: number,
  botY: number,
  glowOn = true,
) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  for (const p of glowOn ? poses : []) {
    if (p.layer < 0) continue;
    const [mu, r, amp] = glowShape(p.pose);
    const a = Math.min(1, amp) * 0.9;
    if (a < 0.01) continue;
    const rx = r * 1.35 * unit * KX;
    const col = glows[p.layer] || [127, 208, 240];
    const rgb = `${col[0]}, ${col[1]}, ${col[2]}`;
    for (const yy of [topY, botY]) {
      ctx.save();
      ctx.translate(w / 2 + mu * unit * KX, yy);
      ctx.scale(1, (20 * unit) / rx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, `rgba(${rgb}, ${a})`);
      rg.addColorStop(0.55, `rgba(${rgb}, ${a * 0.55})`);
      rg.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    }
  }
  const proj = (X: number, Zb: number, Y: number) => {
    const D = FOCAL + Zb;
    return [w / 2 + ((X * FOCAL) / D) * unit * KX, cy - ((Y * FOCAL) / D) * unit];
  };
  const items = poses
    .filter((p) => p.layer >= 0)
    .map((p) => ({ ...p, depth: p.pose[1] }))
    .sort((a, b) => b.depth - a.depth);
  const strips = 32;
  const eps = 1.5 / Math.max(unit, 0.25);
  const half = CW / 2;
  const edgeY = (sv: number) => {
    const rc = CR / KX; // corner radius along the card's (unstretched) width
    const dx = Math.abs(sv) - (half - rc);
    if (dx <= 0) return CH / 2;
    return CH / 2 - CR + Math.sqrt(Math.max(0, CR * CR - (Math.min(dx, rc) * KX) ** 2));
  };
  for (const it of items) {
    const [cx, zb, psi] = it.pose;
    const cv = canvases[it.layer];
    if (!cv) continue;
    const tpu = cv.width / CW;
    const cs = Math.cos(psi);
    const sn = Math.sin(psi);
    const at = (sv: number, y: number) => proj(cx + sv * cs, zb + sv * sn, y);
    for (let i = 0; i < strips; i++) {
      const s0 = -half + (CW * i) / strips - (i > 0 ? eps : 0);
      const s1 = -half + (CW * (i + 1)) / strips + (i < strips - 1 ? eps : 0);
      if (FOCAL + zb + s0 * sn < 10 || FOCAL + zb + s1 * sn < 10) continue;
      const n = Math.abs(s0) > half - CR - 1 || Math.abs(s1) > half - CR - 1 ? 6 : 1;
      ctx.save();
      ctx.beginPath();
      for (let k = 0; k <= n; k++) {
        const sv = Math.max(-half, Math.min(half, s0 + ((s1 - s0) * k) / n));
        const pt = at(sv, edgeY(sv));
        if (k === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      for (let k = n; k >= 0; k--) {
        const sv = Math.max(-half, Math.min(half, s0 + ((s1 - s0) * k) / n));
        const pt = at(sv, -edgeY(sv));
        ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();
      ctx.clip();
      const sm = (s0 + s1) / 2;
      const tl = at(s0, CH / 2);
      const tr = at(s1, CH / 2);
      const mt = at(sm, CH / 2);
      const mb = at(sm, -CH / 2);
      const sx0 = (s0 + half) * tpu;
      const sw = (s1 - s0) * tpu;
      const ov = 1.025;
      const a = (tr[0] - tl[0]) / sw;
      const b = (tr[1] - tl[1]) / sw;
      const c = ((mb[0] - mt[0]) / cv.height) * ov;
      const d = ((mb[1] - mt[1]) / cv.height) * ov;
      const smx = (sm + half) * tpu;
      const ox = (mt[0] + mb[0]) / 2 - a * smx - c * (cv.height / 2);
      const oy = (mt[1] + mb[1]) / 2 - b * smx - d * (cv.height / 2);
      ctx.setTransform(a, b, c, d, ox, oy);
      const x0 = Math.max(0, sx0 - 1);
      const x1 = Math.min(cv.width, sx0 + sw + 1);
      ctx.drawImage(cv, x0, 0, x1 - x0, cv.height, x0, 0, x1 - x0, cv.height);
      ctx.restore();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

/** Width (CSS px) at and above which the hero follows the "grow + fill the screen" rules; below it the card size is frozen. */
export const HERO_BASE_WIDTH = 1920;
/** Side padding kept around the centre card once it has to shrink to fit a narrow screen. */
const HERO_CENTRE_PAD = 16;

/** Pixels per stage unit for a box of w x h. */
function stageUnit(w: number, h: number, align: "center" | "hero", scale: number, inset: number) {
  const sc = Math.max(0.1, scale);
  if (align === "hero") {
    // At/above the base width: grow with the viewport and also fit the (full-screen) height — unchanged.
    if (w >= HERO_BASE_WIDTH) {
      return Math.min(w / (720 * KX), (0.8 * (h - inset)) / CH) * sc;
    }
    // Below the base width: FREEZE the card size at its base-width value so cards stop shrinking with width —
    // the narrower box simply reveals less of the side cards. Height no longer constrains (the hero box is
    // sized to the cards, see heroBoxHeight). Only once the centre card itself would be clipped do we shrink
    // it to keep it fully visible (the point past which the side cards have already disappeared).
    const frozen = (HERO_BASE_WIDTH / (720 * KX)) * sc;
    const centreCap = Math.max(0, w - 2 * HERO_CENTRE_PAD) / CWT;
    return Math.min(frozen, centreCap);
  }
  return Math.min(w / (720 * KX), h / 440) * sc;
}

/**
 * Hero box height (CSS px) that fits the cards below the copy with a comfortable gap above (to the copy) and
 * below (so the bottom glow never touches the card). Used for the medium/mobile hero where the section height
 * follows the cards instead of filling the screen.
 *
 * The card is CH*unit px tall. `stageCy` centres it with a built-in 28-unit bottom offset, so for a chosen top
 * gap T the bottom gap works out to T + 28*unit. We pick T proportional to the card height so the breathing
 * room scales with the cards (bigger on desktop-medium, smaller on mobile).
 */
export function heroBoxHeight(w: number, inset: number, scale: number) {
  const unit = stageUnit(w, 0, "hero", scale, inset); // h is ignored below the base width
  const card = CH * unit;
  const topGap = Math.max(24, 0.12 * card); // scales with the card, but never tighter than 24px
  const botGap = topGap + 28 * unit;
  return inset + card + topGap + botGap;
}

/** Stage centre, in px up from the bottom of the box (same units as h). */
function stageCy(h: number, unit: number, align: "center" | "hero", inset: number) {
  // hero: centred between the end of the copy and the top of the bottom glow (~28 units above the bottom edge)
  return align === "hero" ? (h - inset + 28 * unit) / 2 : h / 2;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

interface Live {
  P: number;
  from: number;
  to: number;
  t0: number;
  n: number;
  v: number;
  mode: "rest" | "spin" | "drag" | "spring" | "fade";
  nextAuto: number;
  autoPending: boolean;
  fadeFrom: number;
  fadeT0: number;
  dragX: number;
  dragP: number;
  downX: number;
  moved: boolean;
  lastT: number;
  visible: boolean;
  hiddenAt: number;
  /** Mouse is over the carousel: the ring is frozen (videos keep playing). */
  hover: boolean;
  hoverT: number;
  /** Prompt reveal of the front card, eased 0 (collapsed) -> 1 (expanded) while hovering. */
  reveal: number;
}

export function WarpCarousel({
  cards = WARP_CAROUSEL_CARDS,
  index,
  defaultIndex = 0,
  onIndexChange,
  autoplay = true,
  interval = 3.6667,
  step = 2,
  background = "#f0f0f0",
  glow,
  warp = 1,
  align = "center",
  scale = 1,
  edgeGlow = true,
  topInset,
  font = DEFAULT_FONT,
  seconds,
  ariaLabel = "Stat cards",
  className,
  style,
}: WarpCarouselProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();
  const list = React.useMemo(() => {
    const src = cards && cards.length ? cards : WARP_CAROUSEL_CARDS;
    const out: WarpCard[] = [];
    while (out.length < 4) out.push(...src);
    return out;
  }, [cards]);
  const realCount = cards && cards.length ? cards.length : WARP_CAROUSEL_CARDS.length;
  const N = list.length;
  const stepN = Math.max(1, Math.round(step));
  const gap = Math.max(0.5, interval);

  const controlled = index !== undefined;
  const [inner, setInner] = React.useState(defaultIndex);
  const current = controlled ? (index as number) : inner;
  const startIdx = React.useRef(current).current;

  const live = React.useRef<Live>({
    P: current,
    from: current,
    to: current,
    t0: 0,
    n: STEP_FRAMES,
    v: 0,
    mode: "rest",
    nextAuto: Infinity,
    autoPending: false,
    fadeFrom: current,
    fadeT0: 0,
    dragX: 0,
    dragP: 0,
    downX: 0,
    moved: false,
    lastT: 0,
    visible: true,
    hiddenAt: 0,
    hover: false,
    hoverT: 0,
    reveal: 0,
  });
  const props = React.useRef({ onIndexChange, controlled, autoplay, gap, stepN, seconds, reduced, realCount, topInset });
  props.current = { onIndexChange, controlled, autoplay, gap, stepN, seconds, reduced, realCount, topInset };
  const handles = React.useRef<{ kick: () => void; draw: () => void; relayout: () => void }>({ kick: () => {}, draw: () => {}, relayout: () => {} });

  const lastIndex = React.useRef(current);
  const request = React.useCallback((next: number) => {
    const p = props.current;
    if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
    if (!p.controlled) setInner(next);
  }, []);

  // a change of the effective index starts a spin (or a cross-fade when motion is reduced)
  React.useEffect(() => {
    const L = live.current;
    const prev = lastIndex.current;
    lastIndex.current = current;
    if (prev === current) return;
    let delta = current - prev;
    if (props.current.controlled && Math.abs(delta) > realCount / 2) delta -= Math.sign(delta) * realCount;
    const now = performance.now() / 1000;
    const fromAuto = L.autoPending;
    L.autoPending = false;
    if (props.current.reduced) {
      L.fadeFrom = L.P;
      L.P = Math.round(L.P) + delta;
      L.mode = "fade";
      L.fadeT0 = now;
    } else if (L.mode !== "spring") {
      const base = Math.round(L.P - DRIFT) + delta;
      L.from = L.P;
      L.to = base + DRIFT;
      L.t0 = now;
      L.n = fromAuto ? props.current.gap * 30 : STEP_FRAMES;
      L.mode = "spin";
    }
    if (!fromAuto) L.nextAuto = now + props.current.gap;
    handles.current.kick();
  }, [current, realCount]);

  React.useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let gls: GLState | null = createGL(canvas);
    let ctx2d: CanvasRenderingContext2D | null = null;
    if (!gls) ctx2d = canvas.getContext("2d");
    let cardCanvases: HTMLCanvasElement[] = [];
    let texW = 0;
    let raf = 0;
    let disposed = false;
    const bg = parseColor(background, [240, 240, 240]);
    const glowOverride = glow ? parseColor(glow) : null;
    const glowCols = list.map((c) => (glowOverride ? glowOverride : parseColor(c.glow || "#7fd0f0")));

    // ---- video sources (one element per card that has one; repeated cards share nothing) ----
    const byUrl = new Map<string, HTMLVideoElement>(); // repeated cards (fewer than 4 given) share one element
    const videos: (HTMLVideoElement | null)[] = list.map((c) => {
      if (!c.video) return null;
      const shared = byUrl.get(c.video);
      if (shared) return shared;
      const v = document.createElement("video");
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.autoplay = true;
      v.preload = "auto";
      v.crossOrigin = "anonymous";
      v.src = c.video;
      v.addEventListener("error", () => console.warn("[WarpCarousel] video failed to load:", c.video));
      byUrl.set(c.video, v);
      return v;
    });
    const posters: (HTMLImageElement | null)[] = list.map((c) => {
      if (!c.poster) return null;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = c.poster;
      return img;
    });
    const lastVideoTime: number[] = list.map(() => -1);
    const hasVideo = videos.some(Boolean);

    const frameFor = (i: number): Frame | null => {
      const v = videos[i];
      if (v && v.readyState >= 2 && v.videoWidth > 0) return { el: v, w: v.videoWidth, h: v.videoHeight };
      const p = posters[i];
      if (p && p.complete && p.naturalWidth > 0) return { el: p, w: p.naturalWidth, h: p.naturalHeight };
      return null;
    };

    const uniqueVideos = Array.from(byUrl.values());
    const playAll = () => uniqueVideos.forEach((v) => v && v.paused && v.play().catch(() => {}));
    const pauseAll = () => uniqueVideos.forEach((v) => v && !v.paused && v.pause());
    if (hasVideo) playAll();

    const paintAll = (w: number) => {
      cardCanvases = list.map((card, i) => {
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = Math.round((w * CH) / CWT);
        paintCard(cv, card, font, frameFor(i));
        return cv;
      });
      texW = w;
      if (gls) uploadCards(gls, cardCanvases);
    };

    /** Repaint the layers whose video has a new frame. Returns true if anything changed. */
    const refreshVideos = () => {
      if (!hasVideo || !cardCanvases.length) return false;
      const dirty: number[] = [];
      videos.forEach((v, i) => {
        if (!v) return;
        const ready = v.readyState >= 2 && v.videoWidth > 0;
        if (!ready || v.currentTime === lastVideoTime[i]) return;
        lastVideoTime[i] = v.currentTime;
        paintCard(cardCanvases[i], list[i], font, frameFor(i));
        dirty.push(i);
      });
      if (dirty.length && gls) updateLayers(gls, cardCanvases, dirty);
      return dirty.length > 0;
    };

    let W = 0;
    let pxScale = 1; // device px per CSS px
    const insetDev = () => (props.current.topInset !== undefined ? props.current.topInset * pxScale : H / 3);
    let H = 0;
    let unit = 1;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      pxScale = dpr;
      W = Math.max(2, Math.round(r.width * dpr));
      H = Math.max(2, Math.round(r.height * dpr));
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      // the 720 unit stage fills the width; short, wide boxes shrink it so the cards always fit the height
      // hero layout: the cards must also fit (with margin) inside the lower two thirds
      unit = stageUnit(W, H, align, scale, insetDev());
      const want = Math.min(1280, Math.max(256, Math.round(CWT * unit * 1.25)));
      if (want !== texW) {
        lastVideoTime.fill(-1);
        paintAll(want);
      }
    };

    const poseSet = (P: number) => {
      const ids = Array.from({ length: N }, (_, c) => ({ c, q: mod(c - P + N / 2, N) - N / 2 }))
        .sort((a, b) => Math.abs(a.q) - Math.abs(b.q))
        .slice(0, 4);
      return ids.map(({ c, q }) => (Math.abs(q) > 2.05 ? { pose: [0, 0, 0] as Pose, layer: -1 } : { pose: poseAt(q), layer: c }));
    };

    const L = live.current;
    const progressAt = (now: number) => {
      const p = props.current;
      if (p.seconds !== undefined) {
        if (p.reduced) {
          const k = p.seconds < LEAD ? 0 : Math.floor((p.seconds - LEAD) / p.gap) + 1;
          return { P: startIdx + k * p.stepN, Pb: 0, mix: 0 };
        }
        return { P: autoplayProgress(p.seconds, startIdx, p.stepN, p.gap), Pb: 0, mix: 0 };
      }
      if (L.mode === "spin") {
        const f = (now - L.t0) * 30;
        L.P = L.from + (L.to - L.from) * spinN(f, L.n);
        if (f >= L.n) L.mode = "rest";
      } else if (L.mode === "spring") {
        const dt = Math.min(0.034, Math.max(0, now - L.lastT));
        L.lastT = now;
        const sub = 4;
        for (let i = 0; i < sub; i++) {
          const acc = -60 * (L.P - L.to) - 13 * L.v;
          L.v += (acc * dt) / sub;
          L.P += (L.v * dt) / sub;
        }
        if (Math.abs(L.P - L.to) < 4e-4 && Math.abs(L.v) < 3e-3) {
          L.P = L.to;
          L.v = 0;
          L.mode = "rest";
        }
      } else if (L.mode === "fade") {
        const m = Math.min(1, (now - L.fadeT0) / 0.45);
        if (m >= 1) L.mode = "rest";
        return { P: L.P, Pb: L.fadeFrom, mix: 1 - m * m * (3 - 2 * m) };
      }
      return { P: L.P, Pb: 0, mix: 0 };
    };

    const poseArr = new Float32Array(32);
    const glowArr = new Float32Array(24);
    const shapeArr = new Float32Array(24);
    const fill = (set: { pose: Pose; layer: number }[], off: number) => {
      set.forEach((s, i) => {
        const j = off + i;
        poseArr[j * 4] = s.pose[0];
        poseArr[j * 4 + 1] = s.pose[1];
        poseArr[j * 4 + 2] = s.pose[2];
        poseArr[j * 4 + 3] = s.layer;
        const gc = s.layer >= 0 ? glowCols[s.layer] : [255, 255, 255];
        glowArr[j * 3] = gc[0] / 255;
        glowArr[j * 3 + 1] = gc[1] / 255;
        glowArr[j * 3 + 2] = gc[2] / 255;
        const gs = s.layer >= 0 && edgeGlow ? glowShape(s.pose) : [0, 1, 0];
        shapeArr[j * 3] = gs[0];
        shapeArr[j * 3 + 1] = gs[1];
        shapeArr[j * 3 + 2] = gs[2];
      });
    };

    /** Stage centre (px from the bottom) and the two glow bands (stage units, y up), for the current size. */
    const layout = () => {
      if (align === "hero") {
        const cyUp = stageCy(H, unit, align, insetDev());
        return { cyUp, top: (H - cyUp) / unit - 11, bot: -cyUp / unit + 12 };
      }
      const half = Math.min((0.5 * H) / unit, 288);
      return { cyUp: H / 2, top: half - 11, bot: -(half - 12) };
    };
    const fbArgs = (): [number, number, number] => {
      const lay = layout();
      const cy = H - lay.cyUp;
      return [cy, cy - lay.top * unit, cy - lay.bot * unit];
    };
    const draw = (now: number) => {
      if (disposed) return;
      refreshVideos();
      const { P, Pb, mix } = progressAt(now);
      // Front-card prompt reveal: ease toward 1 while hovering (ring is parked flat), 0 otherwise. Repaint the
      // parked front card's texture so the expanded prompt rides on top of the current video frame.
      if (hasVideo && cardCanvases.length) {
        const target = L.hover ? 1 : 0;
        const prev = L.reveal;
        L.reveal += (target - L.reveal) * 0.2;
        if (Math.abs(target - L.reveal) < 0.002) L.reveal = target;
        if (L.reveal > 0.001 || prev > 0.001) {
          const fl = mod(Math.round(P), N);
          if (cardCanvases[fl] && list[fl].prompt) {
            paintCard(cardCanvases[fl], list[fl], font, frameFor(fl), L.reveal);
            if (gls) updateLayers(gls, cardCanvases, [fl]);
          }
        }
      }
      const setA = poseSet(P);
      if (gls) {
        const { gl, prog, loc } = gls;
        gl.viewport(0, 0, W, H);
        gl.useProgram(prog);
        fill(setA, 0);
        if (mix > 0) fill(poseSet(Pb), 4);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, gls.tex);
        gl.uniform1i(loc.uTex, 0);
        gl.uniform2f(loc.uRes, W, H);
        gl.uniform1f(loc.uUnit, unit);
        gl.uniform4fv(loc.uPose, poseArr);
        gl.uniform3fv(loc.uGlowCol, glowArr);
        gl.uniform3fv(loc.uGlowShape, shapeArr);
        gl.uniform3f(loc.uBg, bg[0] / 255, bg[1] / 255, bg[2] / 255);
        gl.uniform1f(loc.uWarp, Math.max(0, Math.min(1, warp)));
        gl.uniform1f(loc.uMix, mix);
        const lay = layout();
        gl.uniform1f(loc.uCy, lay.cyUp);
        gl.uniform1f(loc.uGlowTop, lay.top);
        gl.uniform1f(loc.uGlowBot, lay.bot);
        gl.uniform1f(loc.uHalfH, (0.5 * H) / unit);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (ctx2d) {
        const css = `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`;
        drawFallback(ctx2d, W, H, unit, setA, cardCanvases, css, glowCols, ...fbArgs(), edgeGlow);
        if (mix > 0) {
          ctx2d.globalAlpha = mix;
          drawFallback(ctx2d, W, H, unit, poseSet(Pb), cardCanvases, css, glowCols, ...fbArgs(), edgeGlow);
          ctx2d.globalAlpha = 1;
        }
      }
    };

    const loop = () => {
      raf = 0;
      if (disposed || !L.visible) return;
      const now = performance.now() / 1000;
      const p = props.current;
      // Hovering parks the ring on the flat centre (see updateHover) and holds it there; autoplay is
      // suspended below. The loop still runs every frame (videos keep refreshing), so playback is untouched.
      if (p.seconds === undefined && p.autoplay && !L.hover && L.mode !== "drag" && L.mode !== "spring" && now >= L.nextAuto) {
        L.nextAuto = Math.max(L.nextAuto + p.gap, now + p.gap * 0.5);
        L.autoPending = true;
        request(lastIndex.current + p.stepN);
      }
      draw(now);
      // video cards need a redraw every frame, so the loop never idles while any card has a video
      const busy = p.seconds === undefined && (L.mode !== "rest" || p.autoplay || hasVideo);
      if (busy) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && !disposed && L.visible) raf = requestAnimationFrame(loop);
    };
    handles.current = {
      kick,
      draw: () => draw(performance.now() / 1000),
      relayout: () => {
        resize();
        draw(performance.now() / 1000);
      },
    };

    // the reference opens mid-rest, a moment before its first spin
    const t0 = performance.now() / 1000;
    if (props.current.autoplay && !props.current.reduced && props.current.seconds === undefined) {
      L.from = current - props.current.stepN + DRIFT;
      L.to = current + DRIFT;
      L.t0 = t0 - REST_PHASE / 30;
      L.n = STEP_FRAMES;
      L.mode = "spin";
      L.P = L.from + (L.to - L.from) * spin(REST_PHASE);
      L.nextAuto = t0 + LEAD;
    } else {
      L.nextAuto = t0 + props.current.gap;
    }

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now() / 1000);
    });
    ro.observe(wrap);

    const setVisible = (vis: boolean) => {
      const now = performance.now() / 1000;
      if (vis === L.visible) return;
      if (!vis) {
        L.hiddenAt = now;
        pauseAll();
      } else {
        const dt = now - L.hiddenAt;
        L.t0 += dt;
        L.fadeT0 += dt;
        L.nextAuto += dt;
        L.lastT = now;
        playAll();
      }
      L.visible = vis;
      if (vis) kick();
    };
    let inView = true;
    const io = new IntersectionObserver((ents) => {
      inView = ents.some((e) => e.isIntersecting);
      setVisible(inView && document.visibilityState === "visible");
    });
    io.observe(wrap);
    const onVis = () => setVisible(inView && document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);

    let lost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
    };
    const onRestored = () => {
      if (!lost) return;
      lost = false;
      gls = createGL(canvas);
      texW = 0;
      resize();
      kick();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    const fonts = (document as unknown as { fonts?: FontFaceSet }).fonts;
    const repaint = () => {
      if (disposed) return;
      texW = 0;
      resize();
      draw(performance.now() / 1000);
    };
    fonts?.addEventListener?.("loadingdone", repaint);

    // browsers may block autoplay until the first gesture; retry on first interaction
    const onGesture = () => hasVideo && playAll();
    window.addEventListener("pointerdown", onGesture, { once: true });

    draw(t0);
    kick();
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointerdown", onGesture);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      fonts?.removeEventListener?.("loadingdone", repaint);
      uniqueVideos.forEach((v) => {
        v.pause();
        v.removeAttribute("src");
        v.load();
      });
      if (gls) {
        gls.gl.deleteTexture(gls.tex);
        gls.gl.deleteProgram(gls.prog);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, background, glow, warp, align, scale, edgeGlow, font, N]);

  React.useEffect(() => {
    handles.current.relayout();
  }, [topInset]);

  React.useEffect(() => {
    if (seconds !== undefined) handles.current.draw();
    else handles.current.kick();
  }, [seconds, autoplay, reduced]);

  /* ---------------- interaction ---------------- */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seconds !== undefined || e.button > 0) return;
    const L = live.current;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    L.mode = "drag";
    L.dragX = e.clientX;
    L.downX = e.clientX;
    L.dragP = L.P;
    L.v = 0;
    L.moved = false;
    L.lastT = performance.now() / 1000;
    handles.current.kick();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== "drag") {
      updateHover(e);
      return;
    }
    const r = wrapRef.current!.getBoundingClientRect();
    const unitCss = stageUnit(r.width, r.height, align, scale, props.current.topInset ?? r.height / 3);
    const now = performance.now() / 1000;
    const P = L.dragP - (e.clientX - L.dragX) / (unitCss * KX * 300);
    const dt = Math.max(1 / 240, now - L.lastT);
    L.v = 0.6 * L.v + 0.4 * ((P - L.P) / dt);
    L.P = P;
    L.lastT = now;
    if (Math.abs(e.clientX - L.downX) > 5) L.moved = true;
    handles.current.draw();
  };
  /**
   * Hover park: ease the ring onto the nearest flat centre (an integer ring position, where the front card
   * sits head-on with no perspective) and hold it there. A card mid-spin keeps travelling to the centre it is
   * heading for, then stops; a card already resting still carries the small autoplay DRIFT tilt, so it settles
   * the last fraction onto the true flat centre. The render loop keeps running, so videos never pause.
   */
  const parkToCentre = () => {
    const L = live.current;
    const now = performance.now() / 1000;
    // the flat centre we are (or will be) closest to in the current direction of travel
    const targetInt = L.mode === "spin" ? Math.round(L.to - DRIFT) : Math.round(L.P);
    L.nextAuto = Infinity; // suspend autoplay while parked
    if (Math.abs(L.P - targetInt) < 1e-4) {
      // already head-on: stop immediately
      L.P = targetInt;
      L.v = 0;
      L.mode = "rest";
    } else {
      // Ease deterministically onto the flat centre with the same curve as a normal spin, so it always
      // lands exactly on the integer (no perspective) and snaps to rest — a spring would crawl and overshoot.
      // Scale the glide length with the remaining distance so a near-centre card settles quickly.
      const dist = Math.abs(L.P - targetInt);
      L.from = L.P;
      L.to = targetInt;
      L.t0 = now;
      L.n = Math.max(12, Math.min(STEP_FRAMES, Math.round(STEP_FRAMES * dist)));
      L.v = 0;
      L.mode = "spin";
    }
    // keep the logical index in sync with the flat centre we parked on
    if (targetInt !== lastIndex.current) {
      lastIndex.current = targetInt;
      const p = props.current;
      if (p.onIndexChange) p.onIndexChange(mod(targetInt, p.realCount));
      if (!p.controlled) setInner(targetInt);
    }
  };

  /**
   * Pointer left the centre card: resume the flip immediately. Parking had suspended autoplay
   * (nextAuto = Infinity) and left the ring resting on a flat centre. We start one spin to the next card
   * right away by driving the live state directly (not via React's index-change effect, which would wait
   * for a re-render), then re-arm the normal autoplay cadence. The index is synced so state stays consistent.
   */
  const resumeSpin = () => {
    const L = live.current;
    const now = performance.now() / 1000;
    if (L.mode === "spin" || L.mode === "spring" || L.mode === "drag") {
      // already moving — just make sure autoplay keeps going afterwards
      L.nextAuto = now + gap;
      return;
    }
    // kick off a spin to the next card, same shape as a normal autoplay step
    const base = Math.round(L.P - DRIFT) + stepN;
    L.from = L.P;
    L.to = base + DRIFT;
    L.t0 = now;
    L.n = STEP_FRAMES;
    L.v = 0;
    L.autoPending = false;
    L.mode = "spin";
    L.nextAuto = now + gap;
    const next = lastIndex.current + stepN;
    lastIndex.current = next;
    const p = props.current;
    if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
    if (!p.controlled) setInner(next);
  };

  /** Mouse over the front card's resting footprint: ease the ring to the flat centre (no perspective) and hold it there. */
  const updateHover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const L = live.current;
    const r = wrapRef.current!.getBoundingClientRect();
    const inset = props.current.topInset ?? r.height / 3;
    const u = stageUnit(r.width, r.height, align, scale, inset);
    const cyTop = r.height - stageCy(r.height, u, align, inset);
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - cyTop;
    const over = Math.abs(dx) <= (CWT / 2) * u && Math.abs(dy) <= (CH / 2) * u;
    if (over === L.hover) return;
    L.hover = over;
    if (over) parkToCentre();
    else resumeSpin();
    handles.current.kick();
  };
  const onPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const L = live.current;
    if (!L.hover) return;
    L.hover = false;
    resumeSpin();
    handles.current.kick();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== "drag") return;
    const now = performance.now() / 1000;
    L.nextAuto = now + gap;
    if (!L.moved) {
      L.mode = "rest";
      const r = wrapRef.current!.getBoundingClientRect();
      const u = (e.clientX - r.left - r.width / 2) / (KX * stageUnit(r.width, r.height, align, scale, props.current.topInset ?? r.height / 3));
      if (u > 168) request(lastIndex.current + 1);
      else if (u < -168) request(lastIndex.current - 1);
      return;
    }
    if (now - L.lastT > 0.08) L.v = 0;
    const target = Math.round(L.P + L.v * 0.16);
    const from = Math.round(L.dragP - DRIFT);
    L.to = target;
    L.mode = "spring";
    L.lastT = now;
    const next = lastIndex.current + (target - from);
    if (next !== lastIndex.current) {
      lastIndex.current = next;
      const p = props.current;
      if (p.onIndexChange) p.onIndexChange(mod(next, p.realCount));
      if (!p.controlled) setInner(next);
    }
    handles.current.kick();
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    request(lastIndex.current + (e.key === "ArrowRight" ? 1 : -1));
  };

  const front = list[mod(current, N)];
  return (
    <div
      ref={wrapRef}
      className={className}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerLeave={onPointerLeave}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        minHeight: 420,
        aspectRatio: "5 / 4",
        overflow: "hidden",
        background,
        touchAction: "pan-y",
        userSelect: "none",
        cursor: "grab",
        outline: "none",
        ...style,
      }}
    >
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />
      <div aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)" }}>
        {front ? `${front.title.replace("\n", " ")}${front.video ? "" : `: ${front.value}${front.unit || ""}`}. ${front.footer || ""}` : ""}
      </div>
    </div>
  );
}
