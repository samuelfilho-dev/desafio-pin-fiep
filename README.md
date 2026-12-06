## Banco de dados

O projeto usa PostgreSQL 17 pelo Docker Compose. Copie `.env.example` para `.env` e inicie os bancos:

```bash
docker compose up -d --wait
```

O serviço `db` fica disponível em `127.0.0.1:5432` e mantém os dados em volume. O `db-test`, em `127.0.0.1:5433`, usa armazenamento temporário em memória e é recriado ao reiniciar. As URLs de conexão estão em `DATABASE_URL` e `TEST_DATABASE_URL`.

Depois de iniciar o banco, aplique as migrations e carregue os dados com `npm run db:setup`; em seguida, inicie o Next.js com `npm run dev`.

## API

O contrato HTTP segue o [RFC 0005](docs/rfc/0005-api-contract.md). Todos os endpoints são `GET`, retornam JSON e usam parâmetros e chaves em inglês.

| Endpoint | Uso |
|---|---|
| `/api/overview?flow=export&startYear=2024&endYear=2025` | KPIs, série mensal e top 10 de setores. `flow`, `startYear` e `endYear` são obrigatórios; `state` e `sectorId` são opcionais. |
| `/api/supply-chain?cnpj=99000010000195` | Cadeia de uma empresa. `cnpj` é obrigatório; `levels` aceita apenas `1` enquanto o nível 2 não estiver implementado. |
| `/api/companies` | Lista todas as empresas, inclusive as sem operações de comércio exterior. |

Parâmetros inválidos retornam HTTP 400, empresa inexistente retorna 404 e falhas inesperadas retornam 500 sem expor detalhes internos. Os corpos de erro seguem `{ "code", "message", "details" }`; mensagens são em português.

O contrato do case foi traduzido de forma consistente: `/api/visao-geral` → `/api/overview`, `/api/cadeia` → `/api/supply-chain`; `fluxo` → `flow`, `anoInicio` → `startYear`, `anoFim` → `endYear`, `uf` → `state`, `setorId` → `sectorId` e `niveis` → `levels`. Os valores `exportacao`/`importacao` viraram `export`/`import`; as chaves de resposta também usam inglês. A estrutura e a semântica do contrato foram mantidas. Consulte o RFC 0005 para o dicionário completo e as regras de agregação.

### Testes

Pré-requisitos: Node.js 20.6+ e Docker Compose. Inicie o banco descartável e configure `TEST_DATABASE_URL` no `.env`:

```bash
npm run db:test:up
npm run test:unit
npm run test:db
npm test
```

Os testes de `repository` usam PostgreSQL real no serviço `db-test`; `setup.ts` rejeita URLs que não apontem para um banco cujo nome termina em `_test` ou que sejam iguais a `DATABASE_URL`. Os testes de service e rotas não exigem banco.

### Coleção Postman

Importe `postman/pin-fiep.postman_collection.json` e `postman/pin-fiep.postman_environment.json` no Postman. Selecione o ambiente **PIN - Local** e ajuste `baseUrl` para o servidor desejado. A coleção inclui exemplos de sucesso e erro para os endpoints.

## Visualizações

As telas Visão geral e Cadeia produtiva usam D3.js. Na cadeia, o `d3-sankey` calcula a geometria das relações e o React renderiza o SVG e controla foco, seleção e painel de detalhes; o D3 não manipula o DOM. A largura das ligações representa a intensidade da relação, não volume de comércio. Consulte os [RFCs 0007](docs/rfc/0007-overview-charting-library.md) e [0008](docs/rfc/0008-d3-with-react-supply-chain.md) para os detalhes e trade-offs.

## Documentação técnica

As decisões de arquitetura, banco, contrato HTTP e regras de cálculo estão registradas em [docs/README.md](docs/README.md) e nos RFCs listados ali.
