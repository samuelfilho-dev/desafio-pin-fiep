# RFC 0005 — Contrato da API

- **Status:** Rascunho
- **Data:** 03/12/2026 (revisado em 05/12/2026: contrato inteiro em inglês — rotas, parâmetros, chaves JSON, valores e códigos de erro)
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)

## Contexto

O case sugere um contrato para duas rotas (seção 3.2) e permite alterá-lo, desde que a alteração seja justificada no README. As exigências sobre a API são:

- duas rotas no próprio Next.js, que consultam o banco, **validam os parâmetros** e devolvem dados **já agregados** (requisito 2.1.1);
- **HTTP 400** com mensagem descritiva para parâmetro inválido e **HTTP 404** para empresa inexistente (seção 3.2);
- uma rota auxiliar de listagem de empresas, ou um modo de listagem em `/api/cadeia`, que inclua empresas sem operações de comércio exterior (requisito 2.1.1);
- coleção Postman com ao menos uma requisição de sucesso por rota e uma por erro previsto, com endereço base configurável (requisito 12).

O contrato sugerido deixa algumas questões em aberto, que este RFC resolve: quais parâmetros são obrigatórios, o que o `sectorId` afeta, como tratar períodos fora da cobertura, o formato do CNPJ, o formato do corpo de erro e o que fazer com `levels=2`.

## Decisão

**O contrato do case é mantido em estrutura e semântica, mas todo o contrato HTTP passa para inglês: caminhos das rotas, parâmetros de consulta, chaves JSON das respostas, valores enumerados e códigos de erro.** Os textos das mensagens de erro continuam em português (ver "Erros"). As demais decisões deste RFC apenas preenchem lacunas. Os identificadores internos do código já estão em inglês (RFC 0001), de modo que os nomes da API coincidem com os do domínio.

### Alteração em relação ao contrato sugerido

O case permite alterar o contrato, desde que a alteração seja justificada no README (requisito 2.1.1). Este é o **dicionário de tradução**, que o README repete:

**Rotas**

| Contrato sugerido | Contrato adotado |
|---|---|
| `GET /api/visao-geral` | `GET /api/overview` |
| `GET /api/cadeia` | `GET /api/supply-chain` |

**Parâmetros de consulta**

| Sugerido | Adotado |
|---|---|
| `fluxo` | `flow` |
| `anoInicio` | `startYear` |
| `anoFim` | `endYear` |
| `uf` | `state` |
| `setorId` | `sectorId` |
| `niveis` | `levels` |
| `cnpj` | `cnpj` (sem mudança) |

**Valores enumerados**

| Sugerido | Adotado |
|---|---|
| `exportacao` | `export` |
| `importacao` | `import` |

**Chaves da resposta de `/api/overview`**

| Sugerido | Adotado |
|---|---|
| `kpis` | `kpis` (sem mudança) |
| `valorTotalUsd` | `totalValueUsd` |
| `variacaoPeriodoAnteriorPct` | `previousPeriodChangePct` |
| `quantidadeEmpresas` | `companyCount` |
| `serieMensal` | `monthlySeries` |
| `periodo` | `period` |
| `valorUsd` | `valueUsd` |
| `topSetores` | `topSectors` |
| `setorId` | `sectorId` |
| `nome` | `name` |
| `participacaoPct` | `sharePct` |

**Chaves da resposta de `/api/supply-chain`**

| Sugerido | Adotado |
|---|---|
| `empresa` | `company` |
| `razaoSocial` | `legalName` |
| `nos` | `nodes` |
| `nivel` | `level` |
| `arestas` | `edges` |
| `origem` | `source` |
| `destino` | `target` |
| `intensidade` | `intensity` |
| `quantidadeEmpresas` | `companyCount` |

**Rota auxiliar `/api/companies`** (livre no case): `cnpj`, `legalName`, `state` e `sectorId`.

**Corpo de erro:** `codigo` → `code`, `mensagem` → `message`, `detalhes` → `details`, `parametro` → `parameter`; `PARAMETRO_INVALIDO` → `INVALID_PARAMETER`, `EMPRESA_NAO_ENCONTRADA` → `COMPANY_NOT_FOUND`, `ERRO_INTERNO` → `INTERNAL_ERROR`.

**Justificativa:**
- O código, as pastas (`src/app/api/overview`, `src/app/api/supply-chain`), os arquivos, as tabelas, as colunas e os RFCs do projeto usam inglês. O contrato HTTP segue o mesmo padrão, e os tipos de `types/api.ts` usam os mesmos nomes do domínio (`legalName`, `sectorId`, `companyCount`), sem uma camada de tradução entre a API e o código.
- A **estrutura** (hierarquia dos objetos, tipos, formato `AAAA-MM`, sinais de `level`) e a **semântica** do contrato sugerido não mudam; só os nomes.
- As **mensagens de erro** ficam em português porque são texto para pessoas, e o produto é em pt-BR (requisito 7). Elas podem ser traduzidas depois sem alterar o contrato.
- `cnpj` e `kpis` já são termos usados em inglês no meio técnico e não foram alterados.

