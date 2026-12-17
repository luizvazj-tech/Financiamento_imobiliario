import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashSenha, conferirSenha, criarToken, lerToken, lerCookies } from './auth.js';
import { digitos, cpfValido, normalizarBusca, texto } from './util.js';
import { simularTudo, entradasDeParametros } from '../public/js/core.js';
import { VERSAO } from '../public/js/versao.js';
import { aplicarRegras, TETO_CONFISSAO_PADRAO, INSTRUMENTOS } from '../public/js/regras.js';
import { CEF_PADRAO, FONTE_CEF } from '../public/js/cef.js';

const DIR_PUBLICO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const COOKIE = 'simfin_sessao';

/** Valida a tabela de condições da CEF enviada pelo administrador. */
function validarLinhasCEF(lista) {
  if (!Array.isArray(lista) || !lista.length || lista.length > 30) return null;
  const nOuNulo = (v, max) => (v === null || v === '' || v === undefined ? null : Number.isFinite(+v) && +v >= 0 && +v <= max ? +v : NaN);
  const out = [];
  for (const l of lista) {
    const id = String(l?.id || '').replace(/[^\w-]/g, '').slice(0, 40);
    const nome = texto(l?.nome, 120);
    if (!id || !nome) return null;
    const taxas = {};
    for (const r of ['nne', 'sul']) {
      const t = l?.taxas?.[r] || [];
      taxas[r] = [nOuNulo(t[0], 30), nOuNulo(t[1], 30)];
      if (taxas[r].some((x) => Number.isNaN(x))) return null;
    }
    const rendaMax = nOuNulo(l.rendaMax, 1e7), teto = nOuNulo(l.teto, 1e9);
    if (Number.isNaN(rendaMax) || Number.isNaN(teto)) return null;
    out.push({ id, nome, rendaMax, teto, taxas, confirmado: l.confirmado !== false, nota: texto(l.nota, 300) });
  }
  return out;
}

export const CREDOR_PADRAO = {
  razaoSocial: 'GARBOSA EMPREENDIMENTOS IMOBILIÁRIOS LTDA.',
  cnpj: '',
  endereco: '',
  cidadeUf: '',
  representante: '',
  representanteQualificacao: '',
  representacao: 'na forma de seu contrato social',
  foro: '',
  email: '',
};

/** Campos do participante (empregado) aceitos pela API. */
const CAMPOS_PARTICIPANTE = ['nome', 'cpf', 'rg', 'rgOrgao', 'nacionalidade', 'estadoCivil', 'regimeBens', 'profissao', 'matricula', 'empregador',
  'endereco', 'cidadeUf', 'cep', 'email', 'telefone', 'conjugeNome', 'conjugeCpf', 'conjugeRg', 'conjugeNacionalidade', 'conjugeProfissao', 'descontoFolha'];
const CAMPOS_IMOVEL = ['empreendimento', 'unidade', 'endereco', 'matricula', 'cartorio', 'areaPrivativa', 'vagas', 'descricao', 'registroIncorporacao', 'afetacao',
  'tipoUnidade', 'fracaoIdeal', 'oficioRI', 'comarcaRI', 'inscricaoImobiliaria', 'tituloAquisitivo', 'habitese', 'cndObra', 'onus'];
export const CAMPOS_CONTRATO = ['local', 'data', 'observacoes', 'vencimentoDia', 'valorLeilao', 'carencia', 'penaDistrato', 'parcelasVencimento', 'garantia',
  'entradaForma', 'primeiraParcela', 'indice', 'indiceSubstituto', 'corretagemValor', 'corretagemResponsavel', 'corretagemBeneficiario', 'posse'];

function limparObjeto(src, campos, max = 300) {
  const out = {};
  for (const k of campos) if (src && src[k] != null) out[k] = typeof src[k] === 'boolean' ? src[k] : texto(src[k], max);
  return out;
}

export const entradasCore = entradasDeParametros;

