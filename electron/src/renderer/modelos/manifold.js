// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Motor de geometria Manifold (WASM, licença Apache 2.0): união, diferença e contorno de verdade.
// Na tela, os bytes do .wasm vêm do processo principal (o file:// não deixa o WASM ser baixado).
import Module from "manifold-3d";

let motor = null;

// opcoes: { wasmBinary } na tela; nos testes (Node) o próprio pacote acha o arquivo.
export function carregarManifold(opcoes = {}) {
  motor ??= (async () => {
    const extra = opcoes.wasmBinary ? { wasmBinary: opcoes.wasmBinary, locateFile: () => "manifold.wasm" } : {};
    const M = await Module(extra);
    M.setup();
    return M;
  })().catch((erro) => {
    motor = null;
    throw erro;
  });
  return motor;
}

// Na tela: os bytes do .wasm vêm do processo principal (canal modelos:wasm).
let motorTela = null;
export function motorDaTela() {
  motorTela ??= (async () => {
    const resposta = await window.modelos.lerMotor();
    if (!resposta.ok) throw new Error(resposta.erro);
    return carregarManifold({ wasmBinary: resposta.dados });
  })().catch((erro) => {
    motorTela = null;
    throw new Error(`Não foi possível iniciar o motor de geometria. ${erro.message ?? ""}`.trim());
  });
  return motorTela;
}

// Executa "trabalho" liberando no fim todos os objetos do WASM criados com guardar().
export function comEscopo(M, trabalho) {
  const criados = [];
  const guardar = (x) => (criados.push(x), x);
  try {
    return trabalho(guardar);
  } finally {
    for (let i = criados.length - 1; i >= 0; i--) criados[i].delete();
  }
}

// Malha do Manifold → { vertices: Float32Array, triangulos: Uint32Array }.
export function malhaDoSolido(solido, nome) {
  if (solido.status() !== "NoError" || solido.volume() <= 0) throw new Error(`Não foi possível validar a peça (${nome}).`);
  const m = solido.getMesh();
  const n = m.vertProperties.length / m.numProp;
  const vertices = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    vertices[i * 3] = m.vertProperties[i * m.numProp];
    vertices[i * 3 + 1] = m.vertProperties[i * m.numProp + 1];
    vertices[i * 3 + 2] = m.vertProperties[i * m.numProp + 2];
  }
  return { vertices, triangulos: Uint32Array.from(m.triVerts), volume: solido.volume() };
}

export const areaComSinal = (laco) => {
  let s = 0;
  for (let i = 0; i < laco.length; i++) {
    const p = laco[i];
    const q = laco[(i + 1) % laco.length];
    s += p[0] * q[1] - p[1] * q[0];
  }
  return s / 2;
};

// Maior laço externo de uma seção, no sentido anti-horário (normal para fora = (dy, -dx)).
export function contornoExterno(secao) {
  const lacos = secao.toPolygons().sort((a, b) => Math.abs(areaComSinal(b)) - Math.abs(areaComSinal(a)));
  const externo = lacos[0].map((p) => [p[0], p[1]]);
  if (areaComSinal(externo) < 0) externo.reverse();
  return externo;
}

const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Posição t (0 a 1, pelo comprimento) do ponto do laço mais perto de p.
export function maisPertoNoLaco(laco, p) {
  const comprimentos = laco.map((a, i) => distancia(a, laco[(i + 1) % laco.length]));
  const perimetro = comprimentos.reduce((s, x) => s + x, 0);
  let melhor = null;
  let percorrido = 0;
  laco.forEach((a, i) => {
    const b = laco[(i + 1) % laco.length];
    const c = comprimentos[i];
    if (c > 0) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (c * c)));
      const q = [a[0] + t * dx, a[1] + t * dy];
      const d = distancia(q, p);
      if (!melhor || d < melhor.distancia) melhor = { ponto: q, distancia: d, t: (percorrido + t * c) / perimetro };
    }
    percorrido += c;
  });
  return melhor;
}

