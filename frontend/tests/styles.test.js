import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bütün stiller aynı anda yüklüdür. Aynı adı iki sayfa kullanırsa biri ötekini bozar
// (giriş sayfasının yörüngesi mangadaki ilerleme çizgisini böyle bozmuştu).
test('sayfaların stilleri birbirinin sınıf adını kullanmaz', () => {
  const owner = new Map();
  const clashes = [];
  for (const page of ['home', 'manga', 'games', 'games-card', 'music']) {
    const css = readFileSync(new URL(`../src/${page}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const names = new Set([...css.matchAll(/(?:^|[,{};])\s*\.([a-z][\w-]*)/gm)].map((m) => m[1]));
    for (const name of names) {
      if (owner.has(name)) clashes.push(`.${name}: ${owner.get(name)}.css ve ${page}.css`);
      else owner.set(name, page);
    }
  }
  assert.deepEqual(clashes, []);
});
