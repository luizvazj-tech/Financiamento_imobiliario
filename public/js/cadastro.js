import { api, estadoSessao, servidorDisponivel, esc, formatarCpf, numeroSim } from './api.js';
import { ICONES, mostrarVersao } from './versao.js';

const $ = (id) => document.getElementById(id);
const R = (v) => (Number.isFinite(+v) ? (+v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—');
const data = (d) => (d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
let usuario = null;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove('on'), 2600);
}

async function iniciar() {
  const sessao = await estadoSessao();
  usuario = sessao.usuario;
  if (sessao.precisaConfigurar) { $('tela-config').hidden = false; return; }
  if (!usuario) {
    $('tela-login').hidden = false;
    if (!(await servidorDisponivel())) { $('sem-servidor').hidden = false; $('form-login').hidden = true; }
    return;
  }
  $('quem').textContent = `${usuario.nome} · ${usuario.papel === 'admin' ? 'administrador' : 'operador'}`;
  $('bt-sair').hidden = false;
  $('bt-senha').hidden = false;
  $('tela-app').hidden = false;
  if (usuario.papel === 'admin') document.querySelectorAll('[data-admin]').forEach((b) => { b.hidden = false; });
  await buscar('');
}

async function buscar(q) {
  const { itens } = await api('GET', '/api/simulacoes?q=' + encodeURIComponent(q));
  const tb = $('lista');
  if (!itens.length) { tb.innerHTML = '<tr><td colspan="8" class="empty">Nenhuma simulação encontrada.</td></tr>'; return; }
  tb.innerHTML = itens.map((s) => {
    const inst = s.instrumento === 'confissao' ? '<span class="pill cd">Confissão de dívida</span>' : '<span class="pill cv">Compra e venda + AF</span>';
    const bloq = s.resumo?.bloqueios?.length ? ' <span class="pill" title="Parâmetros fora das regras do instrumento">bloqueada</span>' : '';
    return `<tr>
      <td><strong>${numeroSim(s.numero)}</strong></td>
      <td>${esc(s.nome)}${s.titulo ? `<div class="notes">${esc(s.titulo)}</div>` : ''}</td>
      <td>${s.cpf ? formatarCpf(s.cpf) : '—'}</td>
      <td>${inst}${bloq}</td>
      <td class="r">${R(s.resumo?.saldoChaves)}</td>
      <td class="r">${R(s.resumo?.primeiraParcela)}</td>
      <td>${data(s.atualizadoEm)}</td>
      <td class="r"><div class="acoes-linha">
        <a class="btn small ghost icone" href="index.html?n=${s.numero}" title="Abrir e atualizar a simulação nº ${numeroSim(s.numero)}" aria-label="Abrir e atualizar a simulação nº ${numeroSim(s.numero)}">${ICONES.editar}</a>
        <a class="btn small ghost icone" href="contrato.html?n=${s.numero}" title="Gerar contrato" aria-label="Gerar contrato da simulação nº ${numeroSim(s.numero)}">${ICONES.contrato}</a>
        ${usuario.papel === 'admin' ? `<button type="button" class="btn small danger icone" data-excluir="${s.numero}" title="Excluir" aria-label="Excluir a simulação nº ${numeroSim(s.numero)}">${ICONES.excluir}</button>` : ''}
      </div></td></tr>`;
  }).join('');
}

async function carregarAba(aba) {
  document.querySelectorAll('.aba').forEach((s) => { s.hidden = s.id !== 'aba-' + aba; });
  document.querySelectorAll('[data-aba]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.aba === aba)));
  if (aba === 'credor') {
    const c = await api('GET', '/api/config/credor');
    for (const [k, v] of Object.entries(c)) if ($('cr-' + k)) $('cr-' + k).value = v;
  } else if (aba === 'cef') {
    mostrarCEF(await api('GET', '/api/config/cef'));
  } else if (aba === 'regras') {
    $('t-mensal').value = (await api('GET', '/api/regras')).tetoConfissao;
  } else if (aba === 'usuarios') {
    const { itens } = await api('GET', '/api/usuarios');
    $('usuarios').innerHTML = itens.map((u) => `<tr><td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${u.papel === 'admin' ? 'Administrador' : 'Operador'}</td><td>${u.ativo ? 'Ativo' : 'Inativo'}</td>
      <td class="r">${u.id === usuario.id ? '' : `<button type="button" class="btn small ghost" data-ativo="${u.id}" data-v="${!u.ativo}">${u.ativo ? 'Desativar' : 'Reativar'}</button>`}</td></tr>`).join('');
  } else if (aba === 'auditoria') {
    const { itens } = await api('GET', '/api/auditoria');
    $('auditoria').innerHTML = itens.map((a) => `<tr><td>${data(a.em)}</td><td>${esc(a.usuario || '—')}</td><td>${esc(a.acao)}</td><td>${esc(a.alvo || '')}</td><td>${esc(a.ip || '')}</td></tr>`).join('');
  }
}

$('form-config').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/configurar', { nome: $('s-nome').value, email: $('s-email').value, senha: $('s-senha').value });
    location.reload();
  } catch (err) { $('s-erro').hidden = false; $('s-erro').textContent = err.message; }
});
$('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/login', { email: $('l-email').value, senha: $('l-senha').value });
    location.reload();
  } catch (err) { $('l-erro').hidden = false; $('l-erro').textContent = err.message; }
});
$('bt-sair').addEventListener('click', async () => { await api('POST', '/api/logout', {}); location.href = 'cadastro.html'; });
$('bt-senha').addEventListener('click', async () => {
  const atual = prompt('Senha atual:');
  if (!atual) return;
  const nova = prompt('Nova senha (mínimo de 10 caracteres):');
  if (!nova) return;
  try { await api('POST', '/api/me/senha', { atual, nova }); toast('Senha alterada.'); } catch (e) { toast(e.message); }
});
$('form-busca').addEventListener('submit', (e) => { e.preventDefault(); buscar($('q').value).catch((er) => toast(er.message)); });
$('bt-todas').addEventListener('click', () => { $('q').value = ''; buscar('').catch((er) => toast(er.message)); });
$('bt-recarregar').innerHTML = ICONES.atualizar;
$('bt-recarregar').addEventListener('click', () => buscar($('q').value).then(() => toast('Lista atualizada.')).catch((er) => toast(er.message)));
$('lista').addEventListener('click', async (e) => {
  const n = e.target.closest('[data-excluir]')?.getAttribute('data-excluir');
  if (!n || !confirm(`Excluir definitivamente a simulação nº ${numeroSim(n)}?`)) return;
  try { await api('DELETE', '/api/simulacoes/' + n); toast('Simulação excluída.'); buscar($('q').value); } catch (er) { toast(er.message); }
});
document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => carregarAba(b.dataset.aba).catch((er) => toast(er.message))));
$('form-credor').addEventListener('submit', async (e) => {
  e.preventDefault();
  const corpo = {};
  document.querySelectorAll('#form-credor [id^="cr-"]').forEach((i) => { corpo[i.id.slice(3)] = i.value; });
  try { await api('PUT', '/api/config/credor', corpo); toast('Dados do credor salvos.'); } catch (er) { toast(er.message); }
});
$('form-teto').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api('PUT', '/api/config/teto', { mensal: +$('t-mensal').value, fundamento: $('t-fundamento').value }); toast('Teto salvo.'); } catch (er) { toast(er.message); }
});
$('form-usuario').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/usuarios', { nome: $('u-nome').value, email: $('u-email').value, senha: $('u-senha').value, papel: $('u-papel').value });
    e.target.reset();
    toast('Usuário criado.');
    carregarAba('usuarios');
  } catch (er) { toast(er.message); }
});
$('usuarios').addEventListener('click', async (e) => {
  const id = e.target.getAttribute('data-ativo');
  if (!id) return;
  try { await api('PUT', '/api/usuarios/' + id, { ativo: e.target.getAttribute('data-v') === 'true' }); carregarAba('usuarios'); } catch (er) { toast(er.message); }
});

