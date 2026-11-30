# Letreiro com frase: desenho

Data: 30/11/2026. Pedido do Pedro, depois da v0.85.0 (Inicial decorativa).

## Intenção

O Pedro vende letreiros de mesa: uma **palavra grande e grossa, em pé**, com **uma ou duas partes pequenas
em cursiva** encaixadas por cima (e às vezes uma figura, como um coração). Os clientes pedem **frases**:
"Ore e confie" (o mais pedido), "Melhor papai do mundo", "Para sempre amor" e parecidas.

Inspiração: o modelo "Letreiro com Sobreposição de Palavras" do site mafagrafos.com (variantes Papai,
Ore e Confie, Amor). Fazemos a ideia; não copiamos os modelos, nomes nem o visual do site.

Sucesso: abrir a tela, já estar em "Ore e confie", trocar o texto se precisar e mandar ao fatiador em
poucos cliques. Peça que imprime sem suporte e encaixa como a Inicial decorativa.

## Metas

- Tela nova **"Letreiro"** no grupo Modelos personalizados (catálogo `core/ferramentas.js`, id `letreiro`).
- Palavra grande: texto livre (até ~12 letras), fonte, altura, espessura, cor. As letras se encostam
  sozinhas e viram **uma peça só**.
- **Pés alinhados**: todas as letras na mesma linha de base da fonte (como texto normal). **Não** cortar
  o pé reto nem pôr barra (Pedro já imprimiu assim e fica em pé).
- Até **2 partes pequenas** (texto, fonte, tamanho, espessura, posição X/Y, giro, cor), encaixadas num
  rebaixo da palavra grande, podendo passar da borda dela. Arrastar na prévia, como na Inicial.
- **Emoji no texto** das partes pequenas: "eu te amo ❤" põe o coração na mesma linha, da altura das letras,
  grudado na frase (mesma peça). Cada emoji da lista vira uma figura do catálogo (ver Decidido).
- **Arabesco** opcional em cada parte pequena: nenhum, embaixo ou dos lados (desenhos nossos).
- **Enfeites**: o mesmo catálogo de 181 figuras + "Minha imagem" da Inicial, até 6.
- **Modelos prontos** como botões no topo do painel: "Ore e confie" (abre com este), "Melhor papai do
  mundo", "Para sempre amor". Clicar preenche textos, fontes, tamanhos e posições; depois tudo é editável.
- Impressão igual à Inicial: material PLA/PETG, preenchimento, folga do encaixe, "Imprimir com a frente
  na mesa" (Palavra / Frase / Enfeites), cada peça numa placa do 3MF, sem AMS e sem pausas.
- Salvar em Meus modelos (tipo `letreiro`), Calcular custo, Salvar STL/3MF, Abrir no fatiador.

## Fora (não fazer agora)

- Faixas coloridas por altura (troca de filamento, como o "Pietra" das fotos).
- Furo de pendurar e base separada (o letreiro fica em pé sozinho).
- Duas palavras grandes na mesma peça (uma linha só de palavra grande).
- Estilo Contorno (só Sólido, para a tela ficar simples).
- Textos de NOVIDADES (Pedro, 30/11: só testes locais por enquanto).

## Anti-metas

- Tela cheia de opções: ela tem que ser entendida por qualquer um (regra do Pedro). Sem modos escondidos.
- Copiar a cara ou os arquivos do site de referência.
- Duplicar o motor da Inicial: um conserto no encaixe tem que valer para as duas telas.

## Restrições

- Mesa da Kobra X: palavra grande até 250 mm de largura (`MAXIMO`). Se passar, a altura desce sozinha
  até caber, com o aviso "Altura ajustada para N mm para caber na mesa" (mesma regra da Inicial).
- Manifold: tudo por `comEscopo`/`guardar`; malhas fechadas e orientadas (testes).
- Cores só pelas 13 cores prontas (`criarPaleta`).
- Sem release no GitHub; instalador só no PC do Pedro.

## Jeitos considerados

1. **Ferramenta nova usando o mesmo motor da Inicial** (escolhido pelo Pedro). Separar de `modelos/inicial.js`
   o que é comum (encaixar com rebaixo e folga, `ligarSoltas`, enfeites, peso impresso, virar peças,
   `objetosDoInicial`) num módulo compartilhado; a Inicial passa a usá-lo sem mudar o resultado (os testes
   dela continuam passando); o Letreiro tem a própria geometria da palavra grande e a própria tela.
2. Modo "Palavra" dentro da Inicial: mais rápido, mas a tela mistura opções que não valem para os dois.
3. Copiar o código da Inicial: todo conserto feito duas vezes. Descartado.

## Decidido

