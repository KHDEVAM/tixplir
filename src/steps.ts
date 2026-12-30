/** Navigation rules between the actions of a scene. Pure functions, no DOM. */
import type { Scene } from './types.js';

const NEAR = 0.05;
export const stepsOf = (s: Pick<Scene, 'steps'>): readonly number[] => (s.steps?.length ? s.steps : [0]);

/** Start of the next action, or undefined when the scene has no more. */
export const nextStep = (s: Pick<Scene, 'steps'>, t: number): number | undefined => stepsOf(s).find((x) => x > t + NEAR);

/** Start of the previous action, or undefined when the current one is the first. */
export function previousStep(s: Pick<Scene, 'steps'>, t: number): number | undefined {
  const e = stepsOf(s), k = e.filter((x) => x <= t + NEAR).length - 1;
  return k > 0 ? e[k - 1] : undefined;
}

/** Where a single action stops while the show is paused. */
export function stopPoint(s: Pick<Scene, 'steps' | 'hold' | 'duration'>, t: number): number {
  const q = stepsOf(s).find((x, k) => k > 0 && x > t + NEAR);
  return q !== undefined ? q - 0.3 : (s.hold ?? s.duration - 0.02);
}

/** Largest whole zoom that fits; crops up to 7 % rather than leaving a wide border. */
export function wholeZoom(w: number, h: number, vw: number, vh: number): number {
  const fit = Math.min(w / vw, h / vh), up = Math.ceil(fit - 1e-6);
  return up > 1 && vw * up <= w * 1.07 && vh * up <= h * 1.07 ? up : Math.max(1, Math.floor(fit));
}
