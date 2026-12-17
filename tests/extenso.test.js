import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reaisPorExtenso, numeroPorExtenso } from '../public/js/extenso.js';

test('valores por extenso', () => {
  assert.equal(reaisPorExtenso(1), 'um real');
  assert.equal(reaisPorExtenso(100), 'cem reais');
  assert.equal(reaisPorExtenso(1000), 'mil reais');
  assert.equal(reaisPorExtenso(2567.92), 'dois mil quinhentos e sessenta e sete reais e noventa e dois centavos');
  assert.equal(reaisPorExtenso(297000), 'duzentos e noventa e sete mil reais');
  assert.equal(reaisPorExtenso(235511.12), 'duzentos e trinta e cinco mil quinhentos e onze reais e doze centavos');
  assert.equal(reaisPorExtenso(1000000), 'um milhão de reais');
  assert.equal(reaisPorExtenso(1200000), 'um milhão e duzentos mil reais');
  assert.equal(reaisPorExtenso(30000), 'trinta mil reais');
  assert.equal(reaisPorExtenso(0.5), 'cinquenta centavos');
  assert.equal(numeroPorExtenso(240), 'duzentos e quarenta');
  assert.equal(reaisPorExtenso(1100), 'mil e cem reais');
  assert.equal(reaisPorExtenso(101000), 'cento e um mil reais');
});
