# RFC 0008 — D3 com React na Cadeia produtiva
 
- **Status:** Rascunho
- **Data:** 03/12/2026 (revisado em 05/12/2026: alinhado ao RFC 0007, que padroniza o D3.js em todo o projeto)
- **Projeto:** PIN — Plataforma de Inteligência em Negócios (case Bolsista Fullstack, Sistema Fiep)
 
## Contexto
 
A tela **Cadeia produtiva** (seção 2.1.4 do case) tem requisitos próprios de visualização:
 
- setores **a montante à esquerda**, o setor da empresa **ao centro** e setores **a jusante à direita**, com a **intensidade da relação representada visualmente**;
- **um nível** a montante e **um nível** a jusante (dois níveis é diferencial);
- ao **passar o cursor** sobre um setor, **destaque das ligações** dele e **esmaecimento das demais**;
- ao **clicar**, **painel lateral** com nome do setor, nível, intensidade da relação e quantidade de empresas da base no setor;
- um mesmo setor pode ser **fornecedor e comprador**, e nesse caso é representado **em cada papel**, com **identificação visual da posição**; para o setor da empresa, a **intensidade não se aplica**;
- a visualização **deve ser implementada com D3.js** (por exemplo, `d3-sankey` ou `d3-force`). **A integração com React fica a critério do candidato e deve ser explicada no README.**
 
Além disso, valem os requisitos gerais: estados de carregamento, vazio e erro (requisito 6), uso funcional em 1.280 px (requisito 8) e acessibilidade básica com título e descrição (requisito 9). A resposta da API (RFC 0005) já entrega `nos` (com `nivel` -1, 0 ou 1) e `arestas` (com `origem`, `destino` e `intensidade`).
 
A pergunta deste RFC é: **como combinar D3 e React** para atender a essas exigências, com o D3 fazendo trabalho real, sem que os dois disputem o controle do DOM?
 
Desde a revisão de 05/12/2026, o D3.js é também a biblioteca da tela Visão geral (RFC 0007). Este RFC define o **padrão de integração** ("o D3 calcula, o React renderiza"), e os dois RFCs compartilham as mesmas primitivas: `ChartFigure` (título, descrição e tabela alternativa), `useElementWidth` (largura do contêiner), `lib/format.ts` (formatação pt-BR) e os módulos `d3-scale` e `d3-array`.
 
## Decisão
 
**O D3 calcula, o React renderiza.** O `d3-sankey` calcula a geometria (posições dos nós, larguras e curvas das ligações), e o React desenha o SVG a partir desses números e controla o estado de interação. O D3 **não faz** `d3.select` nem manipula o DOM.
 
### Divisão de responsabilidades
 
| Parte | Quem faz | Onde |
|---|---|---|
| Montar o grafo a partir da resposta da API (IDs de nó por papel, ligações) | Função pura TypeScript | `src/lib/supply-chain-graph.ts` |
| Calcular o layout (`x0`, `x1`, `y0`, `y1` dos nós, `width` e caminho das ligações) | `d3-sankey` (`sankey()` e `sankeyLinkHorizontal()`) | `useMemo` dentro de `SupplyChainGraph.tsx` |
| Escala de cor e de espessura, se necessárias | `d3-scale` | idem |
| Renderizar `<svg>`, `<rect>`, `<path>` e `<text>` | React (JSX) | `SupplyChainGraph.tsx` |
| Estado de hover e de seleção | React (`useState`) | `SupplyChainGraph.tsx` / página |
| Painel lateral | React com `Sheet` do shadcn | `SectorPanel.tsx` |
 
### Nós com um identificador por papel
 
O grafo usa um identificador **por papel**, não só por setor:
 
- montante: `up:S03`
- setor da empresa: `center:S07`
- jusante: `down:S03`
 