### Rotas

| Método e rota | Finalidade |
|---|---|
| `GET /api/overview` | Indicadores, série mensal e ranking de setores |
| `GET /api/supply-chain` | Cadeia produtiva (um nível a montante e um a jusante) |
| `GET /api/companies` | Rota auxiliar: lista todas as empresas do banco, inclusive as sem operações de comércio exterior |

Todas respondem `application/json; charset=utf-8` e declaram `export const dynamic = 'force-dynamic'`, para que nenhuma resposta seja armazenada em cache de build.

### `GET /api/overview`

**Parâmetros**

| Parâmetro | Obrigatório | Regra | Erro se inválido |
|---|---|---|---|
| `flow` | sim | `export` ou `import` (minúsculo) | 400 |
| `startYear` | sim | quatro dígitos (`^\d{4}$`) | 400 |
| `endYear` | sim | quatro dígitos; `endYear >= startYear` | 400 |
| `state` | não | uma das 27 UFs, sem diferenciar maiúsculas de minúsculas (normalizada para maiúsculas); ausente significa todas | 400 |
| `sectorId` | não | formato `^S\d{2}$` e existente na tabela de setores | 400 |

Regras gerais de interpretação:

- Parâmetros repetidos (`state=PR&state=SC`) retornam 400, por serem ambíguos.
- Parâmetros desconhecidos são ignorados.
- Números são lidos por expressão regular antes da conversão, para rejeitar entradas como `2e3`, `2023.5` ou ` 2023`, que uma conversão numérica genérica aceitaria.
- Anos bem formados, porém fora da cobertura da base, **não geram erro**: a resposta é 200 com valores zerados, e a tela mostra o estado de resultado vazio.

**Semântica do `sectorId` (filtro cruzado).** O enunciado define que o clique em um setor restringe **somente a série mensal**; indicadores e ranking mantêm UF, período e fluxo (seção 2.1.3). Portanto, quando `sectorId` é enviado:

- `monthlySeries` é restringida ao setor;
- `kpis` e `topSectors` **ignoram** `sectorId` e refletem todo o recorte de fluxo, UF e período;
- a participação de cada setor continua sendo calculada sobre o total de todos os setores do recorte (RFC 0006).

**Resposta 200**

```json
{
  "kpis": {
    "totalValueUsd": 1234567890.12,
    "previousPeriodChangePct": 12.5,
    "companyCount": 87
  },
  "monthlySeries": [
    { "period": "2023-01", "valueUsd": 10234567.8 }
  ],
  "topSectors": [
    { "sectorId": "S07", "name": "Componentes metálicos", "valueUsd": 98765432.1, "sharePct": 8 }
  ]
}
```

- `previousPeriodChangePct` é `null` quando o período anterior está total ou parcialmente fora da cobertura da base, ou quando o total desse período é zero (RFC 0006). A API **não** devolve o motivo, e a tela mostra "Indisponível".
- `monthlySeries` traz **todos os meses** de janeiro de `startYear` a dezembro de `endYear`, com `valueUsd` igual a `0` nos meses sem operação.
- `topSectors` traz até 10 itens, ordenados por `valueUsd` decrescente e, em caso de empate, por `sectorId` crescente.
- `sharePct` e `previousPeriodChangePct` são números em percentual (de 0 a 100 na participação), sem arredondamento. O arredondamento e o formato pt-BR são responsabilidade da tela.
- Valores monetários são números em dólares FOB, sem formatação.

### `GET /api/supply-chain`

**Parâmetros**

| Parâmetro | Obrigatório | Regra | Erro se inválido |
|---|---|---|---|
| `cnpj` | sim | 14 dígitos, com ou sem pontuação (`.`, `/`, `-` são removidos antes da validação) | 400 |
| `levels` | não | `1` (padrão). O valor `2` fica reservado ao diferencial; enquanto ele não estiver implementado, retorna 400 com mensagem explicativa | 400 |

O CNPJ **não tem o dígito verificador validado**, pois os CNPJs da base são sintéticos e inválidos de propósito (seção 3 do case). Um CNPJ bem formado que não existe na tabela de empresas retorna **404**.

**Resposta 200**

