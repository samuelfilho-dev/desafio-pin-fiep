# PIN — Plataforma de Inteligência em Negócios

Aplicação desenvolvida para o case de Bolsista Fullstack do Sistema Fiep. A PIN explora dados sintéticos de comércio exterior e as relações entre os setores da cadeia produtiva.

| Tela | O que você pode fazer |
|---|---|
| Visão geral (`/overview`) | Filtrar exportações e importações por período e UF. Acompanhar o valor total em dólares FOB, a variação em relação ao período anterior, a quantidade de empresas, a série mensal e o ranking dos dez setores com maior valor. Selecionar um setor no filtro ou no ranking restringe apenas a série mensal. |
| Cadeia produtiva (`/supply-chain`) | Buscar uma empresa por razão social, CNPJ, UF ou setor. Explorar o setor da empresa, seus fornecedores diretos à esquerda e seus compradores diretos à direita. Selecionar um nó abre o painel com o papel do setor, a intensidade da relação e a quantidade de empresas cadastradas. |

A rota inicial (`/`) redireciona para a Visão geral. Os gráficos trazem uma tabela de dados e exportação em CSV.

## Como executar localmente

Use **Node.js 22.13 ou superior na linha 22**, npm e Docker com o plugin Compose. A versão indicada atende aos requisitos das dependências do projeto, incluindo o ESLint.

1. Instale as dependências com `npm ci`.
2. Copie [`.env.example`](.env.example) para `.env` (`cp .env.example .env` no Bash ou `Copy-Item .env.example .env` no PowerShell). Preencha as URLs abaixo para usar as credenciais locais padrão do Compose.

   ```dotenv
   DATABASE_URL=postgresql://pin:pin_dev_only@127.0.0.1:5432/pin_fiep
   TEST_DATABASE_URL=postgresql://pin:pin_test_only@127.0.0.1:5433/pin_fiep_test
   ```

3. Suba o banco, aplique as migrations, carregue os dados e inicie a aplicação.

   ```bash
   docker compose up -d --wait db
   npm run db:setup
   npm run dev
   ```

