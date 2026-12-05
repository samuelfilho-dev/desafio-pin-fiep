# RFC 0002 — Escolha do banco de dados (PostgreSQL)
 
- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
O requisito 2.1.2 do case exige que os quatro arquivos JSON sejam carregados em **PostgreSQL 15 ou superior** ou em **SQL Server 2019 ou superior**, à escolha do candidato, com a escolha justificada no README. O banco deve rodar localmente por Docker Compose (requisito 2.1.2.e e seção 2.3), sem serviços pagos (seção 2.3).
 
As necessidades técnicas do projeto são modestas e bem delimitadas:
 
- cerca de 34 mil linhas de comércio exterior, 400 empresas, 25 setores e 80 relações de cadeia;
- consultas somente de leitura após a carga, com agregações (`SUM`, `COUNT(DISTINCT)`, `GROUP BY`) e filtros por fluxo, UF, ano e setor;
- carga idempotente, executada por um único comando (requisito 2.1.2.b);
- testes de agregação contra um banco descartável (requisito 10);
- um diferencial opcional: plano de execução real das consultas principais registrado no README.
 
## Decisão
 
Usar **PostgreSQL**, na versão **17** (o case exige 15 ou superior), por meio da imagem oficial `postgres:17` no `docker-compose.yml`, com o driver `pg` e SQL puro (ver RFC 0001).
 
Serão definidos dois serviços no Compose: `db` (desenvolvimento) e `db-test` (testes, em outra porta e com dados em `tmpfs`, ver RFC 0009).
 
## Evidências
 
A documentação oficial da Microsoft e a página da imagem no Docker Hub mostram o que o SQL Server em contêiner exige:
 
- **Aceite de licença e senha forte.** A imagem só inicia com `ACCEPT_EULA=Y` e `MSSQL_SA_PASSWORD` definidos, e a senha precisa seguir a política padrão do SQL Server; se não seguir, o contêiner não conclui a configuração e para. Fontes: <https://hub.docker.com/_/microsoft-mssql-server> e <https://learn.microsoft.com/sql/linux/sql-server-linux-setup-docker>
- **Memória mínima.** A imagem requer pelo menos 2 GB de RAM disponíveis para o contêiner. Em Docker Desktop (macOS e Windows) é preciso ajustar a memória atribuída. Fonte: <https://hub.docker.com/_/microsoft-mssql-server>
- **Arquitetura de CPU.** As imagens do SQL Server em contêiner são suportadas apenas em hosts Linux com CPUs Intel e AMD x86-64; ambientes de emulação ou tradução (Rosetta 2, QEMU) não são testados nem suportados. Fonte: <https://learn.microsoft.com/sql/linux/sql-server-linux-setup-docker>
- **Edição.** A edição Developer é gratuita, mas é de uso não produtivo. Fonte: <https://learn.microsoft.com/sql/linux/sql-server-linux-configure-environment-variables>
 
O PostgreSQL não tem equivalente a esses requisitos de licença, memória ou arquitetura para um uso como este. Esta é uma afirmação sobre a prática comum da imagem oficial, não foi medida neste projeto.
 
**Limite da evidência.** As fontes acima tratam apenas do SQL Server. A comparação com o PostgreSQL vem do conhecimento geral sobre a imagem oficial e das necessidades do projeto, não de uma fonte específica. O desempenho relativo dos dois bancos neste volume de dados não foi medido e não é um argumento deste RFC: com 34 mil linhas, os dois resolvem as consultas em tempo imperceptível.
 
## Alternativas consideradas
 
| Alternativa | Prós | Contras |
|---|---|---|
| **PostgreSQL 17 (escolhida)** | Imagem oficial leve e sem aceite de licença; roda em x86-64 e ARM sem emulação; `FILTER` em agregações, `COUNT(DISTINCT)`, `INSERT ... ON CONFLICT` e `EXPLAIN (ANALYZE, BUFFERS)` atendem direto à carga idempotente, às consultas e ao diferencial de plano de execução; driver `pg` maduro | Quem avalia pode ter mais familiaridade com SQL Server, o que não é um problema técnico |
| **SQL Server 2019 ou 2022** | Aderente a ambientes corporativos baseados em Microsoft; `MERGE` e plano de execução gráfico | Exige `ACCEPT_EULA`, senha forte e pelo menos 2 GB de RAM; suporte só em x86-64, o que complica máquinas com chip ARM (por exemplo, Apple Silicon); driver `mssql` com mais configuração; `MERGE` tem histórico de armadilhas de concorrência, e uma carga idempotente mais simples é possível com outros recursos |
| **SQLite ou DuckDB** | Zero configuração | Não atendem ao case, que exige PostgreSQL ou SQL Server |
 
## Trade-offs
 
Cada item abaixo diz o que se ganha, o que se paga e como o custo é contido.
 
