import { escapeHtml } from '../text.js';
import { QuizLink, socketUrl } from './link.js';
import type { QuizState } from './protocol.js';

export const phoneLabels = {
  title: 'Join the quiz', name: 'Your name or nickname', join: 'Join', ready: 'You are in! Watch the screen.', soon: 'The quiz is not open yet.',
  sent: 'Answer sent!', won: 'You win!', right: 'Right answer!', wrong: 'Not this time.', offline: 'Reconnecting…',
  closed: 'The quiz is closed.', badName: 'Please choose another name.', full: 'The quiz is full.',
};
export interface PhoneOptions { url?: string; labels?: Partial<typeof phoneLabels> }

/** The page that players open on their phone. Returns a function that removes it. */
export function mountPhone(root: HTMLElement, o: PhoneOptions = {}): () => void {
  const L = { ...phoneLabels, ...o.labels }, KEY = 'tixplir-player';
  root.classList.add('tx-phone');
  root.innerHTML = '<main></main><p role="alert"></p>';
  const main = root.querySelector('main')!, alert = root.querySelector('p')!;
  let shown = '';
  const link = new QuizLink(o.url ?? socketUrl(), () => { const id = sessionStorage.getItem(KEY); return id ? { type: 'resume', id } : undefined; }, (m) => {
    if (m.type === 'joined') { sessionStorage.setItem(KEY, m.id); alert.textContent = ''; }
    else if (m.type === 'error') alert.textContent = { closed: L.closed, name: L.badName, full: L.full }[m.reason];
    else if (m.type === 'state') render(m);
  }, (ok) => { alert.textContent = ok ? '' : L.offline; });

  function render(s: QuizState) {
    let html: string;
    if (!s.me) html = s.phase === 'join' || s.phase === 'question' ? `<h1>${escapeHtml(L.title)}</h1><form><label>${escapeHtml(L.name)}<input name="name" maxlength="40" autocomplete="off" required></label><button>${escapeHtml(L.join)}</button></form>` : `<h1>${escapeHtml(L.soon)}</h1>`;
    else if (s.view) html = `<h1>${escapeHtml(s.view.question)}</h1>${s.view.answers.map((a, i) => `<button data-place="${i}" aria-pressed="${s.view!.choice === i}"${s.view!.choice === undefined ? '' : ' disabled'}>${escapeHtml(a)}</button>`).join('')}${s.me.answered ? `<p>${escapeHtml(L.sent)}</p>` : ''}`;
    else if (s.phase === 'result') html = `<h1>${escapeHtml(s.me.rank === 1 ? L.won : s.me.right ? L.right : L.wrong)}</h1>`;
    else html = `<h1>${escapeHtml(s.me.name)}</h1><p>${escapeHtml(L.ready)}</p>`;
    // Never redraw the same page: someone may be typing.
    if (html !== shown) { shown = html; main.innerHTML = html; }
  }
  const submit = (e: Event) => { e.preventDefault(); link.send({ type: 'join', name: new FormData(e.target as HTMLFormElement).get('name') }); };
  const click = (e: Event) => { const b = (e.target as Element).closest<HTMLElement>('[data-place]'); if (b) link.send({ type: 'answer', place: Number(b.dataset.place) }); };
  main.addEventListener('submit', submit); main.addEventListener('click', click);
  return () => { link.close(); root.classList.remove('tx-phone'); root.innerHTML = ''; };
}
