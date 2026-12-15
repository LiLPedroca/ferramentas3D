// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Letreiro com frase: palavra grande em pé (letras encostadas numa peça só, pés na linha de base) com
// até 2 frases cursivas encaixadas num rebaixo (com emoji e arabesco) e enfeites. Cada peça numa placa
// do 3MF, sem AMS. O encaixe é o mesmo da Inicial decorativa (encaixe.js).
import { ARABESCOS, POSICOES_ARABESCO, secaoDoArabesco } from "./arabescos.js";
import { achatarCaminho, caminhoDoTexto } from "./chaveiro.js";
import { HEX } from "./cores-prontas.js";
import { separarEmojis } from "./emojis.js";
import { colocar, secaoDoEnfeite } from "./enfeites.js";
import { COR, criarEncaixe, extrudar, FOLGA, graus, MAXIMO, numero, objetosDasPecas, porcento, validarEnfeite, volumeImpresso } from "./encaixe.js";
import { comEscopo, malhaDoSolido, unirIlhas } from "./manifold.js";
import { MATERIAIS_IMPRESSAO } from "./projeto-fatiador.js";

export const VIRAR_LETREIRO = { ligado: true, palavra: true, frase: true, enfeites: true };
export const MAX_ENFEITES_LETREIRO = 6;
export const MAX_LETRAS = 12;

export const FRASE_PADRAO = {
  texto: "",
  fonte: "Pacifico",
  tamanho: 45,
  espessura: 6,
  x: 0,
  y: 0,
  giro: 0,
  cor: HEX.branco,
  ligado: true,
  arabesco: "espiral",
  posicaoArabesco: "nenhum",
};
export const ENFEITE_LETREIRO = { forma: "heart", tamanho: 30, espessura: 6, x: 0, y: 0, giro: 0, cor: HEX.branco };

export const LIMITES_LETREIRO = {
  altura: [30, 250],
  espessura: [8, 40],
  tamanho: [10, 150],
  espessuraNome: [3, 15],
  posicao: [-200, 200],
  folga: [0, 1],
  preenchimento: [0, 100],
  tamanhoEnfeite: [10, 150],
  giro: [-180, 180],
};

// Modelos prontos (botões no topo da tela). Posições em mm a partir do centro da palavra grande.
export const MODELOS_LETREIRO = {
  oreConfie: {
    nome: "Ore e confie",
    opcoes: {
      palavra: "ORE",
      altura: 100,
      corPalavra: HEX.vermelho,
      frases: [
        { ...FRASE_PADRAO, texto: "e confie", tamanho: 42, x: 53, y: -15, giro: 0 },
        { ...FRASE_PADRAO, ligado: false },
      ],
    },
  },
  melhorPapai: {
    nome: "Melhor papai do mundo",
    opcoes: {
      palavra: "PAPAI",
      altura: 75,
      corPalavra: HEX.azul,
      frases: [
        { ...FRASE_PADRAO, texto: "melhor", tamanho: 32, x: -71, y: 37, giro: 0 },
        { ...FRASE_PADRAO, texto: "do mundo", tamanho: 32, x: 58, y: -20, giro: 0 },
      ],
    },
  },
  paraSempre: {
    nome: "Para sempre amor",
    opcoes: {
      palavra: "AMOR",
      altura: 70,
      corPalavra: HEX.vermelho,
      frases: [
        { ...FRASE_PADRAO, texto: "para sempre", tamanho: 32, x: 0, y: 24, giro: 0 },
        { ...FRASE_PADRAO, ligado: false },
      ],
    },
  },
};

export const PADRAO_LETREIRO = {
  palavra: "ORE",
  fontePalavra: "LilitaOne",
  altura: 100,
  espessura: 20,
  corPalavra: HEX.vermelho,
  frases: MODELOS_LETREIRO.oreConfie.opcoes.frases,
  enfeites: [],
  material: "PLA",
  preenchimento: 15,
  folga: FOLGA,
  virar: { ...VIRAR_LETREIRO },
};

const fmt = (n) => n.toLocaleString("pt-BR");

