import { api, esc, numeroSim, usuarioAtual } from './api.js';
import { gerarContrato, OPCOES_LACUNA as OPCOES } from './modelos.js';
import { mostrarVersao } from './versao.js';
import { marcar, processando } from './estado.js';

const $ = (id) => document.getElementById(id);
const n = parseInt(new URLSearchParams(location.search).get('n'), 10);
let atual = null;   // contrato gerado
let dados = null;   // { simulacao, credor }
let usuario = null;

/** Troca cada lacuna [●] do texto por um campo de preenchimento ligado ao cadastro. */
function abrirCampos() {
  const podeCredor = usuario?.papel === 'admin';
  document.querySelectorAll('#doc .lacuna[data-campo]').forEach((span) => {
    const campo = span.dataset.campo;
    const rotulo = span.dataset.rotulo;
    const credor = campo.startsWith('credor.');
    let el;
    if (OPCOES[campo]) {
      el = document.createElement('select');
      el.innerHTML = `<option value="">${esc(rotulo)}</option>` + OPCOES[campo].map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
    } else {
      el = document.createElement('input');
      el.type = 'text';
      el.placeholder = rotulo;
      el.size = Math.min(Math.max(rotulo.length, 8), 42);
    }
    el.className = 'campo-lacuna';
    el.dataset.campo = campo;
    el.title = credor && !podeCredor ? 'Dados do credor: somente o administrador pode preencher (aba “Dados do credor” do cadastro).' : rotulo;
    if (credor && !podeCredor) el.disabled = true;
    span.replaceWith(el);
  });
  // O mesmo campo pode aparecer mais de uma vez: mantém as cópias iguais.
  const doc = $('doc');
  doc.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList?.contains('campo-lacuna')) return;
    doc.querySelectorAll(`.campo-lacuna[data-campo="${t.dataset.campo}"]`).forEach((o) => { if (o !== t) o.value = t.value; });
    marcarAlterado();
  });
  doc.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') marcarAlterado(); });
  doc.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList?.contains('campo-lacuna')) { e.preventDefault(); salvar(); } });
}

function marcarAlterado() {
  const algum = [...document.querySelectorAll('.campo-lacuna')].some((i) => i.value.trim());
  $('bt-salvar').hidden = !algum;
  marcar($('bt-salvar'), algum ? 'pendente' : null, algum ? 'Há campos preenchidos ainda não gravados' : '');
}

async function salvar() {
  const valores = {};
  document.querySelectorAll('.campo-lacuna').forEach((i) => { if (i.value.trim()) valores[i.dataset.campo] = i.value.trim(); });
  if (!Object.keys(valores).length) return;
  const s = dados.simulacao;
  const sec = { participante: { ...(s.participante || {}) }, imovel: { ...(s.imovel || {}) }, contrato: { ...(s.contrato || {}) }, credor: {} };
  for (const [k, v] of Object.entries(valores)) { const [a, b] = k.split('.'); sec[a][b] = v; }
  try {
    await processando($('bt-salvar'), async () => {
      if (Object.keys(sec.credor).length) {
        const c = await api('GET', '/api/config/credor');
        await api('PUT', '/api/config/credor', { ...c, ...sec.credor });
      }
      if (Object.keys(valores).some((k) => !k.startsWith('credor.'))) {
        if (!sec.participante.nome) throw new Error('Preencha o nome do participante.');
        await api('PUT', `/api/simulacoes/${n}`, { titulo: s.titulo, participante: sec.participante, imovel: sec.imovel, contrato: sec.contrato });
      }
      await iniciar();
    });
    $('bt-salvar').hidden = true;
    marcar($('bt-salvar'), null);
    aviso(`Campos gravados no cadastro da simulação nº ${numeroSim(n)}.`);
  } catch (e) {
    aviso(e.message, true);
  }
}

function aviso(txt, erro) {
  const t = $('toast');
  if (!t) return;
  t.textContent = txt;
  t.classList.toggle('erro', !!erro);
  t.classList.add('on');
  setTimeout(() => t.classList.remove('on'), 3500);
}

async function iniciar() {
  if (!n) { $('doc').innerHTML = '<p>Informe o número da simulação.</p>'; return; }
  $('bt-voltar').href = 'index.html?n=' + n;
  try {
    const [d, regras, u] = await Promise.all([api('POST', `/api/simulacoes/${n}/contrato`, {}), api('GET', '/api/regras'), usuario ? usuario : usuarioAtual()]);
    dados = d; usuario = u;
    const { simulacao, credor } = d;
    atual = gerarContrato({ sim: simulacao, credor, teto: regras.tetoConfissao });
    document.title = `${atual.titulo} · Simulação nº ${numeroSim(n)}`;
    $('sub').textContent = `${atual.titulo} · Simulação nº ${numeroSim(n)} · ${simulacao.nome}`;
    $('doc').innerHTML = atual.html;
    abrirCampos();
    const alertas = (atual.alertas || []).length
      ? `<div class="alert"><strong>Pontos de atenção em relação à minuta-matriz (${atual.alertas.length}).</strong> Revise antes de usar o contrato. ${atual.alertas.map(esc).join(' ')}</div>`
      : '';
    $('pendencias').innerHTML = alertas + (atual.pendencias.length
      ? `<div class="aviso"><strong>${atual.pendencias.length} campo(s) a completar.</strong> Preencha diretamente nos campos amarelos do texto e clique em “Salvar campos e atualizar minuta” (ou tecle Enter). Os valores são gravados no cadastro da simulação; os dados do credor, somente por administrador. Pendentes: ${atual.pendencias.map(esc).join('; ')}.</div>`
      : '<div class="aviso"><strong>Todos os campos da minuta estão preenchidos.</strong></div>');
  } catch (e) {
    if (e.status === 401) { location.href = 'cadastro.html'; return; }
    $('doc').innerHTML = `<div class="alert"><strong>Não foi possível gerar o contrato.</strong>${esc(e.message)}</div>`;
  }
}

$('bt-salvar').addEventListener('click', salvar);
$('bt-imprimir').addEventListener('click', () => window.print());
$('bt-word').addEventListener('click', () => {
  if (!atual) return;
  const estilo = 'body{font-family:"Times New Roman",serif;font-size:12pt;text-align:justify}h1{font-size:13pt;text-align:center;text-transform:uppercase}h2{font-size:12pt;text-transform:uppercase}h3{font-size:12pt}.assin1 div{margin-top:40px;border-top:1px solid #000;text-align:center}table{border-collapse:collapse;width:100%;font-size:9pt}td,th{border:1px solid #999;padding:3px}.lacuna{background:#fff3c4}.assin div{margin-top:40px;border-top:1px solid #000;text-align:center}';
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(atual.titulo)}</title><style>${estilo}</style></head><body>${atual.html}</body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/msword' }));
  a.download = `contrato-simulacao-${numeroSim(n)}.doc`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
});

mostrarVersao();
iniciar();
