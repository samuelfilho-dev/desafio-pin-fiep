# RFC 0009 — Estratégia de testes

- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)

## Contexto

O requisito 10 do case pede testes automatizados, no mínimo, **das consultas de agregação**, executados contra um banco de teste (por exemplo, um contêiner descartável) ou com a camada de dados isolada. Os testes devem exercitar a lógica que produz os agregados, com **afirmações sobre os valores calculados**. Testes com resposta simulada do banco podem verificar o contrato das rotas, **mas não substituem** essas afirmações.

Os diferenciais incluem testes de componentes ou ponta a ponta (seção 2.2). Os requisitos 2.1.2.b (carga idempotente) e 12 (coleção Postman com 400 e 404) também pedem verificação.

Pela arquitetura do RFC 0001, cada tipo de regra tem uma camada: SQL no repository, regras de negócio no service, validação e códigos HTTP na rota.

## Decisão

Usar **Vitest** com três níveis de teste, cada um mirando uma camada, e um **banco PostgreSQL real e descartável** para os testes do repository.

### Níveis

| Nível | Alvo | Banco | O que afirma |
|---|---|---|---|
| **1. Repository (obrigatório)** | `src/server/repositories/*` | PostgreSQL real (`db-test`) | Valores exatos dos agregados sobre dados conhecidos |
| **2. Service** | `src/server/services/*` | Nenhum (entradas numéricas) | Regras de variação, participação, série e montagem da cadeia |
| **3. Rotas (contrato)** | `src/app/api/*/route.ts` | Service ou repository simulado | Códigos HTTP, forma da resposta e corpo de erro |

Os testes do nível 3 verificam o contrato HTTP. Eles **complementam** o nível 1 e **não o substituem**, conforme o enunciado.

### Banco de teste

- Serviço `db-test` no `docker-compose.yml`, em porta diferente da do banco de desenvolvimento, com os dados em `tmpfs` (memória), para que seja descartável e rápido.
- Banco com nome terminado em `_test`. O `tests/setup.ts` **recusa-se a executar** se `TEST_DATABASE_URL` não apontar para um banco de teste ou for igual a `DATABASE_URL`. Isso impede que um teste de limpeza apague dados de desenvolvimento por engano.
- O esquema é criado pelas **mesmas migrations** de produção (`db/migrations/*.sql`), aplicadas uma vez no início da suíte. Assim os testes validam também as restrições (`CHECK`, FKs) e os índices.
- Antes de cada teste, as tabelas são esvaziadas (`TRUNCATE ... RESTART IDENTITY CASCADE`) e o conjunto de dados do teste é inserido. Cada teste cria só os dados de que precisa.
- Como os testes de banco compartilham o mesmo banco, eles rodam **em sequência** (`fileParallelism: false` na configuração do Vitest para esse grupo).

### Dados de teste

Em vez de usar os JSONs completos, cada teste monta **dados mínimos, calculáveis à mão**, com valores como `100`, `250` e `1000`. Assim a expectativa está escrita no próprio teste (por exemplo, "total esperado: 1.350"), e não é derivada pela mesma lógica que se está testando. Uma pequena fábrica (`tests/helpers/fixtures.ts`) cria setores, empresas e operações.

Um teste separado, mais lento, carrega os **JSONs reais** em um banco limpo e verifica as contagens do enunciado (25, 400, 34.059 e 80). Esse teste cobre a carga (RFC 0004).

### Casos obrigatórios

**Repository: Visão geral**

- Soma por fluxo: exportação e importação não se misturam.
- Filtro de UF: com e sem `state`.
- Intervalo de anos: operações fora do intervalo não entram.
- **Período anterior** de mesma duração, somado em uma consulta junto com o atual.
- **Empresas distintas:** uma empresa com várias operações conta uma vez; uma empresa com operações só no outro fluxo não conta.
- **Ranking:** com 12 setores, retorna só 10; ordenação decrescente; empate decidido por `sectorId`.
- **Total de todos os setores** é igual à soma de todos os setores, inclusive os fora do top 10.
- **Série mensal** devolve só os meses com operação; com `sectorId`, restringe só a série.
- **Filtro cruzado:** com `sectorId`, os indicadores e o ranking **não mudam**.
- **Cobertura da base** devolve o primeiro e o último mês dos dados.
- **Parâmetros vinculados:** um valor com aspas e SQL (por exemplo, `PR'; DROP TABLE foreign_trade;--`) passado ao repository é tratado como dado e não altera o esquema (a validação da API já o barraria; este teste garante a segunda barreira).

**Repository: Cadeia e empresas**

- Montante: relações em que o setor da empresa é o destino; jusante: em que é a origem.
- Setor que é fornecedor e comprador ao mesmo tempo aparece nos dois papéis.
- `companyCount` conta empresas do setor, **inclusive as sem operações** de comércio exterior.
- A listagem de empresas inclui as sem operações.
- Empresa inexistente retorna "não encontrada".

**Service**