function validarFrase(entrada, padrao, i) {
  const f = { ...padrao, ...(entrada ?? {}) };
  const rotulo = `Frase ${i + 1}`;
  const texto = String(f.texto ?? "").trim();
  if ([...texto].length > 30) throw new Error(`${rotulo}: use até 30 letras.`);
  if (!Object.hasOwn(ARABESCOS, f.arabesco)) throw new Error(`${rotulo}: Arabesco inválido.`);
  if (!POSICOES_ARABESCO.includes(f.posicaoArabesco)) throw new Error(`${rotulo}: posição do Arabesco inválida.`);
  const r = rotulo.toLowerCase();
  return {
    texto,
    fonte: String(f.fonte || padrao.fonte),
    tamanho: numero(f.tamanho, `Tamanho da ${r}`, LIMITES_LETREIRO.tamanho),
    espessura: numero(f.espessura, `Espessura da ${r}`, LIMITES_LETREIRO.espessuraNome),
    x: numero(f.x, `Posição X da ${r}`, LIMITES_LETREIRO.posicao),
    y: numero(f.y, `Posição Y da ${r}`, LIMITES_LETREIRO.posicao),
    giro: graus(f.giro ?? 0, `Giro da ${r}`, LIMITES_LETREIRO.giro),
    cor: COR.test(f.cor) ? f.cor : padrao.cor,
    ligado: f.ligado !== false,
    arabesco: f.arabesco,
    posicaoArabesco: f.posicaoArabesco,
  };
}

function validarVirar(entrada) {
  const v = { ...VIRAR_LETREIRO, ...(entrada && typeof entrada === "object" ? entrada : {}) };
  return { ligado: v.ligado !== false, palavra: v.palavra !== false, frase: v.frase !== false, enfeites: v.enfeites !== false };
}

