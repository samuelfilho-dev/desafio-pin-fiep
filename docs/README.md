# Documentação do projeto PIN

Esta pasta reúne as decisões técnicas do projeto em RFCs (*Request for Comments*). Cada RFC registra o contexto, a decisão, as alternativas descartadas e os trade-offs. O README da raiz resume as decisões e aponta para cá.

## Índice

| RFC | Título | Status | Resumo |
|---|---|---|---|
| [0001](rfc/0001-layered-architecture.md) | Arquitetura em camadas | Rascunho | Rota → service → repository, com dependência em um só sentido e SQL isolado nos repositories |
| [0002](rfc/0002-database-choice-postgresql.md) | Escolha do banco (PostgreSQL) | Rascunho | PostgreSQL 17 por Docker Compose, em vez de SQL Server; trade-offs de portabilidade |
| [0003](rfc/0003-data-model-and-indexes.md) | Modelo de dados e índices | Rascunho | Tabelas, tipos, chaves, colunas denormalizadas e índices por filtro |
| [0004](rfc/0004-idempotent-seed.md) | Carga idempotente | Rascunho | Migrations com checksum, carga em transação única, `unnest` em lotes |
| [0005](rfc/0005-api-contract.md) | Contrato da API | Rascunho | Contrato inteiro em inglês (rotas, parâmetros, chaves JSON, valores e códigos de erro), com dicionário de tradução; lacunas resolvidas; erros 400 e 404; Postman |
| [0006](rfc/0006-change-and-share-calculation.md) | Cálculo de variação e participação | Rascunho | Cobertura da base, divisão por zero, participação sobre o total de todos os setores |
| [0007](rfc/0007-overview-charting-library.md) | Biblioteca de gráficos (D3.js em todo o projeto) | Rascunho | D3.js padronizado nas duas telas; primitivas compartilhadas, acessibilidade e filtro cruzado por teclado |
| [0008](rfc/0008-d3-with-react-supply-chain.md) | D3 com React na Cadeia produtiva | Rascunho | O D3 calcula o layout (`d3-sankey`), o React renderiza o SVG; mesmo padrão e primitivas do RFC 0007 |
| [0009](rfc/0009-testing-strategy.md) | Estratégia de testes | Rascunho | Vitest, banco PostgreSQL descartável, afirmações sobre os agregados |

## Como ler

- **Para entender o desenho geral:** 0001, depois 0003 e 0005.
- **Para as regras de cálculo da Visão geral:** 0006 e 0003.
- **Para a apresentação ao vivo:** 0001 (onde mexer em cada tipo de mudança), 0003 (índices) e 0006 (regras).
- **Para a justificativa exigida no README do case:** 0002 (banco), 0005 (contrato), 0007 (biblioteca de gráficos) e 0008 (D3 com React).
- **Para tudo sobre gráficos:** 0007 (primitivas compartilhadas, Visão geral) e 0008 (Cadeia produtiva) formam um conjunto e devem ser lidos juntos.

## Como escrever um novo RFC

1. Copie `rfc/0000-template.md` para `rfc/NNNN-titulo-em-ingles.md`, com o próximo número livre.
2. Preencha as seções. Cite os requisitos do enunciado do case pelo número da seção.
3. Se houver pesquisa, registre as fontes e termine com o **limite da evidência**.
4. Comece com o status **Rascunho**. Passe a **Aceito** quando a decisão for implementada.
5. Para mudar uma decisão aceita, crie um novo RFC e marque o antigo como **Substituído por RFC NNNN**. Não reescreva o histórico.
6. Atualize a tabela deste índice.

## Convenções

- Nomes de arquivo em inglês, no formato `NNNN-titulo-em-ingles.md`.
- Texto em português; identificadores de código em inglês.
- Premissas ainda não verificadas devem aparecer em **Consequências**, sob "A verificar na implementação", e ser atualizadas quando verificadas.

## Pendências registradas nos RFCs

Estas verificações já foram confirmadas nos JSONs fornecidos:

- unicidade da chave candidata `(year, month, cnpj, partner_country, flow)` em `foreign_trade` (RFC 0003 e 0004);
- consistência entre `uf` e `setorId` de comércio exterior e os de `empresas.json` (RFC 0003 e 0004);
- ausência de valores FOB e peso negativos (RFC 0003 e 0006);

Ainda dependem da implementação ou de ambiente:

- versão mínima do Node.js para carregar `.env` com `--env-file` (RFC 0004);
- casos degenerados do layout `d3-sankey` e contraste das cores dos gráficos (RFC 0007 e 0008).