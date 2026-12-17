const MAX_MESES = 1200;
function pmtPrice(pv, i, n){
  if (n <= 0) return pv;
  if (i === 0) return pv / n;
  return pv * i / (1 - Math.pow(1 + i, -n));
}
function expandir(baloes){
  const ev = {};
  for (const b of baloes){
    const mes = Math.floor(b.mes), valor = +b.valor, rep = Math.floor(b.rep) || 0;
    if (!(mes >= 1) || !(valor > 0)) continue;
    for (let m = mes; m <= MAX_MESES; m += (rep > 0 ? rep : MAX_MESES + 1)){
      const e = ev[m] || (ev[m] = {parcela: 0, prazo: 0});
      if (b.modo === 'parcela') e.parcela += valor; else e.prazo += valor;
    }
  }
  return ev;
}
function simular(P, i, n, sistema, baloes){
  const ev = expandir(baloes);
  const rows = [];
  let bal = P, rem = n;
  let pmt = pmtPrice(bal, i, rem);
  let amortSac = bal / rem;
  let juros = 0, pago = 0, totBaloes = 0;
  const primeira = sistema === 'price' ? pmt : amortSac + P * i;
  for (let t = 1; t <= MAX_MESES && bal > 0.005; t++){
    const j = bal * i;
    let amort, pay;
    if (sistema === 'price'){
      pay = Math.min(pmt, bal + j);
      amort = pay - j;
    } else {
      amort = Math.min(amortSac, bal);
      pay = amort + j;
    }
    bal -= amort; rem = Math.max(rem - 1, 0);
    let balao = 0;
    const e = ev[t];
    if (e && bal > 0.005){
      const bp = Math.min(e.parcela, bal);
      const bz = Math.min(e.prazo, bal - bp);
      balao = bp + bz;
      bal -= balao;
      if (bp > 0 && bal > 0.005 && rem > 0){
        pmt = pmtPrice(bal, i, rem);
        amortSac = bal / rem;
      }
    }
    if (bal < 0.005) bal = 0;
    juros += j; pago += pay; totBaloes += balao;
    rows.push({t, parcela: pay, juros: j, amort, balao, saldo: bal});
  }
  const naoQuita = bal > 0.005;
  return {rows, juros, pago, totBaloes, naoQuita, primeira,
          fim: rows.length ? rows[Math.max(0, rows.length - 2)].parcela : 0,
          meses: rows.length, saldoFinal: bal};
}
module.exports = { simular };