/** Recalcula no servidor o resumo da simulação, para que o registro não dependa do navegador. */
export function resumir(parametros, teto) {
  const r = aplicarRegras(parametros, teto);
  const s = simularTudo(entradasCore(r.params));
  return {
    params: r.params,
    resumo: {
      instrumento: r.instrumento.id,
      avisos: r.avisos,
      bloqueios: r.bloqueios,
      saldoChaves: s.P,
      fatorIncc: s.obra.fator,
      pagoObra: s.obra.pagoCorrigido,
      primeiraParcela: s.fin.primeira,
      parcelas: s.fin.meses,
      juros: s.fin.juros,
      custoTotal: s.custoTotal,
      naoQuita: s.fin.naoQuita,
    },
  };
}

/** Interpreta o termo de busca: número, CPF (dígitos) ou nome. */
export function interpretarBusca(qs) {
  const q = String(qs || '').trim();
  if (!q) return {};
  const d = digitos(q);
  if (/^[\d.\-\/\s]+$/.test(q) && d) {
    if (d.length === 11) return { cpf: d };
    const out = { numero: parseInt(d, 10) || undefined };
    if (d.length >= 3) out.cpf = d;
    return out;
  }
  return { nome: normalizarBusca(q) };
}

export function criarApp({ store, segredo, producao = false }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '200kb' }));

  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });

  // Proteção contra CSRF: requisições que alteram dados precisam vir da mesma origem e em JSON.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origem = req.get('origin');
    if (origem && new URL(origem).host !== req.get('host')) return res.status(403).json({ erro: 'Origem não permitida.' });
    const temCorpo = +req.get('content-length') > 0 || req.get('transfer-encoding');
    if (temCorpo && !req.is('application/json')) return res.status(415).json({ erro: 'Envie JSON.' });
    next();
  });

  // Sessão
  app.use(async (req, res, next) => {
    const t = lerToken(lerCookies(req.headers.cookie)[COOKIE], segredo);
    if (t) {
      const u = await store.usuarioPorId(t.uid);
      if (u && u.ativo) req.usuario = u;
    }
    next();
  });

  const exigeLogin = (req, res, next) => (req.usuario ? next() : res.status(401).json({ erro: 'Faça login.' }));
  const exigeAdmin = (req, res, next) => (req.usuario?.papel === 'admin' ? next() : res.status(403).json({ erro: 'Acesso restrito ao administrador.' }));
  const auditar = (req, acao, alvo) => store.auditar({ usuarioId: req.usuario?.id, acao, alvo: alvo == null ? null : String(alvo), ip: req.ip }).catch(() => {});
  const assinc = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const lerTeto = async () => {
    const v = await store.lerConfig('tetoConfissao');
    return Number.isFinite(+v?.mensal) && +v.mensal > 0 ? +v.mensal : TETO_CONFISSAO_PADRAO;
  };
  const publicoUsuario = (u) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel, ativo: u.ativo });

  /* ---------- público ---------- */
  app.get('/api/saude', (req, res) => res.json({ ok: true, armazenamento: store.tipo, versao: VERSAO, commit: process.env.RENDER_GIT_COMMIT || '' }));
  app.get('/api/regras', assinc(async (req, res) => res.json({ tetoConfissao: await lerTeto(), instrumentos: INSTRUMENTOS })));

  /* ---------- autenticação ---------- */
  const tentativas = new Map();
  app.post('/api/login', assinc(async (req, res) => {
    const chave = req.ip;
    const t = tentativas.get(chave) || { n: 0, ate: 0 };
    if (t.ate > Date.now()) return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' });
    const email = texto(req.body?.email, 200).toLowerCase();
    const u = await store.usuarioPorEmail(email);
    if (!u || !u.ativo || !conferirSenha(req.body?.senha || '', u.senhaHash)) {
      t.n += 1;
      if (t.n >= 5) { t.ate = Date.now() + 10 * 60e3; t.n = 0; }
      tentativas.set(chave, t);
      await store.auditar({ usuarioId: u?.id, acao: 'login_falhou', alvo: email, ip: req.ip });
      return res.status(401).json({ erro: 'E-mail ou senha incorretos.' });
    }
    tentativas.delete(chave);
    const token = criarToken({ uid: u.id }, segredo);
    res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: producao, maxAge: 8 * 3600e3, path: '/' });
    req.usuario = u;
    auditar(req, 'login');
    res.json({ usuario: publicoUsuario(u) });
  }));
  app.post('/api/logout', (req, res) => {
    res.clearCookie(COOKIE, { path: '/' });
    if (req.usuario) auditar(req, 'logout');
    res.json({ ok: true });
  });
  app.get('/api/me', assinc(async (req, res) => res.json({
    usuario: req.usuario ? publicoUsuario(req.usuario) : null,
    precisaConfigurar: !req.usuario && (await store.contarUsuarios()) === 0,
  })));
  // Primeiro acesso: enquanto não houver nenhum usuário, permite criar o administrador inicial.
  let configurando = false;
  app.post('/api/configurar', assinc(async (req, res) => {
    if (configurando || (await store.contarUsuarios()) > 0) return res.status(403).json({ erro: 'O sistema já foi configurado.' });
    const nome = texto(req.body?.nome, 120);
    const email = texto(req.body?.email, 200).toLowerCase();
    const senha = String(req.body?.senha || '');
    if (!nome || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ erro: 'Informe nome e e-mail válidos.' });
    if (senha.length < 10) return res.status(400).json({ erro: 'A senha deve ter ao menos 10 caracteres.' });
    configurando = true;
    try {
      if ((await store.contarUsuarios()) > 0) return res.status(403).json({ erro: 'O sistema já foi configurado.' });
      const u = await store.criarUsuario({ nome, email, senhaHash: hashSenha(senha), papel: 'admin' });
      res.cookie(COOKIE, criarToken({ uid: u.id }, segredo), { httpOnly: true, sameSite: 'lax', secure: producao, maxAge: 8 * 3600e3, path: '/' });
      await store.auditar({ usuarioId: u.id, acao: 'configuracao_inicial', alvo: email, ip: req.ip });
      res.status(201).json({ usuario: publicoUsuario(u) });
    } finally { configurando = false; }
  }));
  app.post('/api/me/senha', exigeLogin, assinc(async (req, res) => {
    const { atual, nova } = req.body || {};
    if (!conferirSenha(atual || '', req.usuario.senhaHash)) return res.status(400).json({ erro: 'Senha atual incorreta.' });
    if (String(nova || '').length < 10) return res.status(400).json({ erro: 'A nova senha deve ter ao menos 10 caracteres.' });
    await store.atualizarUsuario(req.usuario.id, { senhaHash: hashSenha(nova) });
    auditar(req, 'senha_alterada');
    res.json({ ok: true });
  }));

  /* ---------- simulações ---------- */
  async function montarRegistro(req, existente) {
    const b = req.body || {};
    const participante = limparObjeto(b.participante, CAMPOS_PARTICIPANTE);
    participante.cpf = digitos(participante.cpf);
    participante.conjugeCpf = digitos(participante.conjugeCpf);
    if (!participante.nome) throw Object.assign(new Error('Informe o nome do participante.'), { status: 400 });
    if (participante.cpf && !cpfValido(participante.cpf)) throw Object.assign(new Error('CPF do participante inválido.'), { status: 400 });
    if (participante.conjugeCpf && !cpfValido(participante.conjugeCpf)) throw Object.assign(new Error('CPF do cônjuge inválido.'), { status: 400 });
    const parametros = b.parametros && typeof b.parametros === 'object' ? b.parametros : existente?.parametros;
    if (!parametros) throw Object.assign(new Error('Parâmetros da simulação ausentes.'), { status: 400 });
    const { params, resumo } = resumir(parametros, await lerTeto());
    return {
      criadoPor: existente?.criadoPor ?? req.usuario.id,
      titulo: texto(b.titulo, 160),
      nome: participante.nome,
      nomeBusca: normalizarBusca(participante.nome),
      cpf: participante.cpf || null,
      participante,
      imovel: limparObjeto(b.imovel, CAMPOS_IMOVEL, 1000),
      parametros: params,
      resumo,
      contrato: limparObjeto(b.contrato, CAMPOS_CONTRATO, 2000),
    };
  }

  app.get('/api/simulacoes', exigeLogin, assinc(async (req, res) => {
    const filtro = interpretarBusca(req.query.q);
    const lista = await store.buscarSimulacoes({ ...filtro, limite: 100 });
    auditar(req, 'busca', req.query.q ? 'termo informado' : 'listagem');
    res.json({ itens: lista.map((s) => ({ numero: s.numero, criadoEm: s.criadoEm, atualizadoEm: s.atualizadoEm, titulo: s.titulo, nome: s.nome, cpf: s.cpf, resumo: s.resumo, instrumento: s.parametros?.instrumento })) });
  }));
  app.post('/api/simulacoes', exigeLogin, assinc(async (req, res) => {
    const reg = await montarRegistro(req);
    const s = await store.criarSimulacao(reg);
    auditar(req, 'criar', s.numero);
    res.status(201).json(s);
  }));
  app.get('/api/simulacoes/:n', exigeLogin, assinc(async (req, res) => {
    const s = await store.obterSimulacao(parseInt(req.params.n, 10));
    if (!s) return res.status(404).json({ erro: 'Simulação não encontrada.' });
    auditar(req, 'visualizar', s.numero);
    res.json(s);
  }));
  app.put('/api/simulacoes/:n', exigeLogin, assinc(async (req, res) => {
    const n = parseInt(req.params.n, 10);
    const atual = await store.obterSimulacao(n);
    if (!atual) return res.status(404).json({ erro: 'Simulação não encontrada.' });
    const s = await store.atualizarSimulacao(n, await montarRegistro(req, atual));
    auditar(req, 'atualizar', n);
    res.json(s);
  }));
  app.delete('/api/simulacoes/:n', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const n = parseInt(req.params.n, 10);
    const ok = await store.excluirSimulacao(n);
    if (!ok) return res.status(404).json({ erro: 'Simulação não encontrada.' });
    auditar(req, 'excluir', n);
    res.json({ ok: true });
  }));
  app.post('/api/simulacoes/:n/contrato', exigeLogin, assinc(async (req, res) => {
    const s = await store.obterSimulacao(parseInt(req.params.n, 10));
    if (!s) return res.status(404).json({ erro: 'Simulação não encontrada.' });
    if (s.resumo?.bloqueios?.length) return res.status(422).json({ erro: s.resumo.bloqueios.join(' ') });
    auditar(req, 'gerar_contrato', s.numero);
    res.json({ simulacao: s, credor: { ...CREDOR_PADRAO, ...(await store.lerConfig('credor')) } });
  }));

  /* ---------- administração ---------- */
  app.get('/api/config/credor', exigeLogin, assinc(async (req, res) => res.json({ ...CREDOR_PADRAO, ...(await store.lerConfig('credor')) })));
  app.put('/api/config/credor', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const v = limparObjeto(req.body, Object.keys(CREDOR_PADRAO), 500);
    await store.gravarConfig('credor', v);
    auditar(req, 'config_credor');
    res.json({ ...CREDOR_PADRAO, ...v });
  }));
  /* Condições de referência da Caixa (somente comparação). Leitura aberta; alteração pelo administrador. */
  app.get('/api/config/cef', assinc(async (req, res) => {
    const c = await store.lerConfig('condicoesCEF');
    res.json({ linhas: c?.linhas?.length ? c.linhas : CEF_PADRAO, fonte: c?.fonte || FONTE_CEF, personalizado: !!c?.linhas?.length });
  }));
  app.put('/api/config/cef', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const linhas = validarLinhasCEF(req.body?.linhas);
    if (!linhas) return res.status(400).json({ erro: 'Dados das condições da Caixa inválidos: confira taxas (0 a 30% a.a.), renda e teto.' });
    const fonte = texto(req.body?.fonte, 300) || FONTE_CEF;
    await store.gravarConfig('condicoesCEF', { linhas, fonte });
    auditar(req, 'config_cef');
    res.json({ linhas, fonte, personalizado: true });
  }));
  app.delete('/api/config/cef', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    await store.gravarConfig('condicoesCEF', {});
    auditar(req, 'config_cef_padrao');
    res.json({ linhas: CEF_PADRAO, fonte: FONTE_CEF, personalizado: false });
  }));
  app.put('/api/config/teto', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const mensal = +req.body?.mensal;
    if (!(mensal > 0 && mensal < 10)) return res.status(400).json({ erro: 'Informe o teto mensal em % (entre 0 e 10).' });
    await store.gravarConfig('tetoConfissao', { mensal, fundamento: texto(req.body?.fundamento, 500) });
    auditar(req, 'config_teto', mensal);
    res.json({ mensal });
  }));
  app.get('/api/usuarios', exigeLogin, exigeAdmin, assinc(async (req, res) => res.json({ itens: (await store.listarUsuarios()).map(publicoUsuario) })));
  app.post('/api/usuarios', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const nome = texto(req.body?.nome, 120);
    const email = texto(req.body?.email, 200).toLowerCase();
    const senha = String(req.body?.senha || '');
    const papel = req.body?.papel === 'admin' ? 'admin' : 'operador';
    if (!nome || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ erro: 'Informe nome e e-mail válidos.' });
    if (senha.length < 10) return res.status(400).json({ erro: 'A senha deve ter ao menos 10 caracteres.' });
    try {
      const u = await store.criarUsuario({ nome, email, senhaHash: hashSenha(senha), papel });
      auditar(req, 'criar_usuario', email);
      res.status(201).json(publicoUsuario(u));
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ erro: 'E-mail já cadastrado.' });
      throw e;
    }
  }));
  app.put('/api/usuarios/:id', exigeLogin, exigeAdmin, assinc(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    const campos = {};
    if (typeof req.body?.ativo === 'boolean') campos.ativo = req.body.ativo;
    if (['admin', 'operador'].includes(req.body?.papel)) campos.papel = req.body.papel;
    if (req.body?.senha) {
      if (String(req.body.senha).length < 10) return res.status(400).json({ erro: 'A senha deve ter ao menos 10 caracteres.' });
      campos.senhaHash = hashSenha(req.body.senha);
    }
    if (id === req.usuario.id && (campos.ativo === false || campos.papel === 'operador')) return res.status(400).json({ erro: 'Não é possível rebaixar ou desativar o próprio usuário.' });
    const u = await store.atualizarUsuario(id, campos);
    if (!u) return res.status(404).json({ erro: 'Usuário não encontrado.' });
    auditar(req, 'atualizar_usuario', id);
    res.json(publicoUsuario(u));
  }));
  app.get('/api/auditoria', exigeLogin, exigeAdmin, assinc(async (req, res) => res.json({ itens: await store.listarAuditoria(300) })));

  app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

  /* ---------- arquivos estáticos ---------- */
  // Sem cache de longa duração: o navegador revalida (ETag) a cada acesso, para que cada nova
  // versão publicada apareça de imediato, sem precisar limpar o cache.
  app.use(express.static(DIR_PUBLICO, { extensions: ['html'], etag: true, lastModified: true, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ erro: status >= 500 ? 'Erro interno.' : err.message });
  });

  return app;
}

/** Cria o primeiro administrador a partir das variáveis de ambiente, se ainda não houver usuários. */
export async function garantirAdmin(store, { email, senha, nome = 'Administrador' }) {
  if ((await store.contarUsuarios()) > 0 || !email || !senha) return null;
  return store.criarUsuario({ nome, email: email.toLowerCase(), senhaHash: hashSenha(senha), papel: 'admin' });
}
