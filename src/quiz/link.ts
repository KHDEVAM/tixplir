import type { ServerMessage } from './protocol.js';

/** Live connection to the quiz server, with automatic reconnection. */
export class QuizLink {
  connected = false;
  private ws?: WebSocket;
  private wait = 500;
  private ended = false;
  private timer = 0;
  constructor(private url: string, private hello: () => object | undefined, private receive: (m: ServerMessage) => void, private status: (ok: boolean) => void = () => undefined) { this.connect(); }
  private connect(): void {
    if (this.ended) return;
    const ws = new WebSocket(this.url); this.ws = ws;
    ws.onopen = () => { this.connected = true; this.wait = 500; const h = this.hello(); if (h) this.send(h); this.status(true); };
    ws.onmessage = (e) => { let m: ServerMessage; try { m = JSON.parse(String(e.data)); } catch { return; } if (!this.ended) this.receive(m); };
    ws.onclose = () => {
      this.connected = false; if (this.ended) return;
      this.status(false); this.timer = window.setTimeout(() => this.connect(), this.wait + Math.random() * 400); this.wait = Math.min(5000, this.wait * 1.7);
    };
  }
  send(m: object): boolean { if (this.ws?.readyState !== WebSocket.OPEN) return false; this.ws.send(JSON.stringify(m)); return true; }
  close(): void { this.ended = true; clearTimeout(this.timer); this.ws?.close(); }
}
export function socketUrl(base: string = location.href): string {
  const u = new URL('/ws', base); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return u.href;
}
