import { simularTudo, lerIndices, mensalParaAnual, entradasDeParametros, taxaMensalDe } from './core.js';
import { aplicarRegras, INSTRUMENTOS, TETO_CONFISSAO_PADRAO } from './regras.js';
import { api, usuarioAtual, formatarCpf, numeroSim } from './api.js';
import { gerarContrato, OPCOES_LACUNA } from './modelos.js';
import { marcar, processando } from './estado.js';
import { CEF_PADRAO, FONTE_CEF, resolverCEF } from './cef.js';
import { VERSAO, ICONES, mostrarVersao } from './versao.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct4 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const fat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 6, maximumFractionDigits: 6 });
const R = (v) => brl.format(v);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const CHAVE_SALVAS = 'simfin.salvas.v2';
const CHAVE_ATUAL = 'simfin.atual.v2';

// Exemplo: INCC-M (FGV) de abril a novembro de 2026 e cenário-base de 0,5471% a.m.
// (variação dos últimos 12 meses), conforme a memória de cálculo das conversas iniciais.
const EXEMPLO = {
  instrumento: 'compraVenda',
  valor: 297000, sinal: 30000, dataBase: '2026-03',
  mesesObra: 24, inccProjetado: 0.5471, inccConhecidos: '1,04; 0,77; 0,85; 0,62; 0,85; 0,25; 0,35; 0,30',
  parcelaObra: 1000, qtdParcelasObra: 24,
  baloesObra: [{ mes: 12, valor: 10000, rep: 12 }],
  taxa: 0.99, taxaTipo: 'mensal', prazo: 240, sistema: '', correcaoPos: 0,
  taxaAdm: 0, valorAvaliacao: 0, mip: 0, dfi: 0,
  baloes: [{ mes: 12, valor: 10000, rep: 12, modo: 'prazo' }],
  cef: '', cefRenda: 0, cefRegiao: 'sul', cefCotista: true,
};
const clone = (o) => JSON.parse(JSON.stringify(o));
let S = clone(EXEMPLO);
let ultimo = null;
let teto = TETO_CONFISSAO_PADRAO;
let usuario = null;
let credorDados = null;  // dados do credor (Garbosa) usados na minuta
let rascunho = {};
let pendMinuta = null;  // nº de campos vazios da minuta (null = aba indisponível)
let alterado = false;    // parâmetros mudaram desde a última gravação no cadastro
let salvoNav = false, linkCopiado = false;      // campos da minuta editados na aba "Dados do contrato" e ainda não gravados
let linhasCEF = CEF_PADRAO; let fonteCEF = FONTE_CEF; let cefAtual = null;
let reg = null; // registro do cadastro carregado (número, participante, imóvel)

const CAMPOS_NUM = ['valor', 'sinal', 'mesesObra', 'inccProjetado', 'parcelaObra', 'qtdParcelasObra', 'taxa', 'prazo', 'correcaoPos', 'taxaAdm', 'valorAvaliacao', 'mip', 'dfi'];
const CAMPOS_MOEDA = new Set(['valor', 'sinal', 'parcelaObra', 'taxaAdm', 'valorAvaliacao']);
const CAMPOS_PCT = new Set(['inccProjetado', 'taxa', 'correcaoPos', 'mip', 'dfi']);

/* ---------- formato brasileiro nos campos (R$, ponto de milhar, vírgula decimal) ---------- */
const brlCampo = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const moedaTexto = (v) => brlCampo.format(+v || 0).replace(/\u00a0/g, ' ');
const pctTexto = (v) => (+v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** "R$ 1.234,56" → 1234.56 */
function lerMoeda(txt) { const d = String(txt || '').replace(/\D/g, ''); return d ? +d / 100 : 0; }
/** "0,99" ou "0.99" ou "1.234,5" → número */
function lerPct(txt) {
  let t = String(txt || '').replace(/[%\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : 0;
}
/** Máscara de moeda ao digitar: os dígitos entram pela direita (centavos). */
function mascararMoeda(el) {
  const d = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 13);
  el.value = d ? moedaTexto(+d / 100) : '';
  el.setSelectionRange?.(el.value.length, el.value.length);
}
/** Percentual: aceita apenas dígitos e uma vírgula (o ponto vira vírgula). */
function mascararPct(el) {
  let v = el.value.replace(/\./g, ',').replace(/[^\d,-]/g, '');
  const i = v.indexOf(',');
  if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, '').slice(0, 4);
  el.value = v;
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.classList?.contains('moeda')) mascararMoeda(el);
  else if (el.classList?.contains('pct')) mascararPct(el);
}, true);
document.addEventListener('blur', (e) => {
  const el = e.target;
  if (el.classList?.contains('pct') && el.value !== '') el.value = pctTexto(lerPct(el.value));
}, true);

/* ---------- utilidades de data ---------- */
function somaMes(ym, k) {
  const [y, m] = (ym || '2026-01').split('-').map(Number);
  const d = (y * 12 + (m - 1)) + k;
  return { y: Math.floor(d / 12), m: d % 12 };
}
function rotuloMes(ym, k) {
  const { y, m } = somaMes(ym, k);
  return `${MESES[m]}/${String(y).slice(-2)}`;
}
function anosMeses(m) {
  const a = Math.floor(m / 12), r = m % 12;
  const pa = a ? a + (a === 1 ? ' ano' : ' anos') : '';
  const pr = r ? r + (r === 1 ? ' mês' : ' meses') : '';
  return [pa, pr].filter(Boolean).join(' e ') || '0 mês';
}

/* ---------- estado e persistência ---------- */
function valido(d) {
  return d && typeof d === 'object' && typeof d.valor === 'number' && Array.isArray(d.baloes);
}
function normalizar(d) {
  const s = { ...clone(EXEMPLO), ...d };
  s.baloes = Array.isArray(s.baloes) ? s.baloes : [];
  s.baloesObra = Array.isArray(s.baloesObra) ? s.baloesObra : [];
  return s;
}
function codificar(obj) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
}
function decodificar(txt) {
  try { return JSON.parse(decodeURIComponent(escape(atob(txt)))); } catch { return null; }
}
function lerSalvas() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SALVAS)) || []; } catch { return []; }
}
function gravarSalvas(l) {
  try { localStorage.setItem(CHAVE_SALVAS, JSON.stringify(l)); } catch { /* armazenamento indisponível */ }
}
function persistir() {
  try { localStorage.setItem(CHAVE_ATUAL, JSON.stringify(S)); } catch { /* ignora */ }
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 2200);
}

