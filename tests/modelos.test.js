import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarContrato, CAMPOS_LACUNA } from '../public/js/modelos.js';

const PARAMS = {
  instrumento: 'compraVenda', valor: 297000, sinal: 30000, dataBase: '2026-03', mesesObra: 24, inccProjetado: 0.5471,
  inccConhecidos: '1,04; 0,77', parcelaObra: 1000, qtdParcelasObra: 24, baloesObra: [{ mes: 12, valor: 10000, rep: 12 }],
  taxa: 0.99, prazo: 240, sistema: 'price', correcaoPos: 0, baloes: [{ mes: 12, valor: 10000, rep: 12, modo: 'prazo' }],
};
const SIM = { numero: 7, parametros: PARAMS, participante: { nome: 'José <b>da</b> Silva', cpf: '52998224725', estadoCivil: 'casado(a)' }, imovel: {}, contrato: {} };
const CREDOR = { razaoSocial: 'GARBOSA EMPREENDIMENTOS LTDA', cnpj: '' };

test('compra e venda (minuta-matriz Garbosa): texto literal, campos e alertas', () => {
  const c = gerarContrato({ sim: SIM, credor: CREDOR });
  assert.match(c.html, /Instrumento particular de compra e venda de imóvel com alienação fiduciária em garantia/);
  assert.match(c.html, /Contrato nº 000007\./);
  assert.match(c.html, /Cláusula 17ª – Disposições gerais e foro/);
  assert.match(c.html, /com efeitos de escritura pública \(art\. 38 da Lei nº 9\.514\/1997\)/);
  assert.match(c.html, /José &lt;b&gt;da&lt;\/b&gt; Silva/);
  assert.ok(!c.html.includes('<b>da</b>'));
  assert.ok(c.pendencias.includes('CNPJ do credor'));
  assert.ok(c.pendencias.includes('nome do cônjuge'));
  assert.ok(c.pendencias.includes('tipo de unidade'));
  assert.ok(!c.html.includes('[●]'));
  // PARAMS usa Price, fase de obra e balões: a minuta não é alterada, mas a divergência é apontada
  assert.ok(c.alertas.some((t) => /PENDENTE DE VALIDAÇÃO/.test(t)));
  assert.match(c.html, /Tabela Price \(Sistema Francês de Amortização\)/);
  assert.match(c.html, /capitalizados mensalmente, nos termos do art\. 5º, inciso III e § 2º/);
  assert.match(c.html, /equivalentes à taxa efetiva de 12,55% ao ano \(taxa nominal de 11,88% ao ano\)/);
  assert.ok(!/juros remuneratórios simples/.test(c.html));
  assert.ok(c.alertas.some((t) => /fase de obra/.test(t)));
  assert.ok(c.alertas.some((t) => /balões/.test(t)));
});

test('compra e venda (minuta-matriz): preenchimento completo de imóvel pronto em SAC', () => {
  const params = { ...PARAMS, mesesObra: 0, sistema: 'sac', taxa: 1, prazo: 120, baloes: [], valor: 235000, sinal: 35000 };
  const sim = {
    numero: 12, parametros: params,
    participante: { nome: 'Ana Souza', cpf: '52998224725', estadoCivil: 'solteiro(a)', nacionalidade: 'brasileira', profissao: 'analista', rg: '123', rgOrgao: 'SSP/SP', endereco: 'Rua A, 1', cidadeUf: 'São Paulo/SP', cep: '01000-000', email: 'ana@ex.com' },
    imovel: { tipoUnidade: 'casa', descricao: 'casa térrea', areaPrivativa: '80', endereco: 'Rua B, 2', vagas: '1', matricula: '1.234', oficioRI: '1º', comarcaRI: 'Campinas', inscricaoImobiliaria: '99', tituloAquisitivo: 'R-2', registroIncorporacao: 'R-1 (loteamento)', habitese: '10/2026', cndObra: '001', onus: 'nenhum' },
    contrato: { entradaForma: 'na assinatura, por PIX', primeiraParcela: '10/02/2027', indice: 'IPCA/IBGE', indiceSubstituto: 'INPC/IBGE', carencia: '30', valorLeilao: 'R$ 240.000,00', corretagemValor: 'R$ 0,00', posse: 'na assinatura', local: 'Campinas', data: '10 de janeiro de 2027' },
  };
  const credor = { razaoSocial: 'GARBOSA EMPREENDIMENTOS IMOBILIÁRIOS LTDA.', cnpj: '00.000.000/0001-00', endereco: 'Av. C, 3', cidadeUf: 'Campinas/SP', representante: 'Fulano' };
  const c = gerarContrato({ sim, credor });
  assert.deepEqual(c.pendencias, []);
  assert.deepEqual(c.alertas, []);
  assert.match(c.html, /\(X\) casa pronta/);
  assert.match(c.html, /R\$ 200\.000,00 \(duzentos mil reais\)/); // saldo financiado
  assert.match(c.html, /1,0000% \(um por cento\) ao mês, equivalentes a 12,00% ao ano/); // juros simples: taxa proporcional
  assert.match(c.html, /periodicidade mensal/);
  assert.match(c.html, /SAC, com juros simples sobre o saldo devedor, pagos em cada parcela/);
  assert.match(c.html, /pelo Sistema de Amortização Constante, mediante boleto/);
  assert.match(c.html, /juros remuneratórios simples, à taxa do Quadro-Resumo/);
  assert.match(c.html, /R\$ 240\.000,00 \(duzentos e quarenta mil reais\)/); // leilão
  assert.match(c.html, /Comissão de corretagem<\/td><td>não há/);
  assert.match(c.html, /Cônjuge ou companheiro<\/td><td>não se aplica/);
  // soma total sem correção = entrada + principal + juros simples do SAC
  const juros = Array.from({ length: 120 }, (_, i) => (200000 - i * 200000 / 120) * 0.01).reduce((a, b) => a + b, 0);
  const soma = (35000 + 200000 + juros).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  assert.ok(c.html.includes(`R$ ${soma} (`), soma);
});

test('confissão: juros simples, Lei de Usura e SAC', () => {
  const c = gerarContrato({ sim: { ...SIM, parametros: { ...PARAMS, instrumento: 'confissao', sistema: 'sac', taxa: 1 } }, credor: CREDOR, teto: 1 });
  assert.match(c.html, /confissão de dívida/i);
  assert.match(c.html, /Decreto 22\.626\/1933/);
  assert.match(c.html, /sem capitalização/);
  assert.match(c.html, /Sistema de Amortização Constante/);
  assert.match(c.html, /duzentos e sessenta e sete mil reais/);
});

test('toda lacuna dos dois contratos tem campo de preenchimento mapeado', () => {
  const vazio = { numero: 3, participante: { estadoCivil: 'casado(a)' }, imovel: { tipoUnidade: 'apartamento' }, contrato: {} };
  for (const inst of ['compraVenda', 'confissao']) {
    for (const mesesObra of [0, 24]) {
      const c = gerarContrato({ sim: { ...vazio, parametros: { ...PARAMS, instrumento: inst, sistema: 'sac', taxa: 1, mesesObra } }, credor: {} });
      const semCampo = c.pendencias.filter((r) => !CAMPOS_LACUNA[r]);
      assert.deepEqual(semCampo, [], `${inst}/${mesesObra}`);
    }
  }
});
