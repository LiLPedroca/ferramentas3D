# Inicial decorativa com nome — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou
> superpowers:executing-plans para executar tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** nova tela "Inicial decorativa com nome": letra grande + 1 ou 2 nomes encaixados num rebaixo,
cada peça numa placa do 3MF, sem AMS.

**Arquitetura:** a geometria fica num módulo novo `src/renderer/modelos/inicial.js` (Manifold, testado no
Node). A tela `src/renderer/inicial-tela.js` segue o modelo de `palavras-tela.js` e usa
`modelos-acoes.js` e `modelos-ui.js`. O 3MF sai por `gerar3mfVarios`, com uma placa por peça.

**Tecnologia:** Electron, Manifold (WASM), opentype.js, three.js, vitest.

**Desenho:** `docs/superpowers/specs/2026-11-28-inicial-decorativa-design.md` (leia junto).

## Restrições globais

- **Só começar depois de o Pedro dizer "comece".**
- Interface em pt-BR, limpa, sem botão que não funciona. Cores só pelos botões de `CORES_PRONTAS`.
- Limite de 250 mm em X e Y para cada peça e para o conjunto montado; acima disso, aviso e exportação
  bloqueada.
- Manifold: tudo dentro de `comEscopo(M, (guardar) => …)`, cada objeto passado por `guardar`.
- Malhas fechadas e orientadas: use o `conferirFechada` de `tests/chaveiro.test.js` (copie para o teste
  novo).
- Arquivos UTF-8 sem BOM; não editar pelo PowerShell.
- Versão: minor nova (0.82.0). Instalador **só local** (`npm run dist`), **sem release no GitHub**.
- Commitar só os arquivos mudados, na branch `electron`.

## Pontos de atenção na revisão

1. Nome com letra que não existe na fonte (ex.: "Ç" em fonte sem esse caractere): a mensagem do
   `secaoDoTexto` deve aparecer, sem travar a tela. → teste na Tarefa 2.
2. Nome todo fora da letra: erro "O nome 1 não encosta na letra. Mude a posição." e sem peças. → Tarefa 2.
3. Inicial com acento e minúscula ("é" → "É"): gera normalmente. → Tarefa 1.
4. Letra no máximo (250 mm) + nome comprido passando da borda: o conjunto passa de 250 mm → aviso e
   `cabe: false`. → Tarefa 3.
5. Nome 2 desligado ou vazio: só 2 peças (letra + nome 1) no 3MF. → Tarefa 3.

---

### Tarefa 1: Letra (validação, Sólido, Contorno com fundo)

**Arquivos:**
- Criar: `src/renderer/modelos/inicial.js`
- Teste: `tests/inicial.test.js`

**Interfaces:**
- Produz:
  - `PADRAO_INICIAL`: `{ inicial: "", estilo: "solido", fonteLetra: "LilitaOne", altura: 200, espessura: 20, borda: 8, corLetra, montagem: "pendurar", nomes: [{ texto: "Pedro", fonte: "Pacifico", tamanho: 60, espessura: 6, x: 0, y: -10, cor, ligado: true }, { texto: "", fonte: "Pacifico", tamanho: 40, espessura: 6, x: 0, y: -60, cor, ligado: false }] }` (cores pelos `HEX` de `cores-prontas.js`: letra azul, nomes branco).
  - `LIMITES_INICIAL`: `{ altura: [60, 250], espessura: [8, 40], borda: [4, 20], tamanho: [15, 150], espessuraNome: [3, 15], posicao: [-150, 150] }`.
  - `REBAIXO = 2`, `FUNDO = 4`, `FOLGA = 0.2`, `MAXIMO = 250` (mm).
  - `validarOpcoesInicial(entrada) -> opcoes` (lança `Error` em pt-BR com o nome do campo).
  - `secaoDaLetra(M, guardar, fonte, o) -> CrossSection` com altura `o.altura`, centrada em (0, 0).

- [ ] **Passo 1: testes que falham**

```js
it("inicial vazia vem do nome 1, em maiúscula", () => {
  expect(validarOpcoesInicial({ inicial: "", nomes: [{ texto: "érica" }] }).inicial).toBe("É");
});
it("inicial com mais de um caractere é recusada", () => {
  expect(() => validarOpcoesInicial({ inicial: "AB" })).toThrow(/Inicial/);
});
it("altura fora do limite é recusada", () => {
  expect(() => validarOpcoesInicial({ altura: 260 })).toThrow(/Altura da letra/);
});
it("letra sólida: malha fechada, altura 200 e espessura 20", () => { /* gerarInicial, peça "Letra": caixa Y = 200 ± 0,5; Z = 20 */ });
it("contorno: volume menor que o sólido e fundo de 4 mm", () => { /* volume(contorno) < volume(sólido); na metade da letra, Z mínimo do miolo = 0 e topo do fundo = 4 */ });
it("contorno de P mantém o miolo vazado", () => { /* ponto no meio do buraco do P: fora da seção */ });
```

