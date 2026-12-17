# Simulador de Financiamento Imobiliário

Sistema web para simular a aquisição de imóvel na planta ou pronto, em duas fases:

**Fase de obra (até a entrega das chaves).** O saldo do preço (preço menos sinal), expresso em valores da data-base do contrato, é corrigido mês a mês pelo INCC. Os índices já publicados podem ser informados mês a mês; os meses seguintes usam o INCC projetado. Parcelas mensais e balões de obra são informados em valores da data-base e pagos corrigidos pelo fator acumulado do mês.

**Financiamento pós-chaves.** O saldo corrigido nas chaves é financiado em Tabela Price ou SAC, com juros compostos mensais, correção monetária mensal opcional (por exemplo, IPCA) e balões que reduzem o valor da parcela ou o número de parcelas, com comparação "com e sem balões".

**Instrumentos contratuais e regras.** Cada simulação indica o instrumento. Na compra e venda com pagamento parcelado e alienação fiduciária (Lei 9.514/1997, art. 5º, § 2º), admitem-se Price ou SAC e capitalização mensal. Na confissão de dívida, por se sujeitar ao Decreto 22.626/1933 (Lei 14.905/2024, art. 3º), o sistema impõe SAC (juros do mês pagos integralmente, sem capitalização) e bloqueia o contrato se a taxa exceder o teto configurado pelo administrador. Em qualquer instrumento, a correção monetária mensal exige prazo total mínimo de 36 meses (Lei 10.931/2004, art. 46).

**Cadastro e contratos.** Com login, a simulação é salva no servidor com número sequencial e dados do participante e do imóvel, e pode ser pesquisada por número, nome ou CPF. O contrato correspondente é gerado com os dados do credor pré-preenchidos, os campos faltantes destacados, cronograma anexo, impressão em PDF e exportação para Word. Há perfis de administrador e operador, troca de senha e registro de acessos (LGPD).

Recursos: memória de cálculo da obra (índice, fator acumulado, parcela e saldo corrigidos), tabela do financiamento, gráfico do saldo devedor, exportação CSV, impressão/PDF com premissas, simulações salvas no navegador, link compartilhável e tema claro/escuro.

## Estrutura

```
public/                 interface (servida pelo servidor)
  index.html            simulador
  cadastro.html         login, pesquisa e administração
  contrato.html         contrato gerado da simulação
  css/brand.css         tokens de identidade visual (cores e fontes)
  js/core.js            núcleo de cálculo (funções puras)
  js/regras.js          regras por instrumento contratual
  js/modelos.js         minutas dos contratos
server/                 API Express, autenticação e armazenamento (Postgres ou memória)
tests/                  testes (node:test)
render.yaml             blueprint do Render (web service + Postgres)
```

## Executar localmente

```
npm ci
npm test               # testes; com TEST_DATABASE_URL, a API também é testada no Postgres
npm start              # http://localhost:3000
```

Sem `DATABASE_URL`, o servidor usa armazenamento em memória e cria o usuário `admin@local.test` com a senha `admin-local-123` (somente fora de produção).

## Implantação no Render

O `render.yaml` cria o web service Node e o banco Postgres. Em produção são obrigatórias `DATABASE_URL` e `SESSION_SECRET` (geradas pelo blueprint); com o banco vazio, a página `cadastro.html` exibe a configuração inicial para criar o administrador (alternativamente, `ADMIN_EMAIL` e `ADMIN_SENHA`), e essa tela deixa de existir assim que ele é criado.

## Identidade visual

As cores ficam em `public/css/brand.css`: tonalidades de azul com dourado de destaque, em versões clara e escura, alternadas pelos botões Claro/Escuro no alto da tela. Para ajustar a paleta, basta alterar as variáveis `--brand-*` e `--accent-*`.

## Ressalvas técnicas

Simulação para estudo. Não inclui seguros (MIP e DFI), tarifas, ITBI, emolumentos, nem juros de evolução de obra cobrados pela instituição financeira. A correção é aplicada sem defasagem de índice; contratos costumam prever defasagem de um ou dois meses, termo final da correção e índice substitutivo, e o contrato assinado prevalece. Os índices publicados informados devem ser conferidos com a série oficial da FGV IBRE.
