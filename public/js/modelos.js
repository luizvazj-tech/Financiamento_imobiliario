/**
 * Modelos de contrato gerados a partir de uma simulação cadastrada.
 *
 * compraVenda: Instrumento particular de compra e venda com pagamento parcelado e pacto adjeto
 *              de alienação fiduciária em garantia (Lei 9.514/1997).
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

/** Cria o contexto de preenchimento, que registra as lacunas encontradas. */
function contexto() {
  const pend = [];
  const L = (v, rotulo) => {
    const t = v == null ? '' : String(v).trim();
    if (t) return esc(t);
    if (!pend.includes(rotulo)) pend.push(rotulo);
    return `<span class="lacuna">[${esc(rotulo)}]</span>`;
  };
  return { pend, L };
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
  return `unidade autônoma ${L(im.unidade, 'unidade')} do empreendimento ${L(im.empreendimento, 'empreendimento')}, situado em ${L(im.endereco, 'endereço do imóvel')}, com área privativa de ${L(im.areaPrivativa, 'área privativa')} m² e ${L(im.vagas, 'vagas de garagem')}, objeto da matrícula nº ${L(im.matricula, 'matrícula do imóvel')} do ${L(im.cartorio, 'Cartório de Registro de Imóveis')}${im.descricao ? ', ' + esc(im.descricao) : ''}`;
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
function modeloCompraVenda({ sim, credor, calc, L }) {
  const p = sim.parametros, pt = sim.participante || {}, im = sim.imovel || {}, k = sim.contrato || {};
  const { obra, fin } = calc;
  const temObra = obra.meses > 0;
  const price = p.sistema === 'price';
  const taxaAnual = mensalParaAnual(tm(p) / 100) * 100;
  const balObra = baloesTexto(p.baloesObra);
  const balPos = baloesTexto(p.baloes, (b) => (b.modo === 'parcela' ? ', com recálculo das prestações seguintes' : ', com redução do prazo'));
  const venc = k.vencimentoDia || '';
  let c = 0;
  const cl = (t) => `<h2>Cláusula ${++c}ª — ${t}</h2>`;

  return `
<h1>Instrumento particular de compra e venda de imóvel${temObra ? ' em construção' : ''} com pagamento parcelado e pacto adjeto de alienação fiduciária em garantia</h1>
<p class="nota" style="text-align:center">Simulação nº ${String(sim.numero).padStart(6, '0')} · celebrado por instrumento particular com efeitos de escritura pública (Lei 9.514/1997, art. 38)</p>

<h2>Quadro-resumo</h2>
<table class="qr"><tbody>
<tr><td>Vendedora e credora fiduciária</td><td>${L(credor.razaoSocial, 'razão social do credor')}, CNPJ ${L(credor.cnpj, 'CNPJ do credor')}</td></tr>
<tr><td>Comprador(a) e fiduciante</td><td>${L(pt.nome, 'nome do participante')}, CPF ${L(cpfFmt(pt.cpf), 'CPF do participante')}${pt.matricula ? `, matrícula funcional ${esc(pt.matricula)}` : ''}</td></tr>
<tr><td>Imóvel</td><td>${descricaoImovel(im, L)}</td></tr>
<tr><td>Preço total na data-base (${mesAno(p.dataBase, 0)})</td><td>${R(+p.valor)}</td></tr>
<tr><td>Sinal</td><td>${R(+p.sinal)}, pago na assinatura</td></tr>
${temObra ? `<tr><td>Parcelas mensais durante a obra</td><td>${p.qtdParcelasObra} parcelas de ${Rc(+p.parcelaObra)}, em valores da data-base, corrigidas pelo INCC-M</td></tr>
<tr><td>Parcelas intermediárias</td><td>${balObra || 'não há'}</td></tr>
<tr><td>Previsão de entrega das chaves</td><td>${mesAno(p.dataBase, obra.meses)}, com tolerância de 180 dias (Lei 4.591/1964, art. 43-A)</td></tr>` : ''}
<tr><td>Saldo do preço a amortizar</td><td>${temObra ? `${Rc(obra.saldoChavesBase)} em valores da data-base, estimado em ${Rc(calc.P)} na entrega das chaves` : R(calc.P)}</td></tr>
<tr><td>Juros remuneratórios</td><td>${n4.format(tm(p))}% ao mês, equivalentes a ${n2.format(taxaAnual)}% ao ano (taxa efetiva), com capitalização mensal</td></tr>
<tr><td>Sistema de amortização e prazo</td><td>${price ? 'Tabela Price' : 'SAC'}, ${p.prazo} prestações mensais; primeira prestação estimada em ${Rc(fin.primeira)}</td></tr>
<tr><td>Pagamentos extraordinários programados</td><td>${balPos || 'não há'}</td></tr>
<tr><td>Atualização monetária</td><td>${temObra ? 'INCC-M/FGV, mensal, da data-base até a entrega das chaves; após, ' : ''}IPCA/IBGE, mensal</td></tr>
<tr><td>Encargos moratórios</td><td>multa de 2% e juros de mora de 1% ao mês, pro rata die</td></tr>
<tr><td>Garantia</td><td>alienação fiduciária do imóvel (Lei 9.514/1997, arts. 22 e seguintes)</td></tr>
<tr><td>Valor do imóvel para fins de leilão</td><td>${L(k.valorLeilao, 'valor de avaliação para leilão')} (Lei 9.514/1997, art. 24, VI e parágrafo único)</td></tr>
<tr><td>Desconto em folha</td><td>${pt.descontoFolha === true || pt.descontoFolha === 'true' ? 'autorizado pelo(a) comprador(a), nos termos da cláusula própria' : 'não autorizado'}</td></tr>
${temObra ? `<tr><td>Incorporação imobiliária</td><td>registro nº ${L(im.registroIncorporacao, 'registro da incorporação')}; patrimônio de afetação: ${L(im.afetacao, 'patrimônio de afetação (sim/não)')}</td></tr>` : ''}
<tr><td>Arrependimento e desfazimento</td><td>cláusulas ${temObra ? '11ª e 12ª' : '10ª e 11ª'} deste instrumento</td></tr>
</tbody></table>

<p>Pelo presente instrumento particular, de um lado, ${qualificacaoCredor(credor, L)}, doravante denominada <strong>VENDEDORA</strong> ou <strong>CREDORA FIDUCIÁRIA</strong>; e, de outro lado, ${qualificacaoParticipante(pt, L)}, doravante denominado(a) <strong>COMPRADOR(A)</strong> ou <strong>FIDUCIANTE</strong>; têm entre si justo e contratado o presente instrumento, que se regerá pelas cláusulas seguintes e pela legislação aplicável, em especial a Lei 9.514/1997${temObra ? ', a Lei 4.591/1964' : ''}, o Código Civil e o Código de Defesa do Consumidor.</p>

${cl('Do objeto')}
<p>1.1. A VENDEDORA, legítima proprietária do imóvel descrito no Quadro-resumo, consistente na ${descricaoImovel(im, L)}, vende-o ao(à) COMPRADOR(A), livre e desembaraçado de quaisquer ônus${temObra ? ', ressalvadas as obrigações próprias da incorporação' : ''}, pelo preço e nas condições aqui estabelecidos.</p>
${temObra ? `<p>1.2. O imóvel integra empreendimento submetido ao regime de incorporação imobiliária, cujo memorial foi registrado sob o nº ${L(im.registroIncorporacao, 'registro da incorporação')} da matrícula mencionada, e encontra-se em construção, abrangendo a venda a fração ideal de terreno e a respectiva unidade autônoma a ser concluída.</p>` : ''}

${cl('Do preço e da forma de pagamento')}
<p>2.1. O preço total, fixado na data-base de ${mesAno(p.dataBase, 0)}, é de ${R(+p.valor)}, a ser pago da seguinte forma: (a) ${R(+p.sinal)} a título de sinal e princípio de pagamento, nesta data, de que a VENDEDORA dá quitação condicionada à compensação${temObra ? `; (b) ${p.qtdParcelasObra} (${numeroPorExtenso(p.qtdParcelasObra)}) parcelas mensais e sucessivas de ${Rc(+p.parcelaObra)}, em valores da data-base, vencendo-se a primeira em ${mesAno(p.dataBase, 1)}, atualizadas na forma da Cláusula 3ª${balObra ? `; (c) parcelas intermediárias de ${balObra}, em valores da data-base, igualmente atualizadas` : ''}; e (${balObra ? 'd' : 'c'}) o saldo, de ${Rc(obra.saldoChavesBase)} em valores da data-base, atualizado até a entrega das chaves e amortizado na forma da Cláusula 4ª` : `; e (b) o saldo de ${R(calc.P)}, amortizado na forma da Cláusula 4ª`}.</p>
<p>2.2. As prestações vencerão no dia ${L(venc, 'dia de vencimento')} de cada mês e serão pagas por boleto bancário, transferência ou PIX em conta de titularidade da VENDEDORA${pt.descontoFolha === true || pt.descontoFolha === 'true' ? ', ou mediante desconto em folha de pagamento, conforme a Cláusula 6ª' : ''}.</p>
<p>2.3. O cronograma constante do Anexo I é estimativo quanto aos índices futuros, prevalecendo, para todos os fins, os índices efetivamente publicados.</p>

${cl('Da atualização monetária')}
${temObra ? `<p>3.1. Da data-base até o mês da efetiva entrega das chaves, o saldo do preço e cada parcela vincenda serão atualizados mensalmente pela variação do Índice Nacional de Custo da Construção — INCC-M, divulgado pela Fundação Getulio Vargas, aplicando-se a cada pagamento o fator acumulado desde a data-base até o mês do respectivo vencimento.</p>
<p>3.2. A partir do mês seguinte ao da entrega das chaves, o saldo devedor e as prestações serão atualizados mensalmente pela variação do Índice Nacional de Preços ao Consumidor Amplo — IPCA, divulgado pelo IBGE.</p>` : `<p>3.1. O saldo devedor e as prestações serão atualizados mensalmente pela variação do Índice Nacional de Preços ao Consumidor Amplo — IPCA, divulgado pelo IBGE.</p>`}
<p>3.${temObra ? 3 : 2}. A periodicidade mensal de atualização é pactuada com fundamento no art. 46 da Lei 10.931/2004, tendo o presente contrato prazo superior a 36 (trinta e seis) meses.</p>
<p>3.${temObra ? 4 : 3}. Na extinção ou suspensão de qualquer dos índices, aplicar-se-á o índice que oficialmente o substituir ou, na sua falta, o que melhor refletir a variação do custo da construção ou da inflação, conforme o caso, eleito de comum acordo.</p>

${cl('Dos juros e do sistema de amortização')}
<p>4.1. Sobre o saldo devedor${temObra ? ' apurado na entrega das chaves' : ''}, devidamente atualizado, incidirão juros remuneratórios de ${pctx(tm(p))} ao mês, equivalentes à taxa efetiva de ${n2.format(taxaAnual)}% ao ano, com capitalização mensal, nos termos do art. 5º, inciso III e § 2º, da Lei 9.514/1997.</p>
<p>4.2. O saldo será amortizado em ${p.prazo} (${numeroPorExtenso(p.prazo)}) prestações mensais e sucessivas, calculadas pelo ${price ? 'Sistema Francês de Amortização (Tabela Price)' : 'Sistema de Amortização Constante (SAC)'}, vencendo-se a primeira no mês seguinte ao da entrega das chaves${temObra ? ` (previsto para ${mesAno(p.dataBase, obra.meses)})` : ''}, estimada em ${Rc(fin.primeira)}.</p>
${temObra ? `<p>4.3. Durante a fase de obra não incidirão juros remuneratórios sobre o saldo do preço, que se sujeitará apenas à atualização monetária prevista na Cláusula 3ª.</p>` : ''}

${cl('Dos pagamentos extraordinários e da liquidação antecipada')}
<p>5.1. ${balPos ? `O(A) COMPRADOR(A) pagará, ainda, pagamentos extraordinários de ${balPos}, contados da primeira prestação da fase de amortização, os quais serão imputados ao saldo devedor após a apropriação dos juros do mês.` : 'O(A) COMPRADOR(A) poderá efetuar pagamentos extraordinários a qualquer tempo, que serão imputados ao saldo devedor após a apropriação dos juros do mês.'}</p>
<p>5.2. É assegurada ao(à) COMPRADOR(A) a liquidação antecipada do débito, total ou parcial, mediante redução proporcional dos juros e demais acréscimos (Código de Defesa do Consumidor, art. 52, § 2º), cabendo-lhe optar entre a redução do valor das prestações ou do prazo remanescente.</p>

${cl('Do desconto em folha de pagamento')}
${pt.descontoFolha === true || pt.descontoFolha === 'true'
    ? `<p>6.1. O(A) COMPRADOR(A), empregado(a) de ${L(pt.empregador, 'empregador')}, matrícula ${L(pt.matricula, 'matrícula funcional')}, autoriza expressamente, nos termos do art. 462 da Consolidação das Leis do Trabalho, o desconto mensal das prestações em sua folha de pagamento e o respectivo repasse à VENDEDORA, autorização que constará de termo próprio firmado perante o empregador.</p>
<p>6.2. Na extinção do contrato de trabalho, por qualquer causa, as condições deste instrumento permanecerão inalteradas, passando as prestações a ser pagas diretamente à VENDEDORA na forma da Cláusula 2.2, não constituindo a rescisão causa de vencimento antecipado. Eventual compensação em verbas rescisórias observará o limite do art. 477, § 5º, da Consolidação das Leis do Trabalho.</p>`
    : `<p>6.1. Não há autorização de desconto em folha de pagamento. Eventual autorização futura dependerá de termo específico firmado pelo(a) COMPRADOR(A) (Consolidação das Leis do Trabalho, art. 462), e a extinção do contrato de trabalho não constituirá causa de vencimento antecipado.</p>`}

${cl('Da alienação fiduciária em garantia')}
<p>7.1. Em garantia do pagamento da dívida decorrente deste instrumento, no valor de ${temObra ? `${Rc(obra.saldoChavesBase)} em valores da data-base, acrescido das parcelas de obra vincendas e de sua atualização` : R(calc.P)}, e do fiel cumprimento das demais obrigações, o(a) FIDUCIANTE aliena à CREDORA FIDUCIÁRIA, em caráter fiduciário, o imóvel objeto deste contrato, nos termos dos arts. 22 e seguintes da Lei 9.514/1997.</p>
<p>7.2. Com o registro deste instrumento no Registro de Imóveis competente, constitui-se a propriedade fiduciária e dá-se o desdobramento da posse, tornando-se o(a) FIDUCIANTE possuidor(a) direto(a) e a CREDORA FIDUCIÁRIA possuidora indireta do imóvel (Lei 9.514/1997, art. 23), assegurada ao(à) FIDUCIANTE, enquanto adimplente, a livre utilização do imóvel, por sua conta e risco (art. 24, V).</p>
<p>7.3. Para os fins do art. 24, inciso VI, da Lei 9.514/1997, as partes atribuem ao imóvel o valor de ${L(k.valorLeilao, 'valor de avaliação para leilão')}, atualizável pelo mesmo índice da Cláusula 3ª, observado que o valor utilizado no leilão não será inferior ao fixado pelo órgão competente como base de cálculo do imposto de transmissão (art. 24, parágrafo único).</p>
<p>7.4. Paga a totalidade da dívida e encargos, resolve-se a propriedade fiduciária, obrigando-se a CREDORA FIDUCIÁRIA a fornecer o termo de quitação no prazo de 30 (trinta) dias, sob as penas do art. 25, § 1º, da Lei 9.514/1997.</p>

${cl('Da mora, do inadimplemento e da consolidação da propriedade')}
<p>8.1. O atraso no pagamento de qualquer prestação sujeitará o(a) FIDUCIANTE à multa moratória de 2% (dois por cento) sobre o valor em atraso (Código de Defesa do Consumidor, art. 52, § 1º), a juros moratórios de 1% (um por cento) ao mês, pro rata die, não capitalizados, e à atualização monetária pelo índice contratual.</p>
<p>8.2. Vencida e não paga a dívida, no todo ou em parte, e constituído em mora o(a) FIDUCIANTE, observado o prazo de carência de ${L(k.carencia, 'prazo de carência (dias)')} dias contados do vencimento para a expedição da intimação, aplicar-se-á o procedimento de intimação, purgação da mora, consolidação da propriedade e leilão extrajudicial previsto nos arts. 26, 26-A, 27 e seguintes da Lei 9.514/1997, com a redação vigente à época.</p>
<p>8.3. As partes reconhecem que, registrado este instrumento, a resolução por inadimplemento do(a) FIDUCIANTE observará o procedimento específico da Lei 9.514/1997.</p>

${cl('Das obrigações do(a) fiduciante')}
<p>9.1. Incumbe ao(à) FIDUCIANTE, a partir ${temObra ? 'da entrega das chaves' : 'desta data'}, pagar pontualmente os tributos, as contribuições condominiais e demais encargos que recaiam sobre o imóvel, bem como manter o imóvel em bom estado de conservação, sem realizar alterações estruturais sem prévia anuência da CREDORA FIDUCIÁRIA.</p>
<p>9.2. O(A) FIDUCIANTE contratará e manterá, durante a vigência do contrato, seguros contra os riscos de morte e invalidez permanente e de danos físicos ao imóvel, tendo a CREDORA FIDUCIÁRIA como beneficiária até o limite do saldo devedor, em observância ao art. 5º, inciso IV, da Lei 9.514/1997, assegurada a livre escolha da seguradora.</p>
<p>9.3. A transmissão dos direitos de que o(a) FIDUCIANTE seja titular sobre o imóvel dependerá de anuência expressa da CREDORA FIDUCIÁRIA, com assunção das obrigações pelo adquirente (Lei 9.514/1997, art. 29).</p>

${temObra ? `${cl('Da conclusão da obra e da entrega das chaves')}
<p>10.1. A VENDEDORA obriga-se a concluir a obra e entregar o imóvel até ${mesAno(p.dataBase, obra.meses)}, admitida a prorrogação por até 180 (cento e oitenta) dias corridos, nos termos do art. 43-A da Lei 4.591/1964.</p>
<p>10.2. Ultrapassado o prazo de tolerância sem a entrega, aplicar-se-ão as consequências previstas no art. 43-A, §§ 1º e 2º, da Lei 4.591/1964, à escolha do(a) COMPRADOR(A).</p>
<p>10.3. A entrega das chaves ficará condicionada à quitação das parcelas vencidas até então e à assinatura do termo de vistoria e recebimento.</p>

` : ''}${cl('Do direito de arrependimento')}
<p>${temObra ? '11' : '10'}.1. Se este instrumento for firmado em estande de vendas ou fora da sede da VENDEDORA, o(a) COMPRADOR(A) poderá exercer o direito de arrependimento no prazo de 7 (sete) dias, com devolução integral dos valores pagos, mediante comunicação escrita (Lei 4.591/1964, art. 67-A, § 10).</p>

${cl('Do desfazimento antes do registro da garantia')}
<p>${temObra ? '12' : '11'}.1. Enquanto não registrado o pacto de alienação fiduciária, o desfazimento do contrato por distrato ou inadimplemento do(a) COMPRADOR(A) observará ${temObra ? 'o art. 67-A da Lei 4.591/1964, com restituição dos valores pagos, atualizados, deduzida a pena convencional de ' + L(k.penaDistrato, 'percentual da pena convencional (até 25% ou 50% se houver patrimônio de afetação)') + ' das quantias pagas' : 'as regras do Código Civil e do Código de Defesa do Consumidor, vedada a perda total das prestações pagas (art. 53)'}.</p>
${temObra ? `<h2>Cláusula ${++c}ª — Da incorporação imobiliária</h2><p>13.1. A VENDEDORA declara que o empreendimento ${im.afetacao ? (/^s/i.test(im.afetacao) ? 'está' : 'não está') : L('', 'patrimônio de afetação (sim/não)')} submetido ao regime do patrimônio de afetação (Lei 4.591/1964, arts. 31-A a 31-F), e que as informações do Quadro-resumo atendem ao art. 35-A da Lei 4.591/1964.</p>` : ''}

${cl('Da proteção de dados pessoais')}
<p>${temObra ? '14' : '12'}.1. Os dados pessoais do(a) COMPRADOR(A) e de seu cônjuge serão tratados pela VENDEDORA exclusivamente para a celebração e a execução deste contrato, o registro da garantia e o cumprimento de obrigações legais (Lei 13.709/2018, art. 7º, incisos II e V), com acesso restrito e pelo prazo necessário a essas finalidades, assegurados os direitos do art. 18 da mesma lei.</p>

${cl('Disposições gerais')}
<p>${temObra ? '15' : '13'}.1. Este instrumento é celebrado em caráter irrevogável e irretratável, ressalvadas as hipóteses legais, obrigando as partes e seus sucessores, e tem força de escritura pública nos termos do art. 38 da Lei 9.514/1997.</p>
<p>${temObra ? '15' : '13'}.2. Correrão por conta do(a) COMPRADOR(A) o imposto de transmissão, os emolumentos de registro e as despesas com seguros, salvo disposição em contrário.</p>
<p>${temObra ? '15' : '13'}.3. Integra este instrumento o Anexo I (cronograma estimado de pagamentos).${k.observacoes ? ` Condições especiais: ${esc(k.observacoes)}` : ''}</p>
<p>${temObra ? '15' : '13'}.4. Fica eleito o foro da comarca de ${L(credor.foro, 'foro')}, ou o do domicílio do(a) COMPRADOR(A), à escolha deste(a) (Código de Defesa do Consumidor, art. 101, I).</p>

<p>E, por estarem justas e contratadas, as partes assinam o presente instrumento em tantas vias quantas forem as partes, de igual teor, na presença das testemunhas abaixo.</p>
<p style="text-align:right">${L(k.local, 'local de assinatura')}, ${L(k.data, 'data de assinatura')}.</p>
<div class="assin">
  <div>${esc(credor.razaoSocial || 'VENDEDORA')}<br>VENDEDORA / CREDORA FIDUCIÁRIA</div>
  <div>${esc(pt.nome || 'COMPRADOR(A)')}<br>COMPRADOR(A) / FIDUCIANTE</div>
  ${/casad|união/i.test(pt.estadoCivil || '') ? `<div>${esc(pt.conjugeNome || 'CÔNJUGE')}<br>CÔNJUGE / COMPANHEIRO(A) ANUENTE</div><div></div>` : ''}
  <div>Testemunha 1<br>Nome e CPF</div>
  <div>Testemunha 2<br>Nome e CPF</div>
</div>

<h2 style="page-break-before:always">Anexo I — Cronograma estimado de pagamentos</h2>
${cronograma(p, calc)}`;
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

/** Gera o contrato da simulação. Retorna { titulo, html, pendencias }. */
export function gerarContrato({ sim, credor, teto = 1 }) {
  const { pend, L } = contexto();
  const calc = simularTudo(entradasDeParametros(sim.parametros));
  const confissao = sim.parametros.instrumento === 'confissao';
  const html = confissao ? modeloConfissao({ sim, credor, calc, L, teto }) : modeloCompraVenda({ sim, credor, calc, L });
  return {
    titulo: confissao ? 'Confissão de dívida' : 'Compra e venda com alienação fiduciária',
    html,
    pendencias: pend,
  };
}