- [ ] **Passo 2:** `npx vitest run tests/inicial.test.js` → falha (módulo não existe).
- [ ] **Passo 3:** implementar `validarOpcoesInicial` e `secaoDaLetra`. Use `secaoDoTexto` de
  `chaveiro.js` e escale para a altura pedida. No Contorno, a borda é `letra − letra.offset(−borda)`
  extrudada na espessura, mais `letra` extrudada em `FUNDO`. Exporte também
  `gerarInicial(M, fontes, entrada)`, por enquanto só com a peça Letra (o formato de saída está na
  Tarefa 3).
- [ ] **Passo 4:** `npx vitest run tests/inicial.test.js` → passa.
- [ ] **Passo 5:** commit `feat: geometria da letra da Inicial decorativa`.

### Tarefa 2: Nomes e rebaixo

**Arquivos:** modificar `src/renderer/modelos/inicial.js`, `tests/inicial.test.js`.

**Interfaces:**
- Consome: `secaoDaLetra`, `REBAIXO`, `FOLGA`.
- Produz: `secaoDoNome(M, guardar, fonte, nome) -> CrossSection`, com altura do texto = `nome.tamanho`,
  centro em (`nome.x`, `nome.y`) e ilhas ligadas por `unirIlhas(M, guardar, s, 2.4)`.

Regras:
- Peça do nome: chapa plana com `espessura` do nome, apoiada em Z = `espessuraDaLetra − REBAIXO`.
- Rebaixo na letra: `(nome ∩ letra).offset(FOLGA / 2)`, cortado de `espessuraDaLetra − REBAIXO` até o
  topo. No Contorno, a interseção é com a área da letra inteira, porque o fundo também recebe o rebaixo.
- Se `area(nome ∩ letra) === 0`: erro `O nome N não encosta na letra. Mude a posição.`.
- Se for menor que 30% da área do nome: aviso `O nome N encosta pouco na letra: use cola.`.

- [ ] **Passo 1: testes que falham**

```js
it("nome ligado vira uma peça só (pingo do i unido)", () => { /* texto "Lili": peça "Nome 1" com 1 componente (decompose) */ });
it("rebaixo: o nome entra 2 mm na letra com folga de 0,2", () => { /* Z mínimo do Nome 1 = espessura − 2; área do rebaixo ≈ área(nome∩letra) + perímetro·0,1 (±5%) */ });
it("nome fora da letra é recusado", () => { expect(() => gerar({ nomes: [{ texto: "Ana", x: 140, y: 140 }] })).toThrow(/não encosta na letra/); });
it("nome que encosta pouco gera aviso de cola", () => { /* avisos contém "use cola" */ });
it("caractere que a fonte não tem dá mensagem clara", () => { /* toThrow(/A fonte não tem o caractere/) */ });
```

- [ ] **Passo 2:** rodar → falha.
- [ ] **Passo 3:** implementar `secaoDoNome`, o rebaixo e as peças "Nome 1" e "Nome 2" no `gerarInicial`.
- [ ] **Passo 4:** rodar → passa.
- [ ] **Passo 5:** commit `feat: nomes encaixados na Inicial decorativa`.

### Tarefa 3: Montagem, limites e 3MF

**Arquivos:** modificar `src/renderer/modelos/inicial.js`, `tests/inicial.test.js`.

**Interfaces:**
- Produz: `gerarInicial(M, fontes, entrada) -> { partes: [{ nome, cor, malha }], caixa: { min, max }, cabe: boolean, avisos: string[], opcoes }`.
  `fontes` é um `Map` de id → fonte do opentype. `caixa` é o conjunto montado. As peças são
  "Letra", "Nome 1", "Nome 2" (se estiver ligado e com texto) e "Base" (se a montagem for "empe").
  Cada malha vem de `malhaDoSolido`.
- Produz: `objetosDoInicial(partes) -> objetos` no formato de `gerar3mfVarios`: placa `i` para a
  peça `i`, cada geometria levada para a origem.

Regras:
- **Pendurar:** furo de fechadura atrás da letra (face Z = 0), no centro em X, a 15% da altura abaixo do
  topo. Medidas: cabeça Ø 9 mm, rasgo de 4,5 × 10 mm para cima, profundidade 5 mm, e uma câmara de
  Ø 9 × 10 mm a 2,5 mm de profundidade. Medidas e formato exatos ficam para quem constrói. No Contorno,
  o furo fica numa parte da borda e precisa caber nela; se não couber, aviso
  `Sem espaço para o furo: use a base.`.
- **Em pé:** peça "Base" de `espessura + 2·8` mm de profundidade, 60% da largura da letra e 12 mm de
  altura, com um rasgo de `espessura + 0,2` mm de largura e 8 mm de fundo.
- **Limite:** `cabe = false` se uma peça ou o conjunto (`caixa`) passar de 250 mm em X ou Y. Nesse caso
  entra o aviso `A placa passou de 250 mm e não cabe na Kobra X. Diminua a letra ou o nome.`.

