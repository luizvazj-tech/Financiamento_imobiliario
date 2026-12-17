/**
 * Modelos de contrato gerados a partir de uma simulação cadastrada.
 *
 * compraVenda: Instrumento particular de compra e venda de imóvel com alienação fiduciária em
 *              garantia — minuta-matriz da Garbosa, reproduzida literalmente (Lei 9.514/1997).
 * confissao:   Instrumento particular de confissão de dívida com pagamento parcelado, sujeito
 *              ao Decreto 22.626/1933 (Lei de Usura).
 *
 * Os textos são minutas-padrão para revisão do advogado responsável. Campos não preenchidos
 * aparecem destacados e são listados como pendências.
 */
import { simularTudo, entradasDeParametros, mensalParaAnual, taxaMensalDe } from './core.js';

const tm = (p) => Math.round(taxaMensalDe(p.taxa, p.taxaTipo) * 1e8) / 1e6; // % a.m.
import { reaisPorExtenso, numeroPorExtenso } from './extenso.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n4 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MES3 = MESES.map((m) => m.slice(0, 3));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cpfFmt = (c) => { const d = String(c || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d; };
const R = (v) => `${brl.format(v)} (${reaisPorExtenso(v)})`;
const Rc = (v) => brl.format(v);
function pctx(v) {
  const txt = (+v).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  const [i, d = ''] = txt.split('.');
  const nomes = ['', 'décimo', 'centésimo', 'milésimo', 'décimo de milésimo'];
  let ext = '';
  if (+i) ext = numeroPorExtenso(+i) + (d ? (+i === 1 ? ' inteiro e ' : ' inteiros e ') : '');
  if (d) ext += numeroPorExtenso(+d) + ' ' + nomes[d.length].replace(/o( |$)/, +d === 1 ? 'o$1' : 'os$1');
  return `${n4.format(+v)}% (${ext || 'zero'} por cento)`;
}

function somaMes(ym, k) {
  const [y, m] = String(ym || '2026-01').split('-').map(Number);
  const d = y * 12 + (m - 1) + k;
  return { y: Math.floor(d / 12), m: d % 12 };
}
const competencia = (ym, k) => { const { y, m } = somaMes(ym, k); return `${MES3[m]}/${y}`; };
const mesAno = (ym, k) => { const { y, m } = somaMes(ym, k); return `${MESES[m]} de ${y}`; };

/**
 * Onde cada lacuna é gravada: seção (participante, imovel, contrato ou credor) e campo.
 * Permite preencher as lacunas diretamente na tela do contrato.
 */
export const CAMPOS_LACUNA = {
  'razão social do credor': 'credor.razaoSocial', 'CNPJ do credor': 'credor.cnpj', 'endereço da sede do credor': 'credor.endereco',
  'cidade/UF da sede': 'credor.cidadeUf', 'forma de representação': 'credor.representacao', 'representante legal do credor': 'credor.representante',
  'qualificação do representante': 'credor.representanteQualificacao', foro: 'credor.foro',
  'nome do participante': 'participante.nome', nacionalidade: 'participante.nacionalidade', 'estado civil': 'participante.estadoCivil',
  'regime de bens': 'participante.regimeBens', profissão: 'participante.profissao', RG: 'participante.rg', 'órgão emissor do RG': 'participante.rgOrgao',
  'CPF do participante': 'participante.cpf', 'endereço do participante': 'participante.endereco', 'cidade/UF do participante': 'participante.cidadeUf',
  CEP: 'participante.cep', 'e-mail do participante': 'participante.email', empregador: 'participante.empregador', 'matrícula funcional': 'participante.matricula',
  'nome do cônjuge': 'participante.conjugeNome', 'CPF do cônjuge': 'participante.conjugeCpf', 'RG do cônjuge': 'participante.conjugeRg',
  'nacionalidade do cônjuge': 'participante.conjugeNacionalidade', 'profissão do cônjuge': 'participante.conjugeProfissao',
  'tipo de unidade': 'imovel.tipoUnidade', 'descrição do imóvel conforme a matrícula': 'imovel.descricao', unidade: 'imovel.unidade',
  empreendimento: 'imovel.empreendimento', 'endereço do imóvel': 'imovel.endereco', 'área do imóvel': 'imovel.areaPrivativa', 'área privativa': 'imovel.areaPrivativa',
  'vagas de garagem': 'imovel.vagas', 'vagas de garagem (ou “não há”)': 'imovel.vagas', 'fração ideal': 'imovel.fracaoIdeal', 'matrícula do imóvel': 'imovel.matricula',
  'ofício do Registro de Imóveis (ex.: 1º)': 'imovel.oficioRI', 'comarca do Registro de Imóveis': 'imovel.comarcaRI', 'Cartório de Registro de Imóveis': 'imovel.cartorio',
  'inscrição imobiliária': 'imovel.inscricaoImobiliaria', 'título aquisitivo (R-/AV-)': 'imovel.tituloAquisitivo',
  'registro do loteamento ou da incorporação': 'imovel.registroIncorporacao', 'registro da incorporação': 'imovel.registroIncorporacao',
  'patrimônio de afetação (sim/não)': 'imovel.afetacao', 'habite-se': 'imovel.habitese', 'CND da obra': 'imovel.cndObra', 'ônus ressalvados (ou “nenhum”)': 'imovel.onus',
  'data e forma de pagamento da entrada': 'contrato.entradaForma', 'data da primeira parcela': 'contrato.primeiraParcela', 'dia de vencimento': 'contrato.vencimentoDia',
  'índice de correção monetária': 'contrato.indice', 'índice substituto': 'contrato.indiceSubstituto', 'prazo de carência (dias)': 'contrato.carencia',
  'valor do imóvel para leilão': 'contrato.valorLeilao', 'valor de avaliação para leilão': 'contrato.valorLeilao', 'valor da corretagem': 'contrato.corretagemValor',
  'responsável pela corretagem': 'contrato.corretagemResponsavel', 'beneficiário da corretagem': 'contrato.corretagemBeneficiario',
  'data ou condição de entrega da posse': 'contrato.posse', 'local de assinatura': 'contrato.local', 'data de assinatura': 'contrato.data',
  'número de parcelas para vencimento antecipado': 'contrato.parcelasVencimento', 'garantia (descrever ou declarar que não há)': 'contrato.garantia',
  'percentual da pena convencional (até 25% ou 50% se houver patrimônio de afetação)': 'contrato.penaDistrato',
};

