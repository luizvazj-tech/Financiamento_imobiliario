# Simulador de Financiamento Imobiliário

Sistema web para simular a aquisição de imóvel na planta ou pronto, em duas fases:

**Fase de obra (até a entrega das chaves).** O saldo do preço (preço menos sinal), expresso em valores da data-base do contrato, é corrigido mês a mês pelo INCC. Os índices já publicados podem ser informados mês a mês; os meses seguintes usam o INCC projetado. Parcelas mensais e balões de obra são informados em valores da data-base e pagos corrigidos pelo fator acumulado do mês.

**Financiamento pós-chaves.** O saldo corrigido nas chaves é financiado em Tabela Price ou SAC, com juros compostos mensais, correção monetária mensal opcional (por exemplo, IPCA) e balões que reduzem o valor da parcela ou o número de parcelas, com comparação "com e sem balões".

Recursos: memória de cálculo da obra (índice, fator acumulado, parcela e saldo corrigidos), tabela do financiamento, gráfico do saldo devedor, exportação CSV, impressão/PDF com premissas, simulações salvas no navegador, link compartilhável e tema claro/escuro.

## Estrutura

```
public/            site estático publicado
  index.html
  css/brand.css    tokens de identidade visual (cores e fontes)
  css/app.css      layout e componentes
  js/core.js       núcleo de cálculo (funções puras)
  js/app.js        interface
tests/             testes do núcleo (node:test)
render.yaml        blueprint de implantação no Render
```

## Executar localmente

```
npm test           # testes do núcleo de cálculo
npm start          # serve a pasta public em http://localhost:3000
```

Não há dependências de produção nem etapa de build.

## Implantação no Render

O arquivo `render.yaml` define um site estático que publica `public/` e executa `npm test` como build. Para criar: Render › New › Blueprint › selecionar este repositório. Cada commit na branch configurada gera nova implantação.

## Identidade visual

As cores ficam em `public/css/brand.css`. A paleta atual é provisória, inspirada na Econet Editora (azul institucional e laranja de destaque); para aplicar os códigos oficiais, basta alterar as variáveis `--brand-*` e `--accent-*`.

## Ressalvas técnicas

Simulação para estudo. Não inclui seguros (MIP e DFI), tarifas, ITBI, emolumentos, nem juros de evolução de obra cobrados pela instituição financeira. A correção é aplicada sem defasagem de índice; contratos costumam prever defasagem de um ou dois meses, termo final da correção e índice substitutivo, e o contrato assinado prevalece. Os índices publicados informados devem ser conferidos com a série oficial da FGV IBRE.
