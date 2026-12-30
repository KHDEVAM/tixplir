import type { Music } from './music.js';
import { bayer, clamp } from './pixels.js';
import { nextStep, previousStep, stepsOf, stopPoint, wholeZoom } from './steps.js';
import type { Scene } from './types.js';

export interface PlayerOptions {
  mount: HTMLElement;
  scenes: readonly Scene[];
  /** Virtual size in pixels. Default: 480 × 270. */
  width?: number;
  height?: number;
  /** 1 = normal speed. */
  speed?: number;
  /** Go to the next scene without a click. Default: true. */
  autoAdvance?: boolean;
  /** The first click or key opens full screen. Default: true. */
  fullscreen?: boolean;
  /** Fade length in seconds. */
  fade?: number;
  background?: string;
  labels?: { previous?: string; next?: string };
  music?: Music;
  onScene?(scene: Scene, index: number): void;
}

export interface Player {
  next(): void;
  previous(): void;
  togglePause(): void;
  goTo(id: string, time?: number): void;
  state(): { scene: string; index: number; time: number; paused: boolean };
  destroy(): void;
}

/** Plays the scenes: automatic flow, click to pause, one action at a time with Next and Previous. */
export function createPlayer(o: PlayerOptions): Player {
  const { mount, scenes, music } = o;
  if (!scenes.length) throw new Error('tixplir: at least one scene is required.');
  if (new Set(scenes.map((s) => s.id)).size !== scenes.length) throw new Error('tixplir: scene ids must be unique.');
  const W = o.width ?? 480, H = o.height ?? 270, speed = o.speed ?? 1, fade = o.fade ?? 0.45, back = o.background ?? '#0f0c1e';

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => { const e = document.createElement(tag); e.className = cls; return e; };
  const box = el('div', 'tx-player'), frame = el('div', 'tx-frame'), canvas = el('canvas', 'tx-canvas'), layer = el('div', 'tx-layer');
  const mark = el('div', 'tx-mark'), prev = el('button', 'tx-nav tx-prev'), next = el('button', 'tx-nav tx-next');
  canvas.width = W; canvas.height = H; box.style.background = back; mark.setAttribute('aria-hidden', 'true');
  prev.type = next.type = 'button'; prev.textContent = o.labels?.previous ?? 'Previous'; next.textContent = o.labels?.next ?? 'Next';
  frame.append(canvas, layer, mark, prev, next); box.append(frame); mount.append(box);
  const g = canvas.getContext('2d')!; g.imageSmoothingEnabled = false;

  // paused: the show waits. single: one action is playing, then it waits again.
  let i = -1, t = 0, paused = false, single = false, clock = 0, fadeIn = 1, fadeOut = -1;

  function show(n: number, faded: boolean) {
    scenes[i]?.live?.leave();
    i = n; t = 0; fadeOut = -1; fadeIn = faded ? 0 : 1;
    layer.innerHTML = scenes[i].html ?? '';
    prev.disabled = i === 0; next.disabled = i === scenes.length - 1;
    o.onScene?.(scenes[i], i);
    scenes[i].live?.enter();
  }
  function setPause(p: boolean, one = false) {
    const before = paused && !single, after = p && !one;
    paused = p; single = one;
    if (before !== after) scenes[i].live?.pause?.(after);
  }
  function leaveScene() {
    if (i + 1 >= scenes.length || fadeOut >= 0) return;
    if (scenes[i + 1].fade ?? true) fadeOut = 0; else show(i + 1, false);
  }
  // Land just before the action so that its sound and movement still play.
  const jump = (q: number) => { t = Math.max(0, q - 0.01); fadeOut = -1; };

  function goNext() {
    if (fadeOut >= 0) return;
    setPause(paused, paused);
    const s = scenes[i], q = nextStep(s, t);
    if (s.live) { if (s.live.next()) leaveScene(); } else if (q !== undefined) jump(q); else leaveScene();
  }
  function goPrevious() {
    const s = scenes[i];
    setPause(paused, paused);
    if (s.live?.previous?.()) return;
    const q = s.live ? undefined : previousStep(s, t);
    if (q !== undefined) jump(q); else if (i > 0) { show(i - 1, true); jump(stepsOf(scenes[i]).at(-1)!); }
  }
  function togglePause() {
    setPause(!paused, !paused && fadeOut >= 0);
    mark.className = 'tx-mark'; void mark.offsetWidth; mark.classList.add(paused ? 'tx-paused' : 'tx-playing');
  }

  // ── Controls ──────────────────────────────────────────────────────────
  let asked = o.fullscreen === false;
  const off = new AbortController(), on = { signal: off.signal };
  function fullscreen(toggle = false) {
    if (document.fullscreenElement) { if (toggle) void document.exitFullscreen(); return; }
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined);
  }
  /** Browsers allow full screen and sound only after a gesture. Returns true if it was the first one. */
  function firstGesture() { music?.start(); if (asked) return false; asked = true; fullscreen(); return true; }
  const CONTROLS = 'button,a,input,select,textarea,label,dialog,iframe';
  box.addEventListener('click', (e) => { if (!firstGesture() && !(e.target as Element).closest(CONTROLS)) togglePause(); }, on);
  next.addEventListener('click', () => { goNext(); next.blur(); }, on);
  prev.addEventListener('click', () => { goPrevious(); prev.blur(); }, on);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('input,select,textarea,dialog')) return;
    const k = e.key.toLowerCase();
    if (k === 'f') { asked = true; fullscreen(true); }
    else if (k === 'arrowright' || k === 'pagedown') { firstGesture(); goNext(); }
    else if (k === 'arrowleft' || k === 'pageup') { firstGesture(); goPrevious(); }
    else if (k === ' ') { if ((e.target as Element).closest?.('button')) return; firstGesture(); togglePause(); }
    else if (k === 'm') music?.toggle();
    else return;
    e.preventDefault();
  }, on);
  let rest = 0;
  const wake = () => { box.classList.remove('tx-calm'); clearTimeout(rest); rest = window.setTimeout(() => box.classList.add('tx-calm'), 2500); };
  addEventListener('mousemove', wake, on); wake();

  const size = new ResizeObserver(() => {
    const u = wholeZoom(box.clientWidth, box.clientHeight, W, H);
    frame.style.width = `${W * u}px`; frame.style.height = `${H * u}px`; frame.style.setProperty('--u', `${u}px`);
  });
  size.observe(box);

  // ── Loop ──────────────────────────────────────────────────────────────
  function veil(v: number) {
    if (v >= 1) return;
    g.fillStyle = back;
    for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 6) if (bayer(x / 6, y / 6) >= v) g.fillRect(x, y, 6, 6);
  }
  let last = performance.now(), request = 0;
  function loop(ms: number) {
    request = requestAnimationFrame(loop);
    const real = clamp((ms - last) / 1000, 0, 0.1); last = ms;
    fadeIn = clamp(fadeIn + real / fade);
    if (!paused || single) {
      const s = scenes[i], from = t, stop = paused && !s.live && fadeOut < 0 ? stopPoint(s, t) : Infinity;
      clock += real; t += real * speed;
      for (const [at, notes] of s.sounds ?? []) if (from < at && t >= at) music?.play(notes);
      if (t >= stop) { t = Math.max(from, stop); setPause(true); }
      if (fadeOut >= 0) { fadeOut += real / fade; if (fadeOut >= 1) show(i + 1, true); }
      // Live scenes follow real time: speed never shortens an answer.
      else if (s.live) { if (s.live.advance(real, paused)) leaveScene(); }
      else if (!paused && (o.autoAdvance ?? true) && t >= s.duration) leaveScene();
    }
    const s = scenes[i], u = s.live ? t : Math.min(t, s.duration);
    g.save(); s.draw(g, u, clock); g.restore(); s.update?.(layer, u);
    const v = Math.min(fadeIn, fadeOut >= 0 ? 1 - fadeOut : 1);
    veil(v); layer.style.opacity = String(clamp(v));
  }
  show(0, true);
  request = requestAnimationFrame(loop);

  return {
    next: goNext, previous: goPrevious, togglePause,
    goTo(id, time = 0) {
      const n = scenes.findIndex((s) => s.id === id);
      if (n < 0) throw new Error(`tixplir: unknown scene "${id}".`);
      show(n, false); t = Math.max(0, time);
    },
    state: () => ({ scene: scenes[i].id, index: i, time: t, paused: paused && !single }),
    destroy() { cancelAnimationFrame(request); clearTimeout(rest); off.abort(); size.disconnect(); scenes[i].live?.leave(); music?.stop(); box.remove(); },
  };
}
