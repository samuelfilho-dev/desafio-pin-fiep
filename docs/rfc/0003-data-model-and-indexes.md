# RFC 0003 — Modelo de dados e índices

- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)

## Contexto

O requisito 2.1.2 pede um modelo relacional com chaves primárias, chaves estrangeiras e tipos adequados (2.1.2.a), criado por migrations ou script SQL versionado, e índices coerentes com os filtros das telas (2.1.2.d). Os dados vêm de quatro arquivos JSON (seção 3):

| Arquivo | Registros | Campos |
|---|---|---|
| `setores.json` | 25 | `id`, `nome`, `grupo` |
| `empresas.json` | 400 | `cnpj`, `razaoSocial`, `uf`, `setorId`, `porte` |
| `comercio_exterior.json` | 34.059 | `ano`, `mes`, `cnpj`, `uf`, `setorId`, `paisParceiro`, `fluxo`, `valorUsdFob`, `pesoKg` |
| `cadeia.json` | 80 | `origemSetorId`, `destinoSetorId`, `intensidade` |

Os filtros e consultas das telas, que guiam os índices:

- **Visão geral:** `flow` (obrigatório), intervalo de anos (`startYear` a `endYear`), `state` (opcional) e, no filtro cruzado, `sectorId` (opcional, só na série mensal). Consultas: soma e contagem de empresas distintas no período atual e no anterior; série por ano e mês; ranking por setor.
- **Cadeia produtiva:** busca de empresa por CNPJ; relações onde o setor é origem ou destino; contagem de empresas por setor; listagem de todas as empresas, inclusive as sem operações de comércio exterior (requisito 2.1.1).

## Decisão

### Tabelas

Nomes e colunas em inglês; a tradução dos campos dos JSONs é feita no `seed.ts` (RFC 0004).

```sql
CREATE TABLE sectors (
  id          VARCHAR(8)  PRIMARY KEY,            -- 'S07'
  name        TEXT        NOT NULL,
  group_name  TEXT        NOT NULL
);

CREATE TABLE companies (
  cnpj        CHAR(14)    PRIMARY KEY,            -- somente dígitos
  legal_name  TEXT        NOT NULL,
  state       CHAR(2)     NOT NULL,               -- UF
  sector_id   VARCHAR(8)  NOT NULL REFERENCES sectors(id),
  size        TEXT        NOT NULL                -- porte
);

CREATE TABLE foreign_trade (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  year             SMALLINT      NOT NULL,
  month            SMALLINT      NOT NULL CHECK (month BETWEEN 1 AND 12),
  cnpj             CHAR(14)      NOT NULL REFERENCES companies(cnpj),
  state            CHAR(2)       NOT NULL,
  sector_id        VARCHAR(8)    NOT NULL REFERENCES sectors(id),
  partner_country  TEXT          NOT NULL,
  flow             VARCHAR(10)   NOT NULL CHECK (flow IN ('export', 'import')),
  fob_value_usd    NUMERIC(18,2) NOT NULL CHECK (fob_value_usd >= 0),
  weight_kg        NUMERIC(18,3) NOT NULL CHECK (weight_kg >= 0)
);

CREATE TABLE supply_chain (
  origin_sector_id       VARCHAR(8)   NOT NULL REFERENCES sectors(id),
  destination_sector_id  VARCHAR(8)   NOT NULL REFERENCES sectors(id),
  intensity              NUMERIC(4,3) NOT NULL CHECK (intensity BETWEEN 0 AND 1),
  PRIMARY KEY (origin_sector_id, destination_sector_id)
);
```

### Justificativa dos tipos

