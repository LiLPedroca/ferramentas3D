// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Enfeites da Inicial decorativa: ícones do catálogo (Phosphor, ver enfeites-catalogo.js), a imagem
// do próprio usuário ("Minha imagem") e as 6 figuras antigas (feitas com círculos; saíram da tela na
// v0.85, mas os modelos salvos com elas continuam abrindo).
// colocar() deixa cada figura na altura, posição e giro pedidos.
import { CATEGORIAS_ENFEITE, ICONES_ENFEITE } from "./enfeites-catalogo.js";
import { comEscopo } from "./manifold.js";

export { CATEGORIAS_ENFEITE, ICONES_ENFEITE };

export const FORMAS_ANTIGAS = {
  coroa: { nome: "Coroa" },
  coracao: { nome: "Coração" },
  nuvem: { nome: "Nuvem" },
  estrela: { nome: "Estrela" },
  flor: { nome: "Flor" },
  borboleta: { nome: "Borboleta" },
};

export const FORMAS_ENFEITE = {
  ...FORMAS_ANTIGAS,
  ...Object.fromEntries(Object.entries(ICONES_ENFEITE).map(([id, { nome }]) => [id, { nome }])),
  imagem: { nome: "Minha imagem" },
};

// limites da "Minha imagem" guardada nas opções (laços em décimos, como os do catálogo)
export const LIMITE_IMAGEM = { lacos: 400, pontos: 20000 };

const circulo = (C, guardar, x, y, r) => guardar(guardar(C.circle(r, 64)).translate([x, y]));

const DESENHOS = {
  coracao(C, guardar) {
    const ponta = circulo(C, guardar, 0, -50, 1);
    const esquerda = guardar(C.hull([circulo(C, guardar, -24, 20, 27), ponta]));
    const direita = guardar(C.hull([circulo(C, guardar, 24, 20, 27), ponta]));
    return guardar(esquerda.add(direita));
  },
  estrela(C, guardar) {
    const pontos = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 21 : 50;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      pontos.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    // pontas levemente arredondadas (não quebram na impressão)
    return guardar(guardar(guardar(new C([pontos], "Positive")).offset(-1.5, "Round", 2, 32)).offset(1.5, "Round", 2, 32));
  },
  nuvem(C, guardar) {
    const bolhas = [
      [-32, -6, 16],
      [-12, 8, 22],
      [14, 12, 24],
      [36, -2, 16],
    ].map(([x, y, r]) => circulo(C, guardar, x, y, r));
    const baixo = guardar(C.hull([circulo(C, guardar, -34, -12, 10), circulo(C, guardar, 40, -12, 10)]));
    return guardar(C.union([...bolhas, baixo]));
  },
  coroa(C, guardar) {
    const corpo = guardar(
      new C(
        [
          [
            [-45, -35],
            [45, -35],
            [45, 22],
            [22, 0],
            [0, 30],
            [-22, 0],
            [-45, 22],
          ],
        ],
        "Positive",
      ),
    );
    const bolas = [
      [-45, 24],
      [0, 34],
      [45, 24],
    ].map(([x, y]) => circulo(C, guardar, x, y, 7));
    return guardar(C.union([corpo, ...bolas]));
  },
  flor(C, guardar) {
    const petalas = [];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / 5;
      petalas.push(circulo(C, guardar, 27 * Math.cos(a), 27 * Math.sin(a), 20));
    }
    return guardar(C.union([...petalas, circulo(C, guardar, 0, 0, 16)]));
  },
  borboleta(C, guardar) {
    const asa = (x, y, rx, ry) => guardar(guardar(guardar(C.circle(1, 64)).scale([rx, ry])).translate([x, y]));
    const corpo = guardar(C.hull([circulo(C, guardar, 0, 26, 5), circulo(C, guardar, 0, -30, 4)]));
    return guardar(C.union([asa(-24, 14, 24, 20), asa(24, 14, 24, 20), asa(-18, -18, 16, 14), asa(18, -18, 16, 14), corpo]));
  },
};

// Seção com a altura pedida, centrada na origem, girada (graus, anti-horário) e levada para (x, y).
export function colocar(guardar, sec, altura, x = 0, y = 0, giro = 0) {
  const b = sec.bounds();
  const k = altura / (b.max[1] - b.min[1]);
  const e = guardar(sec.scale([k, k]));
  const eb = e.bounds();
  const centrada = guardar(e.translate([-(eb.min[0] + eb.max[0]) / 2, -(eb.min[1] + eb.max[1]) / 2]));
  const girada = giro ? guardar(centrada.rotate(giro)) : centrada;
  return guardar(girada.translate([x, y]));
}

