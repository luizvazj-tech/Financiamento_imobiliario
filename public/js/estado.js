/**
 * Indicação de estado nos botões e abas:
 *   ok        – concluído / preenchido (selo verde com ✓)
 *   pendente  – há algo a preencher ou alterações não gravadas (selo dourado)
 *   proc      – processando (anel girando; o botão fica bloqueado)
 */
export function marcar(el, estado, titulo) {
  if (!el) return;
  if (estado) el.dataset.estado = estado; else delete el.dataset.estado;
  if (estado === 'proc') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
  if (titulo !== undefined) el.title = titulo;
}

/** Executa fn mostrando o botão como "processando"; ao final volta ao estado anterior, salvo se fn o mudou. */
export async function processando(el, fn) {
  if (!el) return fn();
  const anterior = el.dataset.estado;
  marcar(el, 'proc');
  el.disabled = true;
  try {
    return await fn();
  } finally {
    el.disabled = false;
    if (el.dataset.estado === 'proc') marcar(el, anterior);
  }
}
