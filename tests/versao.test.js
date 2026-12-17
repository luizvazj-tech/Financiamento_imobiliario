import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSAO } from '../public/js/versao.js';

test('versão da interface igual à do package.json', () => {
  assert.equal(VERSAO, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version);
});