// laços em décimos ([x0, y0, x1, y1, ...]) → seção. NonZero: os furos do Phosphor vêm na volta contrária.
function secaoDosLacos(M, guardar, lacos) {
  const poligonos = lacos.map((l) => {
    const pts = [];
    for (let i = 0; i + 1 < l.length; i += 2) pts.push([l[i] / 10, l[i + 1] / 10]);
    return pts;
  });
  return guardar(new M.CrossSection(poligonos, "NonZero"));
}

// Confere os laços da "Minha imagem" (vêm das opções salvas). Devolve os laços ou lança erro.
export function validarLacos(lacos, rotulo) {
  const ok =
    Array.isArray(lacos) &&
    lacos.length > 0 &&
    lacos.length <= LIMITE_IMAGEM.lacos &&
    lacos.every((l) => Array.isArray(l) && l.length >= 6 && l.length % 2 === 0 && l.every(Number.isFinite)) &&
    lacos.reduce((t, l) => t + l.length / 2, 0) <= LIMITE_IMAGEM.pontos;
  if (!ok) throw new Error(`${rotulo}: imagem inválida. Escolha a imagem de novo.`);
  return lacos.map((l) => l.map(Math.round));
}

// Desenho de um enfeite (sem posição): { forma, lacos? }
export function desenhoDoEnfeite(M, guardar, enfeite) {
  if (enfeite.forma === "imagem") return secaoDosLacos(M, guardar, enfeite.lacos ?? []);
  const icone = ICONES_ENFEITE[enfeite.forma];
  if (icone) return secaoDosLacos(M, guardar, icone.lacos);
  const desenho = DESENHOS[enfeite.forma];
  if (!desenho) throw new Error("Figura de enfeite inválida.");
  return desenho(M.CrossSection, guardar);
}

// enfeite: { forma, tamanho, x, y, giro, lacos? }
export function secaoDoEnfeite(M, guardar, enfeite) {
  const sec = desenhoDoEnfeite(M, guardar, enfeite);
  if (sec.area() < 0.01) throw new Error("O enfeite ficou vazio.");
  return colocar(guardar, sec, enfeite.tamanho, enfeite.x, enfeite.y, enfeite.giro);
}

// Contornos da imagem do usuário (coresDoSvg: [{ cor, formas: [[externo, ...furos]] }], arte com 100
// de largura, Y para cima) → silhueta numa cor só, em laços de décimos. Manchas muito pequenas saem.
export function lacosDaImagem(M, cores) {
  return comEscopo(M, (guardar) => {
    const C = M.CrossSection;
    const formas = cores.flatMap((c) => c.formas).map((lacos) => guardar(new C(lacos, "EvenOdd")));
    if (!formas.length) throw new Error("A imagem ficou vazia. Tente outra imagem.");
    const tudo = guardar(guardar(C.union(formas)).simplify(0.05));
    const total = tudo.area();
    const pedacos = tudo.decompose().map(guardar).filter((p) => p.area() >= Math.max(0.5, total * 0.002));
    if (!pedacos.length || total < 1) throw new Error("A imagem ficou vazia. Tente outra imagem.");
    const sec = guardar(C.union(pedacos));
    const lacos = sec.toPolygons().map((l) => l.flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]));
    const pontos = lacos.reduce((t, l) => t + l.length / 2, 0);
    if (lacos.length > LIMITE_IMAGEM.lacos || pontos > LIMITE_IMAGEM.pontos) throw new Error("A imagem tem detalhes demais. Use uma imagem mais simples.");
    return lacos;
  });
}

// Caminho SVG ("M..L..Z") de uma figura, para os botões da janela (quadro 0–256, Y para baixo).
export function caminhoDoIcone(id) {
  const icone = ICONES_ENFEITE[id];
  if (!icone) return "";
  return icone.lacos
    .map((l) => {
      let d = "";
      for (let i = 0; i + 1 < l.length; i += 2) d += `${i ? "L" : "M"}${l[i] / 10} ${256 - l[i + 1] / 10}`;
      return `${d}Z`;
    })
    .join("");
}
