# RFC 0005 — Contrato da API (Revisar)
 
- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
O case sugere um contrato para duas rotas (seção 3.2) e permite alterá-lo, desde que a alteração seja justificada no README. As exigências sobre a API são:
 
- duas rotas no próprio Next.js, que consultam o banco, **validam os parâmetros** e devolvem dados **já agregados** (requisito 2.1.1);
- **HTTP 400** com mensagem descritiva para parâmetro inválido e **HTTP 404** para empresa inexistente (seção 3.2);
- uma rota auxiliar de listagem de empresas, ou um modo de listagem em `/api/cadeia`, que inclua empresas sem operações de comércio exterior (requisito 2.1.1);
- coleção Postman com ao menos uma requisição de sucesso por rota e uma por erro previsto, com endereço base configurável (requisito 12).
 
O contrato sugerido deixa algumas questões em aberto, que este RFC resolve: quais parâmetros são obrigatórios, o que o `setorId` afeta, como tratar períodos fora da cobertura, o formato do CNPJ, o formato do corpo de erro e o que fazer com `niveis=2`.
 
## Decisão
 
**O contrato sugerido pelo case é mantido sem alteração de nomes nem de estrutura.** Nomes de rotas, parâmetros e campos continuam em português, como no enunciado. As decisões abaixo apenas preenchem lacunas. Os identificadores internos do código ficam em inglês (RFC 0001).
 
### Rotas
 
| Método e rota | Finalidade |
|---|---|
| `GET /api/visao-geral` | Indicadores, série mensal e ranking de setores |
| `GET /api/cadeia` | Cadeia produtiva (um nível a montante e um a jusante) |
| `GET /api/companies` | Rota auxiliar: lista todas as empresas do banco, inclusive as sem operações de comércio exterior |
 
Todas respondem `application/json; charset=utf-8` e declaram `export const dynamic = 'force-dynamic'`, para que nenhuma resposta seja armazenada em cache de build.
 
### `GET /api/visao-geral`
 
**Parâmetros**
 
| Parâmetro | Obrigatório | Regra | Erro se inválido |
|---|---|---|---|
| `fluxo` | sim | `exportacao` ou `importacao` (minúsculo, sem acento) | 400 |
| `anoInicio` | sim | quatro dígitos (`^\d{4}$`) | 400 |
| `anoFim` | sim | quatro dígitos; `anoFim >= anoInicio` | 400 |
| `uf` | não | uma das 27 UFs, sem diferenciar maiúsculas de minúsculas (normalizada para maiúsculas); ausente significa todas | 400 |
| `setorId` | não | formato `^S\d{2}$` e existente na tabela de setores | 400 |
 
Regras gerais de interpretação:
 
- Parâmetros repetidos (`uf=PR&uf=SC`) retornam 400, por serem ambíguos.
- Parâmetros desconhecidos são ignorados.
- Números são lidos por expressão regular antes da conversão, para rejeitar entradas como `2e3`, `2023.5` ou ` 2023`, que uma conversão numérica genérica aceitaria.
- Anos bem formados, porém fora da cobertura da base, **não geram erro**: a resposta é 200 com valores zerados, e a tela mostra o estado de resultado vazio.
 
**Semântica do `setorId` (filtro cruzado).** O enunciado define que o clique em um setor restringe **somente a série mensal**; indicadores e ranking mantêm UF, período e fluxo (seção 2.1.3). Portanto, quando `setorId` é enviado:
 
- `serieMensal` é restringida ao setor;
- `kpis` e `topSetores` **ignoram** `setorId` e refletem todo o recorte de fluxo, UF e período;
- a participação de cada setor continua sendo calculada sobre o total de todos os setores do recorte (RFC 0006).
 
**Resposta 200**
 
```json
{
  "kpis": {
    "valorTotalUsd": 1234567890.12,
    "variacaoPeriodoAnteriorPct": 12.5,
    "quantidadeEmpresas": 87
  },
  "serieMensal": [
    { "periodo": "2023-01", "valorUsd": 10234567.8 }
  ],
  "topSetores": [
    { "setorId": "S07", "nome": "Componentes metálicos", "valorUsd": 98765432.1, "participacaoPct": 8 }
  ]
}
```
 
- `variacaoPeriodoAnteriorPct` é `null` quando o período anterior está total ou parcialmente fora da cobertura da base, ou quando o total desse período é zero (RFC 0006). A API **não** devolve o motivo, e a tela mostra "Indisponível".
- `serieMensal` traz **todos os meses** de janeiro de `anoInicio` a dezembro de `anoFim`, com `valorUsd` igual a `0` nos meses sem operação.
- `topSetores` traz até 10 itens, ordenados por `valorUsd` decrescente e, em caso de empate, por `setorId` crescente.
- `participacaoPct` e `variacaoPeriodoAnteriorPct` são números em percentual (de 0 a 100 na participação), sem arredondamento. O arredondamento e o formato pt-BR são responsabilidade da tela.
- Valores monetários são números em dólares FOB, sem formatação.
 