export function validarOpcoesLetreiro(entrada = {}) {
  const e = { ...PADRAO_LETREIRO, ...entrada };
  const palavra = String(e.palavra ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
  if (!palavra) throw new Error("Palavra: digite uma palavra.");
  if ([...palavra.replace(/\s/g, "")].length > MAX_LETRAS) throw new Error(`Palavra: use até ${MAX_LETRAS} letras.`);
  if (!MATERIAIS_IMPRESSAO.includes(e.material)) throw new Error("Material inválido: use PLA ou PETG.");
  const enfeites = Array.isArray(e.enfeites) ? e.enfeites : [];
  if (enfeites.length > MAX_ENFEITES_LETREIRO) throw new Error(`Use até ${MAX_ENFEITES_LETREIRO} enfeites.`);
  const frasesEntrada = Array.isArray(entrada.frases) ? entrada.frases : PADRAO_LETREIRO.frases;
  return {
    palavra,
    fontePalavra: String(e.fontePalavra || PADRAO_LETREIRO.fontePalavra),
    altura: numero(e.altura, "Altura da palavra", LIMITES_LETREIRO.altura),
    espessura: numero(e.espessura, "Espessura da palavra", LIMITES_LETREIRO.espessura),
    corPalavra: COR.test(e.corPalavra) ? e.corPalavra : PADRAO_LETREIRO.corPalavra,
    frases: [0, 1].map((i) => validarFrase(frasesEntrada[i], FRASE_PADRAO, i)),
    enfeites: enfeites.map((x, i) => validarEnfeite(x, i, LIMITES_LETREIRO, ENFEITE_LETREIRO)),
    material: e.material,
    preenchimento: porcento(e.preenchimento, LIMITES_LETREIRO.preenchimento),
    folga: numero(e.folga, "Folga do encaixe", LIMITES_LETREIRO.folga),
    virar: validarVirar(e.virar),
  };
}

function fonteDe(fontes, id) {
  const f = fontes.get(id);
  if (!f) throw new Error("Fonte não carregada.");
  return f;
}

function conferirCaracteres(fonte, texto) {
  for (const ch of texto) {
    if (ch.trim() && fonte.charToGlyphIndex(ch) === 0) throw new Error(`A fonte não tem o caractere “${ch}”. Escolha outra fonte.`);
  }
}

// Seção de um texto em tamanho 100, linha de base em y = 0, começando em x (null se não tem desenho).
function secaoDoTrecho(M, guardar, fonte, texto, x = 0) {
  const caminho = caminhoDoTexto(fonte, texto);
  const lacos = achatarCaminho(caminho?.commands ?? [], 0.02);
  if (!lacos.length) return null;
  const sec = guardar(new M.CrossSection(lacos, "NonZero"));
  return x ? guardar(sec.translate([x, 0])) : sec;
}

// Acento, ponto do i/j e cedilha soltos entram na letra: descem (ou sobem, a cedilha) até encostar no
// corpo da letra e entram mais 15% da própria altura. A letra vira uma peça só, sem ponte.
export const ENTRADA_ACENTO = 0.15;

export function embutirAcentos(M, guardar, sec) {
  const partes = sec.decompose().map(guardar);
  if (partes.length <= 1) return sec;
  const corpo = partes.reduce((a, p) => (p.area() > a.area() ? p : a));
  const cb = corpo.bounds();
  const meio = (b) => (b.min[1] + b.max[1]) / 2;
  const encosta = (p) => guardar(p.intersect(corpo)).area() > 0;
  const postas = partes.map((p) => {
    if (p === corpo || encosta(p)) return p;
    const pb = p.bounds();
    const sinal = meio(pb) > meio(cb) ? -1 : 1;
    const maximo = cb.max[1] - cb.min[1] + pb.max[1] - pb.min[1];
    const passo = maximo / 400;
    for (let d = passo; d <= maximo; d += passo) {
      if (encosta(guardar(p.translate([0, sinal * d])))) return guardar(p.translate([0, sinal * (d + ENTRADA_ACENTO * (pb.max[1] - pb.min[1]))]));
    }
    return p; // não encosta andando na vertical (ex.: %): fica onde está
  });
  return guardar(M.CrossSection.union(postas));
}

// Palavra grande: letras (sem os espaços) encostadas uma na outra, pés na linha de base; altura = da
// linha de base ao topo da letra mais alta. Devolve a seção centrada na origem e os avisos.
export function secaoDaPalavra(M, guardar, fonte, texto, altura) {
  conferirCaracteres(fonte, texto);
  const letras = [...texto.replace(/\s/g, "")];
  const secoes = letras.map((l) => {
    const s = secaoDoTrecho(M, guardar, fonte, l);
    return s && embutirAcentos(M, guardar, s);
  });
  const validas = secoes.map((s, i) => [s, letras[i]]).filter(([s]) => s);
  if (!validas.length) throw new Error("A palavra não tem letras desenháveis nesta fonte.");
  const topo = Math.max(...validas.map(([s]) => s.bounds().max[1]));
  const alvo = 0.004 * topo * topo;
  const passo = topo * 0.01;
  let junta = validas[0][0];
  const colocadas = [[validas[0][0], validas[0][1]]];
  for (const [s, letra] of validas.slice(1)) {
    const bj = junta.bounds();
    const bs = s.bounds();
    const inicio = bj.max[0] - bs.min[0];
    const limite = inicio - 0.4 * (bs.max[0] - bs.min[0]);
    let dx = inicio;
    const area = (x) => guardar(junta.intersect(guardar(s.translate([x, 0])))).area();
    while (dx > limite && area(dx) < alvo) dx -= passo;
    // ainda sem encostar (letra com vão grande): continua até encostar, para não precisar de ponte
    while (area(dx) <= 0 && dx > bj.min[0] - bs.max[0]) dx -= passo;
    const posta = guardar(s.translate([dx, 0]));
    colocadas.push([posta, letra]);
    junta = guardar(junta.add(posta));
  }
  const k = altura / topo;
  const avisos = [];
  if (/\s/.test(texto)) avisos.push("O espaço da palavra grande foi tirado: ela sai numa peça só.");
  for (const [s, letra] of colocadas) {
    if (s.bounds().min[1] * k < -0.02 * altura) avisos.push(`A letra ${letra} desce abaixo dos pés: o letreiro vai apoiar nela.`);
  }
  const escalada = guardar(junta.scale([k, k]));
  // depois de embutir os acentos tudo já se toca; a ponte fica só para símbolo raro (ex.: %)
  const unida = unirIlhas(M, guardar, escalada, 2.4);
  const b = unida.bounds();
  return { sec: guardar(unida.translate([-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2])), avisos };
}

// Frase: texto com emojis (figuras na altura da maiúscula, na mesma linha) e arabesco opcional;
// colocada com a altura "tamanho", centro em (x, y), girada.
export function secaoDaFrase(M, guardar, fonte, frase) {
  const avisos = [];
  const { partes, desconhecidos } = separarEmojis(frase.texto);
  if (desconhecidos.length) avisos.push(`Esse emoji não tem figura: ${desconhecidos.join(" ")}`);
  const escala = 100 / fonte.unitsPerEm;
  const caixaH = fonte.charToGlyph("H").getBoundingBox();
  const maiuscula = caixaH.y2 > 0 ? caixaH.y2 * escala : 70;
  const espaco = fonte.getAdvanceWidth(" ", 100);
  const pedacos = [];
  let x = 0;
  let ultimoTexto = "";
  for (const p of partes) {
    if (p.tipo === "texto") {
      conferirCaracteres(fonte, p.texto);
      const s = secaoDoTrecho(M, guardar, fonte, p.texto, x);
      if (s) pedacos.push(s);
      x += fonte.getAdvanceWidth(p.texto, 100);
      ultimoTexto = p.texto;
    } else {
      if (pedacos.length && !/\s$/.test(ultimoTexto)) x += espaco;
      const figura = secaoDoEnfeite(M, guardar, { forma: p.id, tamanho: maiuscula, x: 0, y: 0, giro: 0 });
      const fb = figura.bounds();
      pedacos.push(guardar(figura.translate([x - fb.min[0], maiuscula / 2])));
      x += fb.max[0] - fb.min[0] + espaco;
      ultimoTexto = " ";
    }
  }
  if (!pedacos.length) return { sec: null, avisos }; // só emoji sem figura: a frase fica de fora
  let sec = guardar(M.CrossSection.union(pedacos));
  if (frase.posicaoArabesco !== "nenhum") {
    const b = sec.bounds();
    const largura = b.max[0] - b.min[0];
    const arabesco = secaoDoArabesco(M, guardar, frase.arabesco);
    if (frase.posicaoArabesco === "embaixo") {
      const a = guardar(arabesco.scale([largura / 100, largura / 100]));
      const ab = a.bounds();
      const altura = b.max[1] - b.min[1];
      sec = guardar(sec.add(guardar(a.translate([(b.min[0] + b.max[0]) / 2, b.min[1] + 0.1 * altura - ab.max[1]]))));
    } else {
      const k = (1.5 * maiuscula) / 100;
      const a = guardar(arabesco.scale([k, k]));
      const meia = 50 * k;
      const sobra = 0.05 * 100 * k;
      const esquerda = guardar(a.translate([b.min[0] - meia + sobra, maiuscula / 2]));
      const direita = guardar(guardar(a.scale([-1, 1])).translate([b.max[0] + meia - sobra, maiuscula / 2]));
      sec = guardar(M.CrossSection.union([sec, esquerda, direita]));
    }
  }
  return { sec: colocar(guardar, sec, frase.tamanho, frase.x, frase.y, frase.giro), avisos };
}

// Corta o que passa abaixo da linha dos pés (y = pes).
function acimaDosPes(M, guardar, sec, pes) {
  const faixa = guardar(guardar(M.CrossSection.square([4000, 4000])).translate([-2000, pes]));
  return guardar(sec.intersect(faixa));
}

// Sólidos de cada peça, na posição montada. o.altura pode descer para a palavra caber na mesa.
export function solidosDoLetreiro(M, guardar, fontes, o) {
  const avisos = [];
  const fonte = fonteDe(fontes, o.fontePalavra);
  let palavra = secaoDaPalavra(M, guardar, fonte, o.palavra, o.altura);
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const b = palavra.sec.bounds();
    const largura = b.max[0] - b.min[0];
    if (largura <= MAXIMO) break;
    const nova = Math.max(LIMITES_LETREIRO.altura[0], Math.floor((o.altura * MAXIMO) / largura) - tentativa);
    if (nova >= o.altura) break;
    o.altura = nova;
    palavra = secaoDaPalavra(M, guardar, fonte, o.palavra, o.altura);
  }
  if (o.alturaPedida && o.altura !== o.alturaPedida) avisos.push(`Altura ajustada para ${fmt(o.altura)} mm para caber na mesa.`);
  avisos.push(...palavra.avisos);
  const secPalavra = palavra.sec;
  const pes = secPalavra.bounds().min[1];
  const { encaixar, base } = criarEncaixe(M, guardar, {
    base: extrudar(guardar, secPalavra, 0, o.espessura),
    secBase: secPalavra,
    espessura: o.espessura,
    folga: o.folga,
    avisos,
    nomeBase: "palavra",
    recorte: guardar(guardar(M.CrossSection.square([4000, 4000])).translate([-2000, pes])),
  });
  const cortar = (sec, rotulo) => {
    const cortada = acimaDosPes(M, guardar, sec, pes);
    if (cortada.area() < 1) throw new Error(`${rotulo} fica toda abaixo dos pés. Suba a frase.`);
    return cortada;
  };
  const frases = [];
  const secFrases = [];
  o.frases.forEach((f, i) => {
    if (!f.ligado || !f.texto) return;
    const { sec, avisos: daFrase } = secaoDaFrase(M, guardar, fonteDe(fontes, f.fonte), f);
    avisos.push(...daFrase);
    if (!sec) return;
    ({ solido: frases[i], sec: secFrases[i] } = encaixar(cortar(sec, `A frase ${i + 1}`), f.espessura, `A frase ${i + 1}`));
  });
  const enfeites = [];
  const secEnfeites = [];
  o.enfeites.forEach((e, i) => {
    const sec = acimaDosPes(M, guardar, secaoDoEnfeite(M, guardar, e), pes);
    if (sec.area() < 1) throw new Error(`O enfeite ${i + 1} fica todo abaixo dos pés. Suba o enfeite.`);
    ({ solido: enfeites[i], sec: secEnfeites[i] } = encaixar(sec, e.espessura, `O enfeite ${i + 1}`));
  });
  return { secPalavra, palavra: base(), frases, secFrases, enfeites, secEnfeites, avisos };
}

