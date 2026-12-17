/** Tema claro ou escuro, escolhido pelos botões no alto, à direita, e lembrado no navegador. */
const CHAVE = 'simfin.tema';
const SOL = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const LUA = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

function temaSalvo() {
  try { const t = localStorage.getItem(CHAVE); if (t === 'dark' || t === 'light') return t; } catch { /* ignora */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function aplicarTema(t) {
  if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  document.querySelectorAll('.tema-sw button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === t)));
}

export function iniciarTema() {
  const nav = document.querySelector('.appbar .actions');
  if (nav && !nav.querySelector('.tema-sw')) {
    const sw = document.createElement('div');
    sw.className = 'tema-sw';
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', 'Tema da tela');
    sw.innerHTML = `<button type="button" data-tema="light" title="Tela clara">${SOL}Claro</button><button type="button" data-tema="dark" title="Tela escura">${LUA}Escuro</button>`;
    sw.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      aplicarTema(b.dataset.tema);
      try { localStorage.setItem(CHAVE, b.dataset.tema); } catch { /* ignora */ }
    });
    nav.appendChild(sw);
  }
  aplicarTema(temaSalvo());
}

iniciarTema();