Assim, um setor que é fornecedor e comprador vira **dois nós** (`up:S03` e `down:S03`), e as ligações `up:S03 → center:S07` e `center:S07 → down:S03` são distintas. Isso atende à exigência de representar o setor em cada papel, e resolve outro problema: o `d3-sankey` **lança erro de "circular link"** quando o grafo tem ciclo, o que ocorreria se `S03 → S07` e `S07 → S03` usassem o mesmo nó `S03`. Com nós por papel, **o grafo é sempre acíclico** (montante → centro → jusante), inclusive quando um setor se relaciona consigo mesmo. A direção das arestas da API (RFC 0005) permite montar os identificadores sem ambiguidade.
 
### Colunas fixas
 
- A coluna de cada nó vem do `nivel` da API (-1, 0, 1), por meio de `sankey.nodeAlign(node => node.nivel + 1)`, que aceita uma função. Montante fica à esquerda, o setor da empresa ao centro e jusante à direita.
- **Casos degenerados.** O layout do `d3-sankey` calcula o espaçamento horizontal dividindo pela quantidade de colunas menos uma, o que **falha com um único nó** (divisão por zero) e **deixa o setor da empresa deslocado** se um dos lados estiver vazio. Para isso:
  - sem nenhuma ligação, **não se chama** o `sankey()`: renderiza-se só o nó central com a mensagem "Sem relações cadastradas para este setor";
  - com um lado vazio, as posições horizontais das colunas são **fixadas pelo próprio componente** (três colunas sempre) e as ligações são recalculadas com `sankey.update(graph)`, método previsto para recalcular após reposicionar nós.
 
  Esses dois casos **precisam ser validados na implementação** (testes em `tests/supply-chain-graph.test.ts`), porque a observação sobre a divisão vem da leitura do código-fonte do `d3-sankey`.
 
### Representação da intensidade
 
- A **largura da ligação** é proporcional à `intensidade` (0 a 1), e a altura do nó acompanha as larguras de suas ligações.
- **Aviso necessário na interface:** um diagrama de Sankey sugere "fluxo conservado", e aqui a intensidade **não é volume**. A legenda diz "Largura da ligação = intensidade da relação (0 a 1), não volume" e o painel mostra o valor numérico.
- Para o setor da empresa, o painel mostra "Não se aplica" na intensidade, como o enunciado pede.
- A intensidade de um nó de montante ou jusante é a da ligação dele com o setor da empresa (com um nível, há uma só).
 
### Interação
 
- **Hover:** `hoveredId` em estado React. Uma ligação está **ativa** se um de seus extremos é o nó em hover, e as demais ligações recebem opacidade baixa (esmaecimento). O nó em hover e os nós conectados ficam em destaque. A transição é de **opacidade por CSS** (`transition`), sem `d3-transition`.
- **Clique:** define `selectedId` e abre o painel lateral (`Sheet`) com nome do setor, **nível** ("Montante (-1)", "Setor da empresa (0)", "Jusante (+1)"), **intensidade** e **quantidade de empresas da base no setor**. Novo clique, tecla Esc ou fechar o painel desfaz a seleção.
- **Teclado e leitor de tela:** cada nó é um elemento focável (`tabIndex={0}`, `role="button"`, `aria-label` com nome, posição e intensidade). O foco equivale ao hover, e Enter ou Espaço equivalem ao clique.
- **Papel do setor sem depender de cor:** os títulos das colunas ("Fornecedores (montante)", "Setor da empresa", "Compradores (jusante)") e um rótulo curto em cada nó ("fornece" ou "compra") identificam a posição, além da cor e da coluna.
 
### Renderização e responsividade
 