### `GET /api/cadeia`
 
**Parâmetros**
 
| Parâmetro | Obrigatório | Regra | Erro se inválido |
|---|---|---|---|
| `cnpj` | sim | 14 dígitos, com ou sem pontuação (`.`, `/`, `-` são removidos antes da validação) | 400 |
| `niveis` | não | `1` (padrão). O valor `2` fica reservado ao diferencial; enquanto ele não estiver implementado, retorna 400 com mensagem explicativa | 400 |
 
O CNPJ **não tem o dígito verificador validado**, pois os CNPJs da base são sintéticos e inválidos de propósito (seção 3 do case). Um CNPJ bem formado que não existe na tabela de empresas retorna **404**.
 
**Resposta 200**
 
```json
{
  "empresa": { "cnpj": "99.000.010/0001-95", "razaoSocial": "Empresa Fictícia 010 Ltda.", "setorId": "S07" },
  "nos": [
    { "setorId": "S03", "nome": "Siderurgia", "nivel": -1, "quantidadeEmpresas": 14 },
    { "setorId": "S07", "nome": "Componentes metálicos", "nivel": 0, "quantidadeEmpresas": 22 },
    { "setorId": "S11", "nome": "Máquinas e equipamentos", "nivel": 1, "quantidadeEmpresas": 9 }
  ],
  "arestas": [
    { "origem": "S03", "destino": "S07", "intensidade": 0.62 },
    { "origem": "S07", "destino": "S11", "intensidade": 0.48 }
  ]
}
```
 
Regras:
 
- `empresa.cnpj` é devolvido **formatado** (`99.000.010/0001-95`), como no exemplo do case. O parâmetro de entrada aceita as duas formas.
- O setor da empresa aparece como nó de `nivel` 0. Esse nó não tem intensidade; a intensidade existe apenas nas arestas.
- **Montante (`nivel` -1):** setores que fornecem para o setor da empresa (arestas com `destino` igual ao setor da empresa). **Jusante (`nivel` 1):** setores que compram do setor da empresa (arestas com `origem` igual ao setor da empresa).
- **Um mesmo setor em dois papéis** aparece como **dois nós**, um com `nivel` -1 e outro com `nivel` 1. A direção da aresta resolve a ambiguidade: a aresta cujo `destino` é o setor da empresa liga ao nó de montante; a cuja `origem` é o setor da empresa liga ao nó de jusante. O mesmo vale para relação de um setor consigo mesmo.
- `quantidadeEmpresas` conta as empresas da base cadastradas no setor, incluindo as que não têm operações de comércio exterior.
- Nós e arestas são ordenados por intensidade decrescente e, em empate, por `setorId`, para que a resposta seja determinística.
 
### `GET /api/companies`
 
Rota auxiliar permitida pelo case.
 
```json
[
  { "cnpj": "99.000.010/0001-95", "razaoSocial": "Empresa Fictícia 010 Ltda.", "uf": "PR", "setorId": "S07" }
]
```
 
- Lista as 400 empresas do banco, ordenadas por razão social, **inclusive as sem operações de comércio exterior**.
- Sem parâmetros obrigatórios. Um parâmetro opcional `q` (busca por razão social ou CNPJ) fica reservado ao diferencial de busca.
- Esta rota alimenta o seletor da tela Cadeia produtiva. O CNPJ é devolvido formatado, e a tela envia o valor de volta a `/api/cadeia`, que o normaliza.
 
### Erros
 
**Corpo padrão de erro** (mesmo formato para 400, 404 e 500):
 
```json
{
  "codigo": "PARAMETRO_INVALIDO",
  "mensagem": "Um ou mais parâmetros são inválidos.",
  "detalhes": [
    { "parametro": "anoFim", "mensagem": "anoFim deve ser maior ou igual a anoInicio." }
  ]
}
```
 
| Situação | HTTP | `codigo` |
|---|---|---|
| Parâmetro ausente, mal formatado, repetido, fora do domínio ou `anoFim < anoInicio` | 400 | `PARAMETRO_INVALIDO` |
| `setorId` bem formado, mas inexistente | 400 | `PARAMETRO_INVALIDO` |
| `niveis=2` (ainda não suportado) | 400 | `PARAMETRO_INVALIDO` |
| CNPJ bem formado e inexistente | 404 | `EMPRESA_NAO_ENCONTRADA` |
| Falha inesperada (banco indisponível, bug) | 500 | `ERRO_INTERNO` |
 