/* ---------- formulário ---------- */
function preencher() {
  for (const k of CAMPOS_NUM) $(k).value = CAMPOS_MOEDA.has(k) ? moedaTexto(S[k]) : CAMPOS_PCT.has(k) ? pctTexto(S[k]) : S[k];
  $('dataBase').value = S.dataBase;
  $('inccConhecidos').value = S.inccConhecidos;
  $('sistema').value = S.sistema;
  $('instrumento').value = S.instrumento || 'compraVenda';
  $('taxaTipo').value = S.taxaTipo || 'mensal';
  opcoesCEF();
  $('cef').value = S.cef || '';
  $('cefRenda').value = S.cefRenda ? moedaTexto(S.cefRenda) : '';
  $('cefRegiao').value = S.cefRegiao || 'sul';
  $('cefCotista').checked = S.cefCotista !== false;
  if (!S.valorAvaliacao) $('valorAvaliacao').value = '';
  renderBaloes();
  renderBaloesObra();
}
function lerEntradas() {
  for (const k of CAMPOS_NUM) S[k] = CAMPOS_MOEDA.has(k) ? lerMoeda($(k).value) : CAMPOS_PCT.has(k) ? lerPct($(k).value) : (+$(k).value || 0);
  S.valor = Math.max(S.valor, 0);
  S.sinal = Math.max(S.sinal, 0);
  S.mesesObra = Math.min(Math.max(Math.floor(S.mesesObra), 0), 120);
  S.qtdParcelasObra = Math.min(Math.max(Math.floor(S.qtdParcelasObra), 0), S.mesesObra);
  S.taxa = Math.max(S.taxa, 0);
  S.prazo = Math.min(Math.max(Math.floor(S.prazo) || 1, 1), 600);
  S.dataBase = $('dataBase').value || EXEMPLO.dataBase;
  S.inccConhecidos = $('inccConhecidos').value;
  S.sistema = $('sistema').value;
  S.instrumento = $('instrumento').value;
  S.taxaTipo = $('taxaTipo').value;
  S.cef = $('cef').value;
  S.cefRenda = lerMoeda($('cefRenda').value);
  S.cefRegiao = $('cefRegiao').value;
  S.cefCotista = $('cefCotista').checked;
  aplicarCEFTela();
}

/* ---------- condições de referência da Caixa (CEF) ---------- */
function opcoesCEF() {
  const sel = $('cef');
  const atual = sel.value || S.cef || '';
  sel.innerHTML = '<option value="">Próprias da Garbosa (informar juros abaixo)</option><option value="auto">Caixa (CEF): faixa identificada pela renda</option>'
    + linhasCEF.map((l) => `<option value="${esc(l.id)}">Caixa (CEF): ${esc(l.nome)}</option>`).join('');
  sel.value = atual;
}

/** Com condições da CEF: taxa nominal anual da linha, campos grifados e travados. */
function aplicarCEFTela() {
  cefAtual = resolverCEF(S, linhasCEF);
  const ativo = !!S.cef;
  document.querySelectorAll('.cef-dep').forEach((e) => { e.hidden = !ativo; });
  for (const id of ['taxa', 'taxaTipo', 'cef']) {
    $(id).classList.toggle('cef-campo', ativo);
  }
  $('taxa').readOnly = ativo && cefAtual?.taxa != null;
  $('taxaTipo').disabled = ativo && cefAtual?.taxa != null;
  if (ativo && cefAtual?.taxa != null) {
    S.taxa = cefAtual.taxa;
    S.taxaTipo = 'anualNominal';
    $('taxa').value = pctTexto(S.taxa);
    $('taxaTipo').value = 'anualNominal';
    $('taxa').title = $('taxaTipo').title = 'Definido pelas condições de referência da Caixa Econômica Federal';
  } else {
    $('taxa').title = $('taxaTipo').title = '';
  }
}

function avisoCEF() {
  if (!S.cef || !cefAtual) return '';
  const l = cefAtual.linha;
  const ast = l && !l.confirmado ? '**' : '';
  return `<div class="aviso-cef" role="note"><strong>Condições da Caixa Econômica Federal (CEF).</strong> ${l ? `Simulação com as condições de referência da linha <b>${esc(l.nome)}</b>: juros de <b>${pct.format(cefAtual.taxa)}% ao ano, nominais${ast}</b>${S.cefCotista === false ? ', não cotista do FGTS' : ', cotista do FGTS'}, região ${S.cefRegiao === 'nne' ? 'Norte e Nordeste' : 'Sul, Sudeste e Centro-Oeste'}${l.teto ? `; imóvel de até ${R(l.teto)}` : ''}${l.nota ? ` (${esc(l.nota)}${ast})` : ''}. ` : ''}Estas condições são da Caixa Econômica Federal, não da Garbosa Empreendimentos, e dependem de análise de crédito e de alteração pelo banco e pelo programa. Fonte: ${esc(fonteCEF)}.${ast ? ' ** Fonte única ou leitura não confirmada da tabela oficial.' : ''}${cefAtual.avisos.length ? `<br>${cefAtual.avisos.map(esc).join(' ')}` : ''}</div>`;
}

/** Aplica as regras do instrumento e mostra avisos e bloqueios. */
function regras() {
  const r = aplicarRegras(S, teto);
  const inst = r.instrumento;
  $('sistema').querySelector('option[value="price"]').disabled = !inst.sistemas.includes('price');
  if (r.params.sistema !== S.sistema) { S.sistema = r.params.sistema; $('sistema').value = S.sistema; }
  $('instrumento-base').textContent = 'Base legal: ' + inst.base + (inst.capitalizacao ? '' : `. Teto: ${pct.format(teto)}% a.m., sem capitalização, somente SAC.`);
  $('regras-msg').innerHTML = r.avisos.map((a) => `<div class="aviso">${a}</div>`).join('') +
    r.bloqueios.map((b) => `<div class="alert" style="margin-bottom:8px"><strong>Regra do instrumento</strong>${b}</div>`).join('');
  return r;
}

function htmlBalao(b, k, obra) {
  const p = obra ? 'o' : 'b';
  const titulo = obra ? 'Balão de obra' : 'Balão';
  const mesLabel = obra ? 'Mês da obra' : 'Mês da parcela';
  const modo = obra ? '' : `
      <div class="field"><label for="${p}o${k}">O balão reduz</label>
        <select id="${p}o${k}" data-k="${k}" data-f="modo">
          <option value="prazo"${b.modo === 'prazo' ? ' selected' : ''}>Nº de parcelas</option>
          <option value="parcela"${b.modo === 'parcela' ? ' selected' : ''}>Valor da parcela</option>
        </select>
      </div>`;
  return `
    <div class="balao${obra ? ' obra' : ''}">
      <div class="top-row"><span>${titulo} ${k + 1}</span><button type="button" class="btn small danger" data-del="${k}" aria-label="Remover ${titulo.toLowerCase()} ${k + 1}">Remover</button></div>
      <div class="field"><label for="${p}m${k}">${mesLabel}</label><input id="${p}m${k}" data-k="${k}" data-f="mes" type="number" min="1" step="1" inputmode="numeric" value="${+b.mes || 1}"></div>
      <div class="field"><label for="${p}v${k}">Valor (R$)${obra ? ', na data-base' : ''}</label><input id="${p}v${k}" data-k="${k}" data-f="valor" type="text" class="moeda" inputmode="numeric" autocomplete="off" value="${moedaTexto(+b.valor || 0)}"></div>
      <div class="field"><label for="${p}r${k}">Repetir a cada (meses)</label><input id="${p}r${k}" data-k="${k}" data-f="rep" type="number" min="0" step="1" inputmode="numeric" value="${+b.rep || 0}"><span class="hint">0 = só uma vez</span></div>
      ${modo}
    </div>`;
}
function renderBaloes() {
  const box = $('baloes');
  box.innerHTML = S.baloes.length ? S.baloes.map((b, k) => htmlBalao(b, k, false)).join('')
    : '<div class="empty">Nenhum balão. Adicione um para comparar.</div>';
}
function renderBaloesObra() {
  const box = $('baloesObra');
  box.innerHTML = S.baloesObra.length ? S.baloesObra.map((b, k) => htmlBalao(b, k, true)).join('')
    : '<div class="empty">Nenhum balão de obra.</div>';
}

