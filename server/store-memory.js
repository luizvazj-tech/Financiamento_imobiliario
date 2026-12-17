/** Armazenamento em memória, com a mesma interface do Postgres. Uso: testes e desenvolvimento local. */
export function criarStoreMemoria() {
  const usuarios = [];
  const simulacoes = new Map();
  const auditoria = [];
  const config = new Map();
  let seqSim = 0;
  const copia = (o) => (o ? structuredClone(o) : o);

  return {
    tipo: 'memoria',
    async init() {},
    async fechar() {},
    async contarUsuarios() { return usuarios.length; },
    async criarUsuario(u) {
      if (usuarios.some((x) => x.email === u.email)) throw Object.assign(new Error('duplicado'), { code: '23505' });
      const n = { id: usuarios.length + 1, ativo: true, papel: 'operador', criadoEm: new Date(), ...u };
      usuarios.push(n);
      return copia(n);
    },
    async usuarioPorEmail(email) { return copia(usuarios.find((u) => u.email === email)); },
    async usuarioPorId(id) { return copia(usuarios.find((u) => u.id === id)); },
    async listarUsuarios() { return usuarios.map(copia); },
    async atualizarUsuario(id, campos) {
      const u = usuarios.find((x) => x.id === id);
      if (!u) return undefined;
      for (const k of ['nome', 'senhaHash', 'papel', 'ativo']) if (campos[k] !== undefined) u[k] = campos[k];
      return copia(u);
    },
    async criarSimulacao(s) {
      const numero = ++seqSim;
      const agora = new Date();
      const r = { ...copia(s), numero, criadoEm: agora, atualizadoEm: agora };
      simulacoes.set(numero, r);
      return copia(r);
    },
    async atualizarSimulacao(numero, s) {
      const a = simulacoes.get(numero);
      if (!a) return undefined;
      const r = { ...a, ...copia(s), numero, criadoEm: a.criadoEm, criadoPor: a.criadoPor, atualizadoEm: new Date() };
      simulacoes.set(numero, r);
      return copia(r);
    },
    async obterSimulacao(numero) { return copia(simulacoes.get(numero)); },
    async excluirSimulacao(numero) { return simulacoes.delete(numero); },
    async buscarSimulacoes({ numero, cpf, nome, limite = 50 }) {
      const filtro = numero || cpf || nome;
      return [...simulacoes.values()]
        .filter((s) => !filtro || (numero && s.numero === numero) || (cpf && (s.cpf || '').startsWith(cpf)) || (nome && s.nomeBusca.includes(nome)))
        .sort((a, b) => b.numero - a.numero)
        .slice(0, limite)
        .map(copia);
    },
    async lerConfig(chave) { return copia(config.get(chave)); },
    async gravarConfig(chave, valor) { config.set(chave, copia(valor)); },
    async auditar(a) { auditoria.push({ id: auditoria.length + 1, em: new Date(), ...a }); },
    async listarAuditoria(limite = 200) {
      return auditoria.slice(-limite).reverse().map((a) => ({ ...a, usuario: usuarios.find((u) => u.id === a.usuarioId)?.nome }));
    },
  };
}
