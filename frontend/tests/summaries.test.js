import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translateLink } from '../src/summaries.js';

const summaries = JSON.parse(readFileSync(new URL('../src/summaries.json', import.meta.url), 'utf8'));

test('özetler katalog numarasıyla tutulur, kısa ve tam cümledir', () => {
  const list = Object.entries(summaries);
  assert.ok(list.length > 200);
  for (const [id, text] of list) {
    assert.match(id, /^\d+$/);
    assert.ok(text.length >= 60 && text.length <= 300, `${id}: ${text.length}`);
    assert.match(text, /^[\p{Lu}\d"].*[.?!"]$/u, id);
    assert.doesNotMatch(text, /  |[<>]/, id);
  }
});

test('çeviri bağlantısı metni olduğu gibi taşır, çok uzununu keser', () => {
  const url = new URL(translateLink('Kılıç & "sword"\n#1'));
  assert.equal(url.host, 'translate.google.com');
  assert.deepEqual([url.searchParams.get('sl'), url.searchParams.get('tl'), url.searchParams.get('text')], ['en', 'tr', 'Kılıç & "sword"\n#1']);
  assert.equal(new URL(translateLink('a'.repeat(9000))).searchParams.get('text').length, 3000);
});
