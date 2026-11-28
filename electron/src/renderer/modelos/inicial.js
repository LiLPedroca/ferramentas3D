// Inicial decorativa com nome: letra grande com 1 ou 2 nomes encaixados num rebaixo da letra.
// Cada peça sai numa placa própria do 3MF, na sua cor (não precisa de AMS).
import { secaoDoTexto } from "./chaveiro.js";
import { HEX } from "./cores-prontas.js";
import { comEscopo, malhaDoSolido, unirIlhas } from "./manifold.js";

export const REBAIXO = 2; // mm que o nome entra na letra
export const FUNDO = 4; // mm do fundo fino do estilo Contorno
export const FOLGA = 0.2; // mm de folga total do encaixe (deslizante)
export const MAXIMO = 250; // mm: limite em X e Y para caber na Kobra X (mesa de 260 mm)

export const ESTILOS_LETRA = ["solido", "contorno"];
export const MONTAGENS = ["pendurar", "empe", "nenhuma"]; // "nenhuma" só para comparação nos testes

const NOME_PADRAO = { texto: "", fonte: "Pacifico", tamanho: 60, espessura: 6, x: 0, y: -10, cor: HEX.branco, ligado: true };

export const PADRAO_INICIAL = {
  inicial: "",
  estilo: "solido",
  fonteLetra: "LilitaOne",
  altura: 200,
  espessura: 20,
  borda: 8,
  corLetra: HEX.azul,
  montagem: "pendurar",
  nomes: [
    { ...NOME_PADRAO, texto: "Pedro" },
    { ...NOME_PADRAO, tamanho: 40, y: -60, ligado: false },
  ],
};

export const LIMITES_INICIAL = {
  altura: [60, 250],
  espessura: [8, 40],
  borda: [4, 20],
  tamanho: [15, 150],
  espessuraNome: [3, 15],
  posicao: [-150, 150],
};

const COR = /^#[0-9a-f]{6}$/i;
const fmt = (n) => n.toLocaleString("pt-BR");

