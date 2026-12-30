import { bayer, type Px } from './pixels.js';

const canvases = new WeakMap<Px, HTMLCanvasElement>();
/** Converts a sprite to a canvas once, then reuses it. */
export function toCanvas(p: Px): HTMLCanvasElement {
  let c = canvases.get(p);
  if (!c) {
    c = document.createElement('canvas'); c.width = p.w; c.height = p.h;
    c.getContext('2d')!.putImageData(new ImageData(p.rgba(), p.w, p.h), 0, 0);
    canvases.set(p, c);
  }
  return c;
}

const R = Math.round;
export function draw(g: CanvasRenderingContext2D, p: Px, x: number, y: number, flip = false): void {
  const c = toCanvas(p);
  if (!flip) { g.drawImage(c, R(x), R(y)); return; }
  g.save(); g.translate(R(x) + p.w, R(y)); g.scale(-1, 1); g.drawImage(c, 0, 0); g.restore();
}

const halos = new Map<string, HTMLCanvasElement>();
/** Dithered light halo. rgb is "r,g,b"; alpha is 0..1. */
export function glow(g: CanvasRenderingContext2D, x: number, y: number, radius: number, rgb: string, alpha: number): void {
  const r = Math.max(1, R(radius)), key = `${r}/${rgb}`;
  let c = halos.get(key);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = r * 2;
    const k = c.getContext('2d')!;
    for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) {
      const v = 1 - Math.hypot(i - r + 0.5, j - r + 0.5) / r;
      if (v <= 0) continue;
      const q = Math.floor(v * v * 6 + bayer(i, j) * 0.9) / 6;
      if (q > 0) { k.fillStyle = `rgba(${rgb},${q})`; k.fillRect(i, j, 1, 1); }
    }
    halos.set(key, c);
  }
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha;
  g.drawImage(c, R(x - r), R(y - r)); g.restore();
}

/** Soft ground shadow under a character. */
export function shadow(g: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  g.fillStyle = 'rgba(38,20,48,.42)';
  for (let j = -3; j <= 3; j++) { const k = Math.sqrt(1 - (j / 3.6) ** 2) * width; g.fillRect(R(x - k), R(y + j), R(k * 2), 1); }
}
