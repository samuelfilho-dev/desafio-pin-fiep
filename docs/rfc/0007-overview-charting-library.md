# RFC 0007 — Biblioteca de gráficos (D3.js em todo o projeto)

- **Status:** Rascunho
- **Data:** 03/12/2026 (revisado em 05/12/2026: a decisão passou de Recharts para D3.js, para padronizar a biblioteca nas duas telas)
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)

## Contexto

O requisito 5 do case dá **livre escolha** da biblioteca da Visão geral (D3.js, Apache ECharts, Recharts, Nivo ou outra de código aberto) e exige que a escolha seja **justificada no README**. Já a tela **Cadeia produtiva** **deve ser implementada com D3.js** (seção 2.1.4). O projeto teria, portanto, duas bibliotecas de gráficos se a Visão geral usasse outra.

A Visão geral precisa de:

- uma **série mensal** do valor no período, com todos os meses do intervalo, inclusive os de valor zero (seção 2.1.3);
- um **ranking dos 10 setores** de maior valor com a participação percentual;
- **filtro cruzado**: o clique em um setor do ranking restringe somente a série mensal, e um novo clique desfaz o filtro;
- **estados de interface** de carregamento, vazio e erro (requisito 6);
- **formatação pt-BR**, com abreviação de valores grandes (por exemplo, `US$ 1,2 bi`) (requisito 7);
- uso funcional em **1.280 px** (requisito 8);
- **acessibilidade básica**: contraste adequado e rótulos acessíveis nos gráficos, com título e descrição (requisito 9).

Como diferenciais, o case cita transições animadas sem prejudicar a leitura, exportação em CSV de cada gráfico e Tailwind CSS (seção 2.2).

Uma versão anterior deste RFC escolhia Recharts por meio do componente `chart` do shadcn/ui. A decisão foi revista para **padronizar a biblioteca**. A pergunta deste RFC passa a ser: como construir os dois gráficos da Visão geral com D3.js, de modo que as duas telas compartilhem o mesmo padrão de código, de acessibilidade e de formatação?

## Decisão

Usar **D3.js em todo o projeto**, com o padrão **"o D3 calcula, o React renderiza"** definido no RFC 0008: o D3 fornece escalas, formas e layout, e o React desenha o SVG e controla o estado. O D3 **não manipula o DOM** (sem `d3.select`, `d3-axis` ou `d3-transition`).

### Módulos D3 e onde cada um é usado

| Módulo | Uso | Tela |
|---|---|---|
| `d3-scale` | `scaleLinear`, `scaleBand` e escalas de cor | Visão geral e Cadeia |
| `d3-shape` | `line()` para o traçado da série mensal | Visão geral |
| `d3-array` | `max`, `bisector` (ponto mais próximo do cursor) e `ticks` | Visão geral e Cadeia |
| `d3-sankey` | layout do diagrama | Cadeia (RFC 0008) |
| *Não usados:* `d3-selection`, `d3-axis`, `d3-transition`, `d3-format` | Manipulam o DOM ou dependem de locale próprio | Eixos e animações são feitos em React e CSS; a formatação usa `Intl` |

### Gráficos

| Elemento | Gráfico | Observações |
|---|---|---|
| Evolução mensal | Linha com pontos (`scaleBand` ou `scalePoint` no eixo X, `scaleLinear` no Y, `line()` do `d3-shape`) | Todos os meses do intervalo, com zero explícito (RFC 0006). Os pontos mantêm visíveis os meses de valor zero. Com `sectorId` ativo, o título indica o setor filtrado |
| Top 10 setores | Barras horizontais (`scaleBand` no Y, `scaleLinear` no X) | Cada linha é um elemento focável que alterna o filtro cruzado. Rótulo com valor abreviado e participação |

### Componentes e módulos compartilhados