- [ ] **Passo 1: testes que falham**

```js
it("todas as peças são malhas fechadas", () => { /* Sólido e Contorno, pendurar e em pé: conferirFechada em cada parte */ });
it("pendurar: a letra tem o furo atrás", () => { /* volume(pendurar) < volume(sem furo); nenhuma peça Base */ });
it("em pé: há peça Base com rasgo da espessura + 0,2", () => {});
it("passou de 250 mm: cabe=false e aviso", () => { /* altura 250, nome "Maximiliano" tamanho 150 */ });
it("nome 2 desligado: 2 peças; 3MF com 2 placas", () => { /* gerar3mfVarios(objetosDoInicial(partes)) → unzip, 2 placas */ });
```

- [ ] **Passo 2:** rodar → falha.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `npm test` (a suíte toda) → passa.
- [ ] **Passo 5:** commit `feat: montagem, limite da mesa e 3MF da Inicial decorativa`.

### Tarefa 4: Tela e registro no programa

**Arquivos:**
- Criar: `src/renderer/inicial-tela.js` (modelo: `palavras-tela.js`).
- Modificar:
  - `src/renderer/index.html`: `<main class="tela oculta pagina" id="tela-inicial">`.
  - `src/renderer/shell.js` (`TELAS`).
  - `src/core/ferramentas.js`: `{ id: "inicial", grupo: "modelos", titulo: "Inicial decorativa com nome", descricao: "Letra grande com o nome encaixado, em peças sem AMS.", categoria: "Modelos personalizados", disponivel: true, tela: "inicial" }`, logo depois do chaveiro.
  - `src/renderer/icones.js`.
  - `src/renderer/app.js` (`iniciarInicial()`).
  - `src/core/projeto.cjs`: `TIPOS.inicial = "Inicial decorativa com nome"`.
  - `src/core/novidades.js`: entrada `inicial-nova`, versão `0.82.0`, tela `inicial`.
  - `src/renderer/styles.css`, se precisar.
  - `package.json`: versão `0.82.0`.
- Teste: `tests/inicio.test.js` (incluir `inicial`), `tests/html-ids.test.js` (deve continuar
  passando), `tests/projeto.test.js` (tipo `inicial` aceito).

Tela: controles à esquerda em blocos:
- **Letra:** inicial, fonte (`escolherFonte`), estilo Sólido/Contorno, altura, espessura, borda (só no
  Contorno), cor (`criarPaleta`).
- **Nome 1** e **Nome 2:** texto, fonte, tamanho, posição X/Y, espessura, cor. O Nome 2 tem um
  liga/desliga.
- **Montagem:** Pendurar / Em pé.

No meio, a prévia 3D (`previa3d`, com as peças montadas e nas cores escolhidas). Embaixo da prévia, a
linha `L × A × E mm · N peças`. Os avisos usam `mostrarAviso`.

Botões: Salvar 3MF, Salvar STL (todas as peças lado a lado), Abrir no fatiador, Calcular custo, Salvar em
Meus modelos. Para reabrir pelo Meus modelos, usar `registrarAbridor("inicial", …)`. **Sem a pergunta
de AMS.** Todos ficam desabilitados enquanto não há peça pronta ou com
`cabe === false`. A geração usa espera curta (`agendar`) e o contador `geracao`, como em `palavras-tela.js`.

- [ ] **Passo 1:** incluir `inicial` em `tests/inicio.test.js` e o tipo em `tests/projeto.test.js` → falha.
- [ ] **Passo 2:** implementar o registro e a tela.
- [ ] **Passo 3:** `npm test` → passa.
- [ ] **Passo 4:** captura com pasta de dados temporária. O roteiro preenche "Pedro", liga o Nome 2
  "Ana" e espera a prévia. Confira o PNG (sem a janela "Vamos começar?"), também no tema escuro e em
  Contorno + Em pé.

```powershell
$env:FERRAMENTAS_DADOS="$env:TEMP\f3d-inicial"; $env:FERRAMENTAS_ABA="inicial"; $env:FERRAMENTAS_CAPTURA="$env:TEMP\f3d-inicial\tela.png"; npm start
```

- [ ] **Passo 5:** commit `feat: tela Inicial decorativa com nome (v0.82.0)`.

### Tarefa 5: Conferência no fatiador e instalador local

- [ ] **Passo 1:** salvar o 3MF padrão (com `FERRAMENTAS_SALVAR_DESTINO`) e fatiar pela linha de comando
  (AGENTS.md, seção 3). Deve sair um `plate_N.gcode` por peça, sem erro e sem `M600`.
- [ ] **Passo 2:** `npm run dist` → `release/ProgramaFerramentas3D-Setup-0.82.0.exe`. **Não** publicar no
  GitHub.
- [ ] **Passo 3:** adicionar ao `CONTEXTO.md` uma seção curta da v0.82.0: o que mudou, o que foi
  conferido e o que falta (impressão real, encaixe de verdade). Fazer o commit.
