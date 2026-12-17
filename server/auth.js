import crypto from 'node:crypto';

const N = 16384;

/** Gera hash de senha com scrypt e sal aleatório. */
export function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(senha), sal, 64, { N });
  return `scrypt$${sal.toString('hex')}$${h.toString('hex')}`;
}

export function conferirSenha(senha, armazenado) {
  const [alg, salHex, hHex] = String(armazenado || '').split('$');
  if (alg !== 'scrypt' || !salHex || !hHex) return false;
  const h = crypto.scryptSync(String(senha), Buffer.from(salHex, 'hex'), 64, { N });
  const esperado = Buffer.from(hHex, 'hex');
  return esperado.length === h.length && crypto.timingSafeEqual(esperado, h);
}

/** Sessão sem estado: cookie assinado com HMAC-SHA256 e prazo de validade. */
export function criarToken(payload, segredo, horas = 8) {
  const corpo = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + horas * 3600e3 })).toString('base64url');
  const sig = crypto.createHmac('sha256', segredo).update(corpo).digest('base64url');
  return `${corpo}.${sig}`;
}

export function lerToken(token, segredo) {
  const [corpo, sig] = String(token || '').split('.');
  if (!corpo || !sig) return null;
  const esperado = crypto.createHmac('sha256', segredo).update(corpo).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

export function lerCookies(header) {
  const out = {};
  for (const parte of String(header || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0) out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return out;
}