/* ---------- gráfico ---------- */
function grafico(r) {
  const W = 680, H = 260, ml = 70, mr = 14, mt = 14, mb = 30;
  const obraRows = r.obra.rows;
  const nObra = obraRows.length;
  const xmax = Math.max(nObra + Math.max(r.base.rows.length, r.fin.rows.length), 1);
  const saldoIni = S.valor - S.sinal;
  const ymax = Math.max(saldoIni, r.P, ...obraRows.map((x) => x.saldo), ...r.fin.rows.map((x) => x.saldo), ...r.base.rows.map((x) => x.saldo), 1);
  const x = (t) => ml + (t / xmax) * (W - ml - mr);
  const y = (v) => mt + (1 - v / ymax) * (H - mt - mb);
  let dObra = `M${x(0).toFixed(1)},${y(saldoIni).toFixed(1)}`;
  for (const o of obraRows) dObra += ` L${x(o.t).toFixed(1)},${y(o.saldo).toFixed(1)}`;
  const caminho = (rows) => {
    let d = `M${x(nObra).toFixed(1)},${y(r.P).toFixed(1)}`;
    for (const o of rows) d += ` L${x(nObra + o.t).toFixed(1)},${y(o.saldo).toFixed(1)}`;
    return d;
  };
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const v = (ymax * k) / 4, yy = y(v);
    const lab = v >= 1e6 ? (v / 1e6).toFixed(2).replace('.', ',') + ' mi' : Math.round(v / 1000) + ' mil';
    g += `<line x1="${ml}" x2="${W - mr}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-width="1"/><text x="${ml - 8}" y="${yy + 4}" text-anchor="end">R$ ${lab}</text>`;
  }
  const passos = [6, 12, 24, 36, 60, 120, 240];
  const passo = passos.find((p) => xmax / p <= 8) || 240;
  for (let m = 0; m <= xmax; m += passo) {
    const { y: ano } = somaMes(S.dataBase, m);
    g += `<text x="${x(m)}" y="${H - 8}" text-anchor="middle">${m === 0 ? rotuloMes(S.dataBase, 0) : (m % 12 === 0 ? ano : rotuloMes(S.dataBase, m))}</text>`;
  }
  let faixa = '';
  if (nObra > 0) {
    faixa = `<rect x="${x(0)}" y="${mt}" width="${x(nObra) - x(0)}" height="${H - mt - mb}" fill="var(--obra-tint)"/>
      <line x1="${x(nObra)}" x2="${x(nObra)}" y1="${mt}" y2="${H - mb}" stroke="var(--accent)" stroke-width="2"/>
      <text x="${x(nObra) + 4}" y="${mt + 12}" style="fill:var(--accent-strong);font-weight:600">chaves</text>`;
  }
  const marcas = r.fin.rows.filter((o) => o.balao > 0);
  let dots = '';
  if (marcas.length <= 80) for (const o of marcas) dots += `<circle cx="${x(nObra + o.t).toFixed(1)}" cy="${y(o.saldo).toFixed(1)}" r="4" fill="var(--balao)" stroke="var(--surface)" stroke-width="1.5"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Saldo devedor ao longo do tempo: obra corrigida pelo INCC e financiamento com e sem balões">
    ${faixa}${g}
    ${nObra > 0 ? `<path d="${dObra}" fill="none" stroke="var(--obra)" stroke-width="2.6"/>` : ''}
    <path d="${caminho(r.base.rows)}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 4"/>
    <path d="${caminho(r.fin.rows)}" fill="none" stroke="var(--primary)" stroke-width="2.6"/>
    ${dots}
  </svg>`;
}

function linhaComp(rotulo, a, b, fmt, menorEhMelhor) {
  const d = b - a;
  let cls = '', txt = '—';
  if (Math.abs(d) > 0.004) {
    txt = (d > 0 ? '+' : '−') + fmt(Math.abs(d));
    if (menorEhMelhor !== null) cls = (d < 0) === menorEhMelhor ? 'good' : 'bad';
  }
  return `<tr><td>${rotulo}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td class="${cls}">${txt}</td></tr>`;
}

/* ---------- cálculo e resultado ---------- */
function entradasCore() {
  return entradasDeParametros(S);
}