- **Valores monetários em `NUMERIC(18,2)`, nunca `FLOAT`.** Somas de valores em ponto flutuante acumulam erro de arredondamento, o que contamina a variação percentual e a participação. `NUMERIC` soma exatamente.
- **`SMALLINT` para ano e mês**, com `CHECK` no mês. A faixa 1 a 12 é validada no banco, não só na API.
- **CNPJ como `CHAR(14)` só com dígitos.** É a forma usada no parâmetro da API (`cnpj=99000010000195`). O formato com pontos e barra (`99.000.010/0001-95`) é aplicado na resposta pelo service. Os dígitos verificadores dos CNPJs sintéticos são inválidos de propósito (seção 3 do case), por isso **não há validação de dígito verificador** em lugar nenhum.
- **`flow` com `CHECK`** em vez de tipo `ENUM`: mesmo efeito, e alterar os valores permitidos em uma migration futura é mais simples. Os valores são os do parâmetro `flow` da API (`export`, `import`). O JSON de origem usa `exportacao` e `importacao`, e a carga os traduz (RFC 0004).
- **`state` como `CHAR(2)`** (UF). A lista de 27 UFs válidas é validada na API (RFC 0005); não é criada tabela de UFs, porque nenhum requisito pede dados adicionais por UF.
- **`intensity` como `NUMERIC(4,3)`** com `CHECK` de 0 a 1, conforme a seção 3 do case.
- **`CHECK (fob_value_usd >= 0)`:** a variação percentual (RFC 0006) assume valores não negativos. A restrição deve ser **confirmada na primeira carga**: se os dados fornecidos tiverem valores negativos, a carga falhará e a decisão precisa ser revista, registrando o motivo aqui.

### Chaves e a carga idempotente

- `sectors`, `companies` e `supply_chain` têm chave natural e usam `INSERT ... ON CONFLICT` (RFC 0004).
- `foreign_trade` não tem chave natural declarada pelo enunciado. A chave candidata é `(year, month, cnpj, partner_country, flow)`. **Antes de criar a restrição `UNIQUE`, é preciso verificar nos dados se essa combinação é única.** Se for, a restrição é criada e a carga usa `ON CONFLICT DO NOTHING`. Se houver repetições legítimas, a carga troca para "limpar e recarregar em uma única transação". Em ambos os casos, rodar duas vezes não duplica registros. A verificação e o resultado ficam registrados no RFC 0004.

### Colunas denormalizadas em `foreign_trade`

O arquivo de comércio exterior repete `uf` e `setorId` da empresa "para facilitar a agregação" (seção 3.1). A decisão é **manter `state` e `sector_id` em `foreign_trade`**, pelos motivos:

- permite filtrar e agrupar com índices cobrindo a consulta, sem `JOIN` com `companies` em cada requisição da Visão geral;
- espelha o formato do dado de origem.

O risco é inconsistência entre `foreign_trade.state` e `companies.state` (idem setor). Mitigação: o `seed.ts` compara os dois valores durante a carga e **aborta com mensagem clara** se houver divergência. Se os dados tiverem divergências intencionais, a decisão será revista: a Visão geral usa os campos de `foreign_trade` (quem opera naquele recorte), e a Cadeia produtiva usa `companies` (cadastro da empresa).

### Índices

Padrões de acesso da Visão geral: `flow = $1` (sempre), `year BETWEEN $2 AND $3` (sempre), `state = $4` (às vezes), `sector_id = $5` (às vezes, só na série mensal). Todas as colunas lidas por essas consultas (`month`, `sector_id`, `cnpj`, `fob_value_usd`) podem ser incluídas no índice para permitir leitura apenas do índice.

```sql
-- Filtro principal: fluxo + intervalo de anos (sem UF)
CREATE INDEX idx_ft_flow_year
  ON foreign_trade (flow, year)
  INCLUDE (month, state, sector_id, cnpj, fob_value_usd);

-- Com filtro de UF
CREATE INDEX idx_ft_flow_state_year
  ON foreign_trade (flow, state, year)
  INCLUDE (month, sector_id, cnpj, fob_value_usd);

-- Filtro cruzado por setor na série mensal
CREATE INDEX idx_ft_flow_sector_year
  ON foreign_trade (flow, sector_id, year)
  INCLUDE (month, state, cnpj, fob_value_usd);

-- Chaves estrangeiras usadas em joins e contagens
CREATE INDEX idx_companies_sector ON companies (sector_id);
CREATE INDEX idx_ft_cnpj          ON foreign_trade (cnpj);
CREATE INDEX idx_sc_destination   ON supply_chain (destination_sector_id);
-- supply_chain (origin_sector_id, ...) já é coberto pela chave primária.
```

