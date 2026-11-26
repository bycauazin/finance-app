/** The banknote drawing shared by the hero notes and the cursor trail. */

/**
 * Note colors per theme: at rest (idle) and lit near the pointer. Dark: white-gray notes that light up lime.
 * Light: only the deep green of the light theme (never the bright lime): faint at rest, strong near the pointer.
 */
export const NOTE_PALETTES = {
  dark: { idle: [226, 226, 218], lit: [200, 242, 90], alpha: 0.5, paper: 0.07, solid: [43, 43, 43] },
  light: { idle: [79, 127, 0], lit: [62, 104, 0], alpha: 0.3, paper: 0.035, solid: [251, 247, 240] },
};
/** The palette for the theme around `el` (a [data-theme] ancestor, usually <html>). */
export const paletteFor = (el) => NOTE_PALETTES[el?.closest("[data-theme]")?.dataset.theme === "dark" ? "dark" : "light"];
export const VALUES = ["10", "20", "50", "100", "200"];
export const LEVELS = 8; // brightness steps between an idle note and a lit one
export const NOTE_W = 64;
export const NOTE_H = 30;
export const PAD = 14; // room around a note so its blurred copy is not clipped
export const BOX_X = -(NOTE_W / 2 + PAD);
export const BOX_Y = -(NOTE_H / 2 + PAD);
export const BOX_W = NOTE_W + PAD * 2;
export const BOX_H = NOTE_H + PAD * 2;
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

/**
 * A heavily blurred copy of a note, for the ones passing under text, buttons
 * or cards: shrink it a lot, then scale it back up (works in every browser).
 */
export function blurred(sprite) {
  const out = document.createElement("canvas");
  out.width = sprite.width;
  out.height = sprite.height;
  const g = out.getContext("2d");
  g.imageSmoothingQuality = "high";
  let src = sprite;
  for (const f of [0.12, 0.05]) {
    const tiny = document.createElement("canvas");
    tiny.width = Math.max(2, Math.round(sprite.width * f));
    tiny.height = Math.max(2, Math.round(sprite.height * f));
    const tg = tiny.getContext("2d");
    tg.imageSmoothingQuality = "high";
    tg.drawImage(src, 0, 0, tiny.width, tiny.height);
    src = tiny;
  }
  g.globalAlpha = 0.6;
  g.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

/**
 * One banknote drawn once into a small image: frame, inner frame, value, R$ and the $ watermark.
 * `solid`: the note gets an opaque paper in the page color (`palette.solid`), so it stays visible
 * over buttons of its own color (the notes falling from the cursor).
 */
export function drawSprite(value, level, spr, palette = NOTE_PALETTES.dark, solid = false) {
  const n = level / LEVELS;
  const col = mix(palette.idle, palette.lit, n);
  const a = palette.alpha + n * (1 - palette.alpha);
  const pad = PAD;
  const c = document.createElement("canvas");
  c.width = Math.round((NOTE_W + pad * 2) * spr);
  c.height = Math.round((NOTE_H + pad * 2) * spr);
  const g = c.getContext("2d");
  g.scale(spr, spr);
  g.translate(pad, pad);
  const W = NOTE_W;
  const H = NOTE_H;
  // paper
  g.beginPath();
  g.roundRect(0, 0, W, H, 3);
  if (solid) {
    g.fillStyle = rgba(palette.solid, 0.95);
    g.fill();
  }
  g.fillStyle = rgba(col, palette.paper + n * 0.25);
  g.fill();
  g.lineWidth = 1.4;
  g.strokeStyle = rgba(col, a);
  g.stroke();
  // inner frame
  g.lineWidth = 0.9;
  g.strokeStyle = rgba(col, a * 0.55);
  g.beginPath();
  g.roundRect(3, 3, W - 6, H - 6, 2);
  g.stroke();
  // watermark with the $ sign
  g.beginPath();
  g.arc(W * 0.7, H / 2, H * 0.27, 0, Math.PI * 2);
  g.fillStyle = rgba(col, palette.paper * 0.7 + n * 0.18);
  g.fill();
  g.strokeStyle = rgba(col, a * 0.7);
  g.stroke();
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = rgba(col, a * 0.9);
  g.font = "700 8px system-ui, 'Segoe UI', sans-serif";
  g.fillText("$", W * 0.7, H / 2 + 0.5);
  // value and R$
  g.textAlign = "left";
  g.fillStyle = rgba(col, a);
  g.font = "800 9px system-ui, 'Segoe UI', sans-serif";
  g.fillText(value, 6, 9.5);
  g.font = "600 6.5px system-ui, 'Segoe UI', sans-serif";
  g.fillStyle = rgba(col, a * 0.75);
  g.fillText("R$", 6, H - 7.5);
  return c;
}