export /** Campos com opções fixas: a lacuna vira uma lista de escolha. */
const OPCOES_LACUNA = {
  'imovel.tipoUnidade': [['lote', 'lote'], ['casa', 'casa pronta'], ['apartamento', 'apartamento pronto']],
  'participante.estadoCivil': ['solteiro(a)', 'casado(a)', 'em união estável', 'divorciado(a)', 'separado(a) judicialmente', 'viúvo(a)'].map((v) => [v, v]),
  'imovel.afetacao': [['sim', 'sim'], ['não', 'não']],
};

/** Cria o contexto de preenchimento, que registra as lacunas encontradas. */
function contexto() {
  const pend = [];
  const usados = [];
  const U = (rotulo) => { const c = CAMPOS_LACUNA[rotulo]; if (c && !usados.some((u) => u.campo === c)) usados.push({ campo: c, rotulo }); };
  const L = (v, rotulo) => {
    U(rotulo);
    const t = v == null ? '' : String(v).trim();
    if (t) return esc(t);
    if (!pend.includes(rotulo)) pend.push(rotulo);
    const campo = CAMPOS_LACUNA[rotulo];
    return `<span class="lacuna"${campo ? ` data-campo="${campo}"` : ''} data-rotulo="${esc(rotulo)}">[${esc(rotulo)}]</span>`;
  };
  L.U = U;
  return { pend, L, usados };
}

function qualificacaoCredor(c, L) {
  return `<strong>${L(c.razaoSocial, 'razão social do credor')}</strong>, pessoa jurídica de direito privado, inscrita no CNPJ sob o nº ${L(c.cnpj, 'CNPJ do credor')}, com sede em ${L(c.endereco, 'endereço da sede do credor')}, ${L(c.cidadeUf, 'cidade/UF da sede')}, neste ato representada, ${L(c.representacao, 'forma de representação')}, por ${L(c.representante, 'representante legal do credor')}, ${L(c.representanteQualificacao, 'qualificação do representante')}`;
}

function qualificacaoParticipante(p, L) {
  const casado = /casad|união/i.test(p.estadoCivil || '');
  let t = `<strong>${L(p.nome, 'nome do participante')}</strong>, ${L(p.nacionalidade, 'nacionalidade')}, ${L(p.estadoCivil, 'estado civil')}`;
  if (casado) t += `, sob o regime de ${L(p.regimeBens, 'regime de bens')}`;
  t += `, ${L(p.profissao, 'profissão')}, portador(a) da cédula de identidade RG nº ${L(p.rg, 'RG')} ${L(p.rgOrgao, 'órgão emissor do RG')}, inscrito(a) no CPF sob o nº ${L(cpfFmt(p.cpf), 'CPF do participante')}, residente e domiciliado(a) em ${L(p.endereco, 'endereço do participante')}, ${L(p.cidadeUf, 'cidade/UF do participante')}, CEP ${L(p.cep, 'CEP')}, endereço eletrônico ${L(p.email, 'e-mail do participante')}`;
  if (casado) t += `, e seu cônjuge ou companheiro(a), <strong>${L(p.conjugeNome, 'nome do cônjuge')}</strong>, inscrito(a) no CPF sob o nº ${L(cpfFmt(p.conjugeCpf), 'CPF do cônjuge')}, que comparece para manifestar sua anuência (Código Civil, art. 1.647)`;
  return t;
}

function descricaoImovel(im, L) {
  const cartorio = im.oficioRI || im.comarcaRI ? `${L(im.oficioRI, 'ofício do Registro de Imóveis (ex.: 1º)')} Registro de Imóveis de ${L(im.comarcaRI, 'comarca do Registro de Imóveis')}` : L(im.cartorio, 'Cartório de Registro de Imóveis');
  return `unidade autônoma ${L(im.unidade, 'unidade')} do empreendimento ${L(im.empreendimento, 'empreendimento')}, situado em ${L(im.endereco, 'endereço do imóvel')}, com área privativa de ${L(im.areaPrivativa, 'área privativa')} m² e ${L(im.vagas, 'vagas de garagem')}, objeto da matrícula nº ${L(im.matricula, 'matrícula do imóvel')} do ${cartorio}${im.descricao ? ', ' + esc(im.descricao) : ''}`;
}

/** Anexo I: cronograma estimado de pagamentos. */
function cronograma(p, calc) {
  const { obra, fin } = calc;
  let h = '';
  if (obra.meses > 0) {
    h += `<p><strong>A) Fase de obra</strong> (valores corrigidos pelo INCC-M; meses posteriores ao último índice publicado foram estimados com ${n4.format(+p.inccProjetado || 0)}% a.m.)</p>
      <table><thead><tr><th>Mês</th><th>Competência</th><th class="r">INCC</th><th class="r">Fator</th><th class="r">Parcela</th><th class="r">Intermediária</th><th class="r">Saldo corrigido</th></tr></thead><tbody>
      ${obra.rows.map((r) => `<tr><td>${r.t}</td><td>${competencia(p.dataBase, r.t)}</td><td class="r">${n4.format(r.indice * 100)}%${r.conhecido ? '' : '*'}</td><td class="r">${r.fator.toFixed(6).replace('.', ',')}</td><td class="r">${r.parcela ? Rc(r.parcela) : '—'}</td><td class="r">${r.balao ? Rc(r.balao) : '—'}</td><td class="r">${Rc(r.saldo)}</td></tr>`).join('')}
      </tbody></table><p class="nota">* índice estimado, a ser substituído pelo índice efetivamente publicado.</p>`;
  }
  if (fin.meses > 0) {
    h += `<p><strong>${obra.meses ? 'B) ' : ''}Fase de amortização</strong> (${p.sistema === 'price' ? 'Tabela Price' : 'Sistema de Amortização Constante'}; ${n4.format(tm(p))}% a.m.${+p.correcaoPos ? `; correção estimada de ${n4.format(+p.correcaoPos)}% a.m.` : ''})</p>
      <table><thead><tr><th>Parcela</th><th>Competência</th><th class="r">Prestação</th><th class="r">Juros</th><th class="r">Amortização</th><th class="r">Pagamento extra</th><th class="r">Saldo</th></tr></thead><tbody>
      ${fin.rows.map((r) => `<tr><td>${r.t}</td><td>${competencia(p.dataBase, obra.meses + r.t)}</td><td class="r">${Rc(r.parcela)}</td><td class="r">${Rc(r.juros)}</td><td class="r">${Rc(r.amort)}</td><td class="r">${r.balao ? Rc(r.balao) : '—'}</td><td class="r">${Rc(r.saldo)}</td></tr>`).join('')}
      </tbody></table>`;
  }
  return h;
}