| Decisão | Ganho | Custo | Mitigação |
|---|---|---|---|
| **PostgreSQL em vez de SQL Server** | Ambiente de avaliação simples: sem aceite de licença, sem requisito de 2 GB de RAM, sem restrição de arquitetura de CPU (ver a seção Evidências) | O banco pode não ser o que o Sistema Fiep usa na plataforma real, e quem avalia pode ter mais familiaridade com SQL Server | O SQL fica isolado em `repositories`, `db/migrations` e `scripts/seed.ts` (RFC 0001). Service, rotas e telas não dependem do banco, então uma migração para SQL Server fica restrita a essas três áreas |
| **Uso de recursos específicos do PostgreSQL** (`FILTER`, `ON CONFLICT`, `make_date`, conversão com `::`) | Consultas mais curtas e legíveis; uma varredura calcula período atual e anterior (RFC 0006) | Acoplamento moderado ao PostgreSQL | Esses recursos só aparecem nas áreas isoladas acima. Equivalências: `FILTER (WHERE ...)` vira `SUM(CASE WHEN ... END)`; `LIMIT` vira `TOP` ou `OFFSET/FETCH`; `make_date` vira `DATEFROMPARTS`; `::float8` vira `CAST`; `ON CONFLICT` vira `MERGE` ou `IF NOT EXISTS` |
| **SQL puro com `pg`, sem ORM** (RFC 0001) | Agregações explícitas, parâmetros vinculados visíveis e `EXPLAIN ANALYZE` direto | Sem checagem de tipos das colunas pelo compilador; troca de banco exige reescrever as consultas, não apenas trocar o dialeto | Tipos explícitos no retorno de cada função do repository e testes contra PostgreSQL real (RFC 0009) |
| **Imagem fixada em `postgres:17`** | A avaliação roda na mesma major em que foi testada, e 17 atende ao mínimo de 15 do case | A tag da major é mutável: duas máquinas podem receber versões menores diferentes (17.x) | Aceitável para um case. Se a reprodutibilidade exata importar, fixar a versão menor ou o digest da imagem |
| **Docker Compose obrigatório** | Ambiente igual para todos, exigido pelo case (2.1.2.e) | Quem não tem Docker não consegue subir o banco | O README documenta o uso de um PostgreSQL 15 ou superior já instalado, bastando ajustar `DATABASE_URL` e rodar migrations e carga. Os testes de banco exigem um banco `_test` à parte (RFC 0009) |
| **Volume nomeado no `db`** | Os dados sobrevivem a reinícios do Compose | Estado persistente pode ficar defasado em relação às migrations | A carga é idempotente (RFC 0004). Para recomeçar do zero: `docker compose down -v`, depois migrations e carga |
| **`tmpfs` no `db-test`** | Testes rápidos, banco realmente descartável | Os dados somem ao parar o contêiner, o que é o desejado, mas exige reaplicar as migrations a cada subida | O `tests/setup.ts` aplica as migrations no início da suíte |
| **Credenciais de desenvolvimento no `.env.example`** | Subida sem configuração manual | Senha fraca e conhecida | Aceitável só para uso local. A porta é publicada apenas em `127.0.0.1`, e o README avisa que essas credenciais não servem fora do ambiente de avaliação |
 
Pontos adicionais a registrar:
 
- **Desempenho não foi critério.** Com cerca de 34 mil linhas, os dois bancos respondem em tempo imperceptível. Escolher PostgreSQL não é uma afirmação de que ele seja mais rápido, e este RFC não traz medição que sustente isso.
- **Portabilidade tem limite.** A lista de equivalências acima cobre as consultas previstas. Se a implementação usar recursos adicionais do PostgreSQL, a lista deve ser atualizada neste RFC.
- **Custo de manter dois serviços (`db` e `db-test`).** Uso extra de memória pequeno em troca de isolamento entre desenvolvimento e testes. Se o ambiente de avaliação for restrito, o `db-test` pode ficar de fora do Compose padrão e ser acionado só pelo script de testes.
 
## Consequências
 
- O `docker-compose.yml` define `db` e `db-test` a partir de `postgres:17`, com `healthcheck` (`pg_isready`) para que scripts de migração e de carga esperem o banco ficar pronto.
- As variáveis de ambiente ficam em `.env.example`: `DATABASE_URL` e `TEST_DATABASE_URL`.
- As migrations em `db/migrations/*.sql` usam sintaxe PostgreSQL (`NUMERIC`, `SMALLINT`, `CHECK`, índices com `INCLUDE`). Ver RFC 0003.
- O driver `pg` devolve `NUMERIC` e `BIGINT` como texto por padrão (comportamento do node-postgres a confirmar nos testes). A conversão para número acontece em um único ponto, a fronteira do repository (ver RFC 0006).
- O README registra a escolha com um resumo e aponta para este RFC.
 
## RFCs relacionados
 
- RFC 0001 — Arquitetura em camadas
- RFC 0003 — Modelo de dados e índices
- RFC 0004 — Carga idempotente
- RFC 0009 — Estratégia de testes
 