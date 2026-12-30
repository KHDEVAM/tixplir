# My game

Made with [Tixplir](https://github.com/KHDEVAM/tixplir).

```bash
npm install
npm run dev                 # the show, http://localhost:5173
```

To try the quiz, copy `env.example` to `.env`, change the code, run `npm run quiz` in a second terminal and open
`http://localhost:5173/#code=YOUR_CODE`. Phones must be able to reach that address.

To put it online: `npm run build`, then `QUIZ_CODE=… HOST=0.0.0.0 npm start` behind HTTPS.

- `src/main.ts`: pictures, music and scenes
- `questions.json`: quiz questions