function calcular() {
  lerEntradas();
  const iM = taxaMensalDe(S.taxa, S.taxaTipo);
  $('taxa-rotulo').textContent = S.taxaTipo === 'mensal' ? 'Juros (% a.m.)' : S.taxaTipo === 'anualNominal' ? 'Juros nominais (% a.a.)' : 'Juros efetivos (% a.a.)';
  $('taxa-ano').textContent = S.taxaTipo === 'mensal'
    ? 'equivale a ' + pct.format(mensalParaAnual(iM) * 100) + '% a.a. efetivos'
    : 'equivale a ' + pct4.format(iM * 100) + '% a.m.' + (S.taxaTipo === 'anualNominal' ? ' e ' + pct.format(mensalParaAnual(iM) * 100) + '% a.a. efetivos' : '');
  $('incc-ano').textContent = 'equivale a ' + pct.format(mensalParaAnual(S.inccProjetado / 100) * 100) + '% a.a.';
  $('corr-ano').textContent = S.correcaoPos ? 'equivale a ' + pct.format(mensalParaAnual(S.correcaoPos / 100) * 100) + '% a.a.' : 'Ex.: IPCA projetado; 0 = sem correção';
  $('prazo-anos').textContent = anosMeses(S.prazo);
  $('chaves-em').textContent = S.mesesObra ? 'chaves em ' + rotuloMes(S.dataBase, S.mesesObra) : 'imóvel pronto';

  const rg = regras();
  const out = $('resultado');
  if (S.valor <= 0) { out.innerHTML = '<div class="alert"><strong>Informe o preço do imóvel.</strong>Digite um valor maior que zero.</div>'; return; }
  if (S.valor - S.sinal <= 0) { out.innerHTML = '<div class="alert"><strong>A entrada cobre todo o preço.</strong>Não há saldo a pagar. Reduza a entrada.</div>'; return; }

  const r = simularTudo(entradasCore());
  ultimo = r;
  const { obra, fin, base, P } = r;
  const temObra = obra.meses > 0;
  const temBalao = S.baloes.some((b) => +b.valor > 0);
  const nConhecidos = lerIndices(S.inccConhecidos).length;
  const temEnc = S.taxaAdm > 0 || S.mip > 0 || S.dfi > 0;
  let html = avisoCEF();
  for (const b of rg.bloqueios) html += `<div class="alert no-print"><strong>O contrato não poderá ser gerado com estes parâmetros.</strong>${b}</div>`;

  // Premissas (aparece na impressão)
  html += `<section class="card" data-aba="premissas"><h2>Premissas da simulação</h2><div class="tablewrap"><table><tbody>
    <tr><td>Instrumento</td><td>${INSTRUMENTOS[S.instrumento]?.nome || ''}</td></tr>
    <tr><td>Condições de referência</td><td>${S.cef && cefAtual?.linha ? `<mark class="cef">Caixa Econômica Federal: ${esc(cefAtual.linha.nome)}, ${pct.format(cefAtual.taxa)}% a.a. nominais</mark>` : 'Próprias da Garbosa'}</td></tr>
    <tr><td>Preço na data-base (${rotuloMes(S.dataBase, 0)})</td><td>${R(S.valor)}</td></tr>
    <tr><td>Entrada / sinal</td><td>${R(S.sinal)}</td></tr>
    <tr><td>Meses até as chaves</td><td>${S.mesesObra}${temObra ? ' (' + rotuloMes(S.dataBase, S.mesesObra) + ')' : ''}</td></tr>
    <tr><td>INCC: publicados / projetado</td><td>${Math.min(nConhecidos, S.mesesObra)} meses / ${pct4.format(S.inccProjetado)}% a.m.</td></tr>
    <tr><td>Parcelas de obra</td><td>${S.qtdParcelasObra} × ${R(S.parcelaObra)} (data-base)</td></tr>
    <tr><td>Balões de obra</td><td>${S.baloesObra.filter((b) => +b.valor > 0).map((b) => `${R(+b.valor)} no mês ${b.mes}${+b.rep ? ' (a cada ' + b.rep + ' meses)' : ''}`).join('; ') || 'não há'}</td></tr>
    <tr><td>Juros pós-chaves</td><td>${pct4.format(iM * 100)}% a.m. (${S.taxaTipo === 'anualNominal' ? pct.format(S.taxa) + '% a.a. nominais; ' : ''}${pct.format(mensalParaAnual(iM) * 100)}% a.a. efetivos)</td></tr>
    <tr><td>Encargos mensais</td><td>${temEnc ? `taxa de administração ${R(S.taxaAdm)}; MIP ${pct4.format(S.mip)}% a.m. do saldo; DFI ${pct4.format(S.dfi)}% a.m. sobre ${R(S.valorAvaliacao || S.valor)}` : 'não informados'}</td></tr>
    <tr><td>Correção monetária pós-chaves</td><td>${pct.format(S.correcaoPos)}% a.m.</td></tr>
    <tr><td>Prazo e sistema</td><td>${S.prazo} meses, ${S.sistema === 'price' ? 'Tabela Price' : 'SAC'}</td></tr>
    <tr><td>Balões pós-chaves</td><td>${S.baloes.filter((b) => +b.valor > 0).map((b) => `${R(+b.valor)} na parcela ${b.mes}${+b.rep ? ' (a cada ' + b.rep + ' meses)' : ''}, reduz ${b.modo === 'parcela' ? 'a parcela' : 'o prazo'}`).join('; ') || 'não há'}</td></tr>
  </tbody></table></div></section>`;

  if (P <= 0.005) {
    html += `<div class="verdict">O preço é quitado durante a obra. Total pago corrigido: <strong>${R(S.sinal + obra.pagoCorrigido)}</strong>, dos quais <strong>${R(obra.pagoCorrigido - obra.pagoBase)}</strong> de INCC.</div>`;
  } else {
    let t = '';
    if (temObra) t += `Na entrega das chaves (${rotuloMes(S.dataBase, S.mesesObra)}), o saldo corrigido pelo INCC será de <strong>${R(P)}</strong>. `;
    if (fin.naoQuita) t += 'Com essas condições o financiamento não é quitado.';
    else {
      t += `O financiamento termina em <strong>${fin.meses} parcelas</strong> (${anosMeses(fin.meses)})`;
      if (temBalao && base.meses > fin.meses) t += `, ${base.meses - fin.meses} a menos que sem balões, com economia de <strong>${R(Math.max(base.juros - fin.juros, 0))}</strong> em juros`;
      t += '.';
    }
    html += `<div class="verdict">${t}</div>`;
  }

  if (temObra) {
    html += `<div class="group-title" data-aba="obra">Fase de obra</div><div class="tiles" data-aba="obra">
      <div class="tile obra"><div class="k">INCC acumulado até as chaves</div><div class="v">${pct.format((obra.fator - 1) * 100)}%</div><div class="s">fator ${fat.format(obra.fator)}</div></div>
      <div class="tile obra"><div class="k">Pago durante a obra</div><div class="v">${R(obra.pagoCorrigido)}</div><div class="s">${R(obra.pagoBase)} em valores da data-base</div></div>
      <div class="tile obra"><div class="k">Custo do INCC</div><div class="v">${R(obra.custoIncc)}</div><div class="s">sobre os pagamentos e o saldo das chaves</div></div>
      <div class="tile chaves"><div class="k">Saldo nas chaves</div><div class="v">${R(P)}</div><div class="s">${R(obra.saldoChavesBase)} na data-base</div></div>
    </div>`;
  }

  if (P > 0.005) {
    html += `<div class="group-title" data-aba="resumo">Financiamento pós-chaves</div><div class="tiles" data-aba="resumo">
      <div class="tile"><div class="k">Valor financiado</div><div class="v">${R(P)}</div><div class="s">${temObra ? 'saldo corrigido nas chaves' : R(S.valor) + ' menos ' + R(S.sinal)}</div></div>
      <div class="tile main"><div class="k">Primeira parcela</div><div class="v">${R(fin.primeira)}</div><div class="s">${S.sistema === 'price' ? 'Tabela Price' : 'SAC, decrescente'}${S.correcaoPos ? ', corrigida' : ''}</div></div>
      <div class="tile"><div class="k">Parcela no fim do prazo</div><div class="v">${R(fin.fim)}</div><div class="s">${S.sistema === 'price' ? 'após balões que reduzem a parcela' : 'última parcela cheia'}</div></div>
      <div class="tile"><div class="k">Número de parcelas</div><div class="v">${fin.meses}</div><div class="s">${anosMeses(fin.meses)}</div></div>
      <div class="tile"><div class="k">Total em juros</div><div class="v">${R(fin.juros)}</div><div class="s">sem balões: ${R(base.juros)}</div></div>
      ${temEnc ? `<div class="tile main"><div class="k">1ª prestação com encargos</div><div class="v">${R(fin.primeiraTotal)}</div><div class="s">seguros ${R(fin.rows[0]?.seguro || 0)} + taxa ${R(S.taxaAdm)}</div></div>
      <div class="tile"><div class="k">Última prestação com encargos</div><div class="v">${R(fin.ultimaTotal)}</div><div class="s">seguros e taxa: ${R(fin.totSeguros + fin.totAdm)} no prazo</div></div>` : ''}
      <div class="tile"><div class="k">Custo efetivo total (CET)</div><div class="v">${pct.format(mensalParaAnual(fin.cet) * 100)}% a.a.</div><div class="s">${pct4.format(fin.cet * 100)}% a.m., ${temEnc ? 'com' : 'sem'} encargos</div></div>
      ${S.correcaoPos ? `<div class="tile"><div class="k">Correção monetária</div><div class="v">${R(fin.totCorrecao)}</div><div class="s">acrescida ao saldo no prazo</div></div>` : ''}
    </div>`;
  }

  html += `<div class="group-title" data-aba="resumo">Visão geral</div><div class="tiles" data-aba="resumo">
    <div class="tile main"><div class="k">Custo total do imóvel</div><div class="v">${R(r.custoTotal)}</div><div class="s">entrada + obra + parcelas + balões</div></div>
    <div class="tile"><div class="k">Acréscimo sobre o preço</div><div class="v">${R(r.custoTotal - S.valor)}</div><div class="s">${pct.format((r.custoTotal / S.valor - 1) * 100)}% sobre ${R(S.valor)}</div></div>
    <div class="tile"><div class="k">Quitação prevista</div><div class="v">${rotuloMes(S.dataBase, obra.meses + fin.meses)}</div><div class="s">${anosMeses(obra.meses + fin.meses)} após a data-base</div></div>
  </div>`;

  html += `<section class="card" data-aba="resumo"><h2>Saldo devedor ao longo do tempo</h2>
    ${grafico(r)}
    <div class="legend">${temObra ? '<span><i class="ob"></i>Obra (corrigido pelo INCC)</span>' : ''}<span><i></i>Com balões</span><span><i class="sem"></i>Sem balões</span><span><b></b>Mês de balão</span></div>
  </section>`;

  if (P > 0.005) {
    html += `<section class="card" data-aba="resumo"><h2>Financiamento com e sem balões</h2>
      <div class="tablewrap"><table>
        <thead><tr><th></th><th>Sem balões</th><th>Com balões</th><th>Diferença</th></tr></thead>
        <tbody>
          ${linhaComp('Primeira parcela', base.primeira, fin.primeira, R, true)}
          ${linhaComp('Parcela no fim do prazo', base.fim, fin.fim, R, true)}
          ${linhaComp('Número de parcelas', base.meses, fin.meses, (v) => String(Math.round(v)), true)}
          ${linhaComp('Total em balões', base.totBaloes, fin.totBaloes, R, null)}
          ${linhaComp('Total em juros', base.juros, fin.juros, R, true)}
          ${linhaComp('Total pago (parcelas + balões)', base.pago + base.totBaloes, fin.pago + fin.totBaloes, R, true)}
        </tbody>
      </table></div></section>`;
  }

  if (temObra) {
    const linhas = obra.rows.map((o) => `<tr class="${o.balao > 0 ? 'balao-row' : ''}${o.conhecido ? '' : ' proj'}"><td>${o.t}</td><td>${rotuloMes(S.dataBase, o.t)}</td><td class="idx">${pct4.format(o.indice * 100)}%${o.conhecido ? '' : '*'}</td><td>${fat.format(o.fator)}</td><td>${o.parcela > 0 ? R(o.parcela) : '—'}</td><td>${o.balao > 0 ? R(o.balao) : '—'}</td><td>${R(o.saldo)}</td></tr>`).join('');
    html += `<section class="card" data-aba="obra"><details open><summary><h2>Memória de cálculo da obra (${obra.meses} meses)</h2></summary>
      <div class="scroll"><table>
        <thead><tr><th>Mês</th><th>Competência</th><th>INCC</th><th>Fator acumulado</th><th>Parcela corrigida</th><th>Balão corrigido</th><th>Saldo corrigido</th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
      <p class="notes">* índice projetado. Fator acumulado = produto de (1 + INCC mensal) desde a data-base. Pagamento corrigido = valor na data-base × fator do mês.</p>
      <div class="row-actions"><button type="button" class="btn ghost small" data-csv="obra">Baixar CSV da obra</button></div>
    </details></section>`;
  }

  if (P > 0.005) {
    const off = obra.meses;
    const linhas = fin.rows.map((o) => `<tr class="${o.balao > 0 ? 'balao-row' : ''}"><td>${o.t}</td><td>${rotuloMes(S.dataBase, off + o.t)}</td>${S.correcaoPos ? `<td>${R(o.correcao)}</td>` : ''}<td>${R(o.parcela)}</td><td>${R(o.juros)}</td><td>${R(o.amort)}</td>${temEnc ? `<td>${R(o.seguro)}</td><td>${R(o.adm)}</td><td><strong>${R(o.total)}</strong></td>` : ''}<td>${o.balao > 0 ? R(o.balao) : '—'}</td><td>${R(o.saldo)}</td></tr>`).join('');
    html += `<section class="card" data-aba="financiamento"><details open><summary><h2>Tabela do financiamento (${fin.meses} parcelas)</h2></summary>
      <div class="scroll"><table>
        <thead><tr><th>Parcela</th><th>Competência</th>${S.correcaoPos ? '<th>Correção</th>' : ''}<th>${temEnc ? 'Amort. + juros' : 'Valor pago'}</th><th>Juros</th><th>Amortização</th>${temEnc ? '<th>Seguros</th><th>Taxa adm.</th><th>Prestação total</th>' : ''}<th>Balão</th><th>Saldo devedor</th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
      <div class="row-actions"><button type="button" class="btn ghost small" data-csv="fin">Baixar CSV do financiamento</button></div>
    </details></section>`;
  }

  html += `<p class="emissao">Sistema simulador, versão ${VERSAO}. Simulação${reg ? ' nº ' + numeroSim(reg.numero) : ''} emitida em ${new Date().toLocaleString('pt-BR')}${usuario ? ' por ' + esc(usuario.nome) : ''}. Valores estimados com base nos índices informados.</p>`;
  html += `<p class="notes" data-aba="premissas">Metodologia: na obra, o saldo do preço (preço menos sinal) é mantido em valores da data-base e atualizado pelo fator acumulado do INCC; cada parcela ou balão de obra é pago pelo valor da data-base multiplicado pelo fator do mês do pagamento, sem defasagem de índice. Após as chaves, o saldo corrigido é financiado com juros compostos e taxa mensal constante; havendo correção monetária, o saldo é atualizado antes dos juros e a prestação é corrigida pelo mesmo índice. O balão abate o saldo depois dos juros do mês. ${nConhecidos ? 'Os índices publicados informados devem ser conferidos com a série oficial da FGV IBRE.' : ''} Simulação para estudo: o contrato assinado prevalece, inclusive quanto ao índice, à defasagem e ao termo final da correção.</p>`;

  pendMinuta = null;
  if (usuario) html += `<section class="no-print" data-aba="contrato">${painelContrato(rg)}</section>`;
  out.innerHTML = html;
  montarAbas(out, temObra, P > 0.005);
  ribbon(r, temEnc);
  estadoMenus();
}

