// Inicial decorativa com nome: letra grande com 1 ou 2 nomes encaixados num rebaixo da letra.
// Cada peça sai numa placa própria do 3MF, na sua cor (não precisa de AMS).
import { secaoDoTexto } from "./chaveiro.js";
import { HEX } from "./cores-prontas.js";
import { colocar, FORMAS_ENFEITE, secaoDoEnfeite, validarLacos } from "./enfeites.js";
import { pesoCurto } from "./estimativa.js";
import { geometriaDaMalha, posicionarNaOrigem } from "./geometria.js";
import { comEscopo, malhaDoSolido, unirIlhas } from "./manifold.js";
import { MATERIAIS_IMPRESSAO } from "./projeto-fatiador.js";

export const REBAIXO = 2; // mm que o nome entra na letra
export const FUNDO = 4; // mm do fundo fino do estilo Contorno
export const FOLGA = 0.2; // mm de folga total do encaixe (deslizante): padrão do campo "Folga do encaixe" e folga da base
export const MAXIMO = 250; // mm: limite em X e Y para caber na Kobra X (mesa de 260 mm)

export const ESTILOS_LETRA = ["solido", "contorno"];
export const MONTAGENS = ["pendurar", "empe", "nenhuma"]; // "nenhuma" só para comparação nos testes

const NOME_PADRAO = { texto: "", fonte: "Pacifico", tamanho: 60, espessura: 6, x: 0, y: -10, giro: 0, cor: HEX.branco, ligado: true };
export const ENFEITE_PADRAO = { forma: "coracao", tamanho: 40, espessura: 6, x: 0, y: 0, giro: 0, cor: HEX.vermelho ?? HEX.branco };
export const MAX_ENFEITES = 6;

// Peças que saem com a frente (a face de cima, lisa) na mesa. No Contorno a letra nunca vira:
// o fundo fino ficaria pendurado no ar.
export const VIRAR_PADRAO = { ligado: true, letra: true, nome: true, enfeites: true };

export const PADRAO_INICIAL = {
  inicial: "",
  estilo: "solido",
  fonteLetra: "LilitaOne",
  altura: 200,
  espessura: 20,
  borda: 8,
  corLetra: HEX.azul,
  montagem: "pendurar",
  folga: FOLGA,
  material: "PLA",
  preenchimento: 15,
  nomes: [
    { ...NOME_PADRAO, texto: "Pedro" },
    { ...NOME_PADRAO, tamanho: 40, y: -60, ligado: false },
  ],
  enfeites: [],
  virar: { ...VIRAR_PADRAO },
};

export const LIMITES_INICIAL = {
  altura: [60, 250],
  espessura: [8, 40],
  borda: [4, 20],
  tamanho: [15, 150],
  espessuraNome: [3, 15],
  posicao: [-150, 150],
  folga: [0, 1],
  preenchimento: [0, 100],
  tamanhoEnfeite: [10, 150],
  giro: [-180, 180],
};

const COR = /^#[0-9a-f]{6}$/i;
const fmt = (n) => n.toLocaleString("pt-BR");

function numero(valor, nome, [min, max]) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nome}: use de ${fmt(min)} a ${fmt(max)} mm.`);
  return n;
}

function graus(valor, nome) {
  const n = Number(valor);
  const [min, max] = LIMITES_INICIAL.giro;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nome}: use de ${min} a ${max}°.`);
  return n;
}

