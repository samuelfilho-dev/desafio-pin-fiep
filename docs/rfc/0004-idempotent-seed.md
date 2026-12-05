# RFC 0004 — Carga idempotente
 
- **Status:** Rascunho
- **Data:** 03/12/2026
- **Verificação dos dados:** 05/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
O requisito 2.1.2 do case define três exigências sobre o banco e sua carga:
 
- **2.1.2.a:** o modelo relacional é criado por migrations ou por script SQL versionado no repositório.
- **2.1.2.b:** a carga a partir dos JSONs é **reproduzível**, executada por **um único comando** documentado no README, e **executá-la duas vezes não deve duplicar registros**.
- **2.1.2.e:** o banco roda localmente por Docker Compose.
 
Os dados (seção 3) são quatro arquivos: `setores.json` (25), `empresas.json` (400), `comercio_exterior.json` (34.059) e `cadeia.json` (80). Os campos têm nomes em português e o banco usa nomes em inglês (RFC 0003), então a carga também faz o mapeamento (`razaoSocial` → `legal_name`, `setorId` → `sector_id`, `valorUsdFob` → `fob_value_usd`, `paisParceiro` → `partner_country`, `pesoKg` → `weight_kg`).
 
Três questões de projeto:
 
1. Como aplicar as migrations de forma repetível e detectar alterações indevidas.
2. Como tornar a carga idempotente quando `comercio_exterior.json` **não declara chave natural** (RFC 0003).
3. Como carregar 34 mil linhas de forma correta e rápida, sem esbarrar nos limites do driver.
 
## Decisão
 
### Comando único
 
```bash
docker compose up -d --wait
npm run db:setup
```
 
`db:setup` executa `db:migrate` e depois `db:seed`, em sequência. Cada um pode ser chamado separadamente. Os scripts em `package.json` (nomes a confirmar na implementação):
 
```json
{
  "db:migrate": "tsx --env-file=.env scripts/migrate.ts",
  "db:seed":    "tsx --env-file=.env scripts/seed.ts",
  "db:setup":   "npm run db:migrate && npm run db:seed"
}
```
 
O carregamento do `.env` com `--env-file` depende da versão do Node.js (20.6 ou superior). Isso deve ser confirmado e registrado no README junto com a versão exigida. Se não funcionar com o `tsx` escolhido, a alternativa é a dependência `dotenv`.
 
### Migrations (`scripts/migrate.ts`)
 
- Aplica, em ordem alfabética, os arquivos de `db/migrations/*.sql` (RFC 0003: `001_schema.sql`, `002_indexes.sql`).
- Registra cada arquivo aplicado na tabela `schema_migrations (filename TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`.
- Cada migration roda em **uma transação**: ou aplica por completo, ou não aplica.
- Arquivos já registrados são **ignorados**. Isso torna `db:migrate` idempotente.
- Se um arquivo já aplicado tiver o **checksum (SHA-256) alterado**, o script **falha** com mensagem clara, em vez de ignorar a mudança em silêncio. Para mudar o esquema, cria-se uma nova migration (`003_...sql`).
- Um `pg_advisory_lock` impede duas execuções simultâneas.
 
### Carga (`scripts/seed.ts`)
 
Etapas, nesta ordem:
 
1. **Leitura e validação de formato (zod).** Cada arquivo é lido de `DATA_DIR` (padrão `./data`) e validado registro a registro: tipos, `mes` entre 1 e 12, `fluxo` em `exportacao` ou `importacao`, `uf` com duas letras, `intensidade` entre 0 e 1. CNPJ é normalizado para 14 dígitos, sem pontuação. **O dígito verificador não é validado**, porque os CNPJs sintéticos são inválidos de propósito (seção 3 do case).
2. **Validação de integridade em memória, antes de tocar no banco.** Todo `setorId` de empresas, comércio exterior e cadeia existe em `setores.json`. Todo CNPJ de comércio exterior existe em `empresas.json`. As colunas repetidas `uf` e `setorId` de cada operação **coincidem** com as da empresa (RFC 0003). Valores `valorUsdFob` não são negativos. Qualquer violação **aborta a carga antes de qualquer escrita**, com mensagem que cita o arquivo, o registro e a regra.
3. **Escrita em uma única transação**, protegida por `pg_advisory_xact_lock`:
   1. `sectors`, `companies` e `supply_chain`: **upsert** pela chave primária.
   2. Remoção das linhas dessas três tabelas que **não estão mais nos arquivos**, para que o banco reflita exatamente os JSONs.
   3. `foreign_trade`: **substituição completa** (`TRUNCATE` seguido de inserção), na mesma transação.
