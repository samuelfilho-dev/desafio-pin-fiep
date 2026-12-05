# RFC 0007 — Biblioteca de gráficos da Visão geral (Colocar D3 também na visão geral)
 
- **Status:** Rascunho
- **Data:** 03/12/2026
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
O requisito 5 do case dá **livre escolha** da biblioteca da Visão geral (D3.js, Apache ECharts, Recharts, Nivo ou outra de código aberto) e exige que a escolha seja **justificada no README**. A tela precisa de:
 
- uma **série mensal** do valor no período, com todos os meses do intervalo, inclusive os de valor zero (seção 2.1.3);
- um **ranking dos 10 setores** de maior valor com a participação percentual;
- **filtro cruzado**: o clique em um setor do ranking restringe somente a série mensal, e um novo clique desfaz o filtro (seção 2.1.3);
- **estados de interface** de carregamento, vazio e erro (requisito 6);
- **formatação pt-BR**, com abreviação de valores grandes (por exemplo, `US$ 1,2 bi`) (requisito 7);
- uso funcional em **1.280 px** (requisito 8);
- **acessibilidade básica**: contraste adequado e rótulos acessíveis nos gráficos, com título e descrição (requisito 9).
 
Como diferenciais, o case cita transições animadas sem prejudicar a leitura, exportação em CSV de cada gráfico e Tailwind CSS (seção 2.2).
 
Restrições do projeto já decididas: Next.js com App Router e TypeScript (obrigatório), Tailwind CSS e shadcn/ui no projeto (conversa anterior), e a tela **Cadeia produtiva** com D3.js obrigatório (RFC 0008).
 
## Decisão
 
Usar **Recharts**, por meio dos componentes de gráfico do **shadcn/ui** (`npx shadcn@latest add chart`), com estes gráficos:
 
| Elemento | Gráfico | Observações |
|---|---|---|
| Evolução mensal | Linha ou área (`LineChart` / `AreaChart`), eixo X em `AAAA-MM`, uma série | Todos os meses do intervalo, com zero explícito (RFC 0006). Com `setorId` ativo, o título indica o setor filtrado |
| Top 10 setores | Barras horizontais (`BarChart` com `layout="vertical"`) | Rótulo com o valor abreviado e a participação. Clique em uma barra alterna o filtro cruzado |
 
### Como atender cada requisito
 
- **Acessibilidade (requisito 9).** Cada gráfico fica em um `<figure>` com `<figcaption>` visível (**título**) e um parágrafo de **descrição** (`aria-describedby`) que resume o conteúdo, por exemplo: "Evolução mensal das exportações de PR em 2023–2025. Pico em 2024-08, com US$ 12 mi". Os exemplos do shadcn usam a propriedade `accessibilityLayer` do Recharts, que será ativada. Além disso, **cada gráfico tem uma alternativa em tabela** (visualmente oculta ou recolhível, com `<table>` e `<caption>`), que é a forma mais confiável de dar acesso aos valores a quem usa leitor de tela.
- **Clique acessível no ranking.** Só o clique do mouse na barra não é acessível pelo teclado. O ranking terá, junto ao gráfico, uma **lista de botões** (um por setor, com `aria-pressed` indicando o filtro ativo) que aciona o mesmo estado. Assim o filtro cruzado funciona por teclado e por leitor de tela, e o teste de interface tem um alvo estável.
- **Contraste.** As cores vêm dos tokens `--chart-*` do tema do shadcn. Elas **devem ser verificadas** contra o fundo (mínimo de 4,5:1 para texto e 3:1 para elementos gráficos, conforme as diretrizes WCAG 2.1 nível AA) e ajustadas se necessário. A seleção de um setor não depende só de cor: a barra ativa também ganha contorno e o botão correspondente fica marcado.
- **Formatação pt-BR (requisito 7).** Tudo passa por `lib/format.ts`, que usa `Intl.NumberFormat('pt-BR')` com notação compacta para valores grandes, e as mesmas funções alimentam eixos, tooltips, rótulos e a tabela alternativa. Nenhum gráfico formata número por conta própria.
- **Estados (requisito 6).** Carregamento (`Skeleton` com a mesma altura do gráfico, para evitar salto de layout), vazio (mensagem quando todos os valores são zero ou o ranking está vazio) e erro (`Alert` com botão "Tentar novamente") são tratados no componente que contém o gráfico, não na biblioteca.
- **Animação (diferencial).** Usa-se a animação nativa do Recharts, que deve ser **desligada** quando o usuário tiver `prefers-reduced-motion: reduce`.
- **Exportação CSV (diferencial).** Como os dados do gráfico são o mesmo array usado pela tabela alternativa, gerar o CSV a partir dele é direto (e o formato numérico do CSV segue pt-BR ou ISO, a decidir na implementação).
- **Responsividade (requisito 8).** O `ChartContainer` do shadcn envolve o `ResponsiveContainer` do Recharts, que precisa de uma altura definida. Será usada altura fixa por gráfico, e o layout da página testado em 1.280 px.
 
## Evidências e pesquisa
 
