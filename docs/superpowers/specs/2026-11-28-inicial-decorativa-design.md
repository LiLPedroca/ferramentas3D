# Inicial decorativa com nome — desenho

28/11/2026. Aprovação do Pedro pendente. Nada é implementado antes do "comece".

## Intenção

Nova ferramenta em **Modelos personalizados**: uma placa de parede com uma **letra inicial grande** e o
**nome por cima** dela, cada um numa cor. É para o público do programa montar e imprimir a própria
placa, numa tela que qualquer leigo entenda.

A referência é a placa "inicial + nome" do MakerLab do MakerWorld (letra grossa, nome cursivo
atravessando, 2 peças em 2 placas, sem AMS). Fazemos a nossa versão, no jeito do programa, sem copiar
nomes, marca ou textos de lá.

## Objetivos (primeira versão)

- Inicial + **1 ou 2 nomes**.
- Estilos da letra: **Sólido** e **Contorno** (só a borda da letra, oca no meio).
- Fonte da letra e fonte de cada nome (as 29 fontes do programa).
- Cor de cada peça pelos **botões de cores prontas** (nada de seletor livre).
- Tamanho e posição (X/Y) de cada nome sobre a letra.
- **Pingos do i/j e letras soltas ligados** em cada nome, para cada nome ser uma peça só.
- Escolha de montagem: **Pendurar** (furo de fechadura atrás da letra) ou **Em pé** (base separada com
  rasgo onde a letra encaixa).
- Exportar 3MF (uma peça por placa) e STL; Abrir no fatiador; Calcular custo; Salvar em Meus modelos.
- Entrada nova em NOVIDADES.

## Não entra agora (versões seguintes, uma por vez)

Colmeia, Bebê, Natal, Caixa de sapato, Luz LED, Textura e Deco.

## Anti-objetivos

- Placa que não cabe na Kobra X ou que sai do fatiador com erro.
- Tela poluída, opção escondida ou botão que ainda não funciona.
- Nome que fica solto, cai do lugar ou precisa de alinhamento na mão.

## Restrições

- Mesa da Kobra X: 260 × 260 × 260 mm. **Limite de 250 mm** em X e Y para cada peça e para o conjunto
  montado. Passou disso, a tela avisa e não exporta.
- Geometria com Manifold, sempre com `comEscopo`/`guardar`; malha fechada e orientada (com testes).
- Interface em pt-BR, limpa. Release só local no PC do Pedro até ele aprovar publicar.

## Abordagens consideradas

1. **Nome encaixado num rebaixo da letra** — escolhida pelo Pedro. A letra sai com um rebaixo raso no
   formato do nome; o nome entra no lugar certo sozinho; cola opcional.
2. Nome só colado na frente — mais simples, mas alinhamento na mão e cola obrigatória.
3. Peça única com troca de cor por camada (M600) — descartada: a parte do nome fora da letra ficaria
   impressa no ar.

## Como funciona (decidido)

### Peças

- **Letra:** a inicial extrudada (Sólido) ou a borda dela com um **fundo fino** atrás (Contorno, decidido
  pelo Pedro: não é vazada). O fundo tem 4 mm (chamada minha), para caber o rebaixo de 2 mm e o furo de
  pendurar. Na face de cima, um **rebaixo**
  com o formato de (nome ∩ letra) aumentado pela folga. Atrás, se "Pendurar", furo de fechadura.
- **Nome 1** e **Nome 2:** cada um é uma peça. A parte de baixo do nome encaixa no rebaixo; o resto fica
  acima da face da letra. Onde o nome passa da borda da letra, ele só fica por cima, apoiado no que está
  encaixado.
- **Base** (só se "Em pé"): bloco com um rasgo na largura da espessura da letra + folga.

**Formato do nome (chamada minha):** uma chapa plana com a espessura do nome, impressa deitada. A parte
de baixo entra 2 mm no rebaixo; onde o nome passa da borda da letra, a chapa continua igual (fica 2 mm
abaixo da face da letra). Assim imprime sem suporte.

**Nome fora da letra (chamada minha):** se um nome não encosta na letra, a tela avisa e não exporta. Se
encosta pouco (menos de 30% da área do nome), só avisa que vai precisar de cola.

**Inicial (chamada minha):** um caractere, sempre em maiúscula; vale acento (É, Ç) e número, desde que
exista na fonte escolhida.

**Folga (chamada minha):** 0,2 mm fixa nesta versão; não usa material nem calibração.

### Impressão

Cada peça vai numa **placa própria** do 3MF (`gerar3mfVarios`), na cor escolhida. Não precisa de AMS nem
de pausas, então a tela **não** faz a pergunta "Como você vai imprimir?".

### Valores (chamada minha, ajustáveis na revisão)

| Medida | Padrão | Limites |
|---|---|---|
| Altura da letra | 200 mm | 60–250 mm |
| Espessura da letra | 20 mm | 8–40 mm |
| Borda (Contorno) | 8 mm | 4–20 mm |
| Tamanho do nome (altura do texto) | 60 mm | 15–150 mm |
| Espessura do nome | 6 mm | 3–15 mm |
| Profundidade do rebaixo | 2 mm | fixa (sempre menor que a espessura do nome e da letra) |
| Folga do encaixe | 0,2 mm (deslizante, `calcularEncaixe`) | fixa |
| Largura das pontes entre letras soltas | a do `unirIlhas` | — |

A inicial é preenchida sozinha com a primeira letra do Nome 1, mas o usuário pode trocar. Nome 2 começa
abaixo do Nome 1.

### Tela

Mesmo modelo das outras telas de modelo: controles à esquerda, prévia 3D no meio, botões de exportar.
Blocos: **Letra** (inicial, fonte, estilo, altura, espessura, cor), **Nome 1**, **Nome 2** (texto,
fonte, tamanho, posição X/Y, cor; Nome 2 liga/desliga), **Montagem** (Pendurar / Em pé). Embaixo da
prévia: medida total e número de peças.

### Registro no programa

id da tela `inicial`, título "Inicial decorativa com nome", grupo `modelos`. Seguir "Como adicionar uma
ferramenta" do AGENTS.md (index.html, TELAS, catálogo, ícone, `iniciarInicial()`, teste `inicio.test.js`)
e o tipo novo em Meus modelos.

## Fica para quem constrói

- Formato e medidas exatas do furo de fechadura e da base.
- Como o Contorno trata letras com miolo (P, A, O): a borda segue o contorno de fora e o de dentro; o
  fundo fino cobre só a área da letra (o miolo do P continua vazado).
- O que fazer quando um caractere não existe na fonte (avisar, como no Chaveiro).
- Reaproveitar o que der de `chaveiro.js` (texto → seção) e `modelos-ui.js`, sem mudar o comportamento
  das outras telas.