function numero(valor, nome, [min, max]) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nome}: use de ${fmt(min)} a ${fmt(max)} mm.`);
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
    cor: COR.test(n.cor) ? n.cor : padrao.cor,
    ligado: n.ligado !== false,
  };
}

export function validarOpcoesInicial(entrada = {}) {
  const e = { ...PADRAO_INICIAL, ...entrada };
  const nomes = [0, 1].map((i) => validarNome(entrada.nomes?.[i], PADRAO_INICIAL.nomes[i], i));
  let inicial = [...String(e.inicial ?? "").trim()];
  if (inicial.length > 1) throw new Error("Inicial: use uma letra só.");
  if (!inicial.length) inicial = [...nomes[0].texto].slice(0, 1);
  if (!inicial.length) throw new Error("Inicial: digite uma letra ou um nome.");
  if (!ESTILOS_LETRA.includes(e.estilo)) throw new Error("Estilo da letra inválido.");
  if (!MONTAGENS.includes(e.montagem)) throw new Error("Montagem inválida.");
  return {
    inicial: inicial[0].toLocaleUpperCase("pt-BR"),
    estilo: e.estilo,
    fonteLetra: String(e.fonteLetra || PADRAO_INICIAL.fonteLetra),
    altura: numero(e.altura, "Altura da letra", LIMITES_INICIAL.altura),
    espessura: numero(e.espessura, "Espessura da letra", LIMITES_INICIAL.espessura),
    borda: numero(e.borda, "Borda", LIMITES_INICIAL.borda),
    corLetra: COR.test(e.corLetra) ? e.corLetra : PADRAO_INICIAL.corLetra,
    montagem: e.montagem,
    nomes,
  };
}

function fonteDe(fontes, id) {
  const f = fontes.get(id);
  if (!f) throw new Error("Fonte não carregada.");
  return f;
}

// Seção do texto com a altura pedida, centrada em (cx, cy).
function secaoComAltura(M, guardar, fonte, texto, altura, cx = 0, cy = 0) {
  const s = secaoDoTexto(M, guardar, fonte, texto, 100);
  const b = s.bounds();
  const k = altura / (b.max[1] - b.min[1]);
  const e = guardar(s.scale([k, k]));
  const eb = e.bounds();
  return guardar(e.translate([cx - (eb.min[0] + eb.max[0]) / 2, cy - (eb.min[1] + eb.max[1]) / 2]));
}

// Seção da letra com a altura pedida, centrada em (0, 0).
export function secaoDaLetra(M, guardar, fonte, o) {
  return secaoComAltura(M, guardar, fonte, o.inicial, o.altura);
}

const extrudar = (guardar, secao, de, ate) => guardar(guardar(secao.extrude(ate - de)).translate([0, 0, de]));

// Sólidos (Manifold) de cada peça, já na posição montada. Tudo passa por guardar().
export function solidosDoInicial(M, guardar, fontes, o) {
  const secLetra = secaoDaLetra(M, guardar, fonteDe(fontes, o.fonteLetra), o);
  const contorno = o.estilo === "contorno";
  const miolo = contorno ? guardar(secLetra.offset(-o.borda, "Round", 2, 64)) : null;
  let letra;
  if (contorno) {
    const borda = guardar(secLetra.subtract(miolo));
    letra = guardar(extrudar(guardar, borda, 0, o.espessura).add(extrudar(guardar, secLetra, 0, FUNDO)));
  } else {
    letra = extrudar(guardar, secLetra, 0, o.espessura);
  }

  // nomes: chapa plana apoiada 2 mm abaixo da face da letra; no Contorno, desce até o fundo dentro da letra
  const avisos = [];
  const nomes = [];
  const secNomes = [];
  const apoio = o.espessura - REBAIXO;
  o.nomes.forEach((n, i) => {
    if (!n.ligado || !n.texto) return;
    const sec = secaoDoNome(M, guardar, fonteDe(fontes, n.fonte), n);
    const encosta = guardar(sec.intersect(secLetra));
    if (encosta.area() < 1) throw new Error(`O nome ${i + 1} não encosta na letra. Mude a posição.`);
    if (encosta.area() < 0.3 * sec.area()) avisos.push(`O nome ${i + 1} encosta pouco na letra: use cola.`);
    letra = guardar(letra.subtract(extrudar(guardar, guardar(encosta.offset(FOLGA / 2, "Round", 2, 32)), apoio, o.espessura + 1)));
    let solido = extrudar(guardar, sec, apoio, apoio + n.espessura);
    if (contorno) {
      const dentro = guardar(guardar(sec.intersect(miolo)).offset(-FOLGA / 2, "Round", 2, 32));
      if (dentro.area() > 1) solido = guardar(solido.add(extrudar(guardar, dentro, FUNDO, apoio + 0.01)));
    }
    nomes[i] = solido;
    secNomes[i] = sec;
  });
  return { secLetra, letra, nomes, secNomes, base: null, avisos };
}

// Seção do nome: altura do texto = tamanho, centro em (x, y), letras soltas ligadas por pontes.
export function secaoDoNome(M, guardar, fonte, nome) {
  const sec = secaoComAltura(M, guardar, fonte, nome.texto, nome.tamanho, nome.x, nome.y);
  return unirIlhas(M, guardar, sec, 2.4);
}

// Gera as peças: { partes: [{ nome, cor, vertices, triangulos, volume }], caixa, cabe, avisos, opcoes }.
export function gerarInicial(M, fontes, entrada) {
  const o = validarOpcoesInicial(entrada);
  return comEscopo(M, (guardar) => {
    const s = solidosDoInicial(M, guardar, fontes, o);
    const partes = [{ nome: "Letra", cor: o.corLetra, ...malhaDoSolido(s.letra, "letra") }];
    s.nomes.forEach((solido, i) => {
      if (solido) partes.push({ nome: `Nome ${i + 1}`, cor: o.nomes[i].cor, ...malhaDoSolido(solido, `nome ${i + 1}`) });
    });
    const b = s.letra.boundingBox();
    return { partes, caixa: { min: b.min, max: b.max }, cabe: true, avisos: s.avisos, opcoes: o };
  });
}
