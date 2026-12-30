/** Quiz rules. No network and no clock: the server passes the time in, so everything is testable. */
import { randomInt, randomUUID } from 'node:crypto';
import type { Phase, Question, Winner } from './protocol.js';

interface Person { id: string; name: string; order: number[]; choice?: number; right?: boolean; ms?: number }
export interface GameOptions {
  /** Milliseconds to answer. Default: 40 000. */
  duration?: number;
  maxPlayers?: number;
  maxNameLength?: number;
  /** Names containing one of these words are refused. */
  blockedWords?: readonly string[];
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export class Game {
  phase: Phase = 'waiting';
  number = 0;
  readonly questions: readonly Question[];
  readonly duration: number;
  private started = 0;
  private people = new Map<string, Person>();
  private maxPlayers: number;
  private maxName: number;
  private blocked: string[];

  constructor(questions: readonly Question[], o: GameOptions = {}) {
    if (!questions.length || questions.some((q) => !q.question || !q.answer || !q.others?.length)) throw new Error('tixplir: each question needs "question", "answer" and "others".');
    this.questions = questions; this.duration = o.duration ?? 40_000;
    this.maxPlayers = o.maxPlayers ?? 400; this.maxName = o.maxNameLength ?? 14; this.blocked = (o.blockedWords ?? []).map(plain).filter(Boolean);
  }

  get question(): Question { return this.questions[this.number]; }
  get players(): number { return this.people.size; }
  get answers(): number { let n = 0; for (const p of this.people.values()) if (p.choice !== undefined) n++; return n; }
  has(id: string): boolean { return this.people.has(id); }
  timeLeft(now: number): number { return this.phase === 'question' ? Math.max(0, this.duration - (now - this.started)) : 0; }

  open(): void { if (this.phase === 'waiting') this.phase = 'join'; }

  cleanName(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return;
    const s = [...raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, this.maxName).join('').trim();
    if (!/\p{L}/u.test(s) || this.blocked.some((w) => plain(s).includes(w))) return;
    return s;
  }

  join(raw: unknown): { id: string; name: string } | { error: 'closed' | 'name' | 'full' } {
    if (this.phase !== 'join' && this.phase !== 'question') return { error: 'closed' };
    const base = this.cleanName(raw);
    if (!base) return { error: 'name' };
    if (this.people.size >= this.maxPlayers) return { error: 'full' };
    const taken = new Set([...this.people.values()].map((p) => p.name.toLowerCase()));
    let name = base;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${[...base].slice(0, Math.max(1, this.maxName - String(i).length - 1)).join('')} ${i}`;
    const id = randomUUID();
    this.people.set(id, { id, name, order: this.shuffle() });
    return { id, name };
  }

  launch(number: number, now: number): boolean {
    if (!Number.isInteger(number) || !this.questions[number]) return false;
    this.number = number; this.started = now; this.phase = 'question';
    for (const p of this.people.values()) { p.choice = p.right = p.ms = undefined; p.order = this.shuffle(); }
    return true;
  }

  /** What one phone sees: shuffled answers, without any hint about the right one. */
  viewFor(id: string): { question: string; answers: string[]; choice?: number } | undefined {
    const p = this.people.get(id);
    if (!p || this.phase !== 'question') return;
    const all = [this.question.answer, ...this.question.others];
    return { question: this.question.question, answers: p.order.map((i) => all[i]), choice: p.choice };
  }

  answer(id: string, place: unknown, now: number): boolean {
    const p = this.people.get(id), ms = now - this.started;
    if (!p || this.phase !== 'question' || p.choice !== undefined || ms < 0 || ms > this.duration) return false;
    if (typeof place !== 'number' || !Number.isInteger(place) || place < 0 || place >= p.order.length) return false;
    p.choice = place; p.right = p.order[place] === 0; p.ms = ms;
    return true;
  }

  close(): void { if (this.phase === 'question') this.phase = 'result'; }
  /** Right answers, fastest first. */
  ranking(): (Winner & { id: string })[] {
    return [...this.people.values()].filter((p) => p.right).sort((a, b) => a.ms! - b.ms!).map((p) => ({ id: p.id, name: p.name, ms: p.ms! }));
  }
  me(id: string) {
    const p = this.people.get(id);
    if (!p) return;
    const base = { name: p.name, answered: p.choice !== undefined };
    return this.phase === 'result' ? { ...base, right: !!p.right, rank: this.ranking().findIndex((x) => x.id === id) + 1 } : base;
  }
  clear(): void { this.people.clear(); this.phase = 'waiting'; this.number = 0; this.started = 0; }

  private shuffle(): number[] {
    const a = Array.from({ length: 1 + this.question.others.length }, (_, i) => i);
    for (let i = a.length - 1; i > 0; i--) { const k = randomInt(i + 1); [a[i], a[k]] = [a[k], a[i]]; }
    return a;
  }
}