/* ---------- abas de resultados e faixa de indicadores ---------- */
let abaAtual = 'resumo';
const ABAS = [
  ['resumo', 'Resumo', 'Visão geral do custo, das parcelas e do saldo devedor.'],
  ['obra', 'Obra e INCC', 'Correção mensal pelo INCC da data-base até a entrega das chaves.'],
  ['financiamento', 'Financiamento', 'Prestações mês a mês após a entrega das chaves.'],
  ['premissas', 'Premissas e metodologia', 'Dados informados e critérios de cálculo.', 'Premissas'],
  ['contrato', 'Dados do contrato', 'Campos exigidos pela minuta do instrumento escolhido. A lista muda conforme o instrumento, o sistema de amortização, o tipo de unidade e o estado civil.'],
];
function montarAbas(out, temObra, temFin) {
  const disponiveis = ABAS.filter(([id]) => (id !== 'obra' || temObra) && (id !== 'financiamento' || temFin) && (id !== 'contrato' || usuario));
  if (!disponiveis.some(([id]) => id === abaAtual)) abaAtual = 'resumo';
  const nav = document.createElement('div');
  nav.className = 'tabs-res';
  nav.setAttribute('role', 'tablist');
  const selo = (id) => {
    if (id !== 'contrato' || pendMinuta == null) return '';
    return pendMinuta ? ` data-estado="pendente" title="${pendMinuta} campo(s) da minuta a preencher"` : ' data-estado="ok" title="Todos os campos da minuta preenchidos"';
  };
  nav.innerHTML = disponiveis.map(([id, nome, , curto]) => `<button type="button" role="tab" data-aba-btn="${id}" aria-selected="${id === abaAtual}"${selo(id)}>${curto || nome}${id === 'contrato' && pendMinuta ? ` <span class="qtd">${pendMinuta}</span>` : ''}</button>`).join('')
;
  const panes = {};
  for (const [id, nome, lead] of disponiveis) {
    const pane = document.createElement('div');
    pane.className = 'pane';
    pane.dataset.pane = id;
    if (id === 'contrato') pane.classList.add('no-print');
    pane.hidden = id !== abaAtual;
    pane.innerHTML = `<h2>${nome}</h2><p class="lead">${lead}</p>`;
    panes[id] = pane;
  }
  const emissao = out.querySelector('.emissao');
  for (const el of [...out.querySelectorAll('[data-aba]')]) (panes[el.dataset.aba] || panes.resumo).appendChild(el);
  out.appendChild(nav);
  for (const [id] of disponiveis) out.appendChild(panes[id]);
  if (emissao) out.appendChild(emissao);
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aba-btn]');
    if (!b) return;
    abaAtual = b.dataset.abaBtn;
    nav.querySelectorAll('[data-aba-btn]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    out.querySelectorAll('.pane').forEach((x) => { x.hidden = x.dataset.pane !== abaAtual; });
  });
}