export function pecasViradas(o) {
  const v = validarVirar(o?.virar);
  return { palavra: v.ligado && v.palavra, frase: v.ligado && v.frase, enfeites: v.ligado && v.enfeites };
}

export function objetosDoLetreiro(partes, virar, mesa = [260, 260]) {
  const vira = (nome) => (nome === "Palavra" && virar.palavra) || (nome.startsWith("Frase") && virar.frase) || (nome.startsWith("Enfeite") && virar.enfeites);
  return objetosDasPecas(partes, vira, mesa);
}

// { partes: [{ nome, cor, vertices, triangulos, volume, area }], malhas, camadas, caixa, cabe, avisos, opcoes, virar }
export function gerarLetreiro(M, fontes, entrada) {
  const o = validarOpcoesLetreiro(entrada);
  o.alturaPedida = o.altura;
  return comEscopo(M, (guardar) => {
    const s = solidosDoLetreiro(M, guardar, fontes, o);
    const peca = (nome, cor, solido) => ({ nome, cor, ...malhaDoSolido(solido, nome.toLowerCase()), area: solido.surfaceArea() });
    const partes = [peca("Palavra", o.corPalavra, s.palavra)];
    s.frases.forEach((solido, i) => {
      if (solido) partes.push(peca(`Frase ${i + 1}`, o.frases[i].cor, solido));
    });
    s.enfeites.forEach((solido, i) => partes.push(peca(`Enfeite ${i + 1}`, o.enfeites[i].cor, solido)));
    const caixas = [s.palavra, ...s.frases.filter(Boolean), ...s.enfeites].map((x) => x.boundingBox());
    const min = [0, 1, 2].map((k) => Math.min(...caixas.map((c) => c.min[k])));
    const max = [0, 1, 2].map((k) => Math.max(...caixas.map((c) => c.max[k])));
    const avisos = [...s.avisos];
    const cabe = max[0] - min[0] <= MAXIMO && max[1] - min[1] <= MAXIMO;
    if (!cabe) avisos.push(`O letreiro passou de ${MAXIMO} mm e não cabe na Kobra X. Diminua a palavra ou a frase.`);
    const camadas = [{ lacos: s.secPalavra.toPolygons(), cor: o.corPalavra }];
    s.secFrases.forEach((sec, i) => {
      if (sec) camadas.push({ lacos: sec.toPolygons(), cor: o.frases[i].cor });
    });
    s.secEnfeites.forEach((sec, i) => camadas.push({ lacos: sec.toPolygons(), cor: o.enfeites[i].cor }));
    const malhas = partes.map((p) => ({ nome: p.nome, volume: volumeImpresso(p.volume, p.area, o.preenchimento) }));
    delete o.alturaPedida;
    return { partes, malhas, camadas, caixa: { min, max }, cabe, avisos, opcoes: o, virar: pecasViradas(o) };
  });
}

