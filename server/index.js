import crypto from 'node:crypto';
import { criarApp, garantirAdmin } from './app.js';
import { criarStorePg } from './store-pg.js';
import { criarStoreMemoria } from './store-memory.js';

const producao = process.env.NODE_ENV === 'production';
const url = process.env.DATABASE_URL;

if (producao && !url) {
  console.error('DATABASE_URL é obrigatória em produção.');
  process.exit(1);
}
if (producao && !process.env.SESSION_SECRET) {
  console.error('SESSION_SECRET é obrigatória em produção.');
  process.exit(1);
}

const store = url ? criarStorePg(url) : criarStoreMemoria();
await store.init();

const admin = await garantirAdmin(store, {
  email: process.env.ADMIN_EMAIL || (producao ? '' : 'admin@local.test'),
  senha: process.env.ADMIN_SENHA || (producao ? '' : 'admin-local-123'),
  nome: process.env.ADMIN_NOME || 'Administrador',
});
if (admin) console.log(`Administrador inicial criado: ${admin.email}`);

const segredo = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const app = criarApp({ store, segredo, producao });
const porta = +process.env.PORT || 3000;
app.listen(porta, () => console.log(`Simulador em http://localhost:${porta} (armazenamento: ${store.tipo})`));
