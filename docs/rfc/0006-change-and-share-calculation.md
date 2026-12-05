# RFC 0006 — Cálculo de variação e participação

- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)

## Contexto

A tela Visão geral tem regras de cálculo que o enunciado define com precisão (seção 2.1.3) e que são fáceis de errar:

1. **Variação percentual** em relação ao período anterior **de mesma duração**.
2. A variação é **nula** (exibida como "indisponível") quando o período anterior estiver **total ou parcialmente fora da cobertura da base**, ou quando o **total desse período for zero**.
3. A **participação percentual** de cada setor é calculada sobre o **total de todos os setores no recorte filtrado**, e não sobre o total dos 10 exibidos.
4. O **filtro cruzado** por setor restringe **somente a série mensal**; indicadores e ranking mantêm UF, período e fluxo.
5. A **série mensal** apresenta **todos os meses** do intervalo, com zero ou lacuna explícita nos meses sem operação.
6. A **quantidade de empresas** é a de empresas com operação no período.

Os dados cobrem de janeiro de 2021 a dezembro de 2025 (seção 3). A divisão entre SQL e TypeScript segue o RFC 0001: somas, contagens e agrupamentos ficam no SQL (repository); decisões e cálculos de negócio ficam no service.

## Decisão

### Definições

Seja `startYear` e `endYear` o período selecionado, e `n = endYear - startYear + 1` sua duração em anos.

- **Período atual:** de janeiro de `startYear` a dezembro de `endYear`.
- **Período anterior:** os `n` anos imediatamente anteriores, de janeiro de `startYear - n` a dezembro de `startYear - 1`.
- **Recorte:** o conjunto de operações que satisfazem `flow` e, se informada, `state`. O `sectorId` do filtro cruzado **não** faz parte do recorte de indicadores e ranking.
- **Cobertura da base:** o intervalo entre o primeiro e o último mês com dados em `foreign_trade`, **independente dos filtros** do usuário. Um recorte sem operações em um mês não é falta de cobertura: é valor zero.

### Variação percentual

```
variacao = (totalAtual - totalAnterior) / totalAnterior × 100
```

A variação é `null` se **qualquer** condição for verdadeira:

1. o período anterior **não está inteiramente contido** na cobertura da base (isto é, janeiro de `startYear - n` é anterior ao primeiro mês coberto, ou dezembro de `startYear - 1` é posterior ao último mês coberto);
2. `totalAnterior` é zero.

Casos com a base atual (jan/2021 a dez/2025):

| Seleção | Período anterior | Resultado |
|---|---|---|
| 2024 a 2025 (`n = 2`) | 2022 a 2023 | Calculável |
| 2022 a 2022 (`n = 1`) | 2021 | Calculável |
| 2023 a 2025 (`n = 3`) | 2020 a 2022 | **Nula**: 2020 está fora da cobertura (parcialmente fora) |
| 2021 a 2021 | 2020 | **Nula**: totalmente fora |
| Qualquer, com `totalAnterior = 0` no recorte (por exemplo, UF sem exportações naquele período) | Dentro da cobertura | **Nula**: divisão por zero |
| `totalAtual = 0` e `totalAnterior > 0` | Dentro da cobertura | `-100`, que é um valor válido, não nulo |

Observações:

- O resultado **não é arredondado** na API. A tela formata com o padrão pt-BR (por exemplo, `+12,5%`).
- A API devolve `null`, sem o motivo. A tela exibe "Indisponível", com um texto de apoio que cobre as duas causas ("período anterior fora da cobertura da base ou sem valor para comparação").
- A comparação de cobertura é feita em granularidade mensal (`make_date(year, month, 1)`), não só anual, para continuar correta se a base mudar e passar a começar ou terminar no meio de um ano.
- Os valores são assumidos não negativos (restrição `CHECK` do RFC 0003). Se isso mudar, a fórmula precisa ser revista.

### Participação percentual

```
participacao(setor) = valorDoSetor / totalDeTodosOsSetores × 100
```

- `totalDeTodosOsSetores` é a soma de **todos** os setores no recorte (fluxo, UF e período atual), mesmo os que não aparecem no top 10.
- Esse total é igual a `kpis.totalValueUsd`. Essa igualdade é uma **invariante** usada nos testes (RFC 0009).
- A soma das participações exibidas é, em geral, **menor que 100%**, porque o ranking mostra só 10 setores. Não há renormalização.
- Se o total for zero (recorte vazio), não há setores no ranking, então não há divisão por zero.
- O ranking ordena por valor decrescente e, em empate, por `sectorId` crescente, para ser determinístico. O empate na 10ª posição não alterna entre execuções.
- Só aparecem setores com ao menos uma operação no recorte. Setores sem operações não entram como zero.

### Série mensal

- O repository devolve apenas os meses com operação (`GROUP BY year, month`).
- O service gera a lista completa de `startYear-01` a `endYear-12` (de 12 a 60 pontos) e preenche **zero** nos meses sem operação. O formato do período é `AAAA-MM`.
- Com `sectorId`, o repository restringe só esta consulta. Sem `sectorId`, a série reflete o recorte completo.
- Meses sem operação aparecem como zero, e não como lacuna, para que a tela não precise distinguir "sem dado" de "sem operação".

### Quantidade de empresas

