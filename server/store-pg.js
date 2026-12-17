import pg from 'pg';

const SQL_INICIAL = `
CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'operador',
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS simulacoes (
  numero SERIAL PRIMARY KEY,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  criado_por INTEGER REFERENCES usuarios(id),
  titulo TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL DEFAULT '',
  nome_busca TEXT NOT NULL DEFAULT '',
  cpf CHAR(11),
  participante JSONB NOT NULL DEFAULT '{}'::jsonb,
  imovel JSONB NOT NULL DEFAULT '{}'::jsonb,
  parametros JSONB NOT NULL DEFAULT '{}'::jsonb,
  resumo JSONB NOT NULL DEFAULT '{}'::jsonb,
  contrato JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS simulacoes_cpf_idx ON simulacoes (cpf);
CREATE INDEX IF NOT EXISTS simulacoes_nome_busca_idx ON simulacoes (nome_busca);
CREATE TABLE IF NOT EXISTS configuracoes (
  chave TEXT PRIMARY KEY,
  valor JSONB NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS auditoria (
  id BIGSERIAL PRIMARY KEY,
  em TIMESTAMPTZ NOT NULL DEFAULT now(),
  usuario_id INTEGER,
  acao TEXT NOT NULL,
  alvo TEXT,
  ip TEXT
);
`;

const sim = (r) => r && {
  numero: r.numero,
  criadoEm: r.criado_em,
  atualizadoEm: r.atualizado_em,
  criadoPor: r.criado_por,
  titulo: r.titulo,
  nome: r.nome,
  cpf: r.cpf ? r.cpf.trim() : '',
  participante: r.participante,
  imovel: r.imovel,
  parametros: r.parametros,
  resumo: r.resumo,
  contrato: r.contrato,
};
const usr = (r) => r && { id: r.id, nome: r.nome, email: r.email, senhaHash: r.senha_hash, papel: r.papel, ativo: r.ativo, criadoEm: r.criado_em };

export function criarStorePg(url) {
  const ssl = /localhost|127\.0\.0\.1/.test(url) || process.env.PGSSL === 'off' ? false : { rejectUnauthorized: false };
  const pool = new pg.Pool({ connectionString: url, ssl, max: 5 });
  const q = (text, params) => pool.query(text, params);

  return {
    tipo: 'postgres',
    async init() { await q(SQL_INICIAL); },
    async fechar() { await pool.end(); },

    async contarUsuarios() { return +(await q('SELECT count(*) FROM usuarios')).rows[0].count; },
    async criarUsuario(u) {
      const r = await q('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES ($1,$2,$3,$4) RETURNING *', [u.nome, u.email, u.senhaHash, u.papel || 'operador']);
      return usr(r.rows[0]);
    },
    async usuarioPorEmail(email) { return usr((await q('SELECT * FROM usuarios WHERE email = $1', [email])).rows[0]); },
    async usuarioPorId(id) { return usr((await q('SELECT * FROM usuarios WHERE id = $1', [id])).rows[0]); },
    async listarUsuarios() { return (await q('SELECT * FROM usuarios ORDER BY id')).rows.map(usr); },
    async atualizarUsuario(id, campos) {
      const cols = { nome: 'nome', senhaHash: 'senha_hash', papel: 'papel', ativo: 'ativo' };
      const sets = [], vals = [];
      for (const [k, c] of Object.entries(cols)) if (campos[k] !== undefined) { vals.push(campos[k]); sets.push(`${c} = $${vals.length}`); }
      if (!sets.length) return this.usuarioPorId(id);
      vals.push(id);
      return usr((await q(`UPDATE usuarios SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`, vals)).rows[0]);
    },

    async criarSimulacao(s) {
      const r = await q(`INSERT INTO simulacoes (criado_por, titulo, nome, nome_busca, cpf, participante, imovel, parametros, resumo, contrato)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [s.criadoPor, s.titulo, s.nome, s.nomeBusca, s.cpf || null, s.participante, s.imovel, s.parametros, s.resumo, s.contrato]);
      return sim(r.rows[0]);
    },
    async atualizarSimulacao(numero, s) {
      const r = await q(`UPDATE simulacoes SET atualizado_em = now(), titulo=$2, nome=$3, nome_busca=$4, cpf=$5, participante=$6, imovel=$7, parametros=$8, resumo=$9, contrato=$10
        WHERE numero = $1 RETURNING *`,
      [numero, s.titulo, s.nome, s.nomeBusca, s.cpf || null, s.participante, s.imovel, s.parametros, s.resumo, s.contrato]);
      return sim(r.rows[0]);
    },
    async obterSimulacao(numero) { return sim((await q('SELECT * FROM simulacoes WHERE numero = $1', [numero])).rows[0]); },
    async excluirSimulacao(numero) { return (await q('DELETE FROM simulacoes WHERE numero = $1', [numero])).rowCount > 0; },
    async buscarSimulacoes({ numero, cpf, nome, limite = 50 }) {
      const conds = [], vals = [];
      if (numero) { vals.push(numero); conds.push(`numero = $${vals.length}`); }
      if (cpf) { vals.push(cpf + '%'); conds.push(`cpf LIKE $${vals.length}`); }
      if (nome) { vals.push('%' + nome + '%'); conds.push(`nome_busca LIKE $${vals.length}`); }
      vals.push(limite);
      const where = conds.length ? 'WHERE ' + conds.join(' OR ') : '';
      return (await q(`SELECT * FROM simulacoes ${where} ORDER BY numero DESC LIMIT $${vals.length}`, vals)).rows.map(sim);
    },

    async lerConfig(chave) { return (await q('SELECT valor FROM configuracoes WHERE chave = $1', [chave])).rows[0]?.valor; },
    async gravarConfig(chave, valor) {
      await q('INSERT INTO configuracoes (chave, valor) VALUES ($1,$2) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()', [chave, JSON.stringify(valor)]);
    },

    async auditar(a) { await q('INSERT INTO auditoria (usuario_id, acao, alvo, ip) VALUES ($1,$2,$3,$4)', [a.usuarioId ?? null, a.acao, a.alvo ?? null, a.ip ?? null]); },
    async listarAuditoria(limite = 200) {
      return (await q('SELECT a.*, u.nome AS usuario FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id ORDER BY a.id DESC LIMIT $1', [limite])).rows
        .map((r) => ({ id: +r.id, em: r.em, usuarioId: r.usuario_id, usuario: r.usuario, acao: r.acao, alvo: r.alvo, ip: r.ip }));
    },
  };
}
