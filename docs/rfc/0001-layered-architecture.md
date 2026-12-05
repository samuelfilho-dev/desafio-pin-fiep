# RFC 0001 — Arquitetura em camadas
 
- **Status:** Aceito
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
O case pede uma aplicação Next.js com TypeScript, um banco relacional, uma API e duas telas (Visão geral e Cadeia produtiva). Alguns requisitos do enunciado condicionam diretamente a arquitetura:
 
1. **Telas não acessam banco nem JSON.** Os dados chegam só pela API (requisito 2.1.1).
2. **A API valida parâmetros e devolve dados já agregados**, com HTTP 400 para parâmetro inválido e 404 para empresa inexistente (seção 3.2).
3. **Agregações são feitas no banco, por SQL com parâmetros vinculados**, nunca em memória na API ou no navegador (requisito 2.1.2.c e seção 3).
4. **Testes das consultas de agregação** contra um banco de teste, com afirmações sobre os valores calculados (requisito 10).
5. **Regras de negócio não triviais:** a variação percentual é nula quando o período anterior está total ou parcialmente fora da cobertura da base, ou quando seu total é zero; a participação de cada setor é calculada sobre o total de todos os setores no recorte, e não sobre o total dos 10 exibidos (seção 2.1.3).
6. **Etapa seguinte com alteração ao vivo, sem IA.** O código precisa ser fácil de navegar e de modificar em poucos minutos (seção 4).
 
A pergunta deste RFC é: como organizar o código do servidor para atender a esses requisitos com o menor risco e o menor custo de mudança?
 
## Decisão
 
Adotar uma **arquitetura em camadas com dependência em um único sentido**, dentro do próprio projeto Next.js:
 
```
src/app/api/*/route.ts      →  src/server/services/*  →  src/server/repositories/*  →  PostgreSQL
(HTTP: valida e responde)      (regras de negócio)         (SQL parametrizado)
 
src/app/*/page.tsx  →  src/hooks/*  →  src/lib/api-client.ts  →  (HTTP) → rotas acima
(telas)                (estado de carregamento/erro)
```
 
### Responsabilidades
 
| Camada | Pasta | Faz | Não faz |
|---|---|---|---|
| **Rota (HTTP)** | `src/app/api/*/route.ts` | Lê a query string, valida com zod (`lib/validation.ts`), chama o service, traduz o resultado em 200, 400 ou 404 | Não contém SQL nem cálculo de negócio |
| **Service** | `src/server/services/` | Aplica as regras: variação percentual e suas condições de nulidade, participação percentual, montagem de nós e arestas da cadeia, preenchimento dos meses sem operação na série | Não conhece HTTP nem SQL |
| **Repository** | `src/server/repositories/` | Executa SQL parametrizado e devolve linhas agregadas (totais, série mensal, ranking, vizinhos na cadeia). É o único módulo que usa o pool `pg` | Não decide regra de negócio nem formata resposta |
| **Banco** | `db/migrations/` | PKs, FKs, tipos e índices | — |
| **Cliente** | `src/hooks/`, `src/lib/api-client.ts` | Chama a API e expõe carregamento, vazio e erro às telas | Não acessa banco nem JSON |
| **UI** | `src/components/`, `src/app/*/page.tsx` | Renderiza e formata em pt-BR | Não faz fetch direto fora dos hooks |
 
### Regras de dependência
 
- A dependência só desce: rota → service → repository → banco. Nenhuma camada importa da camada acima.
- Somente o repository importa `lib/db.ts`. Somente `lib/db.ts` lê `process.env.DATABASE_URL`.
- Os módulos de `src/server/` importam `server-only`, o que gera erro de build se algum deles for puxado para um componente de cliente.
- O contrato de resposta fica em `src/types/api.ts` e é compartilhado entre servidor e telas.
 
### Divisão das regras entre service e repository
 
Para que o service seja testável sem banco e o repository seja testável com banco real, a divisão é esta:
 
- **Repository (SQL):** soma o valor do período selecionado e do período anterior, conta empresas distintas, agrupa por mês, agrupa por setor e retorna o total de todos os setores no recorte. Também informa a cobertura da base (primeiro e último mês com dados).
- **Service (TypeScript):** recebe esses números e decide se a variação é calculável, calcula a variação e a participação, e completa a série com zero nos meses sem operação.
 
O volume de dados (34.059 operações) é pequeno, mas o enunciado exige que a agregação ocorra no banco. O service nunca recebe operações brutas: só recebe agregados.
 
## Evidências e pesquisa
 
