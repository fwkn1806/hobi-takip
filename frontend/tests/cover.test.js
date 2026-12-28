import test from 'node:test';
import assert from 'node:assert/strict';
import { coverUrl } from '../src/cover.js';

test('kapak, kaplayacağı yere yeten boyda istenir', () => {
  const small = 'https://cdn.mangabaka.dev/imgproxy/plain/x250@2/aHR0cHM6Ly9h_Yg==';
  const at = (w) => `https://cdn.mangabaka.org/plain/w${w}/aHR0cHM6Ly9h_Yg==.webp`;
  assert.equal(coverUrl(small, 170), at(240));
  assert.equal(coverUrl(small, 250), at(240));
  assert.equal(coverUrl(small, 700), at(720));
  assert.equal(coverUrl(small, 4000), at(1280));
  assert.equal(coverUrl(small.replace('@2', '@1'), 400), at(480));
  assert.equal(coverUrl('https://ornek.com/kapak.jpg', 700), 'https://ornek.com/kapak.jpg');
});
