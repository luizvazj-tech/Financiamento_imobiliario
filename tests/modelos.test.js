import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarContrato } from '../public/js/modelos.js';

const PARAMS = {
  instrumento: 'compraVenda', valor: 297000, sinal: 30000, dataBase: '2026-03', mesesObra: 24, inccProjetado: 0.5471,
  inccConhecidos: '1,04; 0,77', parcelaObra: 1000, qtdParcelasObra: 24, baloesObra: [{ mes: 12, valor: 10000, rep: 12 }],
  taxa: 0.99, prazo: 240, sistema: 'price', correcaoPos: 0, baloes: [{ mes: 12, valor: 10000, rep: 12, modo: 'prazo' }],
};
const SIM = { numero: 7, parametros: PARAMS, participante: { nome: 'José <b>da</b> Silva', cpf: '52998224725', estadoCivil: 'casado(a)' }, imovel: {}, contrato: {} };
const CREDOR = { razaoSocial: 'GARBOSA EMPREENDIMENTOS LTDA', cnpj: '' };

test('compra e venda: título, base legal, escape e pendências', () => {
  const c = gerarContrato({ sim: SIM, credor: CREDOR });
  assert.match(c.html, /alienação fiduciária em garantia/);
  assert.match(c.html, /art\. 5º, inciso III e § 2º, da Lei 9\.514\/1997/);
  assert.match(c.html, /art\. 43-A da Lei 4\.591\/1964/);
  assert.match(c.html, /José &lt;b&gt;da&lt;\/b&gt; Silva/);
  assert.ok(!c.html.includes('<b>da</b>'));
  assert.ok(c.pendencias.includes('CNPJ do credor'));
  assert.ok(c.pendencias.includes('nome do cônjuge'));
  assert.match(c.html, /0,9900% \(noventa e nove centésimos por cento\)/);
  assert.match(c.html, /Anexo I/);
});

test('confissão: juros simples, Lei de Usura e SAC', () => {
  const c = gerarContrato({ sim: { ...SIM, parametros: { ...PARAMS, instrumento: 'confissao', sistema: 'sac', taxa: 1 } }, credor: CREDOR, teto: 1 });
  assert.match(c.html, /confissão de dívida/i);
  assert.match(c.html, /Decreto 22\.626\/1933/);
  assert.match(c.html, /sem capitalização/);
  assert.match(c.html, /Sistema de Amortização Constante/);
  assert.match(c.html, /duzentos e sessenta e sete mil reais/);
});

test('imóvel pronto: sem cláusulas de obra', () => {
  const c = gerarContrato({ sim: { ...SIM, parametros: { ...PARAMS, mesesObra: 0 } }, credor: CREDOR });
  assert.ok(!/art\. 43-A/.test(c.html));
  assert.match(c.html, /Cláusula 13ª — Disposições gerais/);
});