- Os campos `mensagem` e `detalhes[].mensagem` são descritivos e em português, como o case pede ("mensagem descritiva").
- **O 500 nunca expõe detalhes internos** (SQL, stack trace, string de conexão). O erro real é registrado no log do servidor, e a tela mostra o estado de erro da API.
- Um `setorId` bem formado, porém inexistente, é tratado como parâmetro inválido (400) e não como recurso inexistente (404), porque o case reserva o 404 à empresa inexistente.
 
## Alternativas consideradas
 
| Alternativa | Por que não |
|---|---|
| **Traduzir rotas e campos para inglês** | O case permite alterar o contrato com justificativa, mas não há ganho que compense: quem avalia testa com o contrato sugerido, e a coleção Postman fica mais fácil de conferir contra o enunciado. O código interno já está em inglês |
| **Valores padrão para parâmetros ausentes** (por exemplo, `fluxo=exportacao`, último ano da base) | Deixa a API mais permissiva, mas esconde erros de chamada e acopla a API a uma escolha de padrão de tela. Os parâmetros obrigatórios são explícitos, e a tela sempre os envia. Trocar por padrões é uma mudança local em `lib/validation.ts` |
| **Duas chamadas na Visão geral** (uma para indicadores e ranking, outra para a série) | Separa limpo o efeito do filtro cruzado, mas contraria o contrato sugerido (uma rota com os três blocos) e duplica requisições em cada mudança de filtro |
| **`setorId` afetando tudo** | Contraria o enunciado, que restringe só a série mensal |
| **404 para `setorId` inexistente** | O case reserva 404 à empresa inexistente |
| **Anos fora da cobertura retornando 400** | Exigiria conhecer a cobertura na camada de validação. Retornar 200 com zeros é mais simples e consistente com o estado "resultado vazio" |
| **Campo extra com o motivo de a variação ser nula** | Seria uma alteração ao contrato sem exigência do case. Fica como melhoria futura |
| **Modo de listagem dentro de `/api/cadeia`** | Também permitido, mas mistura dois contratos de resposta em uma rota. A rota auxiliar é mais clara |
 
## Trade-offs
 
- **`kpis` e `topSetores` são recalculados no clique de um setor**, mesmo sem mudar de valor. Para o volume do case, o custo é desprezível, e o contrato fica com uma rota só. A tela pode reaproveitar o resultado anterior de `kpis` e `topSetores` se isso importar.
- **Parâmetros obrigatórios** tornam a API mais estrita: um `GET /api/visao-geral` sem parâmetros retorna 400. Isso é intencional e documentado na coleção Postman.
- **CNPJ sem validação de dígito verificador** aceita qualquer sequência de 14 dígitos; o 404 cobre o caso de não existir na base.
- **Ignorar parâmetros desconhecidos** facilita evolução do contrato, mas deixa passar erro de digitação de um parâmetro opcional (por exemplo, `Uf=PR` seria ignorado, e o filtro não aplicado). A tela sempre monta a query a partir de um objeto tipado, o que reduz o risco.
 
## Consequências
 
- `src/types/api.ts` define os tipos de resposta (`OverviewResponse`, `SupplyChainResponse`, `CompanyListItem`, `ApiError`), compartilhados entre servidor e tela.
- `src/lib/validation.ts` implementa a validação com zod, retornando o corpo de erro padrão.
- **Coleção Postman** (`postman/pin-fiep.postman_collection.json`) com a variável `{{baseUrl}}` (valor padrão `http://localhost:3000`, definido em `pin-fiep.postman_environment.json`):
  - Visão geral: sucesso completo; sucesso com `uf` e `setorId`; variação nula (período anterior fora da cobertura); 400 por `fluxo` inválido; 400 por `anoFim` menor que `anoInicio`; 400 por `uf` inválida; 400 por parâmetro obrigatório ausente.
  - Cadeia: sucesso; 400 por CNPJ mal formado; 400 por `niveis=2`; 404 por CNPJ inexistente.
  - Empresas: sucesso, com asserção de que a lista inclui empresas sem operações.
  - Cada requisição inclui testes do Postman que verificam o código HTTP e a forma da resposta.
- O README lista as decisões deste RFC como "preenchimento de lacunas do contrato sugerido", destaca que nomes e estrutura não foram alterados e explica como importar e executar a coleção.
 
## RFCs relacionados
 
- RFC 0001 — Arquitetura em camadas
- RFC 0003 — Modelo de dados e índices
- RFC 0006 — Cálculo de variação e participação
- RFC 0009 — Estratégia de testes
 