function ribbon(r, temEnc) {
  const el = $('ribbon');
  if (!el) return;
  const chips = [
    ['Preço', R(S.valor)],
    ['Entrada', R(S.sinal)],
  ];
  if (r.obra.meses) chips.push(['Saldo nas chaves', R(r.P) + ' · ' + rotuloMes(S.dataBase, r.obra.meses)]);
  else chips.push(['Valor financiado', R(r.P)]);
  if (r.P > 0.005) {
    chips.push(['1ª prestação', R(temEnc ? r.fin.primeiraTotal : r.fin.primeira)]);
    chips.push(['Prazo', `${r.fin.meses} meses · ${S.sistema === 'price' ? 'Price' : 'SAC'}`]);
    chips.push(['CET', pct.format(mensalParaAnual(r.fin.cet) * 100) + '% a.a.']);
  }
  chips.push(['Instrumento', S.instrumento === 'confissao' ? 'Confissão de dívida' : 'Compra e venda']);
  if (S.cef && cefAtual?.linha) chips.push(['Condições', 'Caixa (CEF)']);
  chips.push(['Custo total', R(r.custoTotal)]);
  el.innerHTML = chips.map(([k, v], i) => `<span${i === chips.length - 1 ? ' class="dest"' : k === 'Condições' ? ' class="cef"' : ''}><i>${k}</i><b>${esc(v)}</b></span>`).join('');
  $('params-hint').textContent = INSTRUMENTOS[S.instrumento]?.curto || '';
}