4. **Resumo.** O script imprime a contagem final por tabela e a compara com as contagens do enunciado (25, 400, 34.059 e 80). Divergência gera um **aviso**, não erro, porque os arquivos podem ser trocados por outros.
 
Se qualquer etapa falhar, a transação inteira é revertida (`ROLLBACK`), o script termina com código de saída diferente de zero e o banco permanece como estava.
 
### Por que `foreign_trade` é substituída e as outras são atualizadas
 
- `sectors`, `companies` e `supply_chain` têm **chave natural** (RFC 0003). O upsert é o mecanismo padrão e conhecido de idempotência, e não bloqueia leituras.
- `foreign_trade` **não tem chave natural declarada**. A combinação `(year, month, cnpj, partner_country, flow)` é candidata. A verificação em 05/12/2026 encontrou **34059 combinações distintas e nenhuma repetição**, então ela poderia sustentar uma restrição `UNIQUE`.
- A substituição completa em uma transação continua sendo usada. Além de ser idempotente, ela remove registros antigos corrigidos ou excluídos dos JSONs, comportamento que `ON CONFLICT DO NOTHING` não ofereceria. A restrição `UNIQUE` pode ser adicionada em uma migration futura como reforço de integridade.
 
Isso resolve a bifurcação deixada no RFC 0003: **a carga usa substituição para `foreign_trade`, independentemente da unicidade**.
 
### Inserção em lote
 
O PostgreSQL limita os parâmetros de uma instrução a 65.535. Uma inserção de 34.059 linhas com 9 colunas usaria cerca de 306 mil parâmetros, o que excede o limite. A carga usa **`INSERT ... SELECT FROM unnest(...)`** com um array por coluna, em **lotes de 5.000 linhas**:
 
```sql
INSERT INTO foreign_trade
  (year, month, cnpj, state, sector_id, partner_country, flow, fob_value_usd, weight_kg)
SELECT * FROM unnest(
  $1::smallint[], $2::smallint[], $3::char(14)[], $4::char(2)[], $5::text[],
  $6::text[], $7::text[], $8::numeric[], $9::numeric[]
);
```
 
Cada instrução usa nove parâmetros (um por coluna), independentemente do tamanho do lote. Os valores numéricos são enviados **como texto** e convertidos no banco com `::numeric`, para que o decimal do JSON (por exemplo `59185.43`) chegue ao `NUMERIC(18,2)` sem passar por conversões binárias de ponto flutuante no cliente.
 
### O que a carga não faz
 
- Não valida CNPJ por dígito verificador nem consulta bases externas (proibido pelo case).
- Não cria o banco nem o usuário: isso é papel do Docker Compose (RFC 0002).
- Não é chamada pela aplicação em tempo de execução. As rotas só leem.
 
## Alternativas consideradas
 
