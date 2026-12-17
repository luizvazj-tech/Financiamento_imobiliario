import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  pmtPrice,
  lerIndices,
  simularObra,
  simularFinanciamento,
  simularTudo,
  anualParaMensal,
  mensalParaAnual,
} from '../public/js/core.js';

const require = createRequire(import.meta.url);
const v1 = require('./v1-core.cjs');

const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (tol ${tol})`);

// INCC-M (FGV) abril a novembro de 2026, conforme a memória de cálculo das conversas iniciais.
const INCC_2026 = '1,04; 0,77; 0,85; 0,62; 0,85; 0,25; 0,35; 0,30';

test('Price: parcela de referência', () => {
  // R$ 235.000 a 0,99% a.m. em 240 meses: R$ 2.567,92 (conversa inicial nº 3)
  perto(pmtPrice(235000, 0.0099, 240), 2567.92);
  perto(pmtPrice(235000, 0.0099, 360), 2395.55);
  perto(pmtPrice(1200, 0, 12), 100);
});

test('Conversão de taxas', () => {
  perto(mensalParaAnual(anualParaMensal(0.067669)), 0.067669, 1e-9);
  perto(anualParaMensal(0.067669) * 100, 0.5471, 0.0001);
});

test('lerIndices aceita vírgula, ponto, espaço e ponto e vírgula', () => {
  assert.deepEqual(lerIndices('1,5; 2.5 3').map((v) => +(v * 100).toFixed(4)), [1.5, 2.5, 3]);
  assert.deepEqual(lerIndices(''), []);
});

test('INCC: R$ 224.000 de março a novembro/2026 = R$ 235.511,12', () => {
  const o = simularObra({ saldoInicial: 224000, meses: 8, inccConhecidos: lerIndices(INCC_2026), parcela: 0 });
  perto(o.fator, 1.051389, 1e-6);
  perto(o.saldoChaves, 235511.12, 0.05);
  perto(o.rows[0].saldo, 226329.6, 0.01);
});

test('INCC: R$ 297.000 de março a novembro/2026 = R$ 312.262,52', () => {
  const o = simularObra({ saldoInicial: 297000, meses: 8, inccConhecidos: lerIndices(INCC_2026) });
  perto(o.saldoChaves, 312262.52, 0.05);
});

test('Obra: pagamentos corrigidos pelo fator do mês e saldo base reduzido', () => {
  const o = simularObra({ saldoInicial: 100000, meses: 2, inccProjetado: 0.01, parcela: 1000, qtdParcelas: 2 });
  perto(o.rows[0].parcela, 1010);
  perto(o.rows[1].parcela, 1020.1);
  perto(o.saldoChavesBase, 98000);
  perto(o.saldoChaves, 98000 * 1.0201);
  perto(o.custoIncc, 10 + 20.1 + 98000 * 0.0201);
});

test('Obra: índices conhecidos e depois o projetado', () => {
  const o = simularObra({ saldoInicial: 1000, meses: 3, inccConhecidos: [0.02], inccProjetado: 0.01 });
  perto(o.fator, 1.02 * 1.01 * 1.01, 1e-12);
  assert.equal(o.rows[0].conhecido, true);
  assert.equal(o.rows[1].conhecido, false);
});

test('Obra: balão de obra não ultrapassa o saldo', () => {
  const o = simularObra({ saldoInicial: 5000, meses: 3, inccProjetado: 0, baloes: [{ mes: 1, valor: 9000, rep: 0 }] });
  perto(o.pagoBase, 5000);
  assert.equal(o.saldoChaves, 0);
});

test('Sem obra e sem correção, o resultado é idêntico ao simulador v1', () => {
  const casos = [
    { P: 200000, i: 0.0099, n: 240, s: 'price', b: [{ mes: 12, valor: 10000, rep: 12, modo: 'prazo' }] },
    { P: 200000, i: 0.0099, n: 240, s: 'sac', b: [{ mes: 6, valor: 5000, rep: 6, modo: 'parcela' }] },
    { P: 150000, i: 0.008, n: 120, s: 'price', b: [] },
    { P: 235000, i: 0.0099, n: 600, s: 'price', b: [] },
  ];
  for (const c of casos) {
    const a = v1.simular(c.P, c.i, c.n, c.s, c.b);
    const b = simularFinanciamento(c.P, c.i, c.n, c.s, c.b, 0);
    assert.equal(b.meses, a.meses);
    perto(b.juros, a.juros);
    perto(b.pago, a.pago);
    perto(b.totBaloes, a.totBaloes);
    perto(b.primeira, a.primeira);
    perto(b.fim, a.fim);
  }
});

test('Correção monetária pós-chaves: Price com IPCA mantém a quitação no prazo', () => {
  const r = simularFinanciamento(100000, 0.01, 120, 'price', [], 0.004);
  assert.equal(r.meses, 120);
  assert.equal(r.naoQuita, false);
  perto(r.primeira, pmtPrice(100000, 0.01, 120) * 1.004);
  assert.ok(r.totCorrecao > 0);
});

test('Correção monetária pós-chaves: SAC quita no prazo', () => {
  const r = simularFinanciamento(100000, 0.01, 120, 'sac', [], 0.004);
  assert.equal(r.meses, 120);
});

test('simularTudo encadeia obra e financiamento', () => {
  const r = simularTudo({
    valor: 300000, sinal: 30000, mesesObra: 24, inccProjetado: 0.005, inccConhecidos: [],
    parcelaObra: 1000, qtdParcelasObra: 24, baloesObra: [{ mes: 12, valor: 10000, rep: 12 }],
    taxa: 0.0099, prazo: 240, sistema: 'price', baloes: [], correcaoPos: 0,
  });
  perto(r.obra.saldoChavesBase, 300000 - 30000 - 24000 - 20000);
  perto(r.P, r.obra.saldoChaves);
  perto(r.custoTotal, 30000 + r.obra.pagoCorrigido + r.fin.pago + r.fin.totBaloes);
});