```
src/
├── components/
│   ├── charts/               # primitivas compartilhadas pelas duas telas
│   │   ├── ChartFigure.tsx   # <figure>, <figcaption>, descrição, tabela alternativa
│   │   ├── AxisBottom.tsx    # eixo desenhado em React a partir de scale.ticks()
│   │   ├── AxisLeft.tsx
│   │   └── ChartTooltip.tsx
│   ├── overview/{MonthlyChart,TopSectorsChart}.tsx
│   └── supply-chain/SupplyChainGraph.tsx      # RFC 0008
├── hooks/useElementWidth.ts  # largura do contêiner via ResizeObserver
└── lib/
    ├── format.ts             # pt-BR: moeda, compacto, percentual, datas
    └── charts/               # geometria pura, sem DOM e sem React
        ├── monthly.ts        # escalas e coordenadas da série
        └── ranking.ts        # escalas e barras do ranking
```

As funções de `lib/charts/` recebem dados e dimensões e devolvem números (coordenadas, larguras, ticks). Isso permite testá-las sem navegador (RFC 0009).

### Como atender cada requisito

- **Responsividade (requisito 8).** `useElementWidth` mede a largura do contêiner com `ResizeObserver`, e as escalas usam essa largura. O texto mantém o tamanho em pixels, e a geometria é recalculada quando a largura muda (via `useMemo`). Como os dados chegam do cliente depois da montagem (RFC 0001), o primeiro render é o estado de carregamento, e a largura já está medida quando o gráfico aparece. Não há divergência de hidratação.
- **Acessibilidade (requisito 9).**
  - Cada gráfico fica em `ChartFigure`: `<figure>` com `<figcaption>` visível (**título**) e um parágrafo de **descrição** ligado por `aria-describedby`, por exemplo: "Evolução mensal das exportações de PR em 2023–2025. Pico em 2024-08, com US$ 12 mi".
  - Cada gráfico tem uma **tabela alternativa** (`<table>` com `<caption>`, visualmente oculta ou recolhível), que é a forma mais confiável de dar acesso aos valores a quem usa leitor de tela. A mesma matriz de dados alimenta a tabela e o CSV (diferencial).
  - **Ranking e filtro cruzado:** como o React é dono do DOM, cada linha do ranking é um `<g role="button" tabIndex={0} aria-pressed={...}>` com `aria-label` ("Componentes metálicos, US$ 12 milhões, 8,2% do total. Filtrar a série mensal por este setor"), acionado por clique, Enter ou Espaço. O filtro funciona por teclado **sem** lista de botões paralela.
  - **Contraste.** As cores vêm de tokens CSS do tema e **devem ser verificadas** contra o fundo (mínimo de 4,5:1 para texto e 3:1 para elementos gráficos, conforme as diretrizes WCAG 2.1 nível AA). A seleção de um setor não depende só de cor: a linha ativa ganha contorno e o `aria-pressed` fica verdadeiro.
- **Formatação pt-BR (requisito 7).** Tudo passa por `lib/format.ts`, que usa `Intl.NumberFormat('pt-BR')` com notação compacta. Eixos, rótulos, tooltips e a tabela alternativa usam as mesmas funções. O `d3-format` não é usado, para que exista uma única fonte de formatação e de locale. Rótulos de mês vêm de `Intl.DateTimeFormat('pt-BR')`.
- **Rótulos do eixo X.** Com até 12 meses, todos os meses são rotulados. Com mais de 12, o rótulo é colocado em janeiro de cada ano e em meses intermediários só se houver pelo menos cerca de 48 px entre rótulos. A regra fica em `lib/charts/ticks` e é testável.
- **Estados (requisito 6).** Carregamento (`Skeleton` com a altura do gráfico, para evitar salto de layout), vazio (todos os valores zero ou ranking vazio) e erro (`Alert` com "Tentar novamente") são tratados no componente que contém o gráfico.
- **Interação do gráfico mensal.** Um retângulo transparente sobre a área do gráfico captura `pointermove`, e `d3-array` (`bisector`) encontra o mês mais próximo. O estado `activeIndex` em React controla o marcador e o tooltip.
- **Animação (diferencial).** Transições por CSS (largura das barras, opacidade), desligadas com `prefers-reduced-motion: reduce`. Sem `d3-transition`.
- **Exportação CSV (diferencial).** Gerada a partir da mesma matriz da tabela alternativa.

