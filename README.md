# Tixplir

Build self-playing pixel-art presentations and story games in TypeScript, with a live quiz on the audience's phones.

[Lire en français](README.fr.md)

![A title scene drawn by code](docs/title.png)

- **Scenes that play by themselves.** Click to pause; Next and Previous move one action at a time.
- **Pixel art drawn by code.** Lit shapes, sprites written as text, dithered light, whole-number zoom.
- **Music without audio files**, computed with Web Audio.
- **Live quiz.** QR code, answers on phones, the fastest right answer wins. The right answer never reaches the phones early.
- **No framework.** Two small dependencies: `ws` and `qrcode-generator`.

## Start

Needs Node.js 22.18 or later.

```bash
npm install --allow-remote=root https://github.com/KHDEVAM/tixplir/releases/download/v0.1.1/tixplir-0.1.1.tgz
npx tixplir new my-game
cd my-game
npm install
npm run dev
```

`--allow-remote=root` is needed since npm 12, because Tixplir comes from GitHub and not from the npm registry.

Then edit `src/main.ts`.

## Example

```ts
import 'tixplir/style.css';
import { cardsScene, createPlayer, draw, sprite, titleScene } from 'tixplir';

const heart = sprite(['.r.r.', 'rrrrr', '.rrr.', '..r..'], { r: 0xd64545 });
const picture = (g: CanvasRenderingContext2D, t: number) => {
  g.fillStyle = '#1b1440'; g.fillRect(0, 0, 480, 270);
  draw(g, heart, 230, 150 + Math.sin(t * 3) * 4);
};

createPlayer({
  mount: document.getElementById('app')!,
  scenes: [
    titleScene({ id: 'title', title: 'Hello', draw: picture }),
    cardsScene({ id: 'cards', draw: picture, cards: [{ title: 'One', text: 'First idea.' }, { title: 'Two', text: 'Second idea.' }] }),
  ],
});
```

## Controls

| Action | Mouse | Keyboard |
|---|---|---|
| Pause or continue | click the picture | Space |
| One action forward or back | Next, Previous | → ←, Page Down, Page Up |
| Full screen | first click | F |
| Music on or off | | M |

## Parts

| Import | What it gives |
|---|---|
| `tixplir` | `createPlayer`, `titleScene`, `cardsScene`, `quizScene`, `mountPhone`, `createMusic`, drawing tools |
| `tixplir/pixels` | `Px`, `Form`, `sprite`, noise and colours; also works in Node |
| `tixplir/server` | `createQuizServer`, `Game` |
| `tixplir/style.css` | Styles. Change `--tx-font`, `--tx-ink`, `--tx-panel` and `--tx-accent` |

### Your own scene

A scene is an object. Keep `draw` a pure function of `t`: going back then always shows the right picture.

```ts
const scene: Scene = {
  id: 'cave', duration: 12,
  steps: [0, 4, 8],               // where Next and Previous stop
  sounds: [[4, [2, 3, 5]]],       // notes of the music scale, at 4 s
  draw(g, t, clock) { /* … */ },
};
```

Text passed to `titleScene`, `cardsScene` and `quizScene` is escaped. The `html` of your own scenes is inserted as is: use `escapeHtml()` for anything a user typed.

### Quiz

`createQuizServer` serves the built pages and the live connection. The presenter opens `/#code=SECRET`; that code lets the screen run the quiz. Keep it in an environment variable and never commit it.

- Players and answers stay in memory and are erased three hours after the last action, or on restart.
- Run a single process: two would each hold their own game.
- Use HTTPS in front of it when you go online.
- Use `blockedWords` to refuse names on the big screen.

## Develop

```bash
npm install
npm test
npm run typecheck
npx playwright install chromium && npm run e2e
```

Version 0.x: the API can still change.

## License

[MIT](LICENSE)