- O componente é um **Client Component** (`"use client"`). O cálculo do `d3-sankey` é puro (não usa DOM), então roda igual no servidor e no cliente, sem divergência de hidratação.
- A largura vem do hook compartilhado `useElementWidth` (`ResizeObserver`, o mesmo da Visão geral, RFC 0007), e a **extensão do `sankey()`** é calculada a partir dela. O texto mantém o tamanho em pixels em qualquer largura. A altura depende do maior número de nós em uma coluna. Os rótulos ficam **fora** dos retângulos: à esquerda dos nós de montante, à direita dos de jusante e sobre ou sob o nó central, com margens reservadas.
- O layout é recalculado quando a **resposta da API** ou a **largura** mudam (`useMemo` com essas dependências), e **não** a cada hover. Como a resposta chega do cliente depois da montagem, o primeiro render é o estado de carregamento, e a largura já está medida quando o diagrama aparece.
- Abaixo de uma largura mínima (a definir na implementação), o diagrama rola na horizontal dentro do próprio contêiner em vez de comprimir os rótulos. O requisito é de uso funcional em 1.280 px.
 
### Acessibilidade (requisito 9)
 
- Uso do componente compartilhado `ChartFigure` (RFC 0007): `<figure>` com `<figcaption>` (título) e uma descrição (`aria-describedby`) como "Cadeia produtiva do setor Componentes metálicos: 3 setores fornecedores e 4 compradores".
- O `<svg>` usa `role="group"` com `aria-labelledby`, e **não** `role="img"`, porque `role="img"` esconde os filhos interativos das tecnologias assistivas.
- Uma **tabela alternativa** (visualmente oculta ou recolhível) lista as relações com origem, destino e intensidade.
- O contraste das cores dos nós e do texto deve ser verificado (mínimo de 4,5:1 para texto).
 
### Estados da tela
 
Carregamento (`Skeleton` do tamanho do gráfico), erro da API (`Alert` com "Tentar novamente"), lista de empresas vazia, empresa sem relações (mensagem acima) e 404 (empresa inexistente, por exemplo, em um link antigo) são tratados em `CompanySelect.tsx` e na página, antes de chamar o componente do grafo.
 
## Evidências e pesquisa
 
- **React e D3 disputam o controle do DOM, e a divisão deve ser explícita.** Um artigo da Smashing Magazine sobre a integração apresenta abordagens que variam em quanto controle se dá ao D3 e conclui com uma regra: React e D3 **nunca devem compartilhar o controle do DOM**. Fonte: <https://www.smashingmagazine.com/2018/02/react-d3-ecosystem/>
- **Três formas comuns de integrar.** Uma delas deixa o React renderizar o `<svg>` e o D3 fazer o resto; outra usa o D3 por seus métodos próprios (escalas, eixos, projeções) enquanto o React gerencia o estado e atualiza o DOM. Esta segunda é a que adotamos. Fonte: <https://levelup.gitconnected.com/react-d3-rendering-a-map-5e006b2f4895>
- **O `d3-sankey` lança erro em grafos com ciclo** (a mensagem é "circular link"), aceita `nodeId` e `nodeAlign` customizados e tem o método `update`, previsto para recalcular após reposicionar nós. Verificado no código-fonte e no README da biblioteca, em uma cópia espelhada. Existe um *fork* (`d3-sankey-circular`) que suporta ciclos, mas ele não é necessário com nós por papel. Repositório oficial: <https://github.com/d3/d3-sankey>
 
**Limite da evidência.** As fontes de integração são artigos gerais, e não a documentação oficial do React ou do D3; elas sustentam a prática, não uma regra normativa. O comportamento do `d3-sankey` em casos degenerados vem da leitura do código e **não foi executado** neste projeto.
 
## Alternativas consideradas
 
