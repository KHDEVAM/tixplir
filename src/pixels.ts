/**
 * Pixel-by-pixel drawing without the DOM: runs in the browser and in Node.
 * A colour is an integer 0xRRGGBB; -1 means transparent.
 */
/** Palette from dark to light: [outline, dark, mid, light, (highlight)]. */
export type Ramp = readonly number[];

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const k = clamp(t);
  return k * k * (3 - 2 * k);
};
/** Deterministic noise 0..1: the scenery is the same on every run. */
export const hash = (x: number, y = 0, s = 0) => {
  let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth one-dimensional noise. */
export const wave = (x: number, s = 0) => {
  const i = Math.floor(x);
  return lerp(hash(i, 7, s), hash(i + 1, 7, s), smooth(x - i));
};
/** Smooth two-dimensional noise. */
export const noise = (x: number, y: number, s = 0) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  return lerp(
    lerp(hash(i, j, s), hash(i + 1, j, s), u),
    lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v);
};
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dithering threshold 0..1. */
export const bayer = (x: number, y: number) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

export const mix = (a: number, b: number, t: number) => {
  const f = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, clamp(t))) << s;
  return f(16) | f(8) | f(0);
};
export const css = (c: number) => '#' + c.toString(16).padStart(6, '0');

export class Px {
  readonly d: Int32Array;
  constructor(readonly w: number, readonly h: number) {
    this.d = new Int32Array(w * h).fill(-1);
  }
  set(x: number, y: number, c: number) {
    x = Math.floor(x); y = Math.floor(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    x = Math.floor(x); y = Math.floor(y);
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : -1;
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  line(x0: number, y0: number, x1: number, y1: number, c: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(lerp(x0, x1, i / n), lerp(y0, y1, i / n), c);
  }
  /** Recolours every painted pixel. */
  tint(f: (x: number, y: number, c: number) => number) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (this.d[i] >= 0) this.d[i] = f(x, y, this.d[i]);
    }
  }
  blit(s: Px, x: number, y: number, flip = false) {
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const c = s.d[j * s.w + (flip ? s.w - 1 - i : i)];
      if (c >= 0) this.set(x + i, y + j, c);
    }
  }
  rgba() {
    const o = new Uint8ClampedArray(this.w * this.h * 4);
    this.d.forEach((c, i) => {
      if (c < 0) return;
      o[i * 4] = c >> 16; o[i * 4 + 1] = (c >> 8) & 255; o[i * 4 + 2] = c & 255; o[i * 4 + 3] = 255;
    });
    return o;
  }
}

export type Pt = readonly [number, number];
export interface Paint {
  outline?: boolean;
  /** Light added per pixel (texture, folds). */
  tex?: (x: number, y: number) => number;
  /** Changes the palette per pixel (stripes, embroidery). */
  rampAt?: (x: number, y: number) => Ramp | undefined;
}

// Light comes from the top left.
const LX = -0.45, LY = -0.6, LZ = 0.66;
const light = (nx: number, ny: number) =>
  0.35 + 0.55 * (nx * LX + ny * LY + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * LZ);

/** A lit silhouette, painted afterwards with a palette. */
export class Form {
  readonly b: Float32Array;
  constructor(readonly w: number, readonly h: number) {
    this.b = new Float32Array(w * h).fill(NaN);
  }
  private box(x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number) => number) {
    const ax = Math.max(0, Math.floor(x0)), bx = Math.min(this.w - 1, Math.ceil(x1));
    const ay = Math.max(0, Math.floor(y0)), by = Math.min(this.h - 1, Math.ceil(y1));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const v = f(x + 0.5, y + 0.5);
      if (!Number.isNaN(v)) this.b[y * this.w + x] = v;
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number) {
    this.box(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, (x, y) => {
      const nx = (x - cx) / rx, ny = (y - cy) / ry;
      return nx * nx + ny * ny <= 1 ? light(nx, ny) : NaN;
    });
    return this;
  }
  limb(x0: number, y0: number, x1: number, y1: number, r0: number, r1 = r0) {
    const R = Math.max(r0, r1) + 1, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
    this.box(Math.min(x0, x1) - R, Math.min(y0, y1) - R, Math.max(x0, x1) + R, Math.max(y0, y1) + R, (x, y) => {
      const t = clamp(((x - x0) * dx + (y - y0) * dy) / L2), r = lerp(r0, r1, t);
      const nx = (x - x0 - dx * t) / r, ny = (y - y0 - dy * t) / r;
      return nx * nx + ny * ny <= 1 ? light(nx * 0.95, ny * 0.95) : NaN;
    });
    return this;
  }
  /** Polygon lit like a vertical cylinder. */
  poly(p: readonly Pt[], round = 0.85, lift = 0) {
    const ys = p.map((q) => q[1]);
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      const c = y + 0.5, xs: number[] = [];
      for (let i = 0; i < p.length; i++) {
        const [ax, ay] = p[i], [bx, by] = p[(i + 1) % p.length];
        if ((ay <= c && by > c) || (by <= c && ay > c)) xs.push(ax + ((c - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = xs[k], b = xs[k + 1];
        for (let x = Math.max(0, Math.ceil(a - 0.5)); x + 0.5 < b && x < this.w; x++) {
          const nx = b - a < 1 ? 0 : ((x + 0.5 - a) / (b - a)) * 2 - 1;
          this.b[y * this.w + x] = light(nx * round, 0) + lift;
        }
      }
    }
    return this;
  }
  clip(keep: (x: number, y: number) => boolean) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!keep(x + 0.5, y + 0.5)) this.b[y * this.w + x] = NaN;
    return this;
  }
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h && !Number.isNaN(this.b[y * this.w + x]);
  }
  paint(dst: Px, ramp: Ramp, o: Paint = {}) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      let v = this.b[y * this.w + x];
      if (Number.isNaN(v)) continue;
      const r = o.rampAt?.(x, y) ?? ramp;
      if (o.tex) v += o.tex(x, y);
      const edge = o.outline !== false &&
        (!this.has(x - 1, y) || !this.has(x + 1, y) || !this.has(x, y - 1) || !this.has(x, y + 1));
      // Coloured outline: lighter on the lit side, never pure black.
      const lit = edge && (!this.has(x - 1, y) || !this.has(x, y - 1)) && v > 0.62;
      dst.set(x, y, edge ? r[lit ? 1 : 0] : r[1 + clamp(Math.floor(v * (r.length - 1)), 0, r.length - 2)]);
    }
  }
}

/** Builds a sprite from rows of text; unknown characters and spaces are transparent. */
export function sprite(rows: readonly string[], colors: Readonly<Record<string, number>>): Px {
  const p = new Px(Math.max(1, ...rows.map((r) => r.length)), Math.max(1, rows.length));
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch in colors) p.set(x, y, colors[ch]); }));
  return p;
}
