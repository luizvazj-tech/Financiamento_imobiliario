import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSAO } from '../public/js/versao.js';

test('versão da interface igual à do package.json', () => {
  assert.equal(VERSAO, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
});

test('páginas carregam CSS e JS com a versão atual (?v=), para não usar cache antigo', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../public/', import.meta.url)).filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
    const refs = [...html.matchAll(/(?:href|src)="((?:css|js)\/[^"]+)"/g)].map((m) => m[1]);
    for (const r of refs) assert.ok(r.endsWith('?v=' + VERSAO), `${f}: ${r}`);
  }
});
