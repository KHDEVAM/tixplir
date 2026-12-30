// Packs the library, creates a project with the command line, then plays it in a real browser.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const run = (c, a, cwd) => execFileSync(c, a, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });
const work = mkdtempSync(join(tmpdir(), 'tixplir-')), app = join(work, 'My Game');
const [{ filename }] = JSON.parse(run('npm', ['pack', '--json', '--silent', '--pack-destination', work]).replace(/^[^[]*/, ''));
run('npm', ['init', '-y'], work); run('npm', ['install', '--no-audit', '--no-fund', join(work, filename)], work);
run('npx', ['tixplir', 'new', app], work);
const file = join(app, 'package.json'), pkg = JSON.parse(readFileSync(file, 'utf8'));
assert.equal(pkg.name, 'my-game'); pkg.dependencies.tixplir = `file:${join(work, filename)}`; writeFileSync(file, JSON.stringify(pkg));
run('npm', ['install', '--no-audit', '--no-fund'], app); run('npm', ['run', 'build'], app);

const server = spawn('node', ['server.js'], { cwd: app, env: { ...process.env, QUIZ_CODE: 'test-secret', PORT: '8099' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, no) => { server.stdout.once('data', ok); server.once('exit', () => no(new Error('server stopped'))); });
const shots = resolve('captures'); mkdirSync(shots, { recursive: true });
const browser = await chromium.launch(), url = 'http://localhost:8099';
try {
  const errors = [], watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
  const page = watch(await browser.newPage({ viewport: { width: 1920, height: 1080 } }));
  const card = (n) => page.waitForFunction((k) => [...document.querySelectorAll('.tx-card')].findIndex((e) => e.classList.contains('tx-on')) === k, n, { timeout: 6000 });
  await page.goto(`${url}/#code=test-secret`); await page.getByText('The Lost Gem').waitFor(); await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/1-title.png` });
  await card(0); console.log('ok  scenes follow one another without a click');
  await page.mouse.click(960, 300); await page.mouse.click(960, 300); await page.waitForTimeout(9000);
  await card(0); await page.screenshot({ path: `${shots}/2-card.png` }); console.log('ok  a click pauses the show');
  await page.keyboard.press('ArrowRight'); await card(1); await page.keyboard.press('ArrowLeft'); await card(0); await page.getByRole('button', { name: 'Next' }).click(); await card(1); console.log('ok  one action at a time, both ways');
  await page.keyboard.press('ArrowRight'); await page.locator('.tx-quiz img').waitFor(); await page.screenshot({ path: `${shots}/3-qr.png` });
  const phones = await Promise.all(['Sam', 'Lina'].map(async (name) => {
    const p = watch(await (await browser.newContext({ ...devices['Pixel 7'] })).newPage());
    await p.goto(`${url}/quiz.html`); await p.getByRole('textbox').fill(name); await p.getByRole('button', { name: 'Join' }).click(); await p.getByText('You are in!').waitFor(); return p;
  }));
  await page.getByText('2 players ready').waitFor(); await page.keyboard.press('ArrowRight');
  await Promise.all(phones.map((p) => p.getByRole('button', { name: '1080', exact: true }).click())); await phones[0].screenshot({ path: `${shots}/4-phone.png` });
  await page.getByText('2 / 2 answers').waitFor(); await page.keyboard.press('ArrowRight'); await page.getByText('Nobody found it.').waitFor(); console.log('ok  nobody is right: the next question comes');
  await page.keyboard.press('ArrowRight'); await phones[1].getByRole('button', { name: 'Space', exact: true }).click(); await page.getByText('1 / 2 answers').waitFor();
  await page.keyboard.press('ArrowRight'); await page.getByText('Winner: Lina').waitFor(); await phones[1].getByText('You win!').waitFor(); await phones[0].getByText('Not this time.').waitFor(); await page.screenshot({ path: `${shots}/5-winner.png` }); console.log('ok  the fastest right answer wins');
  await page.keyboard.press('ArrowRight'); await page.getByText('GAME OVER').waitFor(); assert.ok(await page.getByRole('button', { name: 'Next' }).isDisabled());
  assert.deepEqual(errors, []); console.log('ok  no error in the console');
} finally { await browser.close(); server.kill(); }