// ---------- Tamanho automático (Escala, Pequeno/Médio/Grande) ----------
// Grande = 100%: a maior altura em que o letreiro todo cabe na mesa, até ALTURA_GRANDE.
export const ALTURA_GRANDE = 120;
export const ESCALA_LETREIRO = [10, 300];
export const TAMANHOS_LETREIRO = [
  { id: "pequeno", nome: "Pequeno", escala: 50 },
  { id: "medio", nome: "Médio", escala: 75 },
  { id: "grande", nome: "Grande", escala: 100 },
];

const decimo = (n) => Math.round(n * 10) / 10;
const prender = (n, [min, max]) => Math.min(max, Math.max(min, n));

// Tudo cresce junto: altura da palavra, tamanho e posição das frases e dos enfeites.
export function escalarLetreiro(o, fator) {
  const L = LIMITES_LETREIRO;
  const item = (x, limTamanho) => ({
    ...x,
    tamanho: prender(decimo(x.tamanho * fator), limTamanho),
    x: prender(decimo(x.x * fator), L.posicao),
    y: prender(decimo(x.y * fator), L.posicao),
  });
  return {
    ...o,
    altura: prender(decimo(o.altura * fator), L.altura),
    frases: o.frases.map((f) => item(f, L.tamanho)),
    enfeites: (o.enfeites ?? []).map((e) => item(e, L.tamanhoEnfeite)),
  };
}

