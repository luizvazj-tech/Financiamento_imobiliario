import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simularTudo, entradasDeParametros, taxaMensalDe } from '../public/js/core.js';

// Simulação do simulador habitacional da CAIXA (03/08/2026): PMCMV/FGTS, imóvel de R$ 284.000,00,
// entrada de R$ 59.819,97, financiamento de R$ 224.180,03, SAC/TR, 420 meses, 7,66% a.a. nominais
// (7,93% a.a. efetivos). Primeira parcela R$ 2.034,15 (seguradora CAIXA Residencial Habitacional)
// e última R$ 562,17.
const P = {
  valor: 284000, sinal: 59819.97, mesesObra: 0, taxa: 7.66, taxaTipo: 'anualNominal', prazo: 420,
  sistema: 'sac', correcaoPos: 0, baloes: [], baloesObra: [], taxaAdm: 25,
};
const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('taxa: 7,66% a.a. nominal equivale a 7,93% a.a. efetiva', () => {
  const m = taxaMensalDe(7.66, 'anualNominal');
  perto((Math.pow(1 + m, 12) - 1) * 100, 7.93, 0.005);
  perto(taxaMensalDe(7.93, 'anualEfetiva') * 100, 0.6377, 0.0005);
});

test('CAIXA: valor financiado, última parcela exata e primeira parcela sem seguros', () => {
  const r = simularTudo(entradasDeParametros(P));
  perto(r.P, 224180.03);
  perto(r.fin.ultimaTotal, 562.17);
  // 1ª parcela: amortização 533,76 + juros 1.431,02 + taxa 25,00 = 1.989,78; a diferença para
  // R$ 2.034,15 (R$ 44,37) corresponde aos seguros MIP e DFI da seguradora escolhida.
  perto(r.fin.primeiraTotal, 1989.78);
  perto(2034.15 - r.fin.primeiraTotal, 44.37);
});

test('seguros MIP e DFI somam à prestação e entram no CET', () => {
  const sem = simularTudo(entradasDeParametros(P));
  const com = simularTudo(entradasDeParametros({ ...P, mip: 0.0150, dfi: 0.0070 }));
  perto(com.fin.rows[0].seguro, 224180.03 * 0.00015 + 284000 * 0.00007);
  assert.ok(com.fin.cet > sem.fin.cet && sem.fin.cet > taxaMensalDe(7.66, 'anualNominal'));
});