/* ---------- CSV ---------- */
function baixarCSV(qual) {
  if (!ultimo) return;
  const f = (v) => v.toFixed(2).replace('.', ',');
  let linhas;
  if (qual === 'obra') {
    linhas = ['mes;competencia;incc_pct;fator;parcela_corrigida;balao_corrigido;saldo_corrigido']
      .concat(ultimo.obra.rows.map((o) => [o.t, rotuloMes(S.dataBase, o.t), (o.indice * 100).toFixed(4).replace('.', ','), o.fator.toFixed(6).replace('.', ','), f(o.parcela), f(o.balao), f(o.saldo)].join(';')));
  } else {
    const off = ultimo.obra.meses;
    linhas = ['parcela;competencia;correcao;amortizacao_mais_juros;juros;amortizacao;seguros;taxa_adm;prestacao_total;balao;saldo']
      .concat(ultimo.fin.rows.map((o) => [o.t, rotuloMes(S.dataBase, off + o.t), f(o.correcao), f(o.parcela), f(o.juros), f(o.amort), f(o.seguro), f(o.adm), f(o.total), f(o.balao), f(o.saldo)].join(';')));
  }
  const blob = new Blob(['\ufeff' + linhas.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = qual === 'obra' ? 'simulacao-obra-incc.csv' : 'simulacao-financiamento.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* ---------- simulações salvas ---------- */
function abrirSalvas() {
  const l = lerSalvas();
  const ul = $('lista-salvas');
  ul.innerHTML = l.length ? l.map((s, k) => `<li><div><div class="nm">${esc(s.nome)}</div><div class="dt">${esc(new Date(s.em).toLocaleString('pt-BR'))}</div></div>
      <div class="btns"><button type="button" class="btn small" data-abrir="${k}">Abrir</button><button type="button" class="btn small danger" data-excluir="${k}">Excluir</button></div></li>`).join('')
    : '<li class="empty" style="border:0">Nenhuma simulação salva neste navegador.</li>';
  const d = $('dlg-salvas');
  if (!d.open) d.showModal();
}
function salvarAtual() {
  const nome = prompt('Nome da simulação:', `Imóvel ${R(S.valor)} — ${rotuloMes(S.dataBase, 0)}`);
  if (!nome) return;
  const l = lerSalvas();
  l.unshift({ nome: nome.slice(0, 120), em: Date.now(), dados: clone(S) });
  gravarSalvas(l.slice(0, 50));
  salvoNav = true; if (!reg) alterado = false; estadoMenus();
  toast('Simulação salva neste navegador.');
}

/* ---------- eventos ---------- */
function aposMudanca() { alterado = true; linkCopiado = false; calcular(); persistir(); }

/** Selos dos menus do alto: ✓ gravado, ● alterações não gravadas. */
function estadoMenus() {
  const cad = $('bt-cadastrar');
  if (cad && cad.dataset.estado !== 'proc') {
    if (!reg) marcar(cad, null, 'Gravar esta simulação no cadastro, com número');
    else if (alterado) marcar(cad, 'pendente', `Há alterações não gravadas na simulação nº ${numeroSim(reg.numero)}`);
    else marcar(cad, 'ok', `Gravada no cadastro como nº ${numeroSim(reg.numero)}`);
  }
  marcar($('bt-salvar'), salvoNav ? (alterado ? 'pendente' : 'ok') : null);
  marcar($('bt-link'), linkCopiado ? 'ok' : null);
}
function onBalao(lista, rerender) {
  return (e) => {
    const t = e.target, k = t.getAttribute('data-k'), f = t.getAttribute('data-f');
    if (k !== null && f) {
      S[lista][+k][f] = f === 'modo' ? t.value : f === 'valor' ? lerMoeda(t.value) : (+t.value || 0);
      aposMudanca();
    }
  };
}
function onRemover(lista, rerender) {
  return (e) => {
    const k = e.target.getAttribute && e.target.getAttribute('data-del');
    if (k === null || k === undefined) return;
    S[lista].splice(+k, 1);
    rerender();
    aposMudanca();
  };
}


async function iniciar() {
  const doLink = location.hash.startsWith('#s=') ? decodificar(location.hash.slice(3)) : null;
  let local = null;
  try { local = JSON.parse(localStorage.getItem(CHAVE_ATUAL)); } catch { /* ignora */ }
  if (valido(doLink)) S = normalizar(doLink);
  else if (valido(local)) S = normalizar(local);
  if (doLink) history.replaceState(null, '', location.pathname + location.search);


  preencher();
  calcular();
  await conectarServidor();

  for (const id of [...CAMPOS_NUM, 'dataBase', 'inccConhecidos']) $(id).addEventListener('input', aposMudanca);
  $('sistema').addEventListener('change', aposMudanca);
  $('instrumento').addEventListener('change', aposMudanca);
  $('taxaTipo').addEventListener('change', aposMudanca);
  for (const id of ['cef', 'cefRegiao', 'cefCotista']) $(id).addEventListener('change', aposMudanca);
  $('cefRenda').addEventListener('input', aposMudanca);
  for (const [box, lista, rr] of [['baloes', 'baloes', renderBaloes], ['baloesObra', 'baloesObra', renderBaloesObra]]) {
    $(box).addEventListener('input', onBalao(lista));
    $(box).addEventListener('change', onBalao(lista));
    $(box).addEventListener('click', onRemover(lista, rr));
  }
  $('add-balao').addEventListener('click', () => { S.baloes.push({ mes: 12, valor: 5000, rep: 0, modo: 'prazo' }); renderBaloes(); aposMudanca(); });
  $('add-anual').addEventListener('click', () => { S.baloes.push({ mes: 12, valor: 10000, rep: 12, modo: 'prazo' }); renderBaloes(); aposMudanca(); });
  $('add-balao-obra').addEventListener('click', () => { S.baloesObra.push({ mes: Math.min(12, S.mesesObra || 1), valor: 10000, rep: 0 }); renderBaloesObra(); aposMudanca(); });

  $('resultado').addEventListener('click', (e) => {
    const q = e.target.getAttribute && e.target.getAttribute('data-csv');
    if (q) baixarCSV(q);
  });

  $('bt-salvar').addEventListener('click', salvarAtual);
  $('bt-abrir').addEventListener('click', abrirSalvas);
  $('dlg-fechar').addEventListener('click', () => $('dlg-salvas').close());
  $('lista-salvas').addEventListener('click', (e) => {
    const a = e.target.getAttribute('data-abrir');
    const x = e.target.getAttribute('data-excluir');
    const l = lerSalvas();
    if (a !== null && l[+a]) {
      S = normalizar(l[+a].dados);
      preencher(); aposMudanca();
      $('dlg-salvas').close();
      toast('Simulação aberta.');
    } else if (x !== null && l[+x] && confirm(`Excluir "${l[+x].nome}"?`)) {
      l.splice(+x, 1); gravarSalvas(l); abrirSalvas();
    }
  });
  $('bt-link').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '#s=' + codificar(S);
    try { await navigator.clipboard.writeText(url); linkCopiado = true; estadoMenus(); toast('Link da simulação copiado.'); }
    catch { prompt('Copie o link da simulação:', url); }
  });
  $('bt-imprimir').addEventListener('click', () => processando($('bt-imprimir'), async () => {
    calcular();
    document.querySelectorAll('#resultado details').forEach((d) => { d.open = true; });
    await new Promise((r) => setTimeout(r, 120));
    window.print();
  }));
  window.addEventListener('beforeprint', () => document.querySelectorAll('#resultado details').forEach((d) => { d.open = true; }));
  $('bt-exemplo').addEventListener('click', () => {
    if (!confirm('Substituir os dados atuais pelo exemplo?')) return;
    S = clone(EXEMPLO); preencher(); aposMudanca();
  });
}

/* ---------- cadastro no servidor ---------- */
const CAMPOS_P = ['nome', 'cpf', 'rg', 'rgOrgao', 'nacionalidade', 'estadoCivil', 'regimeBens', 'profissao', 'matricula', 'empregador', 'endereco', 'cidadeUf', 'cep', 'email', 'telefone', 'conjugeNome', 'conjugeCpf', 'conjugeRg', 'conjugeNacionalidade', 'conjugeProfissao'];
const CAMPOS_I = ['empreendimento', 'unidade', 'endereco', 'matricula', 'cartorio', 'areaPrivativa', 'vagas', 'descricao', 'registroIncorporacao', 'afetacao',
  'tipoUnidade', 'fracaoIdeal', 'oficioRI', 'comarcaRI', 'inscricaoImobiliaria', 'tituloAquisitivo', 'habitese', 'cndObra', 'onus'];
const CAMPOS_K = ['vencimentoDia', 'local', 'data', 'valorLeilao', 'carencia', 'penaDistrato', 'parcelasVencimento', 'garantia', 'observacoes',
  'entradaForma', 'primeiraParcela', 'indice', 'indiceSubstituto', 'corretagemValor', 'corretagemResponsavel', 'corretagemBeneficiario', 'posse'];

function mostrarRegistro() {
  const box = $('registro');
  if (!reg) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div><span class="n">Simulação nº ${numeroSim(reg.numero)}</span> · ${esc(reg.nome)}${reg.cpf ? ' · CPF ' + formatarCpf(reg.cpf) : ''}${reg.titulo ? ' · ' + esc(reg.titulo) : ''}</div>
    <div class="btns">
      <button type="button" class="btn small" id="bt-atualizar" title="Gravar os parâmetros atuais nesta simulação">${ICONES.salvar}Atualizar</button>
      <button type="button" class="btn ghost small" id="bt-dados" title="Editar dados do participante, do imóvel e do contrato">${ICONES.pessoa}Dados</button>
      <a class="btn ghost small" href="contrato.html?n=${reg.numero}" title="Gerar contrato">${ICONES.contrato}Contrato</a>
      <button type="button" class="btn ghost small" id="bt-desvincular" title="Salvar como nova simulação, com outro número">${ICONES.copiar}Nova a partir desta</button>
      ${usuario?.papel === 'admin' ? `<button type="button" class="btn small danger" id="bt-excluir" title="Excluir esta simulação">${ICONES.excluir}Excluir</button>` : ''}
    </div>`;
  $('bt-atualizar').addEventListener('click', atualizarRegistro);
  $('bt-dados').addEventListener('click', abrirCadastro);
  $('bt-excluir')?.addEventListener('click', excluirRegistro);
  $('bt-desvincular').addEventListener('click', () => { reg = null; history.replaceState(null, '', location.pathname); mostrarRegistro(); toast('Ao salvar no cadastro, será criado um novo número.'); });
}

async function atualizarRegistro() {
  if (!reg) return;
  lerEntradas();
  try {
    reg = await processando($('bt-atualizar'), () => processando($('bt-cadastrar'), () => api('PUT', '/api/simulacoes/' + reg.numero, { titulo: reg.titulo, participante: reg.participante, imovel: reg.imovel, contrato: reg.contrato, parametros: clone(S) })));
    alterado = false;
    mostrarRegistro(); estadoMenus();
    toast(`Simulação nº ${numeroSim(reg.numero)} atualizada.`);
  } catch (e) { toast(e.message); }
}

async function excluirRegistro() {
  if (!reg || !confirm(`Excluir definitivamente a simulação nº ${numeroSim(reg.numero)}, de ${reg.nome}? Esta ação não pode ser desfeita.`)) return;
  try {
    await api('DELETE', '/api/simulacoes/' + reg.numero);
    toast(`Simulação nº ${numeroSim(reg.numero)} excluída.`);
    reg = null;
    history.replaceState(null, '', location.pathname);
    mostrarRegistro();
  } catch (e) { toast(e.message); }
}

/* ---------- aba "Dados do contrato": campos da minuta conforme a escolha do usuário ---------- */
const SECOES = [['participante', 'Comprador / devedor'], ['imovel', 'Imóvel'], ['contrato', 'Condições do contrato'], ['credor', 'Credor (Garbosa) · somente administrador altera']];

function dadosMinuta() {
  const d = { participante: { ...(reg?.participante || {}) }, imovel: { ...(reg?.imovel || {}) }, contrato: { ...(reg?.contrato || {}) }, credor: { ...(credorDados || {}) } };
  for (const [k, v] of Object.entries(rascunho)) { const [a, b] = k.split('.'); d[a][b] = v; }
  return d;
}

function painelContrato(rg) {
  const d = dadosMinuta();
  let g;
  try {
    g = gerarContrato({ sim: { numero: reg?.numero || 0, titulo: reg?.titulo, parametros: clone(S), participante: d.participante, imovel: d.imovel, contrato: d.contrato }, credor: d.credor, teto });
  } catch (e) { return `<div class="alert"><strong>Não foi possível montar os campos da minuta.</strong>${esc(e.message)}</div>`; }
  const admin = usuario?.papel === 'admin';
  pendMinuta = g.pendencias.length;
  const falta = new Set(g.pendencias);
  let h = `<p class="lead" style="margin-top:0"><strong>${esc(g.titulo)}.</strong> ${g.pendencias.length ? `${g.pendencias.length} campo(s) ainda vazio(s), destacados abaixo.` : 'Todos os campos da minuta estão preenchidos.'} Ao salvar, os dados vão para o cadastro${reg ? ` da simulação nº ${numeroSim(reg.numero)}` : ' e a simulação recebe um número'}.</p>`;
  if (rg.bloqueios.length) h += `<div class="alert"><strong>O contrato só poderá ser gerado depois de corrigidos os parâmetros.</strong>${rg.bloqueios.join(' ')}</div>`;
  if (g.alertas.length) h += `<div class="aviso">${g.alertas.map(esc).join(' ')}</div>`;
  for (const [sec, nome] of SECOES) {
    const campos = g.usados.filter((u) => u.campo.startsWith(sec + '.'));
    if (!campos.length) continue;
    h += `<h3 class="sub" style="margin:18px 0 8px">${nome}</h3><div class="fields">`;
    for (const { campo, rotulo } of campos) {
      const chave = campo.split('.')[1];
      let v = d[sec][chave] ?? '';
      if (/cpf/i.test(chave)) v = formatarCpf(v);
      const bloqueado = sec === 'credor' && !admin ? ' disabled' : '';
      const cls = `campo-minuta${falta.has(rotulo) ? ' falta' : ''}`;
      const id = 'm-' + campo.replace('.', '-');
      const ctrl = OPCOES_LACUNA[campo]
        ? `<select id="${id}" class="${cls}" data-campo="${campo}"${bloqueado}><option value="">—</option>${OPCOES_LACUNA[campo].map(([o, t]) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
        : `<input id="${id}" class="${cls}" data-campo="${campo}" value="${esc(v)}" maxlength="500" autocomplete="off"${bloqueado}>`;
      const rot = rotulo.charAt(0).toUpperCase() + rotulo.slice(1);
      h += `<div class="field${/descrição|ônus|garantia|qualificação|forma de pagamento/.test(rotulo) ? ' full' : ''}"><label for="${id}">${esc(rot)}</label>${ctrl}</div>`;
    }
    h += '</div>';
  }
  h += `<div class="row-actions" style="margin-top:16px"><button type="button" class="btn" id="bt-salvar-minuta">${reg ? `Salvar no cadastro nº ${numeroSim(reg.numero)}` : 'Salvar no cadastro e gerar número'}</button>${reg ? ` <a class="btn ghost" href="contrato.html?n=${reg.numero}">Abrir minuta</a>` : ''}</div>`;
  return h;
}

async function salvarMinuta() {
  lerEntradas();
  const d = dadosMinuta();
  const credorAlterado = Object.keys(rascunho).some((k) => k.startsWith('credor.'));
  if (!String(d.participante.nome || '').trim()) { toast('Informe o nome do participante.'); return; }
  try {
    const corpo = { titulo: reg?.titulo || '', participante: d.participante, imovel: d.imovel, contrato: d.contrato, parametros: clone(S) };
    await processando($('bt-salvar-minuta'), () => processando($('bt-cadastrar'), async () => {
      if (credorAlterado && usuario?.papel === 'admin') credorDados = await api('PUT', '/api/config/credor', d.credor);
      reg = reg ? await api('PUT', '/api/simulacoes/' + reg.numero, corpo) : await api('POST', '/api/simulacoes', corpo);
    }));
    rascunho = {};
    alterado = false;
    history.replaceState(null, '', location.pathname + '?n=' + reg.numero);
    mostrarRegistro();
    calcular();
    toast(`Dados do contrato gravados na simulação nº ${numeroSim(reg.numero)}.`);
  } catch (e) { toast(e.message); }
}

$('resultado').addEventListener('input', (e) => {
  const t = e.target;
  if (t.classList?.contains('campo-minuta')) { rascunho[t.dataset.campo] = t.value; t.classList.toggle('falta', !t.value.trim()); }
});
$('resultado').addEventListener('change', (e) => {
  const t = e.target;
  // Escolhas que mudam a lista de campos (estado civil, tipo de unidade) redesenham a aba.
  if (t.tagName === 'SELECT' && t.classList.contains('campo-minuta')) { rascunho[t.dataset.campo] = t.value; calcular(); }
});
$('resultado').addEventListener('click', (e) => { if (e.target.closest('#bt-salvar-minuta')) salvarMinuta(); });

async function conectarServidor() {
  usuario = await usuarioAtual();
  try {
    const c = await api('GET', '/api/config/cef');
    if (Array.isArray(c?.linhas) && c.linhas.length) { linhasCEF = c.linhas; fonteCEF = c.fonte || FONTE_CEF; opcoesCEF(); $('cef').value = S.cef || ''; calcular(); }
  } catch { /* modo estático: usa os padrões */ }
  if (usuario) { try { credorDados = await api('GET', '/api/config/credor'); } catch { /* sem acesso */ } }
  try { teto = (await api('GET', '/api/regras')).tetoConfissao || teto; calcular(); } catch { /* modo estático */ }
  if (!usuario) {
    const a = $('bt-cadastro'); a.hidden = false; a.textContent = 'Entrar';
    return;
  }
  $('bt-cadastrar').hidden = false;
  $('bt-cadastro').hidden = false;
  const n = parseInt(new URLSearchParams(location.search).get('n'), 10);
  if (n) {
    try {
      reg = await api('GET', '/api/simulacoes/' + n);
      S = normalizar(reg.parametros);
      alterado = false;
      preencher(); calcular();
      mostrarRegistro();
    } catch (e) { toast(e.message); }
  }
}

function abrirCadastro() {
  const p = reg?.participante || {}, im = reg?.imovel || {}, k = reg?.contrato || {};
  $('c-titulo').value = reg?.titulo || '';
  for (const c of CAMPOS_P) if (p[c] !== undefined) $('c-' + c).value = c.toLowerCase().includes('cpf') ? formatarCpf(p[c]) : p[c];
  $('c-descontoFolha').checked = p.descontoFolha === true || p.descontoFolha === 'true';
  for (const c of CAMPOS_I) if (im[c] !== undefined) $('i-' + c).value = im[c];
  for (const c of CAMPOS_K) if (k[c] !== undefined) $('k-' + c).value = k[c];
  $('cad-erro').hidden = true;
  $('cad-salvar').textContent = reg ? `Atualizar nº ${numeroSim(reg.numero)}` : 'Salvar e gerar número';
  $('dlg-cadastro').showModal();
}

async function salvarCadastro(e) {
  e.preventDefault();
  lerEntradas();
  const corpo = { titulo: $('c-titulo').value, participante: {}, imovel: {}, contrato: {}, parametros: clone(S) };
  for (const c of CAMPOS_P) corpo.participante[c] = $('c-' + c).value;
  corpo.participante.descontoFolha = $('c-descontoFolha').checked;
  for (const c of CAMPOS_I) corpo.imovel[c] = $('i-' + c).value;
  for (const c of CAMPOS_K) corpo.contrato[c] = $('k-' + c).value;
  try {
    reg = await processando($('cad-salvar'), () => processando($('bt-cadastrar'), () => (reg ? api('PUT', '/api/simulacoes/' + reg.numero, corpo) : api('POST', '/api/simulacoes', corpo))));
    alterado = false;
    history.replaceState(null, '', location.pathname + '?n=' + reg.numero);
    mostrarRegistro(); calcular();
    $('dlg-cadastro').close();
    toast(`Simulação nº ${numeroSim(reg.numero)} salva no cadastro.`);
  } catch (err) {
    $('cad-erro').hidden = false;
    $('cad-erro').textContent = err.message;
  }
}

$('bt-cadastrar').addEventListener('click', abrirCadastro);
mostrarVersao();
$('cad-fechar').addEventListener('click', () => $('dlg-cadastro').close());
$('form-cadastro').addEventListener('submit', salvarCadastro);

iniciar();
