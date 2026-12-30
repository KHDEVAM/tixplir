/** Serves the built pages and runs the live quiz. One process, data in memory only. */
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { Game, type GameOptions } from './game.js';
import type { Question, QuizState, ServerMessage } from './protocol.js';

export { Game, type GameOptions } from './game.js';
export type * from './protocol.js';

export interface QuizServerOptions extends GameOptions {
  questions: readonly Question[];
  /** Secret that lets the presenter's screen run the quiz: at least 8 characters. Never commit it. */
  code: string;
  /** Folder with the built pages. */
  root?: string;
  /** Origins allowed in iframes, e.g. "https://www.youtube-nocookie.com". */
  frames?: readonly string[];
  /** Everything is erased this long after the presenter's last action. Default: 3 hours. */
  forgetAfter?: number;
}
export interface QuizServer { http: Server; game: Game; listen(port?: number, host?: string): Promise<number>; close(): Promise<void> }

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
};
interface Client { ws: WebSocket; host: boolean; id?: string; tokens: number; seen: number; alive: boolean; tries: number }

export function createQuizServer(o: QuizServerOptions): QuizServer {
  if (typeof o.code !== 'string' || o.code.length < 8) throw new Error('tixplir: the presenter code needs at least 8 characters.');
  const game = new Game(o.questions, o), root = o.root ? resolve(o.root) : undefined;
  const headers = {
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-src ${o.frames?.join(' ') || "'none'"}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  };

  const http = createServer((q, r) => {
    const refuse = (n: number) => void r.writeHead(n, { ...headers, 'Content-Type': 'text/plain' }).end(n === 404 ? 'Not found' : 'Refused');
    if (q.method !== 'GET' && q.method !== 'HEAD') return refuse(405);
    let path: string;
    try { path = decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname); } catch { return refuse(400); }
    if (path === '/health') return void r.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end('ok');
    if (!root || path.includes('\0')) return refuse(404);
    const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path)), type = TYPES[extname(file)];
    if (!file.startsWith(root + sep) || !type) return refuse(404);
    let size: number;
    try { const s = statSync(file); if (!s.isFile()) return refuse(404); size = s.size; } catch { return refuse(404); }
    r.writeHead(200, { ...headers, 'Content-Type': type, 'Content-Length': size, 'Cache-Control': file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (q.method === 'HEAD') return void r.end();
    createReadStream(file).on('error', () => r.destroy()).pipe(r);
  });

  const clients = new Set<Client>(), wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024 });
  wss.on('error', () => undefined); // reported by listen()
  const digest = (s: string) => createHash('sha256').update(s).digest(), expected = digest(o.code);
  let failures = 0, closing: NodeJS.Timeout | undefined, forgetting: NodeJS.Timeout | undefined, counting: NodeJS.Timeout | undefined;

  const send = (c: Client, m: ServerMessage) => { if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(m)); };
  function tell(c: Client) {
    const s: QuizState = { phase: game.phase, players: game.players, answers: game.answers, number: game.number, questions: game.questions.length, left: game.timeLeft(Date.now()) };
    if (game.phase === 'result') { const w = game.ranking(); s.result = { answer: game.question.answer, top: w.slice(0, 5).map(({ name, ms }) => ({ name, ms })), total: w.length }; }
    if (c.host) s.title = game.question.question;
    if (c.id && !game.has(c.id)) c.id = undefined;
    if (c.id) { s.me = game.me(c.id); s.view = game.viewFor(c.id); }
    send(c, { type: 'state', ...s });
  }
  const tellAll = () => { for (const c of clients) tell(c); };
  /** Counters go out at most five times a second, and only to the presenter. */
  const count = () => { counting ??= setTimeout(() => { counting = undefined; for (const c of clients) if (c.host) tell(c); }, 200); };

  function command(m: Record<string, unknown>) {
    if (m.action === 'open') game.open();
    else if (m.action === 'launch') {
      if (!game.launch(Number(m.number ?? 0), Date.now())) return;
      clearTimeout(closing); closing = setTimeout(() => { game.close(); tellAll(); }, game.duration + 250);
    } else if (m.action === 'close') { clearTimeout(closing); game.close(); }
    else if (m.action === 'clear') { clearTimeout(closing); game.clear(); }
    else return;
    clearTimeout(forgetting); forgetting = setTimeout(() => { game.clear(); tellAll(); }, o.forgetAfter ?? 3 * 3600_000); forgetting.unref();
    tellAll();
  }
  function checkCode(c: Client, code: unknown) {
    if (typeof code === 'string' && timingSafeEqual(digest(code), expected)) { c.host = true; send(c, { type: 'host' }); tell(c); return; }
    failures++; setTimeout(() => { failures--; }, 60_000).unref();
    send(c, { type: 'denied' });
    if (++c.tries >= 5) c.ws.close(1008);
  }

  wss.on('connection', (ws) => {
    if (clients.size >= 1500) return ws.close(1013);
    const c: Client = { ws, host: false, tokens: 12, seen: Date.now(), alive: true, tries: 0 };
    clients.add(c);
    ws.on('pong', () => { c.alive = true; });
    ws.on('error', () => ws.terminate());
    ws.on('close', () => { clients.delete(c); });
    ws.on('message', (raw) => {
      const now = Date.now(); // arrival time on the server is the only one that counts
      // Limit per device, never per IP address: a whole room can share one.
      c.tokens = Math.min(12, c.tokens + ((now - c.seen) / 1000) * 5); c.seen = now;
      if (c.tokens < 1) return;
      c.tokens--;
      let m: Record<string, unknown>;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.type === 'code') { if (failures > 20) setTimeout(() => checkCode(c, m.code), 2000).unref(); else checkCode(c, m.code); }
      else if (m.type === 'command') { if (c.host) command(m); }
      else if (m.type === 'resume') { if (typeof m.id === 'string' && game.has(m.id)) c.id = m.id; tell(c); }
      else if (m.type === 'join') {
        if (c.id && game.has(c.id)) return tell(c);
        const j = game.join(m.name);
        if ('error' in j) return send(c, { type: 'error', reason: j.error });
        c.id = j.id; send(c, { type: 'joined', id: j.id }); tell(c); count();
      } else if (m.type === 'answer') { if (c.id && game.answer(c.id, m.place, now)) { tell(c); count(); } }
    });
    tell(c);
  });
  const pulse = setInterval(() => { for (const c of clients) { if (!c.alive) { c.ws.terminate(); continue; } c.alive = false; c.ws.ping(); } }, 25_000);
  pulse.unref();

  return {
    http, game,
    listen: (port = 8080, host = '127.0.0.1') => new Promise((ok, fail) => {
      http.once('error', fail);
      http.listen(port, host, () => { http.off('error', fail); const a = http.address(); ok(typeof a === 'object' && a ? a.port : port); });
    }),
    close: () => new Promise((ok) => {
      clearInterval(pulse); for (const x of [closing, forgetting, counting]) clearTimeout(x);
      for (const c of clients) c.ws.terminate();
      wss.close(() => http.close(() => ok()));
    }),
  };
}