### Escopo e prioridade

Dado o prazo de entrega (07/12/2026, 08h), a ordem de implementação é:

1. **Essencial:** `format.ts`, `ChartFigure` com tabela alternativa, `MonthlyChart` (linha, pontos, eixos, tooltip por mouse) e `TopSectorsChart` (barras, clique e teclado) com o filtro cruzado.
2. **Se houver tempo:** navegação por setas no gráfico mensal (com região `aria-live`), CSV, transições.

Se o tempo faltar, **cortam-se recursos, não a biblioteca**. Trocar de biblioteca no meio do caminho reintroduziria a duplicidade que este RFC elimina.

## Evidências e pesquisa

- **O D3 é uma opção explicitamente aceita pelo enunciado** para a Visão geral (requisito 5), e é obrigatório na Cadeia produtiva (seção 2.1.4). Uma única biblioteca atende às duas telas.
- **React e D3 disputam o controle do DOM, e a divisão deve ser explícita.** Um artigo da Smashing Magazine sobre a integração conclui com uma regra: React e D3 **nunca devem compartilhar o controle do DOM**. Fonte: <https://www.smashingmagazine.com/2018/02/react-d3-ecosystem/>
- **Uma forma comum de integrar** é usar o D3 por seus métodos próprios (escalas, formas) enquanto o React gerencia o estado e atualiza o DOM. É a abordagem adotada. Fonte: <https://levelup.gitconnected.com/react-d3-rendering-a-map-5e006b2f4895>
- **O componente de gráfico do shadcn/ui é construído sobre o Recharts** (a documentação diz que o Recharts é usado por baixo). Por isso, o componente `chart` **deixa de ser instalado**. Fonte: <https://ui.shadcn.com/docs/components/chart>
- **O Apache ECharts oferece descrição automática do gráfico** (`aria-label` gerado a partir do título, das séries e dos dados) e padrões de textura como segunda codificação além da cor. Esse recurso vem desligado por padrão e, na versão 5, exige importar o `AriaComponent`. Ao usar D3, **abrimos mão desse recurso pronto** e o substituímos por descrição, tabela alternativa e elementos focáveis escritos por nós. Fonte: <https://echarts.apache.org/handbook/en/best-practices/aria>

**Limite da evidência.** As fontes de integração são artigos gerais, não a documentação oficial do React ou do D3. A afirmação de que `d3-axis`, `d3-selection` e `d3-transition` manipulam o DOM vem do conhecimento da API do D3 e deve ser conferida na documentação ao implementar. **Tamanho de pacote e desempenho não foram medidos.** Com no máximo 60 pontos na série e 10 barras no ranking, o desempenho de renderização não distingue as opções, e a vantagem de carregar uma biblioteca de gráficos a menos é plausível, mas não medida.

## Alternativas consideradas

| Alternativa | Prós | Contras e motivo da rejeição |
|---|---|---|
| **D3.js com React em todo o projeto (escolhida)** | Uma biblioteca e um padrão para as duas telas; um só conjunto de primitivas, formatação e acessibilidade; DOM controlado pelo React, o que dá teclado e `aria` por construção; geometria pura e testável; um único modelo mental para a apresentação ao vivo | Mais código do que com uma biblioteca de gráficos pronta (eixos, tooltip, responsividade, acessibilidade feitos à mão); risco de prazo |
| **Recharts via shadcn/ui na Visão geral e D3 na Cadeia** (decisão anterior) | Menos código na Visão geral; integração visual com o shadcn | Duas bibliotecas de gráficos, dois padrões de interação e de acessibilidade, e o clique em barra do Recharts exigia uma lista de botões paralela para ser acessível por teclado |
| **Apache ECharts na Visão geral e D3 na Cadeia** | Acessibilidade automática e muitos tipos de gráfico | Também duas bibliotecas; configuração por objeto de opções, menos idiomática em React, e poder além do necessário para dois gráficos simples |
| **Nivo** | Gráficos prontos sobre D3 | Mais uma dependência e API própria; sem ganho para este escopo, e não resolve a Cadeia, que exige D3 |
| **Usar o `d3-sankey` ou D3 só na Cadeia e SVG manual na Visão geral** | Nenhuma dependência extra na Visão geral | Reescreve escalas e geometria sem a ajuda do `d3-scale` e do `d3-shape`, e os dois gráficos ficariam fora do padrão da Cadeia |

