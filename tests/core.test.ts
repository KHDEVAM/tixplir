import assert from 'node:assert/strict';
import test from 'node:test';
import { Form, Px, mix, sprite } from '../src/pixels.js';
import { nextStep, previousStep, stopPoint, wholeZoom } from '../src/steps.js';
import { cardsScene, titleScene } from '../src/scenes.js';

test('sprite: known characters are painted, the rest is transparent', () => {
  const p = sprite(['a.', ' b'], { a: 0xff0000, b: 0x00ff00 });
  assert.deepEqual([p.w, p.h, ...p.d], [2, 2, 0xff0000, -1, -1, 0x00ff00]);
  assert.deepEqual([...p.rgba().slice(0, 8)], [255, 0, 0, 255, 0, 0, 0, 0]);
});
test('pixels: drawing outside is ignored, mix blends, shapes are filled', () => {
  const p = new Px(8, 8); p.set(-1, 0, 1); p.set(8, 8, 1); assert.ok(p.d.every((c) => c === -1));
  assert.equal(mix(0x000000, 0xffffff, 1), 0xffffff);
  new Form(8, 8).ellipse(4, 4, 3, 3).paint(p, [1, 2, 3]); assert.ok(p.get(4, 4) > 0); assert.equal(p.get(0, 0), -1);
});
test('navigation goes one action at a time', () => {
  const s = { steps: [0, 5, 10], duration: 15 };
  assert.equal(nextStep(s, 0), 5); assert.equal(nextStep(s, 4.99), 10); assert.equal(nextStep(s, 12), undefined);
  assert.equal(previousStep(s, 12), 5); assert.equal(previousStep(s, 3), undefined);
  assert.equal(stopPoint(s, 0), 4.7); assert.equal(stopPoint(s, 11), 14.98); assert.equal(stopPoint({ ...s, hold: 13 }, 11), 13);
});
test('zoom is always whole', () => {
  assert.equal(wholeZoom(1920, 1080, 480, 270), 4); assert.equal(wholeZoom(1366, 768, 480, 270), 3); assert.equal(wholeZoom(1280, 720, 480, 270), 2); assert.equal(wholeZoom(200, 100, 480, 270), 1);
});
test('scenes escape their text and cards define the actions', () => {
  const draw = () => undefined;
  assert.ok(!titleScene({ id: 't', title: '<img onerror=x>', draw }).html!.includes('<img'));
  const c = cardsScene({ id: 'c', draw, cards: [{ title: 'A', text: '<b>', seconds: 3 }, { title: 'B', text: 'b', seconds: 4 }] });
  assert.deepEqual(c.steps, [0, 3]); assert.equal(c.duration, 7); assert.ok(!c.html!.includes('<b>'));
  assert.throws(() => cardsScene({ id: 'x', draw, cards: [] }));
});