```json
{
  "company": { "cnpj": "99.000.010/0001-95", "legalName": "Empresa Fictícia 010 Ltda.", "sectorId": "S07" },
  "nodes": [
    { "sectorId": "S03", "name": "Siderurgia", "level": -1, "companyCount": 14 },
    { "sectorId": "S07", "name": "Componentes metálicos", "level": 0, "companyCount": 22 },
    { "sectorId": "S11", "name": "Máquinas e equipamentos", "level": 1, "companyCount": 9 }
  ],
  "edges": [
    { "source": "S03", "target": "S07", "intensity": 0.62 },
    { "source": "S07", "target": "S11", "intensity": 0.48 }
  ]
}
```

Regras:

- `company.cnpj` é devolvido **formatado** (`99.000.010/0001-95`), como no exemplo do case. O parâmetro de entrada aceita as duas formas.
- O setor da empresa aparece como nó de `level` 0. Esse nó não tem intensidade; a intensidade existe apenas nas arestas.
- **Montante (`level` -1):** setores que fornecem para o setor da empresa (arestas com `target` igual ao setor da empresa). **Jusante (`level` 1):** setores que compram do setor da empresa (arestas com `source` igual ao setor da empresa).
- **Um mesmo setor em dois papéis** aparece como **dois nós**, um com `level` -1 e outro com `level` 1. A direção da aresta resolve a ambiguidade: a aresta cujo `target` é o setor da empresa liga ao nó de montante; a cuja `source` é o setor da empresa liga ao nó de jusante. O mesmo vale para relação de um setor consigo mesmo.
- `companyCount` conta as empresas da base cadastradas no setor, incluindo as que não têm operações de comércio exterior.
- Nós e arestas são ordenados por intensidade decrescente e, em empate, por `sectorId`, para que a resposta seja determinística.

### `GET /api/companies`

Rota auxiliar permitida pelo case.

```json
[
  { "cnpj": "99.000.010/0001-95", "legalName": "Empresa Fictícia 010 Ltda.", "state": "PR", "sectorId": "S07" }
]
```

- Lista as 400 empresas do banco, ordenadas por razão social, **inclusive as sem operações de comércio exterior**.
- Sem parâmetros obrigatórios. Um parâmetro opcional `q` (busca por razão social ou CNPJ) fica reservado ao diferencial de busca.
- Esta rota alimenta o seletor da tela Cadeia produtiva. O CNPJ é devolvido formatado, e a tela envia o valor de volta a `/api/supply-chain`, que o normaliza.

### Erros

**Corpo padrão de erro** (mesmo formato para 400, 404 e 500):

```json
{
  "code": "INVALID_PARAMETER",
  "message": "Um ou mais parâmetros são inválidos.",
  "details": [
    { "parameter": "endYear", "message": "endYear deve ser maior ou igual a startYear." }
  ]
}
```

| Situação | HTTP | `code` |
|---|---|---|
| Parâmetro ausente, mal formatado, repetido, fora do domínio ou `endYear < startYear` | 400 | `INVALID_PARAMETER` |
| `sectorId` bem formado, mas inexistente | 400 | `INVALID_PARAMETER` |
| `levels=2` (ainda não suportado) | 400 | `INVALID_PARAMETER` |
| CNPJ bem formado e inexistente | 404 | `COMPANY_NOT_FOUND` |
| Falha inesperada (banco indisponível, bug) | 500 | `INTERNAL_ERROR` |

- Os campos `message` e `details[].message` são descritivos e em português, como o case pede ("mensagem descritiva").
- **O 500 nunca expõe detalhes internos** (SQL, stack trace, string de conexão). O erro real é registrado no log do servidor, e a tela mostra o estado de erro da API.
- Um `sectorId` bem formado, porém inexistente, é tratado como parâmetro inválido (400) e não como recurso inexistente (404), porque o case reserva o 404 à empresa inexistente.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| **Manter o contrato do enunciado em português** | Seria idêntico ao case e à coleção de quem avalia, mas deixaria a API em português enquanto o domínio e o código estão em inglês, obrigando uma tradução na fronteira (`razaoSocial` ↔ `legalName`). Rejeitado pela consistência, com o dicionário de tradução registrado acima e no README |
| **Traduzir só os caminhos das rotas** (decisão intermediária anterior) | Deixaria um contrato misto (`GET /api/overview?anoInicio=2023`), com caminho em inglês e parâmetros em português. Rejeitado por inconsistência |
| **Aceitar os nomes do enunciado e os novos ao mesmo tempo** (por exemplo, `anoInicio` e `startYear`) | Cria dois contratos para a mesma rota, ambiguidade quando os dois vêm juntos e mais casos de teste. Se quem avalia precisar dos nomes do enunciado, a alternativa é um adaptador fino fora do contrato principal |
| **Traduzir também as mensagens de erro** | As mensagens são texto para pessoas, e o produto e quem avalia usam pt-BR. Tradução posterior é de baixo custo (internacionalização), sem mudar o contrato |
| **Valores padrão para parâmetros ausentes** (por exemplo, `flow=export`, último ano da base) | Deixa a API mais permissiva, mas esconde erros de chamada e acopla a API a uma escolha de padrão de tela. Os parâmetros obrigatórios são explícitos, e a tela sempre os envia. Trocar por padrões é uma mudança local em `lib/validation.ts` |
| **Duas chamadas na Visão geral** (uma para indicadores e ranking, outra para a série) | Separa limpo o efeito do filtro cruzado, mas contraria o contrato sugerido (uma rota com os três blocos) e duplica requisições em cada mudança de filtro |
| **`sectorId` afetando tudo** | Contraria o enunciado, que restringe só a série mensal |
| **404 para `sectorId` inexistente** | O case reserva 404 à empresa inexistente |
| **Anos fora da cobertura retornando 400** | Exigiria conhecer a cobertura na camada de validação. Retornar 200 com zeros é mais simples e consistente com o estado "resultado vazio" |
| **Campo extra com o motivo de a variação ser nula** | Seria uma alteração ao contrato sem exigência do case. Fica como melhoria futura |
| **Modo de listagem dentro de `/api/supply-chain`** | Também permitido, mas mistura dois contratos de resposta em uma rota. A rota auxiliar é mais clara |