| Alternativa | Por que não |
|---|---|
| **D3 controla o DOM dentro de um `ref`** (`useRef` e `useEffect` com `d3.select`) | Funciona e é comum, mas a interação (hover, seleção, painel) fica espalhada entre callbacks do D3 e estado do React, com risco de dessincronia. É mais difícil de testar sem navegador e de manter um estado único |
| **Layout próprio com `d3-scale` e `d3-shape`, sem `d3-sankey`** | Em um grafo em estrela (tudo se liga ao setor da empresa) não há cruzamentos para o Sankey resolver, e um layout manual seria simples e totalmente previsível, inclusive nos casos degenerados. É a alternativa principal e o plano de contingência se a proteção dos casos degenerados ficar complicada. Preferimos o `d3-sankey` porque o enunciado o cita e porque o diferencial de **dois níveis** (cinco colunas, sem estrutura em estrela) se beneficia do layout |
| **`d3-force`** | Posições dependem de simulação e não garantem as colunas fixas (montante, centro, jusante) exigidas. Seria preciso restringir as posições em x, anulando a vantagem |
| **Biblioteca de grafos pronta** (por exemplo, React Flow) | O enunciado exige D3.js para essa visualização |
| **Gráfico Sankey de Recharts ou ECharts** | Idem: o case exige D3, e o controle fino de hover e painel seria mais difícil |
| **Canvas no lugar de SVG** | Ganho de desempenho irrelevante para dezenas de nós, e perde-se foco, rótulos e acessibilidade nativos do SVG |
 
## Trade-offs
 
- **O D3 fica "só" com o layout.** Quem esperar `d3.select` e `enter/update/exit` pode estranhar. Em troca, o React tem um estado único, o código de renderização é declarativo e a lógica de montagem do grafo é uma função pura, testável sem navegador. O README deve explicar essa divisão, como o case pede.
- **`d3-sankey` para uma estrela.** Há pouco benefício de layout com um nível, e os casos degenerados exigem proteção. O custo é de poucas linhas, e a vantagem aparece no diferencial de dois níveis.
- **Sankey sugere conservação de fluxo.** O aviso na legenda reduz o risco de leitura errada, mas não elimina. A alternativa seria um diagrama de ligações com espessura sem a estética de fluxo.
- **Largura medida com `ResizeObserver`.** O texto mantém o tamanho em pixels, mas o layout é recalculado quando o contêiner muda de largura. O cálculo é leve (dezenas de nós), e o hover não dispara recálculo. A alternativa de um `viewBox` fixo evitaria o `ResizeObserver`, mas encolheria os rótulos em contêineres estreitos e deixaria a Cadeia fora do padrão da Visão geral.
- **Dois nós para um mesmo setor** ocupam mais espaço, o que é exigido pelo enunciado ("representado em cada papel").
 
## Consequências
 
- Dependências: as mesmas do RFC 0007 (`d3-scale`, `d3-shape`, `d3-array` e `d3-sankey`, com os tipos `@types/*`). Instalam-se só os módulos usados, e não o pacote `d3` completo. A Cadeia usa `d3-sankey`, `d3-scale` e `d3-array`.
- Arquivos: `src/lib/supply-chain-graph.ts` (função pura que converte a resposta da API em nós e ligações por papel), `src/components/supply-chain/SupplyChainGraph.tsx`, `SectorPanel.tsx` e `CompanySelect.tsx`. Reaproveita `src/components/charts/ChartFigure.tsx`, `src/hooks/useElementWidth.ts` e `src/lib/format.ts`, definidos no RFC 0007.
- Testes (RFC 0009), em `tests/supply-chain-graph.test.ts` (sem banco): setor repetido nos dois papéis gera dois nós; o grafo não tem ciclos mesmo com um setor ligado a si mesmo; casos de nenhum, só montante e só jusante.
- Para o diferencial de **dois níveis**, a função de montagem passa a gerar nós `up2:`, `up:`, `center:`, `down:` e `down2:`, e o `nodeAlign` usa o `nivel` de -2 a 2. O contrato da API (RFC 0005) já prevê `niveis=2`.
- **A validar na implementação:** os dois casos degenerados do layout, a legibilidade em 1.280 px com 8 ou mais nós por coluna, e o comportamento do hover por teclado.
- O README explica a integração em um parágrafo ("o D3 calcula, o React renderiza") e aponta para este RFC.
 
## RFCs relacionados
 
- RFC 0001 — Arquitetura em camadas
- RFC 0005 — Contrato da API
- RFC 0007 — Biblioteca de gráficos (D3.js em todo o projeto)
- RFC 0009 — Estratégia de testes
 