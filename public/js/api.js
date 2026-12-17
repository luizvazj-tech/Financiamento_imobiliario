/** Cliente da API do servidor. Em hospedagem apenas estática, as chamadas falham e o sistema segue no modo local. */
export async function api(metodo, rota, corpo) {
  const r = await fetch(rota, {
    method: metodo,
    credentials: 'same-origin',
    headers: corpo ? { 'content-type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let dados = null;
  try { dados = await r.json(); } catch { /* resposta sem JSON */ }
  if (!r.ok) throw Object.assign(new Error(dados?.erro || `Erro ${r.status}`), { status: r.status });
  return dados;
}

export async function estadoSessao() {
  try { return await api('GET', '/api/me'); } catch { return { usuario: null }; }
}

export async function usuarioAtual() {
  try { return (await api('GET', '/api/me')).usuario; } catch { return null; }
}

export async function servidorDisponivel() {
  try { await api('GET', '/api/saude'); return true; } catch { return false; }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const formatarCpf = (cpf) => {
  const d = String(cpf || '').replace(/\D/g, '');
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d;
};
export const numeroSim = (n) => String(n).padStart(6, '0');
