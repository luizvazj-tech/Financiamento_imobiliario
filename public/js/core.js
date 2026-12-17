/**
 * Núcleo de cálculo do simulador (funções puras, sem DOM).
 *
 * Duas fases:
 *  1. Obra (da data-base até a entrega das chaves): o saldo do preço, expresso em
 *     valores da data-base, é corrigido mês a mês pelo INCC. Cada pagamento da obra
 *     (parcela mensal ou balão) é informado em valores da data-base e pago corrigido
 *     pelo fator acumulado do INCC no mês do pagamento.
 *  2. Pós-chaves: o saldo corrigido nas chaves é financiado em Tabela Price ou SAC,
 *     com juros compostos mensais, correção monetária mensal opcional (ex.: IPCA) e
 *     balões que reduzem o valor da parcela ou o número de parcelas.
 */

export const MAX_MESES = 1200;
const EPS = 0.005;

/** Parcela da Tabela Price. */
export function pmtPrice(pv, i, n) {
  if (n <= 0) return pv;
  if (i === 0) return pv / n;
  return (pv * i) / (1 - Math.pow(1 + i, -n));
}

/** Converte taxa anual (decimal) em mensal equivalente (decimal). */
export function anualParaMensal(a) {
  return Math.pow(1 + a, 1 / 12) - 1;
}

/** Converte taxa mensal (decimal) em anual equivalente (decimal). */
export function mensalParaAnual(m) {
  return Math.pow(1 + m, 12) - 1;
}

/**
 * Expande balões (com repetição) em eventos por mês.
 * Retorna { [mes]: { parcela, prazo, total } }.
 */
export function expandirBaloes(baloes, limite = MAX_MESES) {
  const ev = {};
  for (const b of baloes || []) {
    const mes = Math.floor(+b.mes);
    const valor = +b.valor;
    const rep = Math.floor(+b.rep) || 0;
    if (!(mes >= 1) || !(valor > 0)) continue;
    const passo = rep > 0 ? rep : limite + 1;
    for (let m = mes; m <= limite; m += passo) {
      const e = ev[m] || (ev[m] = { parcela: 0, prazo: 0, total: 0 });
      if (b.modo === 'parcela') e.parcela += valor;
      else e.prazo += valor;
      e.total += valor;
    }
  }
  return ev;
}

/**
 * Lê uma lista de índices mensais em % ("1,04; 0,77 0.85") e devolve decimais.
 */
export function lerIndices(texto) {
  if (Array.isArray(texto)) return texto.map(Number).filter(Number.isFinite).map((v) => v / 100);
  return String(texto || '')
    .split(/[;\s\n]+/)
    .map((s) => s.trim().replace(',', '.'))
    .filter((s) => s !== '')
    .map(Number)
    .filter(Number.isFinite)
    .map((v) => v / 100);
}

/**
 * Fase de obra com correção mensal pelo INCC.
 *
 * @param {object} p
 * @param {number} p.saldoInicial  preço − sinal, em valores da data-base
 * @param {number} p.meses         meses da data-base até as chaves
 * @param {number} p.inccProjetado INCC mensal projetado (decimal), usado após os índices conhecidos
 * @param {number[]} p.inccConhecidos índices mensais já publicados (decimais), do 1º mês em diante
 * @param {number} p.parcela       parcela mensal de obra, em valores da data-base
 * @param {number} p.qtdParcelas   quantidade de parcelas mensais de obra (a partir do mês 1)
 * @param {Array}  p.baloes        balões de obra [{mes, valor, rep}] em valores da data-base
 */