// Largura e altura (mm) do letreiro montado, visto de frente.
function medidasDoLetreiro(M, guardar, fontes, o) {
  const palavra = secaoDaPalavra(M, guardar, fonteDe(fontes, o.fontePalavra), o.palavra, o.altura).sec;
  const pes = palavra.bounds().min[1];
  const secs = [palavra];
  for (const f of o.frases) {
    if (!f.ligado || !f.texto) continue;
    const { sec } = secaoDaFrase(M, guardar, fonteDe(fontes, f.fonte), f);
    if (sec) secs.push(acimaDosPes(M, guardar, sec, pes));
  }
  for (const e of o.enfeites) secs.push(acimaDosPes(M, guardar, secaoDoEnfeite(M, guardar, e), pes));
  const caixas = secs.filter((s) => s.area() > 0).map((s) => s.bounds());
  const larg = Math.max(...caixas.map((b) => b.max[0])) - Math.min(...caixas.map((b) => b.min[0]));
  const alt = Math.max(...caixas.map((b) => b.max[1])) - Math.min(...caixas.map((b) => b.min[1]));
  return [larg, alt];
}

// Opções com o tamanho da escala pedida (100 = Grande). Acima de 100 cresce até o limite da mesa.
// Devolve { opcoes, grande, mesa }: altura do Grande e a maior altura que cabe na mesa.
export function ajustarTamanho(M, fontes, entrada, escala = 100) {
  const o = validarOpcoesLetreiro(entrada);
  const [larg, alt] = comEscopo(M, (guardar) => medidasDoLetreiro(M, guardar, fontes, o));
  // tudo escala junto, então a medida cresce na mesma proporção da altura
  const mesa = Math.floor(o.altura * (MAXIMO / Math.max(larg, alt)) * 0.995);
  const grande = Math.min(ALTURA_GRANDE, mesa);
  const alvo = prender(Math.min(mesa, Math.round((grande * prender(escala, ESCALA_LETREIRO)) / 100)), LIMITES_LETREIRO.altura);
  const opcoes = escalarLetreiro({ ...entrada, altura: o.altura, frases: o.frases.map((f, i) => ({ ...entrada.frases?.[i], ...f })), enfeites: o.enfeites.map((e, i) => ({ ...entrada.enfeites?.[i], ...e })) }, alvo / o.altura);
  return { opcoes, grande, mesa };
}
