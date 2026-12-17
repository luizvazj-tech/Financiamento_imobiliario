/** Utilidades compartilhadas pelo servidor. */

/** Mantém apenas dígitos. */
export const digitos = (s) => String(s ?? '').replace(/\D/g, '');

/** Valida CPF pelos dígitos verificadores (algoritmo da Receita Federal). */
export function cpfValido(cpf) {
  const d = digitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (base, peso) => {
    let s = 0;
    for (let i = 0; i < base.length; i++) s += +base[i] * (peso - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(d.slice(0, 9), 10) === +d[9] && dv(d.slice(0, 10), 11) === +d[10];
}

export const formatarCpf = (cpf) => {
  const d = digitos(cpf);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d;
};

/** Normaliza texto para busca: minúsculas e sem acentos. */
export const normalizarBusca = (s) =>
  String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Formata o número da simulação para exibição (ex.: 000042). */
export const formatarNumero = (n) => String(n).padStart(6, '0');

/** Limita o tamanho de strings recebidas do cliente. */
export const texto = (v, max = 300) => (v == null ? '' : String(v).slice(0, max).trim());
