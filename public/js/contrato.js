import { api, esc, numeroSim } from './api.js';
import { gerarContrato } from './modelos.js';
import { mostrarVersao } from './versao.js';

const $ = (id) => document.getElementById(id);
const n = parseInt(new URLSearchParams(location.search).get('n'), 10);
let atual = null;

async function iniciar() {
  if (!n) { $('doc').innerHTML = '<p>Informe o número da simulação.</p>'; return; }
  $('bt-voltar').href = 'index.html?n=' + n;
  try {
    const [{ simulacao, credor }, regras] = await Promise.all([api('POST', `/api/simulacoes/${n}/contrato`, {}), api('GET', '/api/regras')]);
    atual = gerarContrato({ sim: simulacao, credor, teto: regras.tetoConfissao });
    document.title = `${atual.titulo} · Simulação nº ${numeroSim(n)}`;
    $('sub').textContent = `${atual.titulo} · Simulação nº ${numeroSim(n)} · ${simulacao.nome}`;
    $('doc').innerHTML = atual.html;
    const alertas = (atual.alertas || []).length
      ? `<div class="alert"><strong>A simulação diverge da minuta-matriz em ${atual.alertas.length} ponto(s).</strong> O texto da minuta não foi alterado; ajuste a simulação ou revise o contrato antes de usá-lo. ${atual.alertas.map(esc).join(' ')}</div>`
      : '';
    $('pendencias').innerHTML = alertas + (atual.pendencias.length
      ? `<div class="aviso"><strong>${atual.pendencias.length} campo(s) a completar</strong> (destacados em amarelo no texto): ${atual.pendencias.map(esc).join('; ')}. Complete-os em “Salvar no cadastro” na simulação ou, para os dados do credor, na aba “Dados do credor” do cadastro.</div>`
      : '');
  } catch (e) {
    if (e.status === 401) { location.href = 'cadastro.html'; return; }
    $('doc').innerHTML = `<div class="alert"><strong>Não foi possível gerar o contrato.</strong>${esc(e.message)}</div>`;
  }
}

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