Quantidade de CNPJs distintos com ao menos uma operação no **período atual** e no recorte (fluxo e UF). Uma empresa com várias operações conta uma vez. Uma operação com valor zero ainda conta como operação, porque o enunciado diz "com operação no período".

### Divisão entre repository e service

**Repository (`overview.repository.ts`)** devolve apenas agregados, em consultas com parâmetros vinculados:

1. **Totais e empresas (uma consulta, uma varredura):** `SUM` do valor no período atual e no anterior, com `FILTER`, e `COUNT(DISTINCT cnpj)` no atual:

   ```sql
   SELECT
     COALESCE(SUM(fob_value_usd) FILTER (WHERE year BETWEEN $3 AND $4), 0)::float8 AS current_total,
     COALESCE(SUM(fob_value_usd) FILTER (WHERE year BETWEEN $5 AND $6), 0)::float8 AS previous_total,
     (COUNT(DISTINCT cnpj) FILTER (WHERE year BETWEEN $3 AND $4))::int           AS companies
   FROM foreign_trade
   WHERE flow = $1
     AND ($2::char(2) IS NULL OR state = $2)
     AND year BETWEEN $5 AND $4;
   ```

   Os parâmetros são `$1` fluxo (`flow`), `$2` UF (`state`, ou `NULL`), `$3` e `$4` início e fim do período atual, `$5` início do período anterior (`startYear - n`) e `$6` seu fim (`startYear - 1`). A cláusula `year BETWEEN $5 AND $4` limita a leitura aos dois períodos.
2. **Cobertura:** `MIN` e `MAX` de `make_date(year, month, 1)` na tabela inteira.
3. **Série mensal:** `SUM(fob_value_usd)` agrupado por `year, month`, com `setor` opcional.
4. **Ranking:** `SUM` por `sector_id` no período atual, `ORDER BY valor DESC, sector_id ASC LIMIT 10`.
5. **Total de todos os setores no recorte:** `SUM` sem `LIMIT` (ou obtido da consulta 1, `current_total`, que já é essa soma).

**Service (`overview.service.ts`)** recebe esses agregados e:

- decide se a variação é calculável e calcula o percentual;
- calcula a participação de cada item do ranking;
- completa a série com zeros;
- monta o objeto de resposta do contrato (RFC 0005).

### Tipos numéricos

O driver `pg` devolve `NUMERIC` e `BIGINT` como texto por padrão. Nesta fronteira, as somas são convertidas no SQL com `::float8`, e as contagens com `::int`. A precisão de `float8` (cerca de 15 dígitos decimais significativos) é suficiente para totais em dólares com centavos neste volume, sem risco de perda visível. A soma em si é feita em `NUMERIC` dentro do banco, antes da conversão. Essa conversão ocorre somente nos agregados, nunca linha a linha.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| **Calcular a variação e a participação no SQL** (funções de janela) | Funciona, mas as regras de nulidade ficam enterradas em `CASE` dentro de uma consulta, e testar cada caso exigiria montar dados no banco para cada um. No service, os casos são testados com números de entrada. Mudar para SQL é local ao repository, se o avaliador preferir |
| **Preencher meses vazios no SQL** (`generate_series` com `LEFT JOIN`) | Também é válido e mantém o preenchimento "no banco", mas mistura a geração de calendário com a agregação. O service faz isso com poucas linhas e teste simples |
| **Cobertura fixada em constantes** (2021 a 2025) | Mais simples, mas quebra se a base mudar. A consulta de `MIN`/`MAX` custa pouco |
| **Considerar a cobertura do recorte** (por exemplo, da UF filtrada) | Confundiria "sem operações" com "sem cobertura". O enunciado fala em cobertura **da base** |
| **Variação como `null` se `totalAtual = 0`** | O enunciado não prevê isso. `-100%` é uma informação válida |
| **Renormalizar a participação pelos 10 exibidos** | Contraria o enunciado, que pede o total de todos os setores |
| **Período anterior calculado mês a mês** (deslocamento de `n × 12` meses) | Equivalente quando o período é de anos inteiros, como ocorre aqui. A formulação por anos é mais direta |

## Trade-offs

- **Um motivo só para "indisponível".** A API não diferencia fora da cobertura de total zero. Isso simplifica o contrato, e a tela usa um texto que cobre os dois casos. Se o avaliador pedir o motivo, o service já sabe o caso e pode expor um campo adicional.
- **`float8` na saída.** É suficiente para exibição e para os testes, mas não deve ser usado para somar de novo no cliente. Toda soma acontece no banco.
- **Duas contagens do total.** O total do recorte aparece em `kpis.totalValueUsd` e como denominador da participação. Usar uma única fonte (a consulta 1) evita divergência por arredondamento ou por leitura em momentos diferentes.
- **Arredondamento na tela.** As participações exibidas podem somar 100,1 ou 99,9 por arredondamento, e isso é esperado.

## Consequências

- Os testes (RFC 0009) cobrem, no service, cada linha da tabela de casos da variação, e, no repository, os agregados com um conjunto de dados pequeno e calculável à mão.
- O README documenta as fórmulas e o tratamento de casos de borda (cobertura, divisão por zero, empates).
- Se os dados reais divergirem das premissas (valores negativos, cobertura com meses faltando no meio), este RFC é atualizado.

## RFCs relacionados

- RFC 0001 — Arquitetura em camadas
- RFC 0003 — Modelo de dados e índices
- RFC 0005 — Contrato da API
- RFC 0009 — Estratégia de testes