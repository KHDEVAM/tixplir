import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';
import { Game } from '../src/quiz/game.js';
import { createQuizServer } from '../src/quiz/server.js';

const questions = [{ question: 'Q1', answer: 'yes', others: ['a', 'b', 'c'] }, { question: 'Q2', answer: 'ok', others: ['no'] }];
const ready = (n: number) => { const g = new Game(questions); g.open(); const ids = Array.from({ length: n }, (_, i) => { const r = g.join(`P${i}`); assert.ok('id' in r); return r.id; }); return { g, ids }; };
const place = (g: Game, id: string, right: boolean) => g.viewFor(id)!.answers.findIndex((a) => (a === g.question.answer) === right);

test('the fastest right answer wins', () => {
  const { g, ids } = ready(3); g.launch(0, 1000);
  assert.ok(g.answer(ids[0], place(g, ids[0], false), 1100)); assert.ok(g.answer(ids[2], place(g, ids[2], true), 3000)); assert.ok(g.answer(ids[1], place(g, ids[1], true), 5000));
  g.close(); assert.deepEqual(g.ranking().map((w) => [w.id, w.ms]), [[ids[2], 2000], [ids[1], 4000]]);
});
test('one answer each, in time and well formed', () => {
  const { g, ids } = ready(2); assert.equal(g.answer(ids[0], 0, 0), false); g.launch(0, 0);
  assert.ok(g.answer(ids[0], 0, 1)); assert.equal(g.answer(ids[0], 1, 2), false); assert.equal(g.answer(ids[1], 0, 40_001), false);
  for (const x of [-1, 4, 1.5, '0', null]) assert.equal(g.answer(ids[1], x, 3), false);
  assert.equal(g.launch(9, 0), false);
});
test('phones get no hint, in shuffled order', () => {
  const { g, ids } = ready(40); g.launch(0, 0); const v = ids.map((i) => g.viewFor(i)!);
  assert.deepEqual(Object.keys(v[0]).sort(), ['answers', 'choice', 'question']); assert.ok(new Set(v.map((x) => x.answers.join())).size > 5);
  assert.ok(!('right' in g.me(ids[0])!));
});
test('names are cleaned, blocked and numbered', () => {
  const g = new Game(questions, { blockedWords: ['Zut'] }); g.open();
  assert.equal(g.cleanName(' <b>Ali</b> '), 'bAlib'); assert.equal(g.cleanName('سارة'), 'سارة'); for (const x of ['', '123', 'zÛt!', 5]) assert.equal(g.cleanName(x), undefined);
  g.join('Sara'); assert.deepEqual((g.join('sara') as { name: string }).name, 'sara 2');
});

test('server: secret code, full game, files kept inside the folder', { timeout: 15_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'tix-')); writeFileSync(join(root, 'index.html'), 'home'); writeFileSync(`${root}-secret.html`, 'secret');
  assert.throws(() => createQuizServer({ questions, code: 'short' }));
  const s = createQuizServer({ questions, code: 'long-secret', root }), port = await s.listen(0);
  const get = (path: string, method = 'GET') => new Promise<{ code: number; body: string }>((ok, no) => request({ port, path, method, host: '127.0.0.1' }, (r) => { let body = ''; r.on('data', (d) => (body += d)).on('end', () => ok({ code: r.statusCode!, body })); }).on('error', no).end());
  const open = async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), all: any[] = []; ws.on('message', (d) => all.push(JSON.parse(String(d)))); await new Promise((r) => ws.once('open', r));
    const until = async (f: (m: any) => boolean) => { for (;;) { const m = all.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 10)); } };
    return { say: (m: object) => ws.send(JSON.stringify(m)), until, all };
  };
  try {
    assert.equal((await get('/')).body, 'home'); assert.equal((await get('/health')).body, 'ok'); assert.equal((await get('/', 'POST')).code, 405);
    const name = root.split(/[\\/]/).pop();
    for (const p of [`/../${name}-secret.html`, `/%2e%2e%2f${name}-secret.html`, '/nothing.html', '/%00.html']) assert.equal((await get(p)).code, 404, p);
    const phone = await open(), host = await open();
    phone.say({ type: 'command', action: 'open' }); phone.say({ type: 'code', code: 'wrong-code' }); await phone.until((m) => m.type === 'denied'); assert.equal(s.game.phase, 'waiting');
    host.say({ type: 'code', code: 'long-secret' }); await host.until((m) => m.type === 'host'); host.say({ type: 'command', action: 'open' });
    await phone.until((m) => m.phase === 'join'); phone.say({ type: 'join', name: 'Sam' }); const { id } = await phone.until((m) => m.type === 'joined');
    host.say({ type: 'command', action: 'launch', number: 0 }); const q = await phone.until((m) => m.view);
    const again = await open(); again.say({ type: 'resume', id }); assert.equal((await again.until((m) => m.me)).me.name, 'Sam');
    phone.say({ type: 'answer', place: q.view.answers.indexOf('yes') }); await phone.until((m) => m.me?.answered); assert.ok(phone.all.every((m) => !m.result && !m.title));
    host.say({ type: 'command', action: 'close' }); const r = await host.until((m) => m.result); assert.equal(r.result.top[0].name, 'Sam'); assert.equal((await phone.until((m) => m.me?.rank)).me.rank, 1);
  } finally { await s.close(); }
});