Notas sobre cada grupo:

- **Igualdade antes de intervalo.** Nos índices, `flow` e `state` (igualdade) vêm antes de `year` (intervalo), que é a ordem que permite ao PostgreSQL usar a coluna de intervalo de forma eficiente.
- **`INCLUDE`** (PostgreSQL 11 ou superior) acrescenta colunas ao índice sem fazer parte da chave de ordenação, permitindo *index-only scans*.
- **`idx_companies_sector`** atende à contagem de empresas por setor (`companyCount`) e à FK.
- **`idx_ft_cnpj`** atende à FK e à contagem de empresas distintas; sem ela, uma exclusão ou atualização em `companies` varreria a tabela de comércio exterior (não ocorre neste projeto, mas é a prática correta para FKs).
- **`idx_sc_destination`** atende à busca de fornecedores (relações onde o setor da empresa é o destino). A busca de compradores (setor como origem) usa a chave primária.

### Cobertura da base

A cobertura (primeiro e último mês com dados) é calculada por consulta (`MIN`/`MAX` sobre `make_date(year, month, 1)`), não fixada em código, para que a regra da variação (RFC 0006) continue correta se os dados mudarem. Com 34 mil linhas, uma varredura para isso é desprezível; se virar custo, a alternativa é uma view materializada ou um índice em `(year, month)`.

## Limites desta decisão (honestidade sobre os índices)

Com 34 mil linhas, o planejador do PostgreSQL pode preferir varredura sequencial a usar índices em várias consultas, e isso é correto. **Os índices acima são coerentes com os filtros e escalam se o volume crescer, mas este RFC não afirma ganho de desempenho medido.** O diferencial do case (EXPLAIN ANALYZE registrado no README) serve para verificar: se algum índice não for usado em nenhum plano relevante, ele deve ser removido, e a justificativa registrada no README e aqui.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| **Normalizar por completo** (remover `state` e `sector_id` de `foreign_trade` e fazer `JOIN` com `companies`) | Modelo mais limpo, mas toda consulta da Visão geral pagaria um `JOIN`, e o enunciado já fornece os campos para evitar isso. Reavaliar se a verificação de consistência na carga falhar |
| **Tabela dimensional de datas** (`dim_period`) | Excesso para um intervalo de 60 meses; `year` e `month` em `SMALLINT` bastam |
| **Coluna `period DATE`** no lugar de `year` e `month` | Simplifica algumas comparações, mas os filtros do case são por ano, e `GROUP BY year, month` é direto. Pode ser reconsiderado |
| **Índice único amplo** em `(flow, year, month, state, sector_id)` | Atende menos padrões de acesso do que três índices com ordem diferente, e o filtro por UF opcional prejudica o uso da ordem |
| **Particionamento** | Sem sentido para 34 mil linhas |
| **`ENUM` para `flow`** | `CHECK` tem o mesmo efeito com menos atrito para migrations |

## Trade-offs

- **Três índices em `foreign_trade`** custam espaço e tempo de escrita na carga. Como a tabela é carregada uma vez e depois só lida, o custo é desprezível.
- **Denormalização** troca risco de inconsistência por consultas mais simples. A verificação na carga reduz o risco.
- **`CHECK` no banco duplica validações** da API. É intencional: o banco é a última barreira, e os testes de carga exercitam essas restrições.

## Consequências

- `db/migrations/001_schema.sql` cria as tabelas e `002_indexes.sql` cria os índices, nesta ordem. Isso permite carregar os dados antes de criar índices, se a carga ficar lenta.
- O README inclui o `EXPLAIN (ANALYZE, BUFFERS)` das consultas principais (diferencial) e a justificativa de cada índice mantido.
- Se os dados reais contrariarem as premissas (unicidade da chave candidata, valores não negativos, consistência de `state` e `sector_id`), este RFC é atualizado com a decisão tomada.

## RFCs relacionados

- RFC 0001 — Arquitetura em camadas
- RFC 0002 — Escolha do banco (PostgreSQL)
- RFC 0004 — Carga idempotente
- RFC 0006 — Cálculo de variação e participação