function validarEnfeite(entrada, i) {
  const e = { ...ENFEITE_PADRAO, ...(entrada ?? {}) };
  const rotulo = `enfeite ${i + 1}`;
  if (!Object.hasOwn(FORMAS_ENFEITE, e.forma)) throw new Error(`Enfeite ${i + 1}: figura inválida.`);
  const imagem = e.forma === "imagem" ? { lacos: validarLacos(e.lacos, `Enfeite ${i + 1}`), nomeImagem: String(e.nomeImagem ?? "").slice(0, 80) } : {};
  return {
    forma: e.forma,
    ...imagem,
    tamanho: numero(e.tamanho, `Tamanho do ${rotulo}`, LIMITES_INICIAL.tamanhoEnfeite),
    espessura: numero(e.espessura, `Espessura do ${rotulo}`, LIMITES_INICIAL.espessuraNome),
    x: numero(e.x, `Posição X do ${rotulo}`, LIMITES_INICIAL.posicao),
    y: numero(e.y, `Posição Y do ${rotulo}`, LIMITES_INICIAL.posicao),
    giro: graus(e.giro, `Giro do ${rotulo}`),
    cor: COR.test(e.cor) ? e.cor : ENFEITE_PADRAO.cor,
  };
}

function porcento(valor) {
  const n = Number(valor);
  const [min, max] = LIMITES_INICIAL.preenchimento;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Preenchimento: use de ${min} a ${max}%.`);
  return n;
}

function validarNome(entrada, padrao, i) {
  const n = { ...padrao, ...(entrada ?? {}) };
  const rotulo = `Nome ${i + 1}`;
  const texto = String(n.texto ?? "").trim();
  if (texto.length > 30) throw new Error(`${rotulo}: use até 30 letras.`);
  return {
    texto,
    fonte: String(n.fonte || padrao.fonte),
    tamanho: numero(n.tamanho, `Tamanho do ${rotulo.toLowerCase()}`, LIMITES_INICIAL.tamanho),
    espessura: numero(n.espessura, `Espessura do ${rotulo.toLowerCase()}`, LIMITES_INICIAL.espessuraNome),
    x: numero(n.x, `Posição X do ${rotulo.toLowerCase()}`, LIMITES_INICIAL.posicao),
    y: numero(n.y, `Posição Y do ${rotulo.toLowerCase()}`, LIMITES_INICIAL.posicao),
    giro: graus(n.giro ?? 0, `Giro do ${rotulo.toLowerCase()}`),
    cor: COR.test(n.cor) ? n.cor : padrao.cor,
    ligado: n.ligado !== false,
  };
}

// "Ana Clara" → AC, "Maria da Silva" → MS, "Pedro" → P (no máximo duas; de/da/do/dos/das/e não contam)
const LIGACOES = new Set(["de", "da", "do", "dos", "das", "e"]);
export function iniciaisDoNome(texto) {
  const palavras = String(texto ?? "").normalize("NFC").trim().split(/\s+/).filter((p) => p && !LIGACOES.has(p.toLocaleLowerCase("pt-BR")));
  return palavras.slice(0, 2).map((p) => [...p][0]);
}

export function validarOpcoesInicial(entrada = {}) {
  const e = { ...PADRAO_INICIAL, ...entrada };
  const nomes = [0, 1].map((i) => validarNome(entrada.nomes?.[i], PADRAO_INICIAL.nomes[i], i));
  let inicial = [...String(e.inicial ?? "").normalize("NFC").replace(/\s+/g, "")];
  if (inicial.length > 2) throw new Error("Inicial: use uma ou duas letras.");
  if (!inicial.length) inicial = iniciaisDoNome(nomes[0].texto);
  if (!inicial.length) throw new Error("Inicial: digite uma letra ou um nome.");
  if (!ESTILOS_LETRA.includes(e.estilo)) throw new Error("Estilo da letra inválido.");
  if (!MONTAGENS.includes(e.montagem)) throw new Error("Montagem inválida.");
  if (!MATERIAIS_IMPRESSAO.includes(e.material)) throw new Error("Material inválido: use PLA ou PETG.");
  const enfeites = Array.isArray(e.enfeites) ? e.enfeites : [];
  if (enfeites.length > MAX_ENFEITES) throw new Error(`Use até ${MAX_ENFEITES} enfeites.`);
  return {
    inicial: inicial.join("").toLocaleUpperCase("pt-BR"),
    estilo: e.estilo,
    fonteLetra: String(e.fonteLetra || PADRAO_INICIAL.fonteLetra),
    altura: numero(e.altura, "Altura da letra", LIMITES_INICIAL.altura),
    espessura: numero(e.espessura, "Espessura da letra", LIMITES_INICIAL.espessura),
    borda: numero(e.borda, "Borda", LIMITES_INICIAL.borda),
    corLetra: COR.test(e.corLetra) ? e.corLetra : PADRAO_INICIAL.corLetra,
    montagem: e.montagem,
    folga: numero(e.folga, "Folga do encaixe", LIMITES_INICIAL.folga),
    material: e.material,
    preenchimento: porcento(e.preenchimento),
    nomes,
    enfeites: enfeites.map(validarEnfeite),
    virar: validarVirar(e.virar),
  };
}

function validarVirar(entrada) {
  const v = { ...VIRAR_PADRAO, ...(entrada && typeof entrada === "object" ? entrada : {}) };
  return { ligado: v.ligado !== false, letra: v.letra !== false, nome: v.nome !== false, enfeites: v.enfeites !== false };
}

// Quais peças vão de frente para a mesa no arquivo de impressão.
export function pecasViradas(o) {
  const v = validarVirar(o?.virar);
  return { letra: v.ligado && v.letra && o?.estilo !== "contorno", nome: v.ligado && v.nome, enfeites: v.ligado && v.enfeites };
}

function fonteDe(fontes, id) {
  const f = fontes.get(id);
  if (!f) throw new Error("Fonte não carregada.");
  return f;
}

// Seção do texto com a altura pedida, centrada em (cx, cy).
function secaoComAltura(M, guardar, fonte, texto, altura, cx = 0, cy = 0) {
  return escalar(guardar, secaoDoTexto(M, guardar, fonte, texto, 100), altura, cx, cy);
}

function escalar(guardar, s, altura, cx = 0, cy = 0) {
  const b = s.bounds();
  const k = altura / (b.max[1] - b.min[1]);
  const e = guardar(s.scale([k, k]));
  const eb = e.bounds();
  return guardar(e.translate([cx - (eb.min[0] + eb.max[0]) / 2, cy - (eb.min[1] + eb.max[1]) / 2]));
}

// Duas iniciais encostadas: a segunda vem para a esquerda até entrar um pouco na primeira
// (uma faixa de uns 6% da altura), sem passar de 40% da largura dela.
function duasLetras(M, guardar, fonte, [a, b]) {
  const s1 = secaoDoTexto(M, guardar, fonte, a, 100);
  const s2 = secaoDoTexto(M, guardar, fonte, b, 100);
  const b1 = s1.bounds();
  const b2 = s2.bounds();
  const altura = Math.max(b1.max[1], b2.max[1]) - Math.min(b1.min[1], b2.min[1]);
  const alvo = 0.004 * altura * altura;
  const passo = altura * 0.01;
  const inicio = b1.max[0] - b2.min[0];
  const limite = inicio - 0.4 * (b2.max[0] - b2.min[0]);
  let dx = inicio;
  while (dx > limite && guardar(s1.intersect(guardar(s2.translate([dx, 0])))).area() < alvo) dx -= passo;
  return guardar(s1.add(guardar(s2.translate([dx, 0]))));
}

// Seção da letra (ou das duas iniciais) com a altura pedida, centrada em (0, 0).
// Acentos (É, Ã) viram uma peça só com a letra, ligados por pontes.
export function secaoDaLetra(M, guardar, fonte, o) {
  const letras = [...o.inicial];
  const sec = letras.length === 2 ? escalar(guardar, duasLetras(M, guardar, fonte, letras), o.altura) : secaoComAltura(M, guardar, fonte, o.inicial, o.altura);
  return unirIlhas(M, guardar, sec, 2.4);
}

const extrudar = (guardar, secao, de, ate) => guardar(guardar(secao.extrude(ate - de)).translate([0, 0, de]));

// Sólidos (Manifold) de cada peça, já na posição montada. Tudo passa por guardar().
export function solidosDoInicial(M, guardar, fontes, o) {
  const avisos = [];
  let secLetra = secaoDaLetra(M, guardar, fonteDe(fontes, o.fonteLetra), o);
  // duas letras largas não cabem na mesa: a altura desce sozinha até a letra caber (o.altura muda)
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const b = secLetra.bounds();
    const largura = b.max[0] - b.min[0];
    if (largura <= MAXIMO) break;
    const nova = Math.max(LIMITES_INICIAL.altura[0], Math.floor((o.altura * MAXIMO) / largura) - tentativa);
    if (nova >= o.altura) break;
    o.altura = nova;
    secLetra = secaoDaLetra(M, guardar, fonteDe(fontes, o.fonteLetra), o);
  }
  if (o.altura !== o.alturaPedida && o.alturaPedida) avisos.push(`Altura ajustada para ${fmt(o.altura)} mm para caber na mesa.`);
  const contorno = o.estilo === "contorno";
  const miolo = contorno ? guardar(secLetra.offset(-o.borda, "Round", 2, 64)) : null;
  let letra;
  if (contorno) {
    const borda = guardar(secLetra.subtract(miolo));
    letra = guardar(extrudar(guardar, borda, 0, o.espessura).add(extrudar(guardar, secLetra, 0, FUNDO)));
  } else {
    letra = extrudar(guardar, secLetra, 0, o.espessura);
  }

  // furo de fechadura atrás da letra (um no meio ou dois nas pontas, em letras abertas em cima)
  let furos = 0;
  let calcos = null; // no Contorno, reforço atrás do furo (o nome desvia dele)
  if (o.montagem === "pendurar") {
    const pontos = pontosDosFuros(M, guardar, secLetra, o.altura);
    if (!pontos.length) {
      avisos.push("Sem espaço para o furo: use a base.");
    } else {
      furos = pontos.length;
      const pegadas = pontos.map((p) => pegadaDoFuro(M, guardar, p));
      if (contorno) {
        calcos = guardar(M.CrossSection.union(pegadas));
        letra = guardar(letra.add(extrudar(guardar, calcos, 0, FURO.fundo + 1.5)));
      }
      for (const p of pontos) letra = guardar(letra.subtract(solidoDoFuro(M, guardar, p)));
    }
  }

  // nomes e enfeites: chapa plana apoiada 2 mm abaixo da face da letra; no Contorno, desce até o fundo
  // dentro da letra. Os nomes ficam inteiros por cima; o enfeite que passa embaixo de outra peça é recortado.
  const apoio = o.espessura - REBAIXO;
  let ocupado = null;
  const encaixar = (bruta, espessura, rotulo) => {
    let sec = bruta;
    if (ocupado) {
      sec = guardar(sec.subtract(guardar(ocupado.offset(o.folga, "Round", 2, 32))));
      // pedaços recortados que não encostam na letra ficariam no ar (e uma ponte passaria por cima da outra peça)
      const pedacos = sec.decompose().map(guardar).filter((p) => guardar(p.intersect(secLetra)).area() >= 1);
      sec = pedacos.length ? guardar(M.CrossSection.union(pedacos)) : guardar(sec.subtract(sec));
    }
    if (sec.area() < 1) throw new Error(`${rotulo} fica todo embaixo de outra peça. Mude a posição.`);
    // partes que encostam na letra ficam soltas (cada uma no seu encaixe); só as que não encostam ganham ponte
    sec = ligarSoltas(M, guardar, sec, secLetra, rotulo);
    const encosta = guardar(sec.intersect(secLetra));
    if (encosta.area() < 1) throw new Error(`${rotulo} não encosta na letra. Mude a posição.`);
    if (encosta.area() < 0.3 * sec.area()) avisos.push(`${rotulo} encosta pouco na letra: use cola.`);
    letra = guardar(letra.subtract(extrudar(guardar, guardar(encosta.offset(o.folga / 2, "Round", 2, 32)), apoio, o.espessura + 1)));
    let solido = extrudar(guardar, sec, apoio, apoio + espessura);
    if (contorno) {
      let livre = miolo;
      if (calcos) livre = guardar(miolo.subtract(calcos));
      const dentro = guardar(guardar(sec.intersect(livre)).offset(-o.folga / 2, "Round", 2, 32));
      if (dentro.area() > 1) solido = guardar(solido.add(extrudar(guardar, dentro, FUNDO, apoio + 0.01)));
    }
    ocupado = ocupado ? guardar(ocupado.add(sec)) : sec;
    return { solido, sec };
  };
  const nomes = [];
  const secNomes = [];
  o.nomes.forEach((n, i) => {
    if (!n.ligado || !n.texto) return;
    ({ solido: nomes[i], sec: secNomes[i] } = encaixar(secaoDoNome(M, guardar, fonteDe(fontes, n.fonte), n), n.espessura, `O nome ${i + 1}`));
  });
  const enfeites = [];
  const secEnfeites = [];
  o.enfeites.forEach((e, i) => {
    ({ solido: enfeites[i], sec: secEnfeites[i] } = encaixar(secaoDoEnfeite(M, guardar, e), e.espessura, `O enfeite ${i + 1}`));
  });
  const lb = secLetra.bounds();
  const base = o.montagem === "empe" ? solidoDaBase(M, guardar, o.espessura, (lb.max[0] - lb.min[0]) * 0.6) : null;
  return { secLetra, letra, nomes, secNomes, enfeites, secEnfeites, base, furos, avisos };
}

// "151,7 × 200 × 24 mm · 2 peças · ≈ 126 g" (linha embaixo da prévia), com o peso impresso.
export function textoDasMedidas(modelo, densidade) {
  const { min, max } = modelo.caixa;
  const fmt = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const medidas = [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map(fmt).join(" × ");
  return `${medidas} mm · ${modelo.partes.length} peças · ${pesoCurto(modelo.malhas, densidade)}`;
}

// Volume (mm³) que o fatiador imprime: casca (paredes, topo e fundo) maciça e o miolo com o
// preenchimento. Valores ajustados ao Anycubic Slicer Next (0.20mm Standard da Kobra X, 2 paredes,
// 15% de preenchimento): letra, nomes e base ficam a ±5% do peso que o fatiador mostra.
// Outro preenchimento: a fração do miolo vai em linha reta de 0,13 (15%) até 1 (100%, maciça).
export const CASCA = 0.75;
export const PREENCHIMENTO = 0.13;
export function volumeImpresso(volume, area, preenchimento = 15) {
  const casca = Math.min(volume, area * CASCA);
  const fracao = Math.min(1, Math.max(0, PREENCHIMENTO + ((preenchimento - 15) * (1 - PREENCHIMENTO)) / 85));
  return casca + (volume - casca) * fracao;
}

// ---------- Furo de fechadura ----------
// cabeça Ø 9 (entra o parafuso), rasgo de 4,5 mm subindo 10 mm, câmara Ø 9 atrás do rasgo
export const FURO = { raio: 4.5, rasgo: 4.5, subida: 10, fundo: 5, boca: 2.5, margem: 1.5 };

// área ocupada pelo furo (com margem de parede), cabeça em p
function pegadaDoFuro(M, guardar, [x, y]) {
  const C = M.CrossSection;
  const r = FURO.raio + FURO.margem;
  const a = guardar(guardar(C.circle(r, 48)).translate([x, y]));
  const b = guardar(guardar(C.circle(r, 48)).translate([x, y + FURO.subida]));
  return guardar(C.hull([a, b]));
}

function solidoDoFuro(M, guardar, [x, y]) {
  const C = M.CrossSection;
  const cabeca = guardar(guardar(C.circle(FURO.raio, 48)).translate([x, y]));
  const topo = guardar(guardar(C.circle(FURO.raio, 48)).translate([x, y + FURO.subida]));
  const camara = guardar(C.hull([cabeca, topo]));
  const rasgo = guardar(
    C.hull([guardar(guardar(C.circle(FURO.rasgo / 2, 32)).translate([x, y])), guardar(guardar(C.circle(FURO.rasgo / 2, 32)).translate([x, y + FURO.subida]))]),
  );
  const comRasgo = guardar(extrudar(guardar, cabeca, -1, FURO.fundo).add(extrudar(guardar, rasgo, -1, FURO.boca + 0.01)));
  return guardar(comRasgo.add(extrudar(guardar, camara, FURO.boca, FURO.fundo)));
}

// Onde cabe o furo: no meio, o mais alto possível a partir de 15% da altura; senão, dois furos
// simétricos (letras abertas em cima, como V e U).
function pontosDosFuros(M, guardar, secLetra, altura) {
  const b = secLetra.bounds();
  const cx = (b.min[0] + b.max[0]) / 2;
  const cabe = (p) => guardar(pegadaDoFuro(M, guardar, p).subtract(secLetra)).area() < 0.01;
  const topo = b.max[1] - FURO.subida - FURO.raio - FURO.margem;
  const linhas = [];
  for (let y = b.max[1] - altura * 0.15 - FURO.subida; y >= b.max[1] - altura * 0.5; y -= 2) linhas.push(y);
  for (let y = Math.min(topo, b.max[1] - altura * 0.15 - FURO.subida + 2); y > b.max[1] - altura * 0.15 - FURO.subida; y -= 2) linhas.unshift(y);
  for (const y of linhas) if (cabe([cx, y])) return [[cx, y]];
  const meia = (b.max[0] - b.min[0]) / 2;
  for (const y of linhas) {
    for (let d = 10; d < meia; d += 2) if (cabe([cx - d, y]) && cabe([cx + d, y])) return [[cx - d, y], [cx + d, y]];
  }
  return [];
}

// ---------- Base para ficar em pé ----------
// bloco de 12 mm com um rasgo de 8 mm de fundo na espessura da letra + folga
export function solidoDaBase(M, guardar, espessura, comprimento) {
  const C = M.CrossSection;
  const L = Math.max(40, comprimento);
  const fundo = espessura + 16;
  const bloco = extrudar(guardar, guardar(C.square([L, fundo])), 0, 12);
  const rasgo = extrudar(guardar, guardar(guardar(C.square([L + 2, espessura + FOLGA])).translate([-1, 8 - FOLGA / 2])), 4, 13);
  return guardar(bloco.subtract(rasgo));
}

// Peças → objetos do gerar3mfVarios: uma placa por peça, no meio da mesa. As peças escolhidas em
// "virar" (pecasViradas) vão com a frente na mesa: giro de 180° em Y (vista de cima, o nome aparece
// espelhado e em pé). Vira sempre uma CÓPIA: a malha do modelo não muda (exportar duas vezes dá igual).
export function objetosDoInicial(partes, virar = { letra: false, nome: true, enfeites: true }, mesa = [260, 260]) {
  const cores = [...new Set(partes.map((p) => p.cor))];
  const vira = (nome) => (nome === "Letra" && virar.letra) || (nome.startsWith("Nome") && virar.nome) || (nome.startsWith("Enfeite") && virar.enfeites);
  return partes.map((p, i) => {
    const geometria = geometriaDaMalha(p).clone();
    if (vira(p.nome)) geometria.rotateY(Math.PI);
    const t = posicionarNaOrigem([geometria]);
    return {
      nome: p.nome,
      partes: [{ nome: p.nome, cor: p.cor, geometria, slot: cores.indexOf(p.cor) + 1 }],
      placa: i,
      posicao: [Math.max(0, (mesa[0] - t.x) / 2), Math.max(0, (mesa[1] - t.y) / 2)],
    };
  });
}

// Parte do nome que não encosta na letra ficaria no ar: liga cada uma à parte mais próxima com uma
// ponte, até todas encostarem. As que encostam (mesmo pouco) não ganham ponte: encaixam no seu rebaixo.
function ligarSoltas(M, guardar, sec, secLetra, rotulo = "O nome") {
  const C = M.CrossSection;
  const amostra = (p) => {
    const todos = p.toPolygons().flat();
    const passo = Math.max(1, Math.ceil(todos.length / 150));
    return todos.filter((_, i) => i % passo === 0);
  };
  for (let passada = 0; passada < 60; passada++) {
    const partes = sec.decompose().map(guardar);
    if (partes.length <= 1) return sec;
    const i = partes.findIndex((p) => guardar(p.intersect(secLetra)).area() < 1);
    if (i < 0) return sec;
    const deI = amostra(partes[i]);
    let melhor = null;
    partes.forEach((p, k) => {
      if (k === i) return;
      for (const b of amostra(p)) {
        for (const a of deI) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (!melhor || d < melhor.d) melhor = { a, b, d };
        }
      }
    });
    const ponta = (q) => guardar(guardar(C.circle(1.2, 32)).translate(q));
    sec = guardar(sec.add(guardar(C.hull([ponta(melhor.a), ponta(melhor.b)]))));
  }
  throw new Error(`${rotulo} tem partes demais fora da letra. Mude a posição.`);
}

// Seção do nome (só o texto): altura do texto = tamanho, centro em (x, y), girado giro graus.
export function secaoDoNome(M, guardar, fonte, nome) {
  return colocar(guardar, secaoDoTexto(M, guardar, fonte, nome.texto, 100), nome.tamanho, nome.x, nome.y, nome.giro ?? 0);
}

// Gera as peças: { partes: [{ nome, cor, vertices, triangulos, volume }], caixa, cabe, avisos, opcoes }.
export function gerarInicial(M, fontes, entrada) {
  const o = validarOpcoesInicial(entrada);
  o.alturaPedida = o.altura;
  return comEscopo(M, (guardar) => {
    const s = solidosDoInicial(M, guardar, fontes, o);
    const peca = (nome, cor, solido) => ({ nome, cor, ...malhaDoSolido(solido, nome.toLowerCase()), area: solido.surfaceArea() });
    const partes = [peca("Letra", o.corLetra, s.letra)];
    s.nomes.forEach((solido, i) => {
      if (solido) partes.push(peca(`Nome ${i + 1}`, o.nomes[i].cor, solido));
    });
    s.enfeites.forEach((solido, i) => partes.push(peca(`Enfeite ${i + 1}`, o.enfeites[i].cor, solido)));
    if (s.base) partes.push(peca("Base", o.corLetra, s.base));
    const caixas = [s.letra, ...s.nomes.filter(Boolean), ...s.enfeites].map((x) => x.boundingBox());
    const min = [0, 1, 2].map((k) => Math.min(...caixas.map((c) => c.min[k])));
    const max = [0, 1, 2].map((k) => Math.max(...caixas.map((c) => c.max[k])));
    const avisos = [...s.avisos];
    const cabe = max[0] - min[0] <= MAXIMO && max[1] - min[1] <= MAXIMO;
    if (!cabe) avisos.push(`A placa passou de ${MAXIMO} mm e não cabe na Kobra X. Diminua a letra ou o nome.`);
    // desenho visto de frente (miniatura de Meus modelos): letra e nomes, cada um na sua cor
    const camadas = [{ lacos: s.secLetra.toPolygons(), cor: o.corLetra }];
    s.secNomes.forEach((sec, i) => {
      if (sec) camadas.push({ lacos: sec.toPolygons(), cor: o.nomes[i].cor });
    });
    s.secEnfeites.forEach((sec, i) => camadas.push({ lacos: sec.toPolygons(), cor: o.enfeites[i].cor }));
    // peso: peça grande não sai maciça; conta o volume que o fatiador realmente imprime
    const malhas = partes.map((p) => ({ nome: p.nome, volume: volumeImpresso(p.volume, p.area, o.preenchimento) }));
    delete o.alturaPedida;
    return { partes, malhas, camadas, caixa: { min, max }, cabe, furos: s.furos, avisos, opcoes: o, virar: pecasViradas(o) };
  });
}