/* ---------- condições de referência da CEF ---------- */
let cefLinhas = [];
const nBR = (v) => (v == null ? '' : String(v).replace('.', ','));
const lerN = (v) => { const t = String(v || '').trim().replace(/\./g, '').replace(',', '.'); return t === '' ? null : +t; };
const lerTaxa = (v) => { const t = String(v || '').trim().replace(',', '.'); return t === '' ? null : +t; };
function mostrarCEF(c) {
  cefLinhas = c.linhas;
  $('cef-fonte').value = c.fonte || '';
  $('cef-linhas').innerHTML = cefLinhas.map((l, i) => `<tr data-i="${i}">
    <td>${esc(l.nome)}${l.nota ? `<div class="notes">${esc(l.nota)}</div>` : ''}</td>
    <td class="r"><input data-f="rendaMax" value="${l.rendaMax == null ? '' : l.rendaMax.toLocaleString('pt-BR')}" placeholder="sem limite"></td>
    <td class="r"><input data-f="teto" value="${l.teto == null ? '' : l.teto.toLocaleString('pt-BR')}" placeholder="sem teto"></td>
    ${[['nne', 0], ['nne', 1], ['sul', 0], ['sul', 1]].map(([r, k]) => `<td class="r"><input data-t="${r}.${k}" value="${nBR(l.taxas?.[r]?.[k])}" placeholder="—"></td>`).join('')}
    <td><input type="checkbox" data-f="confirmado"${l.confirmado !== false ? ' checked' : ''}></td></tr>`).join('');
}
$('form-cef').addEventListener('submit', async (e) => {
  e.preventDefault();
  const linhas = cefLinhas.map((l, i) => {
    const tr = document.querySelector(`#cef-linhas tr[data-i="${i}"]`);
    const taxas = { nne: [null, null], sul: [null, null] };
    tr.querySelectorAll('[data-t]').forEach((inp) => { const [r, k] = inp.dataset.t.split('.'); taxas[r][+k] = lerTaxa(inp.value); });
    return { ...l, rendaMax: lerN(tr.querySelector('[data-f="rendaMax"]').value), teto: lerN(tr.querySelector('[data-f="teto"]').value), taxas, confirmado: tr.querySelector('[data-f="confirmado"]').checked };
  });
  try { mostrarCEF(await api('PUT', '/api/config/cef', { linhas, fonte: $('cef-fonte').value })); toast('Condições da CEF salvas.'); } catch (er) { toast(er.message); }
});
$('cef-padrao').addEventListener('click', async () => {
  if (!confirm('Restaurar as condições padrão da CEF (Ministério das Cidades, 28/10/2026)?')) return;
  try { mostrarCEF(await api('DELETE', '/api/config/cef')); toast('Condições padrão restauradas.'); } catch (er) { toast(er.message); }
});

mostrarVersao();
iniciar();
