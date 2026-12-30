import qrcode from 'qrcode-generator';
import { Px } from '../pixels.js';
import { toCanvas } from '../stage.js';
import { escapeHtml } from '../text.js';
import type { Draw, Scene } from '../types.js';
import { QuizLink, socketUrl } from './link.js';
import type { QuizState, Winner } from './protocol.js';

/** QR code as a sprite, with its white margin. */
export function qrSprite(text: string): Px {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), p = new Px(n + 8, n + 8); p.rect(0, 0, n + 8, n + 8, 0xffffff);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p.set(x + 4, y + 4, 0);
  return p;
}

export const quizLabels = {
  scan: 'Scan to play', ready: 'players ready', answers: 'answers', seconds: 's', right: 'Right answer:', winner: 'Winner:',
  nobody: 'Nobody found it.', offline: 'The quiz server is not reachable.', noPlayer: 'Waiting for players…', denied: 'Open the presenter link to run the quiz.',
};
export interface QuizSceneOptions {
  id: string;
  draw: Draw;
  /** Presenter code. Read it from the address (#code=…); never write it in the source. */
  code: string;
  /** Address of the phone page, shown as a QR code. */
  joinUrl: string;
  socket?: string;
  joinSeconds?: number;
  resultSeconds?: number;
  /** Without server or players, the show goes on after this many seconds. */
  giveUpAfter?: number;
  labels?: Partial<typeof quizLabels>;
  /** Called once, with the fastest right answer. */
  onWinner?(w: Winner): void;
}

/** Live quiz: QR code, question on the phones, winner. If nobody is right, the next question starts. */
export function quizScene(o: QuizSceneOptions): Scene {
  const L = { ...quizLabels, ...o.labels }, joinFor = o.joinSeconds ?? 40, resultFor = o.resultSeconds ?? 9;
  let link: QuizLink | undefined, s: QuizState | undefined, clock = 0, left = 0, fresh = true, denied = false, given = false, asked = false, shown = '', qr = '';
  const command = (action: string, number?: number) => link?.send({ type: 'command', action, number });
  const launch = (n: number) => { if (!asked && command('launch', n)) asked = true; };
  const hasNext = () => !!s && !s.result?.total && s.number + 1 < s.questions;
  /** After a result: another question, or the end. */
  const after = () => { if (!hasNext()) return true; launch(s!.number + 1); return false; };

  function receive(n: QuizState) {
    if (fresh && n.phase === 'result') { command('clear'); return; } // the scene is being replayed
    fresh = false;
    if (n.phase === 'waiting') command('open');
    if (n.phase !== s?.phase || n.number !== s.number) { clock = 0; asked = false; }
    s = n; left = n.left / 1000;
    if (n.phase === 'result' && n.result?.top[0] && !given) { given = true; o.onWinner?.(n.result.top[0]); }
  }
  function page(): string {
    if (denied) return `<h2>${escapeHtml(L.denied)}</h2>`;
    if (!link?.connected || !s) return `<h2>${escapeHtml(L.offline)}</h2>`;
    if (s.phase === 'question') return `<h2>${escapeHtml(s.title ?? '')}</h2><p>${Math.ceil(left)} ${escapeHtml(L.seconds)}</p><p>${s.answers} / ${s.players} ${escapeHtml(L.answers)}</p>`;
    if (s.phase === 'result') return `<h2>${escapeHtml(L.right)} ${escapeHtml(s.result!.answer)}</h2><p>${s.result!.top[0] ? `${escapeHtml(L.winner)} ${escapeHtml(s.result!.top[0].name)}` : escapeHtml(L.nobody)}</p>`;
    qr ||= toCanvas(qrSprite(o.joinUrl)).toDataURL();
    return `<h2>${escapeHtml(L.scan)}</h2><img src="${qr}" alt="QR code"><p>${s.players ? `${s.players} ${escapeHtml(L.ready)}` : escapeHtml(L.noPlayer)}</p>`;
  }

  return {
    id: o.id, duration: 0, draw: o.draw, html: '<div class="tx-quiz" aria-live="polite"></div>',
    update(root) { const h = page(); if (h !== shown) { shown = h; root.querySelector('.tx-quiz')!.innerHTML = h; } },
    live: {
      enter() {
        clock = 0; s = undefined; fresh = true; denied = given = asked = false; shown = '';
        link = new QuizLink(o.socket ?? socketUrl(), () => ({ type: 'code', code: o.code }), (m) => {
          if (m.type === 'denied') denied = true;
          else if (m.type === 'state' && m.title !== undefined) receive(m); // only the presenter's view has a title
        });
      },
      advance(dt, manual) {
        clock += dt; left = Math.max(0, left - dt);
        if (manual) return false;
        if (denied || !s || !link?.connected) return clock >= (o.giveUpAfter ?? 14);
        if (s.phase === 'join' && clock >= joinFor) { if (!s.players) return true; launch(0); }
        if (s.phase === 'result' && clock >= resultFor) return after();
        return false;
      },
      next() {
        if (denied || !s || !link?.connected) return true;
        if (s.phase === 'join') { if (!s.players) return true; launch(0); return false; }
        if (s.phase === 'question') { command('close'); return false; }
        return s.phase === 'result' ? after() : false;
      },
      // Going back during a question would lose the game.
      previous: () => s?.phase === 'question',
      leave() { link?.close(); link = undefined; },
    },
  };
}