**1. A recomendação oficial do Next.js para projetos novos é uma camada dedicada de acesso a dados.** O guia de segurança de dados do Next.js descreve três abordagens (APIs HTTP externas, Data Access Layer e acesso direto no componente) e recomenda a Data Access Layer para projetos novos, enquanto o acesso direto no componente é indicado só para protótipos e aprendizado. A justificativa é que centralizar o acesso aos dados dá consistência e reduz erros de autorização. O mesmo guia diz que só essa camada deve ler `process.env`, o que corresponde à regra que adotamos para `lib/db.ts`.
Fonte: <https://nextjs.org/docs/app/guides/data-security>
 
**2. Route Handlers são o lugar previsto para transformar e agregar dados.** A documentação do padrão *Backend for Frontend* no Next.js informa que Route Handlers podem transformar, filtrar e agregar dados de uma ou mais fontes, mantendo essa lógica fora do frontend. A mesma página lembra que esses endpoints são públicos, e por isso a validação de parâmetros na borda não é opcional.
Fonte: <https://nextjs.org/docs/15/app/guides/backend-for-frontend>
 
**3. Cada ponto de entrada do servidor precisa ser tratado de forma independente.** A OWASP Next.js Security Cheat Sheet observa que proteger uma página não protege um Route Handler que serve dados relacionados, e recomenda uma DAL do lado do servidor que devolva objetos mínimos de transferência (DTOs). Isso reforça que a validação e a montagem da resposta devem ficar em um ponto único e previsível, e não espalhadas pelos componentes.
Fonte: <https://cheatsheetseries.owasp.org/cheatsheets/Nextjs_Security_Cheat_Sheet.html>
 
**4. O Repository é um padrão clássico para isolar o acesso a dados.** Martin Fowler (*Patterns of Enterprise Application Architecture*) define o Repository como mediador entre o domínio e a camada de mapeamento de dados, que ajuda a reduzir lógica de consulta duplicada e favorece uma separação limpa com dependência em um só sentido.
Fonte: <https://www.martinfowler.com/eaaCatalog/repository.html>
 
**5. O Repository cria um ponto de substituição para testes.** A documentação de padrões da Microsoft lista, entre os problemas do acesso direto a dados a partir da lógica de negócio, o código duplicado, e aponta como benefícios do repository o ponto de substituição para testes unitários e a flexibilidade para adaptar a arquitetura à medida que o desenho evolui.
Fonte: <https://msdn.microsoft.com/library/ff649690.aspx>
 
**6. É um padrão comum em projetos Next.js reais.** Projetos open source em Next.js organizados com rotas finas, services e repositories, e projetos que isolam um núcleo independente de framework para garantir testabilidade, mostram que essa organização é prática corrente no ecossistema, não uma invenção deste case.
Exemplos: <https://github.com/Prashant4900/mail-box/wiki/Architecture> e <https://docsearch.algolia.com/mcp/docs/website/chikaima.com>
 
**Limite da evidência.** As fontes 1 a 3 tratam de segurança e organização do acesso a dados no Next.js; elas recomendam a camada de acesso a dados, mas não prescrevem especificamente a camada de service deste RFC. A camada de service é uma decisão nossa, justificada pelas regras de negócio do case (variação nula, participação sobre o total, preenchimento de meses vazios), e não por uma recomendação oficial. As fontes 4 e 5 são genéricas sobre o padrão Repository, não específicas do Next.js. As fontes do item 6 são exemplos de prática, não autoridade técnica.
 
## Por que camadas é a melhor opção neste caso
 
Os argumentos abaixo ligam a evidência aos requisitos do enunciado.
 
1. **O requisito 10 pede testes de agregação com afirmações sobre valores.** Com o SQL isolado em repositories, o teste carrega um conjunto pequeno e conhecido no banco de teste, chama a função do repository e compara os números. A regra de variação, que tem três casos de nulidade (período anterior fora da cobertura, parcialmente fora, total zero), fica no service e é testada com números de entrada, sem banco. Cada tipo de erro aponta para uma camada.
2. **O requisito 2.1.2.c exige SQL parametrizado.** Se só o repository fala com o banco, a auditoria desse requisito é olhar uma pasta. Em qualquer outra estrutura, é preciso varrer rotas e componentes.
3. **A participação percentual é uma armadilha do enunciado.** Ela deve ser calculada sobre o total de todos os setores, e não sobre o total dos 10 exibidos. Como o repository devolve explicitamente o total geral junto com o ranking, e o service faz a divisão, a regra tem um único dono e um único teste.
4. **A apresentação ao vivo exige mudanças pequenas e rápidas, sem IA.** Se o avaliador pedir, por exemplo, para mudar o filtro de fluxo, ajustar o cálculo da variação ou incluir um campo no ranking, o caminho é previsível: parâmetro na validação, regra no service, coluna no SQL, campo no tipo. Cada mudança toca poucos arquivos.
5. **O contrato HTTP fica estável.** O service devolve o formato do contrato (seção 3.2) e a rota só o serializa. Se o contrato mudar, a alteração fica em `types/api.ts` e no service, e a justificativa vai para o RFC 0005 e para o README, como o case pede.
6. **A dependência em um só sentido protege o requisito 2.1.1.** Com `server-only` nos módulos de `src/server/`, é um erro de build uma tela importar o banco, o que torna a regra "telas não acessam o banco" verificável pela ferramenta, e não só pela disciplina.
 