4. Abra [http://localhost:3000](http://localhost:3000).

O serviço `db` guarda os dados em um volume persistente. O serviço `db-test` usa a porta 5433 e armazenamento em memória, descartado ao parar o contêiner. As credenciais acima são para uso local. Para usar uma instalação existente do PostgreSQL 15 ou superior, aponte `DATABASE_URL` para um banco já criado e siga a partir de `npm run db:setup`. [RFC 0002](docs/rfc/0002-database-choice.md)

### Atualizar ou recriar a base local

- `npm run db:migrate` aplica as migrations pendentes. Cada arquivo roda em uma transação e tem o checksum SHA-256 registrado em `schema_migrations`. Alterações no esquema devem entrar em um novo arquivo SQL.
- `npm run db:seed` recarrega os JSONs de `data/`. Use `DATA_DIR` no `.env` para apontar a carga para outro diretório. O script valida o formato, as referências entre os arquivos e a consistência de UF e setor entre operações e empresas.
- `npm run db:setup` executa as duas etapas. A carga atualiza setores, empresas e relações pelas chaves primárias, remove os registros ausentes nos arquivos e substitui as operações em lotes de 5.000 linhas. Toda a escrita ocorre em uma transação. Repetir o comando com os mesmos arquivos mantém as contagens. [RFC 0004](docs/rfc/0004-idempotent-seed.md)

Para recriar o ambiente do zero, `docker compose down -v` apaga o volume com os dados locais de desenvolvimento. Em seguida, rode `docker compose up -d --wait db` e `npm run db:setup`.

## Arquitetura e dados

A aplicação usa Next.js com App Router, TypeScript e React. Os hooks usam TanStack Query para consumir a API e gerenciar o estado das requisições. Na Visão geral, o seletor de setor usa o catálogo estático distribuído com o projeto.

```text
Telas → hooks e cliente HTTP → rotas da API → services → repositories → PostgreSQL
```

As rotas em `src/app/api/` validam os parâmetros com Zod e traduzem o resultado em respostas HTTP. Os services em `src/server/services/` aplicam as regras de cálculo e montam a resposta. Os repositories em `src/server/repositories/` usam o driver `pg` e executam as somas, contagens e agrupamentos em SQL parametrizado. O contrato compartilhado fica em [`src/types/api.ts`](src/types/api.ts). [RFC 0001](docs/rfc/0001-layered-architecture.md)

### Por que PostgreSQL 17

A imagem oficial simplifica a execução local pelo Compose e permite usar a mesma versão principal nos bancos de desenvolvimento e teste. Recursos do PostgreSQL como `FILTER` e `ON CONFLICT` deixam explícitas as agregações e a carga idempotente. A adoção de SQL específico do PostgreSQL concentra o custo de uma eventual migração de banco nos repositories, nas migrations e no script de carga. [RFC 0002](docs/rfc/0002-database-choice.md)

### Modelo e base fornecida

| Arquivo | Tabela | Registros |
|---|---|---:|
| `setores.json` | `sectors` | 25 |
| `empresas.json` | `companies` | 400 |
| `comercio_exterior.json` | `foreign_trade` | 34.059 |
| `cadeia.json` | `supply_chain` | 80 |

A base fornecida cobre janeiro de 2021 a dezembro de 2025. O esquema usa chaves estrangeiras para relacionar empresas, operações e setores, `NUMERIC(18,2)` para valores em dólares FOB e uma chave composta pelo par origem–destino para as relações da cadeia. UF e setor também ficam em `foreign_trade` para permitir os filtros de comércio exterior sem consultar o cadastro de empresas a cada agregação. [RFC 0003](docs/rfc/0003-data-model-and-indexes.md) · [Migration do esquema](db/migrations/001_schema.sql)

### Índices e planos de execução

Os índices `idx_ft_flow_year`, `idx_ft_flow_state_year` e `idx_ft_flow_sector_year` cobrem os recortes por fluxo e ano, com variantes para UF e setor. As colunas em `INCLUDE` permitem que o PostgreSQL responda a algumas agregações apenas pelo índice. `idx_companies_sector` atende a buscas e contagens por setor, `idx_ft_cnpj` indexa a referência à empresa e `idx_sc_destination` atende a buscas por setor de destino. A chave primária da cadeia cobre a busca pelo setor de origem. [Migration dos índices](db/migrations/002_indexes.sql)

Resumo de uma execução de `EXPLAIN (ANALYZE, BUFFERS)` no PostgreSQL 17.12 com os dados fornecidos. As consultas da Visão geral usam exportações de 2024 a 2025, e os totais também leem 2022 a 2023 para a comparação. Os tempos são do SQL, em uma execução local com os blocos já em cache.

| Consulta | Acesso observado | Blocos em cache | Tempo |
|---|---|---:|---:|
| Totais e empresas, todas as UFs | `Index Only Scan` em `idx_ft_flow_year` | 136 | 25,997 ms |
| Totais e empresas, PR | `Index Only Scan` em `idx_ft_flow_year`, com filtro de UF | 133 | 9,419 ms |
| Cobertura da base | `Seq Scan` em `foreign_trade` | 402 | 6,592 ms |
| Série mensal, PR e setor S07 | `Index Only Scan` em `idx_ft_flow_sector_year`, com filtro de UF | 10 | 0,953 ms |
| Ranking, PR | `Index Only Scan` em `idx_ft_flow_year` e `Index Scan` em `sectors_pkey` | 122 | 5,463 ms |
| Fornecedores e compradores do setor S07 | `Seq Scan` nas tabelas de relações, empresas e setores, em ambas as consultas | 10 / 7 | 0,566 / 0,302 ms |

Nesses recortes, o planejador aplicou a UF como filtro após ler o índice de fluxo e ano ou de fluxo, setor e ano. Nas consultas de cadeia, a varredura sequencial percorreu apenas 80 relações. Os planos e tempos variam conforme os dados, as estatísticas e o cache. O SQL observado está nos repositories da [Visão geral](src/server/repositories/overview.repository.ts) e da [Cadeia produtiva](src/server/repositories/supply-chain.repository.ts).

## Regras dos indicadores e gráficos

- **Valor e empresas.** O total é a soma dos valores em dólares FOB para o fluxo, a UF e os anos selecionados. A quantidade de empresas conta CNPJs distintos com pelo menos uma operação no recorte, mesmo se a operação tiver valor zero.
- **Variação percentual.** O período anterior tem a mesma duração e termina no ano imediatamente anterior ao início do período selecionado. A fórmula é `(total atual − total anterior) ÷ total anterior × 100`. Se algum mês do período anterior estiver fora da cobertura da base, ou se o total anterior for zero, a API retorna `null` e a tela exibe “Indisponível”. Com total atual zero e total anterior positivo dentro da cobertura, a variação é −100%.
- **Participação por setor.** A fórmula é `valor do setor ÷ total de todos os setores no recorte × 100`. O ranking apresenta até dez setores, em ordem decrescente de valor, com desempate pelo identificador do setor em ordem crescente.
- **Série mensal.** Vai de janeiro do ano inicial a dezembro do ano final, com zero nos meses sem operação. O filtro cruzado por setor altera apenas a série mensal. [RFC 0006](docs/rfc/0006-change-and-share-calculation.md)

### Por que D3.js nas duas telas

O projeto usa D3.js nas duas telas para compartilhar o padrão de renderização e acessibilidade. Na Visão geral, D3 calcula escalas e o traçado da linha, e o React renderiza o SVG de linha e as barras do ranking. A integração deixa os eixos e as interações sob controle da aplicação, com o custo de implementar esses elementos no código do projeto. A seleção de setores pelo ranking funciona com clique, Enter ou Espaço. [RFC 0007](docs/rfc/0007-overview-charting-library.md)

Na Cadeia produtiva, `d3-sankey` calcula a geometria e o React renderiza o SVG, controla foco e seleção e abre o painel de detalhes. Um setor que é fornecedor e comprador ganha um nó para cada papel. A largura das ligações codifica a intensidade da relação, de 0 a 1, em uma escala independente do volume comercial. [RFC 0008](docs/rfc/0008-d3-with-react-supply-chain.md)

## API HTTP

| Exemplo de requisição | Uso |
|---|---|
| `GET /api/overview?flow=export&startYear=2024&endYear=2025&state=PR` | Retorna `kpis`, `monthlySeries` e `topSectors`. Exige `flow` (`export` ou `import`) e dois anos de quatro dígitos, em ordem. Aceita UF em `state` e um setor cadastrado em `sectorId`, como `S07`. |
| `GET /api/supply-chain?cnpj=99000010000195` | Retorna `company`, `nodes` e `edges`. Aceita CNPJ de 14 dígitos com ou sem pontuação. Os CNPJs são sintéticos e a validação verifica apenas o formato. `levels` tem padrão `1`, com fornecedores diretos (`-1`), setor central (`0`) e compradores diretos (`1`). |
| `GET /api/companies` | Lista todas as empresas por razão social, inclusive as sem operações de comércio exterior. Cada item inclui `cnpj` formatado, `legalName`, `state` e `sectorId`. A busca do seletor é feita no cliente sobre essa lista. |

As rotas acima retornam JSON. Os erros têm o formato `{ "code", "message", "details" }`, com mensagens em português.

| HTTP | Código | Quando ocorre |
|---|---|---|
| 400 | `INVALID_PARAMETER` | Parâmetro obrigatório ausente, malformado ou repetido, período invertido, setor inexistente ou `levels` diferente de `1`, por exemplo. |
| 404 | `COMPANY_NOT_FOUND` | CNPJ bem formado de uma empresa ausente no cadastro. |
| 500 | `INTERNAL_ERROR` | Falha inesperada. Os detalhes técnicos ficam no log do servidor. |

### Tradução do contrato do case

A API usa nomes em inglês para acompanhar o código, os tipos e o banco, preservando a estrutura e a semântica das duas rotas sugeridas. A interface, a formatação dos valores e as mensagens de erro seguem o padrão pt-BR.

| Parte | Tradução |
|---|---|
| Rotas | `/api/visao-geral` → `/api/overview`, `/api/cadeia` → `/api/supply-chain` |
| Parâmetros | `fluxo` → `flow`, `anoInicio` → `startYear`, `anoFim` → `endYear`, `uf` → `state`, `setorId` → `sectorId`, `niveis` → `levels` |
| Valores de fluxo | `exportacao` → `export`, `importacao` → `import` |
| Indicadores | `valorTotalUsd` → `totalValueUsd`, `variacaoPeriodoAnteriorPct` → `previousPeriodChangePct`, `quantidadeEmpresas` → `companyCount` |
| Série e ranking | `serieMensal` → `monthlySeries`, `periodo` → `period`, `valorUsd` → `valueUsd`, `topSetores` → `topSectors`, `setorId` → `sectorId`, `nome` → `name`, `participacaoPct` → `sharePct` |
| Cadeia | `empresa` → `company`, `razaoSocial` → `legalName`, `nos` → `nodes`, `nivel` → `level`, `arestas` → `edges`, `origem` → `source`, `destino` → `target`, `intensidade` → `intensity` |
| Erros | `codigo` → `code`, `mensagem` → `message`, `detalhes` → `details`, `parametro` → `parameter`. Os códigos em inglês estão na tabela acima. |

O contrato define também que anos válidos fora da cobertura retornam HTTP 200, com zero nos meses sem operações. O seletor de empresas usa a rota auxiliar `/api/companies`. Consulte os exemplos completos de resposta e os detalhes de validação no [RFC 0005](docs/rfc/0005-api-contract.md).

### Coleção Postman

Com a aplicação em execução, importe a [coleção PIN Fiep](postman/pin-fiep.postman_collection.json) e selecione o ambiente [PIN - Local](postman/pin-fiep.postman_environment.json). A variável `baseUrl` aponta por padrão para `http://localhost:3000`. A coleção inclui requisições de sucesso e de erro para as três rotas da aplicação.

## Testes

A suíte usa Vitest. Os testes de service e rotas cobrem regras de cálculo, validação e respostas HTTP sem depender do PostgreSQL.

```bash
npm run test:unit
```

Para verificar os valores agregados com PostgreSQL real e a carga repetida dos JSONs, configure `TEST_DATABASE_URL` conforme a seção de instalação e execute:

```bash
npm run db:test:up
npm run test:db
```

Com o banco de teste ativo, `npm test` executa a suíte completa. Os testes de integração aplicam as mesmas migrations e reinicializam as tabelas do banco de teste entre cenários. O setup exige um nome de banco terminado em `_test` e uma URL diferente de `DATABASE_URL`. [RFC 0009](docs/rfc/0009-testing-strategy.md)

## Documentação técnica

O [índice dos RFCs](docs/README.md) reúne as decisões, suas alternativas e os trade-offs.
