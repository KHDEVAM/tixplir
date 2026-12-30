export type Phase = 'waiting' | 'join' | 'question' | 'result';
export interface Question { question: string; answer: string; others: string[] }
export interface Winner { name: string; ms: number }
export interface QuizState {
  phase: Phase; players: number; answers: number; number: number; questions: number;
  /** Milliseconds left to answer. */
  left: number;
  /** Sent only once the question is closed. */
  result?: { answer: string; top: Winner[]; total: number };
  me?: { name: string; answered: boolean; right?: boolean; rank?: number };
  /** On phones: the shuffled answers. */
  view?: { question: string; answers: string[]; choice?: number };
  /** On the presenter's screen: the text of the question. */
  title?: string;
}
export type ServerMessage =
  | ({ type: 'state' } & QuizState)
  | { type: 'joined'; id: string }
  | { type: 'error'; reason: 'closed' | 'name' | 'full' }
  | { type: 'host' } | { type: 'denied' };