function baloesTexto(lista, sufixo) {
  const v = (lista || []).filter((b) => +b.valor > 0);
  if (!v.length) return '';
  return v.map((b) => `${Rc(+b.valor)} no ${b.mes}º mês${+b.rep ? `, repetindo-se a cada ${b.rep} meses` : ''}${sufixo ? sufixo(b) : ''}`).join('; ');
}

/* ===================================================================================== */
/*
 * Compra e venda com alienação fiduciária: MINUTA-MATRIZ DA GARBOSA (texto oficial fornecido pelo
 * Dr. Luis Alfredo em 17/12/2026). A redação é reproduzida sem alteração; apenas os campos
 * variáveis (marcados [●] ou entre colchetes na minuta) são substituídos por dados do cadastro e
 * da simulação. Divergências entre a simulação e a minuta são devolvidas em "alertas".
 */
const ehCasado = (p) => /casad|união/i.test(p.estadoCivil || '');

/** Converte "R$ 1.234,56", "1234,56" ou número em número; NaN se vazio. */
export function lerValorBR(v) {
  if (typeof v === 'number') return v;
  const t = String(v ?? '').replace(/[^\d,.-]/g, '');
  if (!t) return NaN;
  return +t.replace(/\./g, '').replace(',', '.');
}

/** Valor em reais sem o prefixo (a minuta já traz "R$ "), com extenso. */
const Rv = (v) => `${n2.format(v)} (${reaisPorExtenso(v)})`;

function cvComprador(pt, L) {
  let estado = L(pt.estadoCivil, 'estado civil');
  if (ehCasado(pt)) estado += `, sob o regime de ${L(pt.regimeBens, 'regime de bens')}`;
  return `<strong>${L(pt.nome, 'nome do participante')}</strong>, ${L(pt.nacionalidade, 'nacionalidade')}, ${L(pt.profissao, 'profissão')}, ${estado}, RG nº ${L(pt.rg, 'RG')} ${L(pt.rgOrgao, 'órgão emissor do RG')}, CPF nº ${L(cpfFmt(pt.cpf), 'CPF do participante')}, residente e domiciliado(a) em ${L(pt.endereco, 'endereço do participante')}, ${L(pt.cidadeUf, 'cidade/UF do participante')}, CEP ${L(pt.cep, 'CEP')}, e-mail ${L(pt.email, 'e-mail do participante')}`;
}

function cvConjuge(pt, L) {
  if (!ehCasado(pt)) return 'não se aplica';
  return `<strong>${L(pt.conjugeNome, 'nome do cônjuge')}</strong>, ${L(pt.conjugeNacionalidade, 'nacionalidade do cônjuge')}, ${L(pt.conjugeProfissao, 'profissão do cônjuge')}, RG nº ${L(pt.conjugeRg, 'RG do cônjuge')}, CPF nº ${L(cpfFmt(pt.conjugeCpf), 'CPF do cônjuge')}`;
}

function cvTipo(im, L) {
  L.U('tipo de unidade');
  const t = String(im.tipoUnidade || '');
  const op = [['lote', 'lote'], ['casa', 'casa pronta'], ['apartamento', 'apartamento pronto']];
  if (!op.some(([k]) => k === t)) L('', 'tipo de unidade');
  return op.map(([k, r]) => `(${k === t ? 'X' : '\u2002'}) ${r}`).join(' ');
}

function cvImovel(im, L) {
  const partes = [];
  partes.push(L(im.descricao, 'descrição do imóvel conforme a matrícula'));
  if (im.unidade || im.empreendimento) partes.push([im.unidade && `unidade ${esc(im.unidade)}`, im.empreendimento && `empreendimento ${esc(im.empreendimento)}`].filter(Boolean).join(', '));
  partes.push(`área de ${L(im.areaPrivativa, 'área do imóvel')} m²`);
  partes.push(`situado em ${L(im.endereco, 'endereço do imóvel')}`);
  const apto = im.tipoUnidade === 'apartamento';
  L.U('vagas de garagem (ou “não há”)');
  if (apto || im.tipoUnidade === 'lote') L.U('fração ideal');
  if (im.tipoUnidade !== 'lote' || im.vagas) partes.push(`vagas: ${L(im.vagas, 'vagas de garagem (ou “não há”)')}`);
  if (apto || im.fracaoIdeal) partes.push(`fração ideal: ${L(im.fracaoIdeal, 'fração ideal')}`);
  return partes.join('; ');
}

function cvTitulo(im, L) {
  const lote = im.tipoUnidade === 'lote';
  L.U('habite-se'); L.U('CND da obra');
  return [
    L(im.tituloAquisitivo, 'título aquisitivo (R-/AV-)'),
    L(im.registroIncorporacao, 'registro do loteamento ou da incorporação'),
    `habite-se nº ${lote && !im.habitese ? 'não se aplica (lote)' : L(im.habitese, 'habite-se')}`,
    `CND da obra nº ${lote && !im.cndObra ? 'não se aplica (lote)' : L(im.cndObra, 'CND da obra')}`,
  ].join('; ');
}

/** Anexo II: planilha de evolução das parcelas e do saldo devedor. */
function cvPlanilha(p, calc, k, sistemaTxt) {
  const { obra, fin } = calc;
  const linhas = fin.rows.map((r) => `<tr><td>${r.t}</td><td>${competencia(p.dataBase, obra.meses + r.t)}</td><td class="r">${Rc(r.parcela)}</td><td class="r">${Rc(r.juros)}</td><td class="r">${Rc(r.amort)}</td><td class="r">${r.balao ? Rc(r.balao) : '—'}</td><td class="r">${Rc(r.saldo)}</td></tr>`).join('');
  return `<p class="nota">Saldo devedor inicial de ${Rc(calc.P)}; ${n4.format(tm(p))}% ao mês; ${sistemaTxt}; competências estimadas a partir da data-base de ${mesAno(p.dataBase, 0)}${k.primeiraParcela ? ` (primeira parcela em ${esc(k.primeiraParcela)})` : ''}. Valores nominais, sem a correção monetária futura, que será aplicada pelo índice contratual.</p>
<table><thead><tr><th>Parcela</th><th>Competência</th><th class="r">Parcela</th><th class="r">Juros</th><th class="r">Amortização</th><th class="r">Pagamento extra</th><th class="r">Saldo devedor</th></tr></thead><tbody>${linhas}</tbody></table>`;
}

