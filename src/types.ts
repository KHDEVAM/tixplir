export type Draw = (g: CanvasRenderingContext2D, t: number, clock: number) => void;

/** A scene that runs in real time (quiz, video) and decides by itself when it is over. */
export interface Live {
  enter(): void;
  /** Called on every frame. manual: the presenter is stepping by hand. Return true when finished. */
  advance(dt: number, manual: boolean): boolean;
  /** "Next" was pressed. Return true to leave the scene. */
  next(): boolean;
  /** "Previous" was pressed. Return true if the scene handled it. */
  previous?(): boolean;
  pause?(on: boolean): void;
  leave(): void;
}

export interface Scene {
  id: string;
  /** Seconds. Ignored by live scenes. */
  duration: number;
  /** Start time of each action, beginning with 0. "Next" and "Previous" move between them. */
  steps?: readonly number[];
  /** Last moment that is still readable when paused. Default: the end. */
  hold?: number;
  /** Fade when entering. Default: true. */
  fade?: boolean;
  /** Trusted HTML shown over the picture. Escape any user input with escapeHtml(). */
  html?: string;
  /** Draws the picture for time t, in virtual pixels. Keep it a pure function of t. */
  draw: Draw;
  /** Updates the HTML layer for time t. */
  update?(root: HTMLElement, t: number): void;
  /** Sounds: [time, notes of the music scale]. */
  sounds?: readonly (readonly [number, readonly number[]])[];
  live?: Live;
}
