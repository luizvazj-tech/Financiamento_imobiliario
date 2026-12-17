import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarApp, garantirAdmin, interpretarBusca } from '../server/app.js';
import { criarStoreMemoria } from '../server/store-memory.js';
import { criarStorePg } from '../server/store-pg.js';
import { cpfValido } from '../server/util.js';

// Com TEST_DATABASE_URL, os mesmos testes rodam contra o Postgres.
const urlPg = process.env.TEST_DATABASE_URL;
const store = urlPg ? criarStorePg(urlPg) : criarStoreMemoria();
let srv, base, cookie = '';

const PARAMS = {
  instrumento: 'compraVenda', valor: 297000, sinal: 30000, dataBase: '2026-03', mesesObra: 24, inccProjetado: 0.5471,
  inccConhecidos: '1,04; 0,77; 0,85; 0,62; 0,85; 0,25; 0,35; 0,30', parcelaObra: 1000, qtdParcelasObra: 24,
  baloesObra: [{ mes: 12, valor: 10000, rep: 12 }], taxa: 0.99, prazo: 240, sistema: 'price', correcaoPos: 0, baloes: [],
};

async function api(metodo, rota, corpo, extra = {}) {
  const r = await fetch(base + rota, {
    method: metodo,
    headers: { 'content-type': 'application/json', cookie, ...extra },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  return { status: r.status, corpo: await r.json().catch(() => null) };
}

before(async () => {
  if (urlPg) {
    const pg = (await import('pg')).default;
    const c = new pg.Client({ connectionString: urlPg });
    await c.connect();
    await c.query('DROP TABLE IF EXISTS simulacoes, auditoria, configuracoes, usuarios CASCADE');
    await c.end();
  }
  await store.init();
  await garantirAdmin(store, { email: 'admin@teste', senha: 'senha-forte-123' });
  const app = criarApp({ store, segredo: 'segredo-de-teste' });
  await new Promise((ok) => { srv = app.listen(0, ok); });
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(async () => { srv.close(); await store.fechar(); });

test('CPF: validação pelos dígitos verificadores', () => {
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
});

test('interpretarBusca distingue número, CPF e nome', () => {
  assert.deepEqual(interpretarBusca('42'), { numero: 42 });
  assert.deepEqual(interpretarBusca('529.982.247-25'), { cpf: '52998224725' });
  assert.deepEqual(interpretarBusca('529982'), { numero: 529982, cpf: '529982' });
  assert.deepEqual(interpretarBusca('  José  da Silva '), { nome: 'jose da silva' });
});

test('configuração inicial só vale com o banco sem usuários', async () => {
  cookie = '';
  assert.equal((await api('GET', '/api/me')).corpo.precisaConfigurar, false);
  assert.equal((await api('POST', '/api/configurar', { nome: 'X', email: 'x@y.com', senha: '1234567890' })).status, 403);
  const vazio = criarStoreMemoria();
  const app2 = criarApp({ store: vazio, segredo: 's' });
  const s2 = await new Promise((ok) => { const s = app2.listen(0, () => ok(s)); });
  const b2 = `http://127.0.0.1:${s2.address().port}`;
  const me = await (await fetch(b2 + '/api/me')).json();
  assert.equal(me.precisaConfigurar, true);
  const cfg = await fetch(b2 + '/api/configurar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: 'Adm', email: 'adm@x.com', senha: '1234567890' }) });
  assert.equal(cfg.status, 201);
  const de2 = await fetch(b2 + '/api/configurar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nome: 'Outro', email: 'o@x.com', senha: '1234567890' }) });
  assert.equal(de2.status, 403);
  s2.close();
});

test('rotas protegidas exigem login', async () => {
  cookie = '';
  assert.equal((await api('GET', '/api/simulacoes')).status, 401);
  assert.equal((await api('POST', '/api/login', { email: 'admin@teste', senha: 'errada' })).status, 401);
});

test('bloqueia requisição de outra origem', async () => {
  const r = await api('POST', '/api/login', { email: 'admin@teste', senha: 'senha-forte-123' }, { origin: 'https://malicioso.example' });
  assert.equal(r.status, 403);
});

test('fluxo completo: login, salvar, numerar, buscar, contrato', async () => {
  const l = await api('POST', '/api/login', { email: 'admin@teste', senha: 'senha-forte-123' });
  assert.equal(l.status, 200);
  assert.equal(l.corpo.usuario.papel, 'admin');

  const a = await api('POST', '/api/simulacoes', { titulo: 'Unidade 101', participante: { nome: 'José da Silva', cpf: '529.982.247-25' }, parametros: PARAMS });
  assert.equal(a.status, 201, JSON.stringify(a.corpo));
  assert.equal(a.corpo.cpf, '52998224725');
  assert.ok(a.corpo.resumo.saldoChaves > 255000 && a.corpo.resumo.saldoChaves < 256000);
  const b = await api('POST', '/api/simulacoes', { participante: { nome: 'Maria Conceição' }, parametros: { ...PARAMS, mesesObra: 0 } });
  assert.equal(b.corpo.numero, a.corpo.numero + 1);

  assert.equal((await api('GET', '/api/simulacoes?q=' + a.corpo.numero)).corpo.itens[0].nome, 'José da Silva');
  assert.equal((await api('GET', '/api/simulacoes?q=529.982.247-25')).corpo.itens.length, 1);
  assert.equal((await api('GET', '/api/simulacoes?q=conceicao')).corpo.itens[0].numero, b.corpo.numero);
  assert.equal((await api('GET', '/api/simulacoes')).corpo.itens.length, 2);

  const c = await api('POST', `/api/simulacoes/${a.corpo.numero}/contrato`, {});
  assert.equal(c.status, 200);
  assert.match(c.corpo.credor.razaoSocial, /GARBOSA/);
});

test('CPF inválido é recusado', async () => {
  const r = await api('POST', '/api/simulacoes', { participante: { nome: 'Teste', cpf: '123.456.789-00' }, parametros: PARAMS });
  assert.equal(r.status, 400);
});

test('confissão de dívida: força SAC e bloqueia contrato acima do teto', async () => {
  const r = await api('POST', '/api/simulacoes', { participante: { nome: 'Ana' }, parametros: { ...PARAMS, instrumento: 'confissao', sistema: 'price', taxa: 1.2 } });
  assert.equal(r.corpo.parametros.sistema, 'sac');
  assert.equal(r.corpo.resumo.bloqueios.length, 1);
  assert.equal((await api('POST', `/api/simulacoes/${r.corpo.numero}/contrato`, {})).status, 422);

  const ok = await api('PUT', `/api/simulacoes/${r.corpo.numero}`, { participante: { nome: 'Ana' }, parametros: { ...PARAMS, instrumento: 'confissao', taxa: 1 } });
  assert.equal(ok.corpo.resumo.bloqueios.length, 0);
  assert.equal((await api('POST', `/api/simulacoes/${r.corpo.numero}/contrato`, {})).status, 200);
});

test('administração: teto, credor, usuários e auditoria', async () => {
  assert.equal((await api('PUT', '/api/config/teto', { mensal: 0.8, fundamento: 'teste' })).status, 200);
  assert.equal((await api('GET', '/api/regras')).corpo.tetoConfissao, 0.8);
  const cr = await api('PUT', '/api/config/credor', { razaoSocial: 'GARBOSA EMPREENDIMENTOS LTDA', cnpj: '00.000.000/0001-00' });
  assert.equal(cr.corpo.cnpj, '00.000.000/0001-00');
  const u = await api('POST', '/api/usuarios', { nome: 'Operador', email: 'op@teste.com.br', senha: 'outra-senha-123' });
  assert.equal(u.status, 201);
  assert.ok((await api('GET', '/api/auditoria')).corpo.itens.some((i) => i.acao === 'criar'));

  await api('POST', '/api/logout', {});
  await api('POST', '/api/login', { email: 'op@teste.com.br', senha: 'outra-senha-123' });
  assert.equal((await api('GET', '/api/usuarios')).status, 403);
  assert.equal((await api('DELETE', '/api/simulacoes/1')).status, 403);
  assert.equal((await api('GET', '/api/simulacoes')).status, 200);
});

test('condições da CEF: leitura aberta; alteração só por administrador, com validação', async () => {
  const g = await api('GET', '/api/config/cef');
  assert.equal(g.status, 200);
  assert.ok(g.corpo.linhas.some((l) => l.id === 'mcmv3'));
  await api('POST', '/api/login', { email: 'admin@teste', senha: 'senha-forte-123' });
  assert.equal((await api('PUT', '/api/config/cef', { linhas: [{ id: 'x', nome: 'X', taxas: { nne: [99, 1], sul: [1, 1] } }] })).status, 400);
  const linhas = g.corpo.linhas.map((l) => (l.id === 'mcmv3' ? { ...l, taxas: { nne: [7.5, 8], sul: [7.5, 8] } } : l));
  const p = await api('PUT', '/api/config/cef', { linhas });
  assert.equal(p.status, 200);
  assert.equal((await api('GET', '/api/config/cef')).corpo.linhas.find((l) => l.id === 'mcmv3').taxas.sul[0], 7.5);
  assert.equal((await api('DELETE', '/api/config/cef')).corpo.personalizado, false);
  assert.equal((await api('GET', '/api/config/cef')).corpo.linhas.find((l) => l.id === 'mcmv3').taxas.sul[0], 7.66);
});
