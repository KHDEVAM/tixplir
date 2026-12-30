import { readFileSync } from 'node:fs';
import { createQuizServer } from 'tixplir/server';

const server = createQuizServer({
  questions: JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8')),
  code: process.env.QUIZ_CODE ?? '',
  root: 'dist',
  blockedWords: [], // names to refuse on the big screen
});
const port = await server.listen(Number(process.env.PORT ?? 8080), process.env.HOST ?? '127.0.0.1');
console.log(`http://localhost:${port}`);