## Trade-offs

- **`kpis` e `topSectors` são recalculados no clique de um setor**, mesmo sem mudar de valor. Para o volume do case, o custo é desprezível, e o contrato fica com uma rota só. A tela pode reaproveitar o resultado anterior de `kpis` e `topSectors` se isso importar.
- **Parâmetros obrigatórios** tornam a API mais estrita: um `GET /api/overview` sem parâmetros retorna 400. Isso é intencional e documentado na coleção Postman.
- **Contrato diferente do enunciado.** Quem comparar com o contrato sugerido, ou usar uma requisição pronta do case, precisa trocar rotas, parâmetros, chaves e valores. Mitigações: o dicionário de tradução está neste RFC e no README, e a coleção Postman já usa os novos nomes. Camadas de compatibilidade foram descartadas (ver Alternativas).
- **Mensagens de erro em português dentro de um contrato em inglês.** É uma exceção deliberada, limitada ao texto das mensagens (`message` e `details[].message`).
- **CNPJ sem validação de dígito verificador** aceita qualquer sequência de 14 dígitos; o 404 cobre o caso de não existir na base.
- **Ignorar parâmetros desconhecidos** facilita evolução do contrato, mas deixa passar erro de digitação de um parâmetro opcional (por exemplo, `State=PR` seria ignorado, e o filtro não aplicado). A tela sempre monta a query a partir de um objeto tipado, o que reduz o risco.

## Consequências

- `src/types/api.ts` define os tipos de resposta (`OverviewResponse`, `SupplyChainResponse`, `CompanyListItem`, `ApiError`), compartilhados entre servidor e tela.
- `src/lib/validation.ts` implementa a validação com zod, retornando o corpo de erro padrão.
- **Coleção Postman** (`postman/pin-fiep.postman_collection.json`), cujas requisições usam os caminhos `/api/overview`, `/api/supply-chain` e `/api/companies`, com a variável `{{baseUrl}}` (valor padrão `http://localhost:3000`, definido em `pin-fiep.postman_environment.json`):
  - Visão geral: sucesso completo; sucesso com `state` e `sectorId`; variação nula (período anterior fora da cobertura); 400 por `flow` inválido; 400 por `endYear` menor que `startYear`; 400 por `state` inválida; 400 por parâmetro obrigatório ausente.
  - Cadeia: sucesso; 400 por CNPJ mal formado; 400 por `levels=2`; 404 por CNPJ inexistente.
  - Empresas: sucesso, com asserção de que a lista inclui empresas sem operações.
  - Cada requisição inclui testes do Postman que verificam o código HTTP e a forma da resposta.
- O README lista as decisões deste RFC como "preenchimento de lacunas do contrato sugerido", registra a **alteração do contrato** (dicionário de tradução acima) com a justificativa, destaca que estrutura e semântica não foram alteradas e explica como importar e executar a coleção.
- As pastas das rotas são `src/app/api/overview/route.ts`, `src/app/api/supply-chain/route.ts` e `src/app/api/companies/route.ts`. `lib/api-client.ts` concentra os caminhos em constantes, para que uma futura mudança seja feita em um só lugar.

## RFCs relacionados

- RFC 0001 — Arquitetura em camadas
- RFC 0003 — Modelo de dados e índices
- RFC 0006 — Cálculo de variação e participação
- RFC 0009 — Estratégia de testes