import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarRegras } from '../public/js/regras.js';
import { simularFinanciamento } from '../public/js/core.js';

test('compra e venda: sistema de amortização obrigatório', () => {
  const r = aplicarRegras({ instrumento: 'compraVenda', sistema: '', taxa: 1 });
  assert.equal(r.bloqueios.length, 1);
  assert.match(r.bloqueios[0], /obrigatória/);
  assert.equal(aplicarRegras({ instrumento: 'compraVenda', sistema: 'sac', taxa: 1 }).bloqueios.length, 0);
  // confissão continua forçando SAC, sem exigir escolha
  assert.equal(aplicarRegras({ instrumento: 'confissao', sistema: '', taxa: 1 }).params.sistema, 'sac');
});

test('compra e venda mantém Price e não limita taxa', () => {
  const r = aplicarRegras({ instrumento: 'compraVenda', sistema: 'price', taxa: 1.5 });
  assert.equal(r.params.sistema, 'price');
  assert.equal(r.bloqueios.length, 0);
});

test('confissão: Price vira SAC, com aviso', () => {
  const r = aplicarRegras({ instrumento: 'confissao', sistema: 'price', taxa: 1 });
  assert.equal(r.params.sistema, 'sac');
  assert.equal(r.avisos.length, 1);
  assert.equal(r.bloqueios.length, 0);
});

test('confissão: taxa acima do teto bloqueia; teto configurável', () => {
  assert.equal(aplicarRegras({ instrumento: 'confissao', sistema: 'sac', taxa: 1.01 }).bloqueios.length, 1);
  assert.equal(aplicarRegras({ instrumento: 'confissao', sistema: 'sac', taxa: 1.01 }, 1.2).bloqueios.length, 0);
});

test('SAC não capitaliza: cada parcela paga integralmente os juros do mês', () => {
  const f = simularFinanciamento(100000, 0.01, 120, 'sac', [{ mes: 6, valor: 5000, rep: 6, modo: 'parcela' }]);
  for (const r of f.rows) assert.ok(r.parcela >= r.juros - 1e-9 && r.amort >= 0);
  // saldo nunca cresce
  let ant = 100000;
  for (const r of f.rows) { assert.ok(r.saldo <= ant + 1e-9); ant = r.saldo; }
});

test('correção mensal com prazo total inferior a 36 meses bloqueia o contrato', () => {
  const base = { instrumento: 'compraVenda', sistema: 'price', taxa: 1 };
  assert.equal(aplicarRegras({ ...base, mesesObra: 10, inccProjetado: 0.5, prazo: 20 }).bloqueios.length, 1);
  assert.equal(aplicarRegras({ ...base, mesesObra: 10, inccProjetado: 0.5, prazo: 26 }).bloqueios.length, 0);
  assert.equal(aplicarRegras({ ...base, mesesObra: 0, correcaoPos: 0, prazo: 12 }).bloqueios.length, 0);
});