/** Divergências entre a simulação e o que a minuta-matriz prevê (não alteram o texto). */
function cvAlertas(p, calc) {
  const a = [];
  if (p.sistema === 'price') a.push('Tabela Price: o Quadro-Resumo (sistema de amortização e juros) e as Cláusulas 2ª e 3ª usam a redação variante para Price, com capitalização mensal (Lei 9.514/1997, art. 5º, III e § 2º), proposta pelo sistema e PENDENTE DE VALIDAÇÃO do advogado responsável. As demais cláusulas seguem a minuta-matriz.');
  if (calc.obra.meses > 0) a.push('A minuta-matriz trata de lote, casa pronta ou apartamento pronto e não contém regras para fase de obra (parcelas de obra, INCC, entrega das chaves). A simulação tem fase de obra; o saldo financiado indicado é o estimado na entrega das chaves.');
  if ((p.baloes || []).some((b) => +b.valor > 0)) a.push('A simulação contém pagamentos extraordinários programados (balões), que a minuta-matriz não prevê; eles constam apenas da planilha do Anexo II. A Cláusula 4ª trata somente da liquidação antecipada facultativa.');
  if (+p.taxaAdm > 0 || +p.mip > 0 || +p.dfi > 0) a.push('A simulação inclui taxa de administração e/ou seguros MIP/DFI, que a minuta-matriz não prevê. Esses encargos não foram incluídos no contrato nem na soma total a pagar.');
  if (p.sistema !== 'price' && p.taxaTipo === 'anualEfetiva') a.push('A taxa foi informada como anual efetiva, conceito ligado à capitalização; a minuta-matriz pactua juros simples. O contrato indica a taxa mensal e a anual proporcional (taxa mensal × 12).');
  return a;
}