- Variação: um teste por linha da tabela do RFC 0006 (calculável; período anterior parcialmente fora; totalmente fora; total anterior zero; atual zero com anterior positivo, que dá -100).
- Participação sobre o **total de todos os setores**, e não sobre o total dos 10 exibidos; a soma das participações exibidas é menor que 100 quando há mais de 10 setores.
- **Invariante:** a soma de todos os setores é igual a `kpis.totalValueUsd`.
- Série: todos os meses de janeiro de `startYear` a dezembro de `endYear`, com zero nos meses sem operação; tamanho igual a `12 × n`.
- Cadeia: montagem de nós com `level` -1, 0 e 1, arestas na direção correta e setor repetido nos dois papéis como dois nós.

**Rotas (contrato)**

- 200 com a forma do contrato (RFC 0005) para cada rota.
- 400 para cada regra de validação: `flow` inválido, `state` inválida, ano mal formatado (`2e3`, `2023.5`), `endYear < startYear`, parâmetro obrigatório ausente, parâmetro repetido, `sectorId` malformado e inexistente, CNPJ malformado, `levels=2`.
- 404 para CNPJ bem formado e inexistente.
- 500 não vaza detalhes internos quando o service lança uma exceção.
- O corpo de erro segue o formato padrão (`code`, `message`, `details`).

**Carga (RFC 0004)**

- Executar a carga **duas vezes** e verificar que as contagens são iguais (sem duplicados).
- Violação de integridade (por exemplo, setor inexistente em uma empresa) aborta a carga com erro claro, sem deixar dados parciais.

### Como executar

Sugestão de scripts em `package.json`, com nomes a confirmar na implementação:

```bash
npm run db:test:up   # sobe o db-test (docker compose up -d --wait db-test)
npm test             # roda todos os níveis
npm run test:unit    # só service e rotas, sem banco
npm run test:db      # só repository e carga, exigem o db-test
```

O README documenta os comandos, a versão do Node.js e as variáveis (`TEST_DATABASE_URL`).

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| **Banco em memória que emula PostgreSQL** (por exemplo, `pg-mem`) | Não é PostgreSQL real. Recursos usados aqui, como `FILTER`, `COUNT(DISTINCT)` com `FILTER`, `INCLUDE` em índices e `make_date`, podem estar ausentes ou ter comportamento diferente. Um teste que passa em um emulador e falha no banco real é pior do que nenhum. Esta afirmação sobre a cobertura de recursos do emulador deve ser verificada antes de qualquer adoção |
| **Testcontainers** | Sobe um contêiner por execução, sem Compose separado, e é uma opção legítima. Acrescenta uma dependência e exige acesso ao Docker a partir do processo de teste, e o projeto já depende do Docker Compose. O serviço `db-test` entrega o mesmo isolamento com menos peças. Pode ser trocado depois sem alterar os testes |
| **Mockar o banco** nos testes de agregação | Proibido como substituto pelo enunciado: um mock devolve o que o teste manda, e não prova que o SQL calcula certo |
| **Usar o banco de desenvolvimento** | Risco de apagar dados e testes dependentes de estado. Rejeitado, com a trava no `setup.ts` |
| **Só testes ponta a ponta** | Lentos e imprecisos para localizar erro em uma regra de cálculo |
| **Carregar os JSONs completos em todo teste** | Esconde a expectativa: o valor esperado precisaria ser calculado por outra consulta, que pode ter o mesmo erro |

## Trade-offs

- **Testes de banco dependem do Docker.** Quem executa a suíte precisa do `db-test` ativo. Os níveis 2 e 3 rodam sem banco, o que permite um ciclo rápido durante o desenvolvimento.
- **Dados mínimos escritos à mão** dão testes legíveis, mas cobrem menos variedade do que os dados reais. O teste de carga com os JSONs reais compensa parte disso.
- **Execução em sequência** dos testes de banco é mais lenta do que paralela, mas com poucos casos a diferença é de segundos.
- **Cobertura de componentes e ponta a ponta** é diferencial e fica fora do escopo mínimo. Se houver tempo, a prioridade é um teste ponta a ponta do filtro cruzado (clique no setor muda só a série) e dos estados de carregamento, vazio e erro.

## Consequências

- `tests/setup.ts` aplica as migrations, impõe a trava do banco de teste e expõe um helper para limpar e popular tabelas.
- Arquivos previstos: `tests/overview.repository.test.ts`, `tests/supply-chain.repository.test.ts`, `tests/overview.service.test.ts`, `tests/supply-chain.service.test.ts`, `tests/supply-chain-graph.test.ts` (montagem do grafo da RFC 0008, sem banco), `tests/routes.test.ts` e `tests/seed.test.ts`.
- A coleção Postman (RFC 0005) é uma verificação complementar manual dos mesmos erros 400 e 404, e não substitui os testes automatizados.
- O README declara como executar os testes e o que cada nível cobre. Se o tempo faltar, a **prioridade é o nível 1 (repository)** e a regra da variação no nível 2, que são o que o requisito 10 exige.

## RFCs relacionados

- RFC 0001 — Arquitetura em camadas
- RFC 0002 — Escolha do banco (PostgreSQL)
- RFC 0003 — Modelo de dados e índices
- RFC 0004 — Carga idempotente
- RFC 0005 — Contrato da API
- RFC 0006 — Cálculo de variação e participação