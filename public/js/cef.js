/**
 * Condições de referência da Caixa Econômica Federal (CEF), usadas apenas para comparação.
 * NÃO são condições da Garbosa. Os valores podem ser alterados pelo administrador
 * (configuração "condicoesCEF" no servidor); estes são os padrões.
 *
 * Fonte oficial: Ministério das Cidades, página "Minha Casa, Minha Vida – Linha Financiada"
 * (gov.br/cidades), atualizada em 28/10/2026: taxas nominais ao ano por renda bruta familiar,
 * região (N/NE; S/SE/CO) e condição de cotista do FGTS; prazo máximo de 35 anos.
 * Itens com confirmado = false vêm de fonte única não oficial ou de leitura ambígua da tabela
 * oficial e são marcados com ** na tela.
 */
export const FONTE_CEF = 'Ministério das Cidades, MCMV – Linha Financiada (gov.br/cidades), atualizada em 28/10/2026';
export const PRAZO_MAX_CEF = 420;

// taxas: { nne: [cotista, não cotista], sul: [cotista, não cotista] } em % a.a. nominal
export const CEF_PADRAO = [
  { id: 'mcmv1a', nome: 'MCMV Faixa 1 (renda até R$ 2.160)', rendaMax: 2160, teto: 275000, taxas: { nne: [4.00, 4.50], sul: [4.25, 4.75] }, confirmado: true, nota: 'teto de R$ 210 mil a R$ 275 mil, conforme a localização' },
  { id: 'mcmv1b', nome: 'MCMV Faixa 1 (renda até R$ 2.850)', rendaMax: 2850, teto: 275000, taxas: { nne: [4.25, 4.75], sul: [4.50, 5.00] }, confirmado: true, nota: 'teto de R$ 210 mil a R$ 275 mil, conforme a localização' },
  { id: 'mcmv1c', nome: 'MCMV Faixa 1 (renda até R$ 3.200)', rendaMax: 3200, teto: 275000, taxas: { nne: [4.50, 5.00], sul: [4.75, 5.25] }, confirmado: true, nota: 'teto de R$ 210 mil a R$ 275 mil, conforme a localização' },
  { id: 'mcmv2a', nome: 'MCMV Faixa 2 (renda até R$ 3.500)', rendaMax: 3500, teto: 275000, taxas: { nne: [4.75, 5.25], sul: [5.00, 5.50] }, confirmado: true, nota: 'teto de R$ 210 mil a R$ 275 mil, conforme a localização' },
  { id: 'mcmv2b', nome: 'MCMV Faixa 2 (renda até R$ 4.000)', rendaMax: 4000, teto: 275000, taxas: { nne: [5.50, 6.00], sul: [5.50, 6.00] }, confirmado: false, nota: 'a tabela oficial traz 5,50% e 6,00% sem distinguir região; adotado 5,50% cotista e 6,00% não cotista' },
  { id: 'mcmv2c', nome: 'MCMV Faixa 2 (renda até R$ 5.000)', rendaMax: 5000, teto: 275000, taxas: { nne: [6.50, 7.00], sul: [6.50, 7.00] }, confirmado: false, nota: 'a tabela oficial traz 6,50% e 7,00% sem distinguir região; adotado 6,50% cotista e 7,00% não cotista' },
  { id: 'mcmv3', nome: 'MCMV Faixa 3 (renda até R$ 9.600)', rendaMax: 9600, teto: 400000, taxas: { nne: [7.66, 8.16], sul: [7.66, 8.16] }, confirmado: true, nota: '7,66% para cotista, conferido com simulação CAIXA' },
  { id: 'classeMedia', nome: 'MCMV Classe Média (renda até R$ 13.000)', rendaMax: 13000, teto: 600000, taxas: { nne: [10.00, 10.00], sul: [10.00, 10.00] }, confirmado: true, nota: '' },
  { id: 'proCotista', nome: 'Pró-Cotista FGTS (sem limite de renda)', rendaMax: null, teto: 2250000, taxas: { nne: [8.66, null], sul: [8.66, null] }, confirmado: true, nota: 'somente cotista do FGTS' },
  { id: 'sbpe', nome: 'SBPE, taxa de balcão (+ TR)', rendaMax: null, teto: null, taxas: { nne: [11.49, 11.49], sul: [11.49, 11.49] }, confirmado: false, nota: 'taxa de balcão divulgada por fonte não oficial; o desconto por relacionamento é individual e só aparece na proposta da CEF' },
];

const num = (v) => (v == null || v === '' ? null : +v);

/** Linha do MCMV pela renda (não escolhe Pró-Cotista nem SBPE). */
export function linhaPorRenda(renda, linhas = CEF_PADRAO) {
  const r = num(renda);
  if (!(r > 0)) return null;
  return linhas.filter((l) => l.id.startsWith('mcmv') || l.id === 'classeMedia')
    .sort((a, b) => a.rendaMax - b.rendaMax)
    .find((l) => r <= l.rendaMax) || linhas.find((l) => l.id === 'sbpe') || null;
}

/**
 * Resolve as condições CEF escolhidas nos parâmetros.
 * p.cef: '' (não usar) | 'auto' (pela renda) | id de uma linha; p.cefRenda, p.cefRegiao ('nne'|'sul'), p.cefCotista (bool)
 * Retorna null se não usar; senão { linha, taxa, avisos[] }.
 */
export function resolverCEF(p, linhas = CEF_PADRAO) {
  if (!p.cef) return null;
  const avisos = [];
  const linha = p.cef === 'auto' ? linhaPorRenda(p.cefRenda, linhas) : linhas.find((l) => l.id === p.cef);
  if (!linha) return { linha: null, taxa: null, avisos: ['Informe a renda bruta familiar para identificar a faixa da CEF.'] };
  const reg = p.cefRegiao === 'nne' ? 'nne' : 'sul';
  const cot = p.cefCotista === false || p.cefCotista === 'false' ? 1 : 0;
  let taxa = linha.taxas[reg]?.[cot];
  if (taxa == null) {
    taxa = linha.taxas[reg]?.[0];
    avisos.push(`${linha.nome}: linha exclusiva para cotista do FGTS.`);
  }
  const renda = num(p.cefRenda);
  if (renda > 0 && linha.rendaMax && renda > linha.rendaMax) avisos.push(`Renda informada acima do limite de ${linha.nome}.`);
  if (linha.teto && +p.valor > linha.teto) avisos.push(`Preço do imóvel acima do teto de R$ ${linha.teto.toLocaleString('pt-BR')} da linha ${linha.nome}.`);
  if (+p.prazo > PRAZO_MAX_CEF) avisos.push(`Prazo acima do máximo de ${PRAZO_MAX_CEF} meses (35 anos) da CEF.`);
  return { linha, taxa, avisos };
}

/** Aplica as condições CEF aos parâmetros (taxa nominal anual). Retorna os parâmetros ajustados. */
export function aplicarCEF(p, linhas = CEF_PADRAO) {
  const r = resolverCEF(p, linhas);
  if (!r || r.taxa == null) return { params: p, cef: r };
  return { params: { ...p, taxa: r.taxa, taxaTipo: 'anualNominal' }, cef: r };
}