## Trade-offs

- **Mais código, menos conveniência.** Eixos, tooltips, responsividade e acessibilidade, que uma biblioteca pronta daria parcialmente, passam a ser escritos por nós. O custo é contido pelas primitivas compartilhadas (`ChartFigure`, `AxisBottom`, `AxisLeft`, `ChartTooltip`) e pela geometria em funções puras, mas é real.
- **Risco de prazo.** Com a entrega em 07/12/2026 às 08h, construir primitivas próprias consome tempo. A mitigação é a ordem de implementação acima e a regra de cortar recursos, não a biblioteca.
- **Acessibilidade por nossa conta.** O ECharts geraria a descrição, e aqui ela é escrita. Em contrapartida, descrição escrita, tabela alternativa e elementos focáveis são mais confiáveis para leitor de tela do que um rótulo gerado, e o ranking não precisa de uma lista paralela de botões.
- **Consistência acima de conveniência.** Quem avalia vê um único padrão em todo o código, o que ajuda na etapa de alteração ao vivo sem IA: para qualquer ajuste visual existe um único caminho (`lib/charts/` para números, `components/` para SVG).
- **Reinvenção de funcionalidades.** Funcionalidades que o Recharts traria prontas (legenda, tooltip padrão, animação de entrada) não existem aqui. Só serão implementadas as que o enunciado exige ou que forem diferenciais escolhidos.
- **Módulos D3 só em ESM.** Os pacotes D3 modernos são distribuídos como módulos ES. O Next.js e o Vitest lidam com isso, mas o ambiente de teste deve ser conferido na primeira execução (RFC 0009).
- **Revisão do RFC.** Se o volume de dados crescer para milhares de pontos, o SVG deixa de ser adequado (considerar canvas), e este RFC deve ser revisto.

## Consequências

- **Dependências.** Instalar `d3-scale`, `d3-shape`, `d3-array` e `d3-sankey`, com os tipos `@types/d3-scale`, `@types/d3-shape`, `@types/d3-array` e `@types/d3-sankey`. **Remover** `recharts` e **não instalar** o componente `chart` do shadcn/ui. Se já foram instalados, desinstalar o pacote e apagar `src/components/ui/chart.tsx`. Os demais componentes do shadcn (`button`, `select`, `card`, `skeleton`, `alert`, `sheet`, `toggle-group`, `tooltip`) permanecem.
- **Arquivos.** Primitivas em `src/components/charts/`, hook em `src/hooks/useElementWidth.ts` e geometria em `src/lib/charts/`.
- **Testes (RFC 0009).** Funções de `lib/charts/` são testadas sem DOM: escalas e coordenadas da série, rótulos do eixo X, barras do ranking com os 10 setores e valor zero. Os testes de componentes e de ponta a ponta continuam sendo diferencial.
- **README.** Um parágrafo: "A Visão geral usa D3.js, a mesma biblioteca da Cadeia produtiva (exigida pelo case). Escolhemos padronizar para manter um único padrão de código e de acessibilidade", com o trade-off de maior volume de código, e um link para este RFC e para o RFC 0008.
- **A validar na implementação:** o contraste real das cores do tema; o comportamento do foco e do `aria-pressed` nas linhas do ranking com um leitor de tela (teste manual simples); o comportamento do `ResizeObserver` em 1.280 px; a compatibilidade dos módulos ESM do D3 com o Vitest.
- **RFCs afetados.** O RFC 0008 foi atualizado para usar as mesmas primitivas e a largura medida. O índice em `docs/README.md` reflete o novo título.

## RFCs relacionados

- RFC 0001 — Arquitetura em camadas
- RFC 0005 — Contrato da API
- RFC 0006 — Cálculo de variação e participação
- RFC 0008 — D3 com React na Cadeia produtiva
- RFC 0009 — Estratégia de testes