function modeloCompraVenda({ sim, credor, calc, L, alertas }) {
  const p = sim.parametros, pt = sim.participante || {}, im = sim.imovel || {}, k = sim.contrato || {};
  const { obra, fin } = calc;
  alertas.push(...cvAlertas(p, calc));

  const taxaM = tm(p);
  const price = p.sistema === 'price';
  // Redação conforme o sistema escolhido: SAC = texto literal da minuta-matriz; Price = variante proposta.
  const txt = price ? {
    sistema: 'Tabela Price (Sistema Francês de Amortização), com parcelas constantes antes da correção monetária, compostas de juros e amortização, e capitalização mensal dos juros (art. 5º, III e § 2º, da Lei nº 9.514/1997)',
    juros: `${pctx(taxaM)} ao mês, equivalentes à taxa efetiva de ${n2.format(mensalParaAnual(taxaM / 100) * 100)}% ao ano (taxa nominal de ${n2.format(taxaM * 12)}% ao ano)`,
    cl2: 'pela Tabela Price (Sistema Francês de Amortização)',
    cl3: 'Sobre o saldo devedor incidem juros remuneratórios à taxa do Quadro-Resumo, capitalizados mensalmente, nos termos do art. 5º, inciso III e § 2º, da Lei nº 9.514/1997, e quitados com cada parcela.',
    anexo: 'Tabela Price, com capitalização mensal',
  } : {
    sistema: 'SAC, com juros simples sobre o saldo devedor, pagos em cada parcela',
    juros: `${pctx(taxaM)} ao mês, equivalentes a ${n2.format(taxaM * 12)}% ao ano`,
    cl2: 'pelo Sistema de Amortização Constante',
    cl3: 'Sobre o saldo devedor incidem juros remuneratórios simples, à taxa do Quadro-Resumo, calculados mensalmente e quitados com cada parcela, vedada a sua incorporação ao saldo devedor.',
    anexo: 'Sistema de Amortização Constante',
  };
  const prazoTotal = (+p.mesesObra || 0) + (+p.prazo || 0);
  const periodicidade = prazoTotal >= 36 ? 'mensal' : 'anual';

  // Soma total a pagar, sem correção futura: entrada + parcelas + pagamentos programados, com índices zerados.
  const semCorr = simularTudo(entradasDeParametros({ ...p, correcaoPos: 0, inccProjetado: 0, inccConhecidos: '' }));
  const soma = (+p.sinal || 0)
    + semCorr.obra.rows.reduce((s, r) => s + (r.parcela || 0) + (r.balao || 0), 0)
    + semCorr.fin.rows.reduce((s, r) => s + r.parcela + (r.balao || 0), 0);

  L.U('data da primeira parcela');
  let primeira = k.primeiraParcela ? esc(k.primeiraParcela) : '';
  if (!primeira && k.vencimentoDia) primeira = `${esc(k.vencimentoDia)} de ${mesAno(p.dataBase, obra.meses + 1)} (estimada)`;
  if (!primeira) primeira = L('', 'data da primeira parcela');

  L.U('valor do imóvel para leilão'); L.U('valor da corretagem');
  const leilao = lerValorBR(k.valorLeilao);
  const corr = lerValorBR(k.corretagemValor);
  const corretagem = corr === 0
    ? 'não há'
    : `R$ ${Number.isFinite(corr) ? Rv(corr) : L('', 'valor da corretagem')}, a cargo de ${L(k.corretagemResponsavel, 'responsável pela corretagem')}, beneficiário ${L(k.corretagemBeneficiario, 'beneficiário da corretagem')}`;

  const sede = [credor.endereco, credor.cidadeUf].filter((x) => String(x || '').trim()).join(', ');
  L.U('representante legal do credor'); L.U('qualificação do representante');
  const repres = credor.representante ? `${esc(credor.representante)}${credor.representanteQualificacao ? ', ' + esc(credor.representanteQualificacao) : ''}` : L('', 'representante legal do credor');
  const razao = credor.razaoSocial || 'GARBOSA EMPREENDIMENTOS IMOBILIÁRIOS LTDA.';
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;

  return `
<h1>Instrumento particular de compra e venda de imóvel com alienação fiduciária em garantia</h1>

<h2>Quadro-Resumo</h2>
<p>Este Quadro-Resumo integra o contrato e o individualiza para cada unidade (art. 35-A da Lei nº 4.591/1964 e art. 26-A da Lei nº 6.766/1979, quando aplicáveis). Contrato nº ${String(sim.numero).padStart(6, '0')}.</p>
<table class="qr"><thead><tr><th>Item</th><th>Dados da operação</th></tr></thead><tbody>
${row('VENDEDORA / FIDUCIÁRIA', `${esc(razao)}, CNPJ ${L(credor.cnpj, 'CNPJ do credor')}, sede em ${L(sede, 'endereço da sede do credor')}, representada por ${repres}`)}
${row('COMPRADOR / FIDUCIANTE', cvComprador(pt, L))}
${row('Cônjuge ou companheiro', cvConjuge(pt, L))}
${row('Tipo de unidade', cvTipo(im, L))}
${row('Imóvel', cvImovel(im, L))}
${row('Registro', `Matrícula nº ${L(im.matricula, 'matrícula do imóvel')} do ${L(im.oficioRI, 'ofício do Registro de Imóveis (ex.: 1º)')} Registro de Imóveis de ${L(im.comarcaRI, 'comarca do Registro de Imóveis')}; inscrição imobiliária nº ${L(im.inscricaoImobiliaria, 'inscrição imobiliária')}`)}
${row('Título aquisitivo e registro do empreendimento', cvTitulo(im, L))}
${row('Preço total à vista', `R$ ${Rv(+p.valor)}`)}
${row('Entrada', `R$ ${Rv(+p.sinal)}, paga em ${L(k.entradaForma, 'data e forma de pagamento da entrada')}`)}
${row('Saldo devedor financiado', `R$ ${Rv(calc.P)}`)}
${row('Prazo e parcelas', `${p.prazo} (${numeroPorExtenso(p.prazo)}) parcelas mensais; primeira em ${primeira}`)}
${row('Sistema de amortização', txt.sistema)}
${row('Juros remuneratórios', txt.juros)}
${row('Correção monetária', `${L(k.indice, 'índice de correção monetária')}, com periodicidade ${periodicidade}; índice substituto ${L(k.indiceSubstituto, 'índice substituto')}`)}
${row('Soma total a pagar, sem correção futura', `R$ ${Rv(soma)}`)}
${row('Encargos de mora', 'multa de 2%, juros de 1% ao mês e correção monetária')}
${row('Prazo de carência para intimação', `${L(k.carencia, 'prazo de carência (dias)')} dias contados do vencimento`)}
${row('Valor do imóvel para leilão', `R$ ${Number.isFinite(leilao) && leilao > 0 ? Rv(leilao) : L('', 'valor do imóvel para leilão')}`)}
${row('Comissão de corretagem', corretagem)}
${row('Posse', L(k.posse, 'data ou condição de entrega da posse'))}
</tbody></table>

<h2>Cláusulas contratuais</h2>
<p>As partes qualificadas no Quadro-Resumo celebram o presente instrumento, com efeitos de escritura pública (art. 38 da Lei nº 9.514/1997), regido por essa lei, pelo Código Civil e, no que couber, pela Lei nº 8.078/1990.</p>

<h3>Cláusula 1ª – Objeto e compra e venda</h3>
<p>A VENDEDORA, proprietária do imóvel descrito no Quadro-Resumo, vende-o ao COMPRADOR, que o adquire pelo preço e nas condições deste contrato. A venda é feita como coisa certa e determinada (ad corpus), sendo as metragens meramente enunciativas, sem prejuízo dos direitos assegurados pela legislação de consumo.</p>
<p><strong>§ 1º</strong> A VENDEDORA declara que o imóvel está livre de ônus, ações reais ou reipersecutórias e débitos, ressalvados exclusivamente: ${L(im.onus, 'ônus ressalvados (ou “nenhum”)')}.</p>
<p><strong>§ 2º</strong> A VENDEDORA responde pela evicção, nos termos dos arts. 447 e seguintes do Código Civil.</p>

<h3>Cláusula 2ª – Preço e pagamento</h3>
<p>O preço, a entrada e o saldo devedor são os indicados no Quadro-Resumo. O saldo será pago em parcelas mensais e sucessivas, ${txt.cl2}, mediante boleto ou outro meio indicado por escrito pela VENDEDORA. A falta de recebimento do boleto não exonera o COMPRADOR do pagamento no vencimento.</p>

<h3>Cláusula 3ª – Juros e correção monetária</h3>
<p>${txt.cl3} O saldo e as parcelas serão corrigidos pelo índice e na periodicidade ali definidos (art. 46 da Lei nº 10.931/2004).</p>
<p><strong>Parágrafo único.</strong> A variação negativa do índice não reduzirá o valor nominal do saldo devedor. Extinto o índice, aplica-se o substituto indicado no Quadro-Resumo.</p>

<h3>Cláusula 4ª – Liquidação antecipada</h3>
<p>É assegurada ao COMPRADOR a liquidação antecipada, total ou parcial, com redução proporcional dos juros e demais acréscimos (art. 52, § 2º, da Lei nº 8.078/1990), sem multa. Na amortização parcial, o COMPRADOR escolherá entre reduzir o prazo ou o valor das parcelas.</p>

<h3>Cláusula 5ª – Mora</h3>
<p>O atraso sujeita o COMPRADOR a multa de 2% (art. 52, § 1º, da Lei nº 8.078/1990), juros de mora de 1% ao mês, calculados de forma simples e por dia de atraso, e correção monetária, além das despesas de cobrança e intimação comprovadas.</p>

<h3>Cláusula 6ª – Alienação fiduciária em garantia</h3>
<p>Em garantia do pagamento do saldo devedor e de todos os encargos, o COMPRADOR, doravante FIDUCIANTE, transfere à VENDEDORA, doravante FIDUCIÁRIA, a propriedade resolúvel do imóvel descrito no Quadro-Resumo, nos termos dos arts. 22 e seguintes da Lei nº 9.514/1997. A garantia abrange acessões, benfeitorias e melhoramentos.</p>
<p><strong>§ 1º</strong> A propriedade fiduciária constitui-se com o registro deste contrato no Registro de Imóveis competente (art. 23), ficando o FIDUCIANTE com a posse direta e a FIDUCIÁRIA com a posse indireta.</p>
<p><strong>§ 2º</strong> Para os fins do art. 24 da Lei nº 9.514/1997, o valor da dívida, o prazo, as condições de reposição, a taxa de juros e os encargos são os constantes do Quadro-Resumo e das Cláusulas 2ª a 5ª.</p>
<p><strong>§ 3º</strong> Enquanto adimplente, o FIDUCIANTE poderá utilizar livremente o imóvel, por sua conta e risco (art. 24, V).</p>

<h3>Cláusula 7ª – Obrigações do FIDUCIANTE</h3>
<p>Compete ao FIDUCIANTE, a partir da imissão na posse, pagar IPTU, contribuições condominiais ou associativas, tarifas e demais encargos do imóvel; conservá-lo; respeitar as normas urbanísticas, ambientais, condominiais e do loteamento; e comprovar os pagamentos quando solicitado. Construções em lote dependem de projeto aprovado, alvará, inscrição no CNO e posterior regularização perante a Receita Federal e o Registro de Imóveis, por conta do FIDUCIANTE.</p>
<p><strong>Parágrafo único.</strong> A FIDUCIÁRIA poderá pagar encargos inadimplidos que ameacem a garantia, cobrando o reembolso com os acréscimos da Cláusula 5ª.</p>

<h3>Cláusula 8ª – Intimação e consolidação da propriedade</h3>
<p>Vencida e não paga a dívida, no todo ou em parte, e decorrido o prazo de carência do Quadro-Resumo, o FIDUCIANTE será intimado, por intermédio do Registro de Imóveis, a satisfazer em 15 dias as prestações vencidas e as que vencerem até o pagamento, com juros, penalidades, encargos, tributos, contribuições condominiais e despesas de cobrança e intimação (art. 26, §§ 1º e 2º).</p>
<p><strong>§ 1º</strong> Purgada a mora, o contrato convalesce (art. 26, § 5º).</p>
<p><strong>§ 2º</strong> Não purgada a mora, a propriedade será consolidada em nome da FIDUCIÁRIA, mediante o recolhimento do ITBI e, se for o caso, do laudêmio (art. 26, § 7º). Sendo o imóvel residencial, a consolidação observará o prazo e a faculdade de pagamento previstos no art. 26-A.</p>
<p><strong>§ 3º</strong> As partes obrigam-se a manter atualizados endereço físico e eletrônico, para fins de comunicação e intimação na forma da lei.</p>

<h3>Cláusula 9ª – Leilões</h3>
<p>Consolidada a propriedade, a FIDUCIÁRIA promoverá leilão público em 60 dias, contados do registro da consolidação (art. 27). No primeiro leilão, o lance mínimo será o valor do imóvel indicado no Quadro-Resumo, atualizado pelo índice contratual, ou a base de cálculo do ITBI, se superior (art. 24, VI e parágrafo único). Não alcançado esse valor, haverá segundo leilão nos 15 dias seguintes.</p>
<p><strong>§ 1º</strong> No segundo leilão serão observados os referenciais mínimos do art. 27 e, tratando-se de financiamento de imóvel residencial, os do art. 26-A da Lei nº 9.514/1997.</p>
<p><strong>§ 2º</strong> O que sobejar da dívida, das despesas e dos encargos será entregue ao FIDUCIANTE em 5 dias, incluída a indenização por benfeitorias (art. 27, § 4º).</p>
<p><strong>§ 3º</strong> Se o produto for insuficiente, o FIDUCIANTE responderá pelo saldo remanescente nas hipóteses admitidas pelo art. 27, § 5º-A. No financiamento de imóvel residencial, frustrado o referencial mínimo legal no segundo leilão, a dívida será considerada extinta, na forma do art. 26-A.</p>
<p><strong>§ 4º</strong> As datas, os horários e os locais dos leilões serão comunicados ao FIDUCIANTE nos endereços contratuais, inclusive eletrônico. É assegurado o direito de preferência até a data do segundo leilão (art. 27, §§ 2º-A e 2º-B).</p>

<h3>Cláusula 10ª – Ocupação e reintegração</h3>
<p>Consolidada a propriedade, o FIDUCIANTE pagará taxa de ocupação de 1% ao mês, ou fração, sobre o valor do imóvel, até a imissão da FIDUCIÁRIA ou do arrematante na posse (art. 37-A). É assegurada a reintegração liminar, para desocupação em 60 dias (art. 30).</p>

<h3>Cláusula 11ª – Cessão de direitos</h3>
<p>O FIDUCIANTE somente poderá transmitir seus direitos sobre o imóvel com anuência expressa da FIDUCIÁRIA (art. 29). A FIDUCIÁRIA poderá ceder, securitizar ou representar por cédula de crédito imobiliário os créditos deste contrato, transferindo-se a garantia ao cessionário (art. 28), com comunicação ao FIDUCIANTE.</p>

<h3>Cláusula 12ª – Quitação</h3>
<p>Paga a dívida e seus encargos, resolve-se a propriedade fiduciária. A FIDUCIÁRIA fornecerá o termo de quitação em 30 dias, sob pena de multa de 0,5% ao mês, ou fração, sobre o valor do contrato (art. 25 e § 1º).</p>

<h3>Cláusula 13ª – Posse e vistoria</h3>
<p>A posse será transmitida na data ou condição do Quadro-Resumo, mediante termo de vistoria assinado pelas partes, sem prejuízo da responsabilidade por vícios ocultos e pela solidez e segurança da obra, na forma da lei.</p>

<h3>Cláusula 14ª – Despesas, tributos e registro</h3>
<p>Correm por conta do COMPRADOR o ITBI, os emolumentos e as demais despesas de registro desta operação e do cancelamento da garantia. O COMPRADOR apresentará o contrato a registro em até 30 dias da assinatura e entregará à VENDEDORA a matrícula atualizada. Os débitos do imóvel anteriores à posse são de responsabilidade da VENDEDORA.</p>

<h3>Cláusula 15ª – Declarações, proteção de dados e prevenção à lavagem de dinheiro</h3>
<p>O COMPRADOR declara que leu o contrato, recebeu previamente o Quadro-Resumo, que os recursos empregados têm origem lícita e que as informações prestadas são verdadeiras, obrigando-se a fornecer os documentos exigidos pela Lei nº 9.613/1998. Os dados pessoais serão tratados para a execução do contrato e o cumprimento de obrigações legais (art. 7º, II e V, da Lei nº 13.709/2018).</p>

<h3>Cláusula 16ª – Arrependimento</h3>
<p><strong>Se a contratação ocorrer fora do estabelecimento comercial, inclusive em estande de vendas ou por meio eletrônico, o COMPRADOR poderá desistir em 7 dias, com restituição integral dos valores pagos, inclusive corretagem (art. 49 da Lei nº 8.078/1990 e, quando aplicáveis, as normas da Lei nº 13.786/2018).</strong></p>

<h3>Cláusula 17ª – Disposições gerais e foro</h3>
<p>A tolerância não importa novação nem renúncia. A nulidade de uma disposição não prejudica as demais. Este contrato obriga as partes e seus sucessores e é irretratável, ressalvadas as hipóteses legais e contratuais. Fica eleito o foro da comarca de situação do imóvel, ressalvado o direito do consumidor de litigar em seu domicílio.</p>

<h2>Anexos e assinaturas</h2>
<p>Integram este contrato a certidão atualizada da matrícula (Anexo I), a planilha de evolução das parcelas e do saldo devedor (Anexo II), o memorial ou a descrição técnica da unidade (Anexo III) e o termo de vistoria e entrega (Anexo IV).</p>
<p>As partes assinam com as testemunhas abaixo, com firmas reconhecidas (art. 221, II, da Lei nº 6.015/1973) ou por assinatura eletrônica aceita pelo Registro de Imóveis competente.</p>
<p>${L(k.local, 'local de assinatura')}, ${L(k.data, 'data de assinatura')}.</p>
<div class="assin1">
  <div>${esc(razao)} – Vendedora / Fiduciária</div>
  <div>${pt.nome ? `${esc(pt.nome)}<br>` : ''}Comprador / Fiduciante</div>
  ${ehCasado(pt) ? `<div>${pt.conjugeNome ? `${esc(pt.conjugeNome)}<br>` : ''}Cônjuge ou companheiro</div>` : ''}
  <div>Testemunha 1 – nome e CPF</div>
  <div>Testemunha 2 – nome e CPF</div>
</div>

<h2 style="page-break-before:always">Anexo II – Planilha de evolução das parcelas e do saldo devedor</h2>
${cvPlanilha(p, calc, k, txt.anexo)}
<p class="nota">Os Anexos I (certidão atualizada da matrícula), III (memorial ou descrição técnica da unidade) e IV (termo de vistoria e entrega) são documentos externos, a serem juntados.</p>`;
}