## Alternativas consideradas
 
| Alternativa | Descrição | Por que não |
|---|---|---|
| **A. Tudo na rota** | Cada `route.ts` valida, faz SQL e calcula | Funciona para duas rotas, mas mistura SQL, regra e HTTP. Para testar a regra da variação seria preciso simular uma requisição HTTP e ter banco. Dificulta a alteração ao vivo |
| **B. Server Components consultando o banco** | As páginas buscam dados direto, sem API | Viola o requisito 2.1.1 (telas não acessam o banco) e elimina as rotas que o case exige, a coleção Postman e os erros 400 e 404. A documentação do Next.js indica essa abordagem só para protótipos |
| **C. ORM com agregação em memória** | Buscar linhas com o ORM e somar em TypeScript | Viola o requisito 2.1.2.c. O enunciado diz que o volume é intencional para forçar a agregação no banco |
| **D. Arquitetura hexagonal ou DDD completo** | Portas, adaptadores, entidades e casos de uso | Cerimônia desproporcional para um domínio de leitura com duas consultas. Aumenta o número de arquivos sem trazer benefício mensurável neste escopo |
| **E. Camadas rota → service → repository (escolhida)** | Três camadas finas com dependência em um sentido | Cobre os requisitos 2.1.1, 2.1.2.c e 10 com o menor número de conceitos |
 
## Trade-offs
 
- **Mais arquivos para um escopo pequeno.** São duas rotas e poucas consultas. A camada de service pode parecer fina em alguns casos, principalmente na cadeia produtiva, onde ela só monta nós e arestas. Aceitamos esse custo para manter um lugar único para as regras e porque a Visão geral tem lógica real de negócio.
- **Risco de camada anêmica.** Se o service apenas repassar dados do repository, ele é ruído. Regra do projeto: não criar função de service que não aplique regra, validação ou transformação. Se a cadeia produtiva ficar sem regra, o service dela pode ser removido e a rota chama o repository diretamente, registrando a exceção neste RFC.
- **Divisão entre SQL e TypeScript exige disciplina.** Há uma tentação de empurrar a variação ou a participação para o SQL com funções de janela. Fica decidido que cálculos de negócio ficam no service, e somas, contagens e agrupamentos ficam no SQL. Se o avaliador preferir a participação no SQL, a mudança é local ao repository e ao teste.
- **SQL puro em vez de ORM.** Dá controle total das agregações, dos parâmetros vinculados e do `EXPLAIN ANALYZE` (diferencial), mas exige escrever e manter SQL à mão e sem checagem de tipos das colunas. Mitigação: tipos explícitos no retorno de cada função do repository e testes contra o banco real.
- **Fronteira com Next.js.** As rotas ficam acopladas ao App Router, mas service e repository não importam nada do Next.js, o que permite testá-los com Vitest sem subir o servidor.
 
## Consequências
 
**Positivas**
 
- Os testes do requisito 10 têm alvos claros: o repository contra banco de teste e o service com entradas numéricas. As rotas ganham testes de contrato com resposta simulada, que complementam e não substituem as afirmações sobre agregados.
- A coleção Postman (requisito 12) mapeia um a um com os erros produzidos na camada de rota (400 e 404).
- O README resume a decisão e aponta para este RFC.
 
**Negativas ou a acompanhar**
 
- É preciso manter as regras de dependência. Sugestão: uma regra de lint (`no-restricted-imports`) impedindo que `components/` e `hooks/` importem de `server/`, e que `server/services/` importe de `app/`.
- Se o escopo crescer (mutações, autenticação, mais módulos), este RFC deve ser revisado, e a decisão de manter ou não o service em todos os módulos reavaliada.
 
**Estrutura de pastas resultante**
 
```
src/
├── app/
│   ├── overview/page.tsx
│   ├── supply-chain/page.tsx
│   └── api/{visao-geral,cadeia,companies}/route.ts
├── components/{shared,overview,supply-chain}/
├── server/
│   ├── repositories/{overview,supply-chain,companies}.repository.ts
│   └── services/{overview,supply-chain}.service.ts
├── lib/{db,format,validation,api-client}.ts
├── hooks/{useOverview,useSupplyChain}.ts
└── types/api.ts
```
 
## RFCs relacionados
 
- RFC 0002 — Escolha do banco (PostgreSQL)
- RFC 0003 — Modelo de dados e índices
- RFC 0005 — Contrato da API
- RFC 0006 — Cálculo de variação e participação
- RFC 0009 — Estratégia de testes
 