// Ponto e normal (para fora) na posição t do laço anti-horário.
export function pontoNoLaco(laco, t) {
  const comprimentos = laco.map((a, i) => distancia(a, laco[(i + 1) % laco.length]));
  const perimetro = comprimentos.reduce((s, x) => s + x, 0);
  let resta = (((t % 1) + 1) % 1) * perimetro;
  for (let i = 0; i < laco.length; i++) {
    const c = comprimentos[i];
    if (c > 0 && resta <= c) {
      const a = laco[i];
      const b = laco[(i + 1) % laco.length];
      return { ponto: [a[0] + ((b[0] - a[0]) * resta) / c, a[1] + ((b[1] - a[1]) * resta) / c], normal: [(b[1] - a[1]) / c, -(b[0] - a[0]) / c] };
    }
    resta -= c;
  }
  const a = laco[0];
  const b = laco[1];
  const c = distancia(a, b) || 1;
  return { ponto: a, normal: [(b[1] - a[1]) / c, -(b[0] - a[0]) / c] };
}

// Prende a argola na borda externa da base, na posição "t" (0 a 1) ou, sem ela, no ponto da borda
// mais perto de "pontoPadrao". Recusa posições que furem a arte ou fiquem mal ligadas.
// o: { furo, parede } em mm. Devolve { base, perimetro, argola: { t, centro, raio, furo } }.
// t = null: posição automática. Começa no ponto da borda mais perto de pontoPadrao e, se ali não der
// (ponta fina, desenho no caminho), tenta pontos vizinhos dos dois lados até achar um que dê.
// extra: { perimetro (fixo, para várias argolas), evitar (discos das argolas já presas) }.
export function prenderArgola(M, guardar, base, arte, o, t, pontoPadrao, extra = {}) {
  if (t !== null && t !== undefined) return prenderArgolaEm(M, guardar, base, arte, o, t, extra);
  const perimetro = extra.perimetro ?? contornoExterno(base);
  const inicio = maisPertoNoLaco(perimetro, pontoPadrao).t;
  let primeiroErro = null;
  for (let k = 0; k <= 24; k++) {
    for (const sinal of k ? [1, -1] : [1]) {
      const tentativa = (((inicio + sinal * k * 0.015) % 1) + 1) % 1;
      try {
        return prenderArgolaEm(M, guardar, base, arte, o, tentativa, extra);
      } catch (erro) {
        primeiroErro ??= erro;
      }
    }
  }
  throw primeiroErro;
}

// Várias argolas na mesma peça, uma depois da outra. As posições (t) são medidas sempre na borda
// da base sem argolas, para cada argola poder ser arrastada sem mexer nas outras.
// posicoes: [t ou null, ...]; pontosPadrao: ponto de partida de cada argola automática.
export function prenderArgolas(M, guardar, base, arte, o, posicoes, pontosPadrao) {
  const C = M.CrossSection;
  const perimetro = contornoExterno(base);
  const argolas = [];
  const evitar = [];
  let atual = base;
  posicoes.forEach((t, i) => {
    const presa = prenderArgola(M, guardar, atual, arte, o, t, pontosPadrao[i], { perimetro, evitar });
    atual = presa.base;
    argolas.push(presa.argola);
    evitar.push(guardar(guardar(C.circle(presa.argola.raio + 0.8, 64)).translate(presa.argola.centro)));
  });
  return { base: atual, perimetro, argola: argolas[0] ?? null, argolas };
}