| Alternativa | Por que não |
|---|---|
| **`ON CONFLICT DO NOTHING` em todas as tabelas** | Embora a chave candidata tenha sido confirmada como única nos dados atuais, `DO NOTHING` deixaria dados antigos se o JSON fosse corrigido ou excluído, e a carga não refletiria exatamente o arquivo |
| **`TRUNCATE` e recarga em todas as tabelas** | Mais simples e correta, mas apaga e recria também as tabelas de dimensão sem necessidade e exige `CASCADE`. O upsert nas três tabelas pequenas é o padrão conhecido de idempotência e pode ser preferido por quem avalia |
| **`COPY` (por exemplo, `pg-copy-streams`)** | É o método mais rápido de carga em massa, mas acrescenta uma dependência e um fluxo de streaming. Para 34 mil linhas, `unnest` em lotes é rápido o bastante e usa só o driver `pg` |
| **Ferramenta de migration pronta** (`node-pg-migrate`, Prisma Migrate, Drizzle Kit) | Funcionam, mas acrescentam dependência e convenções próprias. O case aceita script SQL versionado, e o controle com `schema_migrations` e checksum cabe em poucas dezenas de linhas |
| **Carga por `docker-entrypoint-initdb.d`** | Roda só na primeira criação do volume, não é repetível em um banco existente e esconde a carga dentro do contêiner, o que contraria "um único comando documentado" |
| **Carga dentro da aplicação Next.js** (por exemplo, na primeira requisição) | Mistura responsabilidades, atrasa a primeira resposta e contraria a regra de que a API consome dados exclusivamente do banco já carregado |
 
## Trade-offs
 
- **`TRUNCATE` bloqueia leituras durante a transação.** Ele pega um bloqueio exclusivo na tabela até o `COMMIT`. Em ambiente local e com carga que dura segundos, é aceitável. Em um sistema em produção, a alternativa seria carregar em uma tabela de apoio e trocar em uma transação curta.
- **O banco passa a refletir exatamente os JSONs.** O custo é que alterações manuais nas tabelas carregadas são descartadas na próxima carga. Para um case, isso é uma vantagem (estado conhecido).
- **Validar tudo em memória antes de escrever** exige ler os arquivos por inteiro, o que é trivial para 34 mil linhas, mas não escalaria para milhões. Para esse porte, o caminho seria validar por lote ou delegar a integridade às restrições do banco.
- **Duplicação intencional de validações.** O zod e as restrições do banco (`CHECK`, FKs) verificam coisas parecidas. A validação na carga dá mensagens legíveis, e as restrições são a última barreira (RFC 0003).
- **Checksum nas migrations** impede editar uma migration já aplicada. O custo é que uma correção em desenvolvimento exige recriar o volume (`docker compose down -v`) ou criar uma nova migration, o que é a prática correta.
 
## Consequências
 
- Arquivos: `scripts/migrate.ts`, `scripts/seed.ts` e, se houver código compartilhado, `scripts/lib/` (leitura de JSON, schemas zod, mapeamento de campos).
- O README documenta: pré-requisitos, `docker compose up -d --wait`, `npm run db:setup`, como recomeçar do zero (`docker compose down -v` e `db:setup`) e o que a carga valida.
- Testes (RFC 0009), em `tests/seed.test.ts`:
  - rodar a carga **duas vezes** e verificar contagens e somas (`COUNT(*)` e `SUM(fob_value_usd)`) idênticas;
  - carregar os JSONs reais e comparar as contagens com 25, 400, 34.059 e 80;
  - dados com violação de integridade (setor inexistente, CNPJ órfão, `uf` divergente) abortam a carga **sem deixar dados parciais**.
- **Verificado nos dados em 05/12/2026:** os quatro JSONs têm 25 setores, 400 empresas, 34.059 operações e 80 relações; a chave candidata de `foreign_trade` é única; não há CNPJ órfão, setor inexistente, divergência de `uf`/`setorId`, valor FOB negativo ou peso negativo.
- **Ainda depende da implementação:** confirmar a versão mínima efetiva do Node.js para `--env-file` no ambiente escolhido e implementar/documentar os scripts `db:migrate`, `db:seed` e `db:setup`. Até que as migrations e o seed existam no repositório, esta decisão permanece em Rascunho.
- Este RFC deve ser revisado se o volume crescer em ordem de grandeza (considerar `COPY`) ou se a carga passar a rodar com a aplicação em uso (considerar tabela de apoio).
 
## RFCs relacionados
 
- RFC 0002 — Escolha do banco (PostgreSQL)
- RFC 0003 — Modelo de dados e índices
- RFC 0009 — Estratégia de testes
 