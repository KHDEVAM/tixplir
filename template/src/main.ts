import 'tixplir/style.css';
import { Form, Px, cardsScene, createMusic, createPlayer, draw, glow, hash, mix, quizScene, shadow, sprite, titleScene, wave, type Draw } from 'tixplir';

// ── Pictures: everything is drawn by code ───────────────────────────────
const W = 480, H = 270;
const sky = new Px(W, H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) sky.set(x, y, mix(0x1b1440, 0xe8785a, Math.floor(y / 14) / 16));
for (let i = 0; i < 70; i++) sky.set(hash(i, 1) * W, hash(i, 2) * 110, 0xfff3c4);
for (let x = 0; x < W; x++) {
  const far = 150 + wave(x / 40, 1) * 40, near = 200 + wave(x / 70, 2) * 14;
  for (let y = Math.floor(far); y < H; y++) sky.set(x, y, y < near ? 0x5b2f5e : 0x2c1a3a);
}

const hero = sprite([
  '..rrrr..',
  '.rrrrrr.',
  '.rssssr.',
  '.sesses.',
  '..ssss..',
  '.bbbbbb.',
  'sbbyybbs',
  '.bbbbbb.',
  '..k..k..',
  '..k..k..',
], { r: 0xb03a2e, s: 0xe0a878, e: 0x2a120c, b: 0x2f6f8f, y: 0xffd873, k: 0x3a1c12 });

const gem = new Px(32, 32);
new Form(32, 32).poly([[16, 3], [29, 14], [16, 29], [3, 14]]).paint(gem, [0x12403a, 0x1f7a66, 0x35b38e, 0x8df0c4]);

const evening: Draw = (g, t, clock) => {
  draw(g, sky, 0, 0);
  const x = 60 + Math.min(t * 40, 150);
  shadow(g, x + 4, 226, 9);
  draw(g, hero, x, 216 - Math.abs(Math.sin(t * 8)) * 2);
  glow(g, 330, 206, 34 + Math.sin(clock * 3) * 2, '120,255,200', 0.5);
  draw(g, gem, 314, 190 + Math.sin(clock * 2) * 2);
};

// ── Story ───────────────────────────────────────────────────────────────
// The presenter opens the page with #code=…; it lets this screen run the quiz.
const code = new URLSearchParams(location.hash.slice(1)).get('code') ?? '';

createPlayer({
  mount: document.getElementById('app')!,
  music: createMusic({
    scale: [147, 165, 196, 220, 247, 294, 330, 392],
    melody: [3, null, 4, 3, 2, null, 3, 2, 1, null, 0, null],
    bass: [0, null, null, null, null, null],
    drums: 'x..o..x.oo..',
  }),
  scenes: [
    titleScene({ id: 'title', title: 'The Lost Gem', subtitle: 'A story made with Tixplir', draw: evening }),
    cardsScene({
      id: 'story', heading: 'Chapter 1', draw: evening,
      cards: [
        { title: 'The gem', text: 'Each card is one action: Next shows the following one, Previous goes back.' },
        { title: 'The hero', text: 'Click the picture to pause the show, and click again to continue.' },
      ],
    }),
    quizScene({ id: 'quiz', draw: evening, code, joinUrl: new URL('/quiz.html', location.href).href }),
    titleScene({ id: 'end', title: 'GAME OVER', subtitle: 'Thank you for playing', draw: evening }),
  ],
});
