/**
 * Regras por instrumento contratual.
 *
 * compraVenda — Compra e venda com pagamento parcelado e alienação fiduciária em garantia.
 *   Base: Lei 9.514/1997, art. 5º, § 2º (redação da Lei 10.931/2004), que permite pactuar a
 *   comercialização de imóveis com pagamento parcelado nas mesmas condições das entidades do
 *   SFI, entre elas a capitalização de juros (art. 5º, III). Price ou SAC, taxa livremente pactuada.
 *
 * confissao — Confissão de dívida (credor pessoa jurídica não financeira, devedor pessoa física).
 *   A relação não está entre as exceções do art. 3º da Lei 14.905/2024, logo permanece sujeita
 *   ao Decreto 22.626/1933: art. 1º (juros limitados ao dobro da taxa legal) e art. 4º (vedação
 *   de juros sobre juros, salvo acumulação anual), além da Súmula 121 do STF.
 *   Regras aplicadas pelo sistema:
 *     a) taxa mensal limitada ao teto configurado (padrão 1,00% a.m., leitura tradicional do
 *        dobro da taxa legal de 6% a.a.; após a Lei 14.905/2024 a taxa legal do art. 406 do CC é
 *        Selic menos IPCA e o teto deve ser revisto periodicamente pelo administrador);
 *     b) somente SAC: os juros de cada mês incidem sobre o saldo e são pagos integralmente na
 *        própria parcela, sem incorporação ao saldo (sem capitalização);
 *     c) correção monetária permitida, pois não constitui juros (CC, art. 389, parágrafo único).
 */

import { taxaMensalDe } from './core.js';

export const TETO_CONFISSAO_PADRAO = 1.0; // % a.m.

export const INSTRUMENTOS = {
  compraVenda: {
    id: 'compraVenda',
    nome: 'Compra e venda com alienação fiduciária',
    curto: 'Compra e venda + alienação fiduciária',
    base: 'Lei 9.514/1997, art. 5º, § 2º, e arts. 22 e seguintes',
    sistemas: ['price', 'sac'],
    capitalizacao: true,
  },
  confissao: {
    id: 'confissao',
    nome: 'Confissão de dívida',
    curto: 'Confissão de dívida',
    base: 'Decreto 22.626/1933, arts. 1º e 4º; Lei 14.905/2024, art. 3º; Súmula 121/STF',
    sistemas: ['sac'],
    capitalizacao: false,
  },
};

/**
 * Aplica as regras do instrumento aos parâmetros (taxas em % a.m.).
 * Retorna { params, avisos, bloqueios }: params já ajustados ao instrumento,
 * avisos para exibir ao usuário e bloqueios que impedem gerar o contrato.
 */
export function aplicarRegras(p, teto = TETO_CONFISSAO_PADRAO) {
  const inst = INSTRUMENTOS[p.instrumento] || INSTRUMENTOS.compraVenda;
  const out = { ...p, instrumento: inst.id };
  const avisos = [];
  const bloqueios = [];

  if (inst.id === 'compraVenda' && !inst.sistemas.includes(out.sistema)) {
    bloqueios.push('Selecione o sistema de amortização (SAC ou Tabela Price). A escolha é obrigatória e define a redação do contrato de compra e venda.');
  } else if (!inst.sistemas.includes(out.sistema)) {
    if (out.sistema === 'price') avisos.push(`${inst.nome}: sistema ajustado para SAC, pois a Tabela Price embute capitalização de juros, vedada nesse instrumento (Decreto 22.626/1933, art. 4º; Súmula 121/STF).`);
    out.sistema = inst.sistemas[0];
  }
  if (inst.id === 'compraVenda' && +out.mesesObra > 0) {
    avisos.push('A minuta-matriz de compra e venda da Garbosa trata de lote, casa ou apartamento prontos e não regula fase de obra; o contrato gerado apontará a divergência.');
  }
  const taxaM = taxaMensalDe(out.taxa, out.taxaTipo) * 100;
  if (!inst.capitalizacao && out.taxaTipo === 'anualEfetiva') {
    avisos.push('Na confissão de dívida, informe os juros como taxa mensal ou anual nominal: a taxa anual efetiva pressupõe capitalização mensal.');
  }
  if (!inst.capitalizacao && taxaM > teto + 1e-9) {
    bloqueios.push(`Juros de ${fmt(taxaM)}% a.m. acima do teto de ${fmt(teto)}% a.m. configurado para confissão de dívida (Decreto 22.626/1933, art. 1º). Reduza a taxa ou altere o instrumento.`);
  }
  // Reajuste com periodicidade mensal só é admitido em contratos com prazo mínimo de 36 meses
  // (Lei 10.931/2004, art. 46); abaixo disso vale a periodicidade anual (Lei 10.192/2001, art. 2º, § 1º).
  const temIndiceObra = +out.mesesObra > 0 && (+out.inccProjetado !== 0 || String(out.inccConhecidos || '').trim() !== '');
  const prazoTotal = (+out.mesesObra || 0) + (+out.prazo || 0);
  if ((temIndiceObra || +out.correcaoPos) && prazoTotal < 36) {
    bloqueios.push(`Correção monetária mensal exige prazo contratual mínimo de 36 meses (Lei 10.931/2004, art. 46); o prazo total simulado é de ${prazoTotal} meses. Aumente o prazo ou retire a correção mensal.`);
  }
  return { params: out, avisos, bloqueios, instrumento: inst, teto };
}

const fmt = (v) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