- **Palavra grande = uma peça.** Cada letra vem da fonte na posição normal; depois a letra seguinte anda
  para a esquerda até sobrepor um pouco a anterior (como `duasLetras` da Inicial, generalizado para N
  letras), sem passar de 40% da largura dela. Mantém o Y de cada letra (pés na linha de base). Letras que
  já se tocam ficam onde estão. Acentos ligados por ponte (`unirIlhas`).
- **Encaixe** igual à Inicial: rebaixo de 2 mm na face da frente, folga ajustável (padrão 0,2 mm); a
  parte pequena tem a espessura própria (padrão 6 mm) e começa 2 mm abaixo da face; pedaços fora da
  palavra grande ganham ponte até a parte mais próxima; o que fica embaixo de outra peça é recortado.
- **Frente na mesa** ligada por padrão para as três (palavra, frase, enfeites); lembra a última escolha.
  Palavra virada: o encaixe fica aberto para a mesa e o fundo dele sai em ponte (aceito; o Pedro está
  testando a folga com a Inicial).
- **Texto da palavra grande** sai como foi digitado (ORE, Pietra): não vira maiúscula sozinho.
- **Altura** da palavra grande = da linha de base (pés) ao topo da letra mais alta, sem contar pernas
  abaixo da linha (p, g, j). O ajuste para caber em 250 mm usa a largura real.
- **Abaixo dos pés**:
  - palavra grande com perna abaixo da linha de base: aceita, com aviso "A letra p desce abaixo dos pés:
    o letreiro vai apoiar nela.";
  - partes pequenas e enfeites: o que passar da linha dos pés é cortado reto sozinho (o letreiro fica
    sempre em pé direito). Corte feito no Letreiro antes de encaixar, sem mudar a Inicial.
- **Emojis** (uns 20, mapeados para figuras do catálogo Phosphor): ❤ ♥ coração, ⭐ ★ estrela,
  ✨ brilho, ✝ cruz, 🙏 mãos orando, 🌸 🌷 flor/tulipa, 👑 coroa, ☀ sol, 🌙 lua, 🎵 🎶 nota/notas,
  ⚽ bola, 🏀 basquete, 🐾 patinha, 🐶 cachorro, 🐱 gato, 🎂 bolo, 🎁 presente, ☕ café, 🍺 chope, 🏆 troféu,
  🕊 pássaro, ☘ 🍀 trevo. A lista exata fica com quem constrói (só emojis que têm figura). Emoji fora da
  lista: aviso "Esse emoji não tem figura: …" e ele sai do texto. Variações (️, tons de pele) ignoradas.
  O emoji entra como um "glifo" do tamanho da altura das maiúsculas da fonte, com um espaço normal antes,
  e é unido ao texto (uma peça; se não encostar, ganha ponte como as outras partes soltas).
- **Arabescos**: 3 desenhos nossos (feitos com curvas no código, sem copiar de lugar nenhum). Posição por
  parte pequena: Nenhum (padrão) / Embaixo (centrado sob o texto, largura do texto) / Dos lados (um em
  cada ponta, espelhados). Unidos ao texto da parte pequena (mesma peça e cor). Escolha do desenho por 3
  botões com a miniatura.
- **Pré-visualização**: a peça montada, de frente, sobre a mesa de 260 mm, como na Inicial.
- **Abre em "Ore e confie"**.

## Padrões (minha proposta; o Pedro pode mudar)

| Campo | Padrão |
|---|---|
| Fonte da palavra grande | LilitaOne (grossa, arredondada) |
| Altura da palavra grande | 100 mm |
| Espessura da palavra grande | 20 mm |
| Fonte das partes pequenas | Pacifico |
| Espessura das partes pequenas | 6 mm |
| Cor da palavra grande | a do modelo pronto (Ore e confie: vinho/vermelho escuro pela cor pronta mais próxima) |
| Cor das partes pequenas | branco |

Modelos prontos (posições em mm a partir do centro da palavra grande; ajustar olhando a prévia):

- **Ore e confie**: grande "ORE"; pequena "e confie" atravessando o meio, um pouco à direita.
  (Os modelos prontos não usam arabesco; "Para sempre amor" pode levar "❤" se ficar bonito na prévia.)
- **Melhor papai do mundo**: grande "PAPAI"; pequena 1 "melhor" em cima à esquerda; pequena 2
  "do mundo" embaixo à direita.
- **Para sempre amor**: grande "AMOR"; pequena "para sempre" em cima, atravessando a borda de cima.

## Fica para quem constrói

- Nome exato e organização do módulo comum; manter os ids/opções salvas da Inicial.
- Ajuste fino das posições dos modelos prontos na captura de tela.
- Ícone do menu (`renderer/icones.js`).
- Testes: palavra de N letras vira uma peça; pés na mesma linha; largura > 250 mm desce a altura;
  modelos prontos geram sem erro; exportar duas vezes dá o mesmo arquivo; malhas fechadas.
