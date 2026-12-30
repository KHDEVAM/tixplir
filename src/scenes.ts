import { stepsOf } from './steps.js';
import { escapeHtml, readingTime } from './text.js';
import type { Draw, Scene } from './types.js';

export interface TitleOptions { id: string; title: string; subtitle?: string; duration?: number; draw: Draw }
/** Big title over a picture. Also works for an ending such as "GAME OVER". */
export const titleScene = (o: TitleOptions): Scene => ({
  id: o.id, duration: o.duration ?? 6, draw: o.draw,
  html: `<div class="tx-title"><h1>${escapeHtml(o.title)}</h1>${o.subtitle ? `<p>${escapeHtml(o.subtitle)}</p>` : ''}</div>`,
});

export interface Card { title: string; text: string; image?: { src: string; alt: string }; source?: string; /** Default: reading time. */ seconds?: number }
export interface CardsOptions { id: string; heading?: string; cards: readonly Card[]; draw: Draw; fade?: boolean }
/** Cards that turn one after the other; each card is one action for Next and Previous. */
export function cardsScene(o: CardsOptions): Scene {
  if (!o.cards.length) throw new Error(`tixplir: scene "${o.id}" has no card.`);
  const steps: number[] = []; let end = 0;
  for (const c of o.cards) { steps.push(end); end += c.seconds ?? readingTime(`${c.title} ${c.text}`); }
  const card = (c: Card) => `<article class="tx-card">${c.image ? `<img src="${escapeHtml(c.image.src)}" alt="${escapeHtml(c.image.alt)}">` : ''}
    <div><h2>${escapeHtml(c.title)}</h2><p>${escapeHtml(c.text)}</p>${c.source ? `<small>${escapeHtml(c.source)}</small>` : ''}</div></article>`;
  const scene: Scene = {
    id: o.id, duration: end, steps, draw: o.draw, fade: o.fade,
    html: `${o.heading ? `<div class="tx-heading">${escapeHtml(o.heading)}</div>` : ''}${o.cards.map(card).join('')}`,
    update(root, t) {
      const n = stepsOf(scene).filter((x) => x <= t + 0.02).length - 1;
      root.querySelectorAll('.tx-card').forEach((e, k) => e.classList.toggle('tx-on', k === n));
    },
  };
  return scene;
}
