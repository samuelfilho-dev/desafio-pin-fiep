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
 
## Trade-offs (Melhorar)
 
- **Alinhamento com o ambiente do Sistema Fiep.** Não sabemos qual banco a plataforma real usa. O case oferece os dois, e a escolha aqui é tratada como técnica. Se a equipe usa SQL Server, as consultas deste projeto são portáveis com ajustes pequenos: `FILTER (WHERE ...)` vira `SUM(CASE WHEN ... END)`, `LIMIT` vira `TOP` ou `OFFSET/FETCH`, e `ON CONFLICT` vira `MERGE` ou `IF NOT EXISTS`.
- **Imagem fixada por versão major.** Usar `postgres:17` (e não `latest`) evita que a avaliação rode em uma versão diferente da testada. O custo é não receber correções automáticas de nova major, o que não importa para um case.
- **Dados do contêiner.** O volume nomeado mantém os dados entre execuções do Compose. O comando de carga é idempotente (RFC 0004), então recriar o volume ou rodar a carga de novo dá o mesmo resultado.
 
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
 