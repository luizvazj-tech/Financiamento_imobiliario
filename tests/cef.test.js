import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CEF_PADRAO, linhaPorRenda, resolverCEF, aplicarCEF } from '../public/js/cef.js';
import { taxaMensalDe } from '../public/js/core.js';

test('CEF: faixa identificada pela renda', () => {
  assert.equal(linhaPorRenda(2000).id, 'mcmv1a');
  assert.equal(linhaPorRenda(3200).id, 'mcmv1c');
  assert.equal(linhaPorRenda(9000).id, 'mcmv3');
  assert.equal(linhaPorRenda(12000).id, 'classeMedia');
  assert.equal(linhaPorRenda(20000).id, 'sbpe');
  assert.equal(linhaPorRenda(0), null);
});

test('CEF: taxa por região e cotista (tabela do Ministério das Cidades, 28/10/2026)', () => {
  const base = { cef: 'auto', cefRenda: 2000, valor: 200000, prazo: 420 };
  assert.equal(resolverCEF({ ...base, cefRegiao: 'nne', cefCotista: true }).taxa, 4.00);
  assert.equal(resolverCEF({ ...base, cefRegiao: 'sul', cefCotista: false }).taxa, 4.75);
  assert.equal(resolverCEF({ ...base, cefRenda: 9000, cefRegiao: 'sul', cefCotista: true }).taxa, 7.66);
  assert.equal(resolverCEF({ ...base, cefRenda: 9000, cefRegiao: 'sul', cefCotista: false }).taxa, 8.16);
});

test('CEF: avisos de teto, prazo e cotista; aplicação como taxa nominal anual', () => {
  const r = resolverCEF({ cef: 'mcmv3', valor: 450000, prazo: 480, cefCotista: true });
  assert.ok(r.avisos.some((a) => /teto/.test(a)));
  assert.ok(r.avisos.some((a) => /420 meses/.test(a)));
  assert.ok(resolverCEF({ cef: 'proCotista', cefCotista: false, valor: 1 }).avisos.some((a) => /cotista/.test(a)));
  const { params } = aplicarCEF({ cef: 'mcmv3', cefCotista: true, valor: 224180.03, prazo: 420, taxa: 0.99, taxaTipo: 'mensal' });
  assert.equal(params.taxaTipo, 'anualNominal');
  assert.equal(params.taxa, 7.66);
  assert.ok(Math.abs(taxaMensalDe(params.taxa, params.taxaTipo) - 0.0766 / 12) < 1e-12); // igual à simulação CAIXA
  assert.equal(resolverCEF({ cef: '' }), null);
});

test('CEF: itens não confirmados ficam sinalizados', () => {
  assert.equal(CEF_PADRAO.find((l) => l.id === 'sbpe').confirmado, false);
  assert.equal(CEF_PADRAO.find((l) => l.id === 'mcmv3').confirmado, true);
});