export function simularObra(p) {
  const meses = Math.max(0, Math.floor(+p.meses || 0));
  const conhecidos = p.inccConhecidos || [];
  const proj = +p.inccProjetado || 0;
  const parcela = Math.max(0, +p.parcela || 0);
  const qtd = Math.max(0, Math.floor(p.qtdParcelas ?? meses));
  const ev = expandirBaloes(p.baloes, meses);

  let saldoBase = Math.max(0, +p.saldoInicial || 0);
  let fator = 1;
  let pagoBase = 0;
  let pagoCorrigido = 0;
  let pagoParcelas = 0;
  let pagoBaloes = 0;
  const rows = [];

  for (let t = 1; t <= meses; t++) {
    const indice = t <= conhecidos.length ? conhecidos[t - 1] : proj;
    fator *= 1 + indice;
    const parcBase = t <= qtd ? Math.min(parcela, saldoBase) : 0;
    const balBase = Math.min(ev[t]?.total || 0, saldoBase - parcBase);
    const base = parcBase + balBase;
    saldoBase -= base;
    if (saldoBase < EPS) saldoBase = 0;
    const parcCorr = parcBase * fator;
    const balCorr = balBase * fator;
    pagoBase += base;
    pagoCorrigido += parcCorr + balCorr;
    pagoParcelas += parcCorr;
    pagoBaloes += balCorr;
    rows.push({
      t,
      indice,
      conhecido: t <= conhecidos.length,
      fator,
      parcela: parcCorr,
      balao: balCorr,
      pagoBase: base,
      saldoBase,
      saldo: saldoBase * fator,
    });
  }

  const saldoChaves = saldoBase * fator;
  return {
    rows,
    meses,
    fator,
    saldoChaves,
    saldoChavesBase: saldoBase,
    pagoBase,
    pagoCorrigido,
    pagoParcelas,
    pagoBaloes,
    // Quanto o INCC acrescentou: sobre o que foi pago e sobre o saldo que resta nas chaves.
    custoIncc: pagoCorrigido - pagoBase + (saldoChaves - saldoBase),
  };
}

/**
 * Financiamento pós-chaves (Price ou SAC) com balões e correção monetária mensal opcional.
 *
 * Com correção c > 0, a cada mês o saldo é atualizado por (1 + c) antes dos juros, e a
 * parcela Price e a amortização SAC são atualizadas pelo mesmo fator (prestação
 * corrigida). Com c = 0 o resultado é idêntico ao simulador v1.
 */
export function simularFinanciamento(P, i, n, sistema, baloes, correcao = 0, enc = {}) {
  const adm = Math.max(0, +enc.adm || 0);
  const mip = Math.max(0, +enc.mip || 0);
  const dfi = Math.max(0, +enc.dfi || 0);
  let valorImovel = Math.max(0, +enc.valorImovel || 0);
  let totSeguros = 0;
  let totAdm = 0;
  let primeiraTotal = null;
  const ev = expandirBaloes(baloes);
  const c = +correcao || 0;
  const rows = [];
  let bal = P;
  let rem = n;
  let pmt = pmtPrice(bal, i, rem);
  let amortSac = bal / rem;
  let juros = 0;
  let pago = 0;
  let totBaloes = 0;
  let totCorrecao = 0;
  let primeira = null;

  for (let t = 1; t <= MAX_MESES && bal > EPS; t++) {
    const corr = bal * c;
    bal += corr;
    valorImovel *= 1 + c;
    // Seguros sobre o saldo antes da amortização (MIP) e sobre o valor do imóvel (DFI).
    const seguro = bal * mip + valorImovel * dfi;
    pmt *= 1 + c;
    amortSac *= 1 + c;
    const j = bal * i;
    let amort;
    let pay;
    if (sistema === 'price') {
      pay = Math.min(pmt, bal + j);
      amort = pay - j;
    } else {
      amort = Math.min(amortSac, bal);
      pay = amort + j;
    }
    if (primeira === null) { primeira = pay; primeiraTotal = pay + seguro + adm; }
    bal -= amort;
    rem = Math.max(rem - 1, 0);
    let balao = 0;
    const e = ev[t];
    if (e && bal > EPS) {
      const bp = Math.min(e.parcela, bal);
      const bz = Math.min(e.prazo, bal - bp);
      balao = bp + bz;
      bal -= balao;
      if (bp > 0 && bal > EPS && rem > 0) {
        pmt = pmtPrice(bal, i, rem);
        amortSac = bal / rem;
      }
    }
    if (bal < EPS) bal = 0;
    juros += j;
    pago += pay;
    totBaloes += balao;
    totCorrecao += corr;
    totSeguros += seguro;
    totAdm += adm;
    rows.push({ t, correcao: corr, parcela: pay, juros: j, amort, balao, saldo: bal, seguro, adm, total: pay + seguro + adm });
  }

  const naoQuita = bal > EPS;
  return {
    rows,
    juros,
    pago,
    totBaloes,
    totCorrecao,
    totSeguros,
    totAdm,
    primeiraTotal: primeiraTotal ?? 0,
    ultimaTotal: rows.length ? rows[rows.length - 1].total : 0,
    cet: cetMensal(P, rows),
    naoQuita,
    primeira: primeira ?? 0,
    fim: rows.length ? rows[Math.max(0, rows.length - 2)].parcela : 0,
    meses: rows.length,
    saldoFinal: bal,
  };
}