/* ===================================================================================== */
function modeloConfissao({ sim, credor, calc, L, teto }) {
  const p = sim.parametros, pt = sim.participante || {}, im = sim.imovel || {}, k = sim.contrato || {};
  const { obra, fin } = calc;
  const temObra = obra.meses > 0;
  const balObra = baloesTexto(p.baloesObra);
  const balPos = baloesTexto(p.baloes, (b) => (b.modo === 'parcela' ? ', com recálculo das parcelas seguintes' : ', com redução do prazo'));
  const desconto = pt.descontoFolha === true || pt.descontoFolha === 'true';
  let c = 0;
  const cl = (t) => `<h2>Cláusula ${++c}ª — ${t}</h2>`;
  const divida = temObra ? obra.saldoChavesBase + obra.pagoBase : calc.P;

  return `
<h1>Instrumento particular de confissão de dívida com pagamento parcelado</h1>
<p class="nota" style="text-align:center">Simulação nº ${String(sim.numero).padStart(6, '0')} · título executivo extrajudicial (Código de Processo Civil, art. 784, III)</p>

<h2>Quadro-resumo</h2>
<table class="qr"><tbody>
<tr><td>Credora</td><td>${L(credor.razaoSocial, 'razão social do credor')}, CNPJ ${L(credor.cnpj, 'CNPJ do credor')}</td></tr>
<tr><td>Devedor(a) confitente</td><td>${L(pt.nome, 'nome do participante')}, CPF ${L(cpfFmt(pt.cpf), 'CPF do participante')}</td></tr>
<tr><td>Origem da dívida</td><td>saldo do preço de aquisição da ${descricaoImovel(im, L)}</td></tr>
<tr><td>Valor confessado na data-base (${mesAno(p.dataBase, 0)})</td><td>${R(divida)}</td></tr>
${temObra ? `<tr><td>Pagamentos até a entrega das chaves</td><td>${p.qtdParcelasObra} parcelas de ${Rc(+p.parcelaObra)}${balObra ? `; intermediárias de ${balObra}` : ''}, em valores da data-base, atualizados pelo INCC-M, sem juros</td></tr>` : ''}
<tr><td>Juros remuneratórios</td><td>${n4.format(tm(p))}% ao mês, simples, sem capitalização; teto aplicado de ${n4.format(teto)}% ao mês</td></tr>
<tr><td>Forma de amortização</td><td>SAC, ${p.prazo} parcelas mensais, primeira estimada em ${Rc(fin.primeira)}</td></tr>
<tr><td>Pagamentos extraordinários</td><td>${balPos || 'não há'}</td></tr>
<tr><td>Atualização monetária</td><td>${temObra ? 'INCC-M/FGV até a entrega das chaves; após, ' : ''}IPCA/IBGE${+p.correcaoPos || temObra ? ', mensal' : ''}</td></tr>
<tr><td>Encargos moratórios</td><td>multa de 2% e juros de mora de 1% ao mês, não capitalizados</td></tr>
<tr><td>Desconto em folha</td><td>${desconto ? 'autorizado' : 'não autorizado'}</td></tr>
</tbody></table>

<p>Pelo presente instrumento particular, de um lado, ${qualificacaoCredor(credor, L)}, doravante denominada <strong>CREDORA</strong>; e, de outro lado, ${qualificacaoParticipante(pt, L)}, doravante denominado(a) <strong>DEVEDOR(A)</strong>; têm entre si justo e acordado o seguinte.</p>

${cl('Do reconhecimento da dívida')}
<p>1.1. O(A) DEVEDOR(A) reconhece e confessa dever à CREDORA, de forma líquida, certa e exigível, a importância de ${R(divida)}, apurada na data-base de ${mesAno(p.dataBase, 0)}, correspondente ao saldo do preço de aquisição da ${descricaoImovel(im, L)}, já deduzido o sinal de ${Rc(+p.sinal)}.</p>
<p>1.2. A confissão é feita de forma irrevogável e irretratável, sem implicar novação da obrigação de origem (Código Civil, art. 361).</p>

${cl('Da forma de pagamento')}
<p>2.1. ${temObra ? `Até a entrega das chaves, prevista para ${mesAno(p.dataBase, obra.meses)}, o(a) DEVEDOR(A) pagará ${p.qtdParcelasObra} (${numeroPorExtenso(p.qtdParcelasObra)}) parcelas mensais de ${Rc(+p.parcelaObra)}${balObra ? ` e parcelas intermediárias de ${balObra}` : ''}, em valores da data-base, atualizadas na forma da Cláusula 4ª, sem incidência de juros. O saldo remanescente na entrega das chaves será pago` : 'A dívida será paga'} em ${p.prazo} (${numeroPorExtenso(p.prazo)}) parcelas mensais e sucessivas, compostas de amortização constante do principal acrescida dos juros do mês (Sistema de Amortização Constante — SAC), vencendo-se no dia ${L(k.vencimentoDia, 'dia de vencimento')} de cada mês, a primeira estimada em ${Rc(fin.primeira)}.</p>
${balPos ? `<p>2.2. O(A) DEVEDOR(A) pagará, ainda, pagamentos extraordinários de ${balPos}, imputados ao principal após a quitação dos juros do mês.</p>` : ''}
<p>2.${balPos ? 3 : 2}. É assegurada a liquidação antecipada, total ou parcial, com redução proporcional dos juros (Código de Defesa do Consumidor, art. 52, § 2º).</p>

${cl('Dos juros remuneratórios')}
<p>3.1. Sobre o saldo devedor${temObra ? ' apurado na entrega das chaves' : ''} incidirão juros remuneratórios de ${pctx(tm(p))} ao mês, calculados de forma simples sobre o saldo devedor do período e pagos integralmente em cada parcela, sem incorporação ao principal e sem capitalização, observados os arts. 1º e 4º do Decreto 22.626/1933, aplicável à presente relação por não se enquadrar nas exceções do art. 3º da Lei 14.905/2024.</p>

${cl('Da atualização monetária')}
<p>4.1. ${temObra ? 'Da data-base até a entrega das chaves, o saldo e as parcelas serão atualizados mensalmente pela variação do INCC-M/FGV; a partir de então, pela variação do IPCA/IBGE' : 'O saldo devedor será atualizado pela variação do IPCA/IBGE'}, ${(+p.mesesObra || 0) + (+p.prazo || 0) >= 36 ? 'com periodicidade mensal, admitida pelo art. 46 da Lei 10.931/2004' : 'com periodicidade anual, nos termos do art. 2º, § 1º, da Lei 10.192/2001'}. A atualização monetária não constitui acréscimo remuneratório (Código Civil, art. 389, parágrafo único).</p>

${cl('Do desconto em folha de pagamento')}
<p>5.1. ${desconto ? `O(A) DEVEDOR(A), empregado(a) de ${L(pt.empregador, 'empregador')}, matrícula ${L(pt.matricula, 'matrícula funcional')}, autoriza expressamente o desconto das parcelas em sua folha de pagamento, nos termos do art. 462 da Consolidação das Leis do Trabalho, mediante termo próprio firmado perante o empregador. A extinção do contrato de trabalho não constituirá causa de vencimento antecipado, passando as parcelas a ser pagas diretamente à CREDORA; eventual compensação em verbas rescisórias observará o limite do art. 477, § 5º, da CLT.` : 'Não há autorização de desconto em folha de pagamento, e a extinção do contrato de trabalho do(a) DEVEDOR(A) não constituirá causa de vencimento antecipado.'}</p>

${cl('Da mora e do vencimento antecipado')}
<p>6.1. O atraso sujeitará o(a) DEVEDOR(A) à multa de 2% (dois por cento) sobre a parcela em atraso (Código de Defesa do Consumidor, art. 52, § 1º), a juros moratórios de 1% (um por cento) ao mês, não capitalizados, e à atualização monetária.</p>
<p>6.2. O inadimplemento de ${L(k.parcelasVencimento, 'número de parcelas para vencimento antecipado')} parcelas, consecutivas ou não, autorizará a CREDORA, após notificação com prazo de 15 (quinze) dias para purgação da mora, a considerar vencido antecipadamente o saldo devedor, que poderá ser exigido por execução (Código de Processo Civil, art. 784, III).</p>

${cl('Da garantia')}
<p>7.1. ${L(k.garantia, 'garantia (descrever ou declarar que não há)')}</p>

${cl('Da proteção de dados pessoais')}
<p>8.1. Os dados pessoais do(a) DEVEDOR(A) serão tratados exclusivamente para a celebração e a execução deste instrumento e para o cumprimento de obrigações legais (Lei 13.709/2018, art. 7º, incisos II e V), com acesso restrito e pelo prazo necessário a essas finalidades.</p>

${cl('Disposições gerais')}
<p>9.1. Integra este instrumento o Anexo I (cronograma estimado de pagamentos).${k.observacoes ? ` Condições especiais: ${esc(k.observacoes)}` : ''}</p>
<p>9.2. Fica eleito o foro da comarca de ${L(credor.foro, 'foro')}, ou o do domicílio do(a) DEVEDOR(A), à escolha deste(a) (Código de Defesa do Consumidor, art. 101, I).</p>

<p>E, por estarem justas e acordadas, as partes assinam este instrumento na presença das testemunhas abaixo, para que produza seus efeitos como título executivo extrajudicial.</p>
<p style="text-align:right">${L(k.local, 'local de assinatura')}, ${L(k.data, 'data de assinatura')}.</p>
<div class="assin">
  <div>${esc(credor.razaoSocial || 'CREDORA')}<br>CREDORA</div>
  <div>${esc(pt.nome || 'DEVEDOR(A)')}<br>DEVEDOR(A)</div>
  ${/casad|união/i.test(pt.estadoCivil || '') ? `<div>${esc(pt.conjugeNome || 'CÔNJUGE')}<br>CÔNJUGE / COMPANHEIRO(A) ANUENTE</div><div></div>` : ''}
  <div>Testemunha 1<br>Nome e CPF</div>
  <div>Testemunha 2<br>Nome e CPF</div>
</div>

<h2 style="page-break-before:always">Anexo I — Cronograma estimado de pagamentos</h2>
${cronograma(p, calc)}`;
}

/**
 * Gera o contrato da simulação. Retorna { titulo, html, pendencias, alertas }.
 * alertas: divergências entre a simulação e a minuta-matriz (o texto não é alterado).
 */
export function gerarContrato({ sim, credor, teto = 1 }) {
  const { pend, L, usados } = contexto();
  const alertas = [];
  const calc = simularTudo(entradasDeParametros(sim.parametros));
  const confissao = sim.parametros.instrumento === 'confissao';
  const html = confissao ? modeloConfissao({ sim, credor, calc, L, teto }) : modeloCompraVenda({ sim, credor, calc, L, alertas });
  return {
    titulo: confissao ? 'Confissão de dívida' : 'Compra e venda com alienação fiduciária (minuta-matriz Garbosa)',
    html,
    pendencias: pend,
    alertas,
    usados, // campos que a minuta escolhida utiliza, em ordem: [{ campo: 'secao.chave', rotulo }]
  };
}
