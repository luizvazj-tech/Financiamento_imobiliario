/** Valores monetários por extenso, em português (até centenas de bilhões). */
const UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CT = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n) {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, d = Math.floor(r / 10), u = r % 10;
  const partes = [];
  if (c) partes.push(CT[c]);
  if (r < 20) { if (r) partes.push(UN[r]); } else { partes.push(DZ[d] + (u ? ' e ' + UN[u] : '')); }
  return partes.join(' e ');
}

function inteiro(n) {
  if (n === 0) return 'zero';
  const grupos = [];
  while (n > 0) { grupos.push(n % 1000); n = Math.floor(n / 1000); }
  const nomes = [['', ''], ['mil', 'mil'], ['milhão', 'milhões'], ['bilhão', 'bilhões']];
  const partes = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (!g) continue;
    let t = i === 1 && g === 1 ? 'mil' : ate999(g) + (i ? ' ' + nomes[i][g === 1 ? 0 : 1] : '');
    partes.push({ t, g, i });
  }
  // Conector "e" antes do último grupo quando ele é menor que 100 ou centena exata.
  return partes.map((p, k) => {
    if (k === 0) return p.t;
    const ultimo = k === partes.length - 1;
    return (ultimo && (p.g < 100 || p.g % 100 === 0) ? ' e ' : ', ') + p.t;
  }).join('').replace(/, /g, ' ');
}

export function reaisPorExtenso(valor) {
  const v = Math.round(Math.abs(+valor || 0) * 100);
  const r = Math.floor(v / 100), c = v % 100;
  const partes = [];
  if (r) {
    const t = inteiro(r);
    const de = r >= 1e6 && r % 1e6 === 0 ? ' de' : '';
    partes.push(t + de + (r === 1 ? ' real' : ' reais'));
  }
  if (c) partes.push(inteiro(c) + (c === 1 ? ' centavo' : ' centavos'));
  return partes.join(' e ') || 'zero real';
}

export function numeroPorExtenso(n) {
  return inteiro(Math.floor(Math.abs(+n || 0)));
}