function prenderArgolaEm(M, guardar, base, arte, o, posicao, extra = {}) {
  const C = M.CrossSection;
  const perimetro = extra.perimetro ?? contornoExterno(base);
  const ancora = pontoNoLaco(perimetro, posicao);
  const raio = o.furo / 2 + o.parede;
  const afastamento = raio - Math.min(o.parede, 2);
  const centro = [ancora.ponto[0] + ancora.normal[0] * afastamento, ancora.ponto[1] + ancora.normal[1] * afastamento];
  const disco = guardar(guardar(C.circle(raio, 96)).translate(centro));
  const furo = guardar(guardar(C.circle(o.furo / 2, 80)).translate(centro));
  if (guardar(arte.intersect(furo)).area() > 0.001) throw new Error("A argola ficou sobre o desenho. Arraste-a para outra posição na borda.");
  for (const outra of extra.evitar ?? []) {
    if (guardar(disco.intersect(outra)).area() > 0.01) throw new Error("As argolas ficaram juntas demais. Arraste uma delas para longe.");
  }
  if (guardar(disco.intersect(guardar(base.offset(-0.5)))).area() < 1) throw new Error("A ligação da argola ficou fina. Arraste-a para outra posição na borda.");
  const nova = guardar(guardar(base.add(disco)).subtract(furo));
  if (nova.decompose().map(guardar).length !== 1) throw new Error("A argola precisa ficar ligada à base. Escolha outra posição.");
  if (guardar(arte.subtract(nova)).area() > 0.01) throw new Error("Há partes sem apoio. Aumente a borda ou mude a argola de lugar.");
  return { base: nova, perimetro, argola: { t: posicao, centro, raio, furo: o.furo / 2, afastamento } };
}

// Acha o tamanho da arte que deixa a peça com a largura total "alvo" (bordas e argola ficam em mm).
// gerarCom(larguraDaArte) devolve um resultado com dimensoes[0]. Método da secante.
export function resolverLargura(alvo, chute, gerarCom) {
  const tolerancia = 0.005;
  let wa = Math.max(1, chute);
  let ra = gerarCom(wa);
  let wb = Math.max(1, (wa * alvo) / ra.dimensoes[0]);
  for (let i = 0; i < 12 && Math.abs(alvo - ra.dimensoes[0]) >= tolerancia; i++) {
    if (!(wb > 0.5) || wb > 400) break;
    const rb = gerarCom(wb);
    const inclinacao = (wb - wa) / (rb.dimensoes[0] - ra.dimensoes[0]);
    const proxima = wb + (alvo - rb.dimensoes[0]) * (Number.isFinite(inclinacao) && inclinacao > 0 ? inclinacao : 1);
    wa = wb;
    ra = rb;
    wb = proxima;
  }
  if (Math.abs(alvo - ra.dimensoes[0]) > 0.05) throw new Error("A largura total não comporta esta estrutura. Aumente a largura ou reduza a borda e a argola.");
  return ra;
}

// Liga partes soltas de uma seção com pontes arredondadas (o menor caminho entre elas).
export function unirIlhas(M, guardar, secao, larguraPonte, maxPassadas = 60) {
  const C = M.CrossSection;
  for (let passada = 0; passada < maxPassadas; passada++) {
    const partes = secao.decompose().map(guardar);
    if (partes.length <= 1) return secao;
    if (partes.length > 100) throw new Error("Há muitas partes soltas. Simplifique o desenho.");
    const pontos = partes.map((p) => {
      const todos = p.toPolygons().flat();
      const passo = Math.max(1, Math.ceil(todos.length / 150));
      return todos.filter((_, i) => i % passo === 0);
    });
    let melhor = null;
    for (let i = 1; i < pontos.length; i++) {
      for (const a of pontos[0]) {
        for (const b of pontos[i]) {
          const d = distancia(a, b);
          if (!melhor || d < melhor.d) melhor = { a, b, d };
        }
      }
    }
    const r = larguraPonte / 2;
    const ponte = guardar(C.hull([guardar(guardar(C.circle(r, 32)).translate(melhor.a)), guardar(guardar(C.circle(r, 32)).translate(melhor.b))]));
    secao = guardar(secao.add(ponte));
  }
  throw new Error("Não foi possível unir a base. Use Cápsula ou Retangular.");
}