/**
 * Custo efetivo mensal: taxa interna de retorno do fluxo (valor liberado contra prestações totais
 * e pagamentos extraordinários), pelo método da bissecção.
 */
export function cetMensal(P, rows) {
  if (!(P > 0) || !rows.length) return 0;
  const vp = (r) => rows.reduce((acc, x) => acc + (x.total + x.balao) / Math.pow(1 + r, x.t), 0) - P;
  let lo = 0, hi = 0.2;
  if (vp(lo) < 0) return 0;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (vp(mid) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Converte a taxa informada (em %) na taxa mensal decimal, conforme o tipo. */
export function taxaMensalDe(taxa, tipo) {
  const t = (+taxa || 0) / 100;
  if (tipo === 'anualNominal') return t / 12;
  if (tipo === 'anualEfetiva') return anualParaMensal(t);
  return t;
}

/**
 * Simulação completa: obra + pós-chaves, com e sem os balões do pós-chaves.
 * Taxas em decimal.
 */
export function simularTudo(e) {
  const valor = Math.max(0, +e.valor || 0);
  const sinal = Math.max(0, +e.sinal || 0);
  const obra = simularObra({
    saldoInicial: valor - sinal,
    meses: e.mesesObra,
    inccProjetado: e.inccProjetado,
    inccConhecidos: e.inccConhecidos,
    parcela: e.parcelaObra,
    qtdParcelas: e.qtdParcelasObra,
    baloes: e.baloesObra,
  });
  const P = obra.saldoChaves;
  const enc = { adm: e.taxaAdm, mip: e.mip, dfi: e.dfi, valorImovel: (e.valorAvaliacao || valor) * obra.fator };
  const fin = simularFinanciamento(P, e.taxa, e.prazo, e.sistema, e.baloes, e.correcaoPos, enc);
  const base = simularFinanciamento(P, e.taxa, e.prazo, e.sistema, [], e.correcaoPos, enc);
  const custoTotal = sinal + obra.pagoCorrigido + fin.pago + fin.totBaloes + fin.totSeguros + fin.totAdm;
  return { valor, sinal, obra, P, fin, base, custoTotal };
}

/** Converte os parâmetros da tela (taxas em %) nas entradas do núcleo (decimais). */
export function entradasDeParametros(p) {
  return {
    valor: +p.valor || 0, sinal: +p.sinal || 0,
    mesesObra: +p.mesesObra || 0, inccProjetado: (+p.inccProjetado || 0) / 100, inccConhecidos: lerIndices(p.inccConhecidos),
    parcelaObra: +p.parcelaObra || 0, qtdParcelasObra: +p.qtdParcelasObra || 0, baloesObra: p.baloesObra || [],
    taxa: taxaMensalDe(p.taxa, p.taxaTipo), prazo: Math.min(Math.max(Math.floor(+p.prazo) || 1, 1), 600), sistema: p.sistema,
    correcaoPos: (+p.correcaoPos || 0) / 100, baloes: p.baloes || [],
    taxaAdm: +p.taxaAdm || 0, mip: (+p.mip || 0) / 100, dfi: (+p.dfi || 0) / 100, valorAvaliacao: +p.valorAvaliacao || 0,
  };
}