- **O componente de gráfico do shadcn/ui é construído sobre o Recharts.** A documentação oficial afirma que o Recharts é usado por baixo, que o componente é feito para composição (os gráficos são montados com componentes do próprio Recharts) e que não há abstração própria que prenda a uma API diferente. O mesmo guia mostra o uso de `accessibilityLayer` nos exemplos e trata temas por variáveis CSS de cor (`--chart-1` e seguintes). Fonte: <https://ui.shadcn.com/docs/components/chart>
- **A documentação do shadcn registra uma atualização para o Recharts v3** (mudança na referência a variáveis de cor e a necessidade de manter altura definida no `ChartContainer`) e menciona uma nota para projetos com React 19 e Next.js 15. Ao instalar, conferir essa nota e a versão do Recharts instalada. Fonte: <https://ui.shadcn.com/docs/components/chart>
- **O Apache ECharts tem suporte nativo e mais completo a acessibilidade.** Ele gera automaticamente uma descrição do gráfico (`aria-label`) a partir do título, das séries e dos dados, e oferece padrões de textura (*decal*) como segunda codificação além da cor. Esse recurso vem **desligado por padrão**, e na versão 5 exige importar o componente `AriaComponent` de forma explícita. Fonte: <https://echarts.apache.org/handbook/en/best-practices/aria>
 
**Limite da evidência.** As fontes sustentam o que o shadcn/ui e o ECharts oferecem, mas **não comparam** as bibliotecas entre si. As afirmações sobre tamanho de pacote, desempenho com muitos pontos e facilidade de uso no React **não foram medidas** neste projeto e não são argumentos deste RFC. Com no máximo 60 pontos na série e 10 barras no ranking, o desempenho de renderização não distingue as opções.
 
## Alternativas consideradas
 
| Alternativa | Prós | Contras e motivo da rejeição |
|---|---|---|
| **Recharts via shadcn/ui (escolhida)** | API declarativa em componentes React, que combina com o resto do projeto; temas por variáveis CSS e integração visual com o restante do shadcn (`Card`, `Select`, `Skeleton`, `Alert`); poucos arquivos; `onClick` por barra para o filtro cruzado | Acessibilidade exige trabalho próprio (descrição, tabela alternativa, botões); menos recursos de acessibilidade prontos que o ECharts; customizações profundas podem exigir contornar a biblioteca |
| **Apache ECharts** | Recursos de acessibilidade integrados (descrição automática e *decal*); muitos tipos de gráfico; bom para volumes grandes | Configuração por objeto de opções, menos idiomática em React e sem integração com os componentes do shadcn; exige um *wrapper* ou integração manual com ciclo de vida do React; os recursos de acessibilidade precisam ser ativados e importados; poder além do necessário para dois gráficos simples |
| **D3.js puro** | Controle total | Muito mais código para dois gráficos simples (escalas, eixos, tooltips, responsividade, acessibilidade, tudo à mão); risco de tempo para um case com prazo e com D3 já exigido na outra tela |
| **Nivo** | Gráficos prontos sobre D3, com bom visual | Mais uma dependência e uma API própria, sem a integração com o tema do shadcn. Sem ganho claro sobre o Recharts para este escopo |
 
## Trade-offs
 
- **Acessibilidade fica por nossa conta.** O ECharts entrega descrição automática, e o Recharts não. O custo é escrever a descrição, a tabela alternativa e a lista de botões (poucas dezenas de linhas por gráfico). Em troca, esses elementos são mais **confiáveis** para leitor de tela do que um `aria-label` gerado, e são reutilizáveis para o CSV.
- **Duas fontes de verdade visuais (gráfico e lista de botões)** devem permanecer sincronizadas. Ambas leem o mesmo estado (`setorId` selecionado) e os mesmos dados da API, e o estado sobe para a página (RFC 0001), então o risco é de apresentação, não de dados.
- **Dependência do shadcn para gráficos.** O código dos componentes é copiado para o projeto (`components/ui/chart.tsx`), então a atualização do Recharts é por nossa conta. É um custo baixo para um case e evita acoplamento a uma versão do shadcn.
- **Recharts renderiza SVG.** É adequado para dezenas de pontos, como aqui. Para milhares de pontos seria preciso reavaliar (por exemplo, ECharts com canvas), e este RFC deve ser revisto nesse caso.
 
## Consequências
 
- Dependências: `recharts` e o componente `chart` do shadcn (já previstos no comando de instalação do shadcn).
- Componentes: `MonthlyChart.tsx` e `TopSectorsChart.tsx` em `src/components/overview/`, mais um componente de apoio para `<figure>`, título, descrição e tabela alternativa (por exemplo, `ChartFigure.tsx` em `src/components/shared/`). A lista de botões fica em `TopSectorsChart.tsx`.
- `lib/format.ts` concentra moeda (`US$`), compacto (`mil`, `mi`, `bi`), percentual e datas em pt-BR.
- **A validar na implementação:**
  1. se o `onClick` por barra do Recharts na versão instalada recebe o setor correto (dados no `payload`);
  2. o efeito de `accessibilityLayer` no leitor de tela, com um teste manual simples;
  3. o contraste real das cores do tema, com uma ferramenta de verificação;
  4. a nota de instalação do shadcn para React 19 e Next.js 15.
- O README resume a escolha (um parágrafo) e aponta para este RFC.
 
## RFCs relacionados
 
- RFC 0001 — Arquitetura em camadas
- RFC 0005 — Contrato da API
- RFC 0006 — Cálculo de variação e participação
- RFC 0008 — D3 com React na Cadeia produtiva
 