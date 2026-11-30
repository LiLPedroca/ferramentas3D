import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as opentype from "opentype.js";
import { beforeAll, describe, expect, it } from "vitest";
import { achatarCaminho, caminhoDoTexto } from "../src/renderer/modelos/chaveiro.js";
import { comEscopo, carregarManifold } from "../src/renderer/modelos/manifold.js";
import {
  ajustarTamanho,
  ALTURA_GRANDE,
  embutirAcentos,
  escalarLetreiro,
  gerarLetreiro,
  MODELOS_LETREIRO,
  objetosDoLetreiro,
  PADRAO_LETREIRO,
  pecasViradas,
  secaoDaFrase,
  secaoDaPalavra,
  validarOpcoesLetreiro,
} from "../src/renderer/modelos/letreiro.js";

const pastaFontes = join(__dirname, "..", "src", "renderer", "assets", "fontes");
const fontes = new Map();
for (const nome of ["LilitaOne", "Pacifico"]) {
  const b = readFileSync(join(pastaFontes, `${nome}-Regular.ttf`));
  fontes.set(nome, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
}

let M;
beforeAll(async () => {
  M = await carregarManifold();
});

function conferirFechada({ triangulos }) {
  const arestas = new Map();
  for (let i = 0; i < triangulos.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangulos[i + k];
      const b = triangulos[i + ((k + 1) % 3)];
      const chave = a < b ? `${a}-${b}` : `${b}-${a}`;
      const e = arestas.get(chave) ?? [0, 0];
      e[0]++;
      e[1] += a < b ? 1 : -1;
      arestas.set(chave, e);
    }
  }
  return [...arestas.values()].filter(([n, s]) => n !== 2 || s !== 0).length;
}

function caixa({ vertices }) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], vertices[i + k]);
      max[k] = Math.max(max[k], vertices[i + k]);
    }
  }
  return { min, max };
}

const peca = (r, nome) => r.partes.find((p) => p.nome === nome);
const lilita = () => fontes.get("LilitaOne");
const pacifico = () => fontes.get("Pacifico");
const semFrases = { frases: [{ ligado: false }, { ligado: false }] };

describe("palavra grande", () => {
  it("ORE vira uma peça, com a altura pedida e os pés na mesma linha", () => {
    const [pecas, altura, pes] = comEscopo(M, (guardar) => {
      const { sec } = secaoDaPalavra(M, guardar, lilita(), "ORE", 100);
      const b = sec.bounds();
      // pés de R e E: o ponto mais baixo da metade direita
      const direita = guardar(sec.intersect(guardar(guardar(M.CrossSection.square([1000, 1000])).translate([(b.min[0] + b.max[0]) / 2, -500]))));
      return [sec.decompose().map(guardar).length, b.max[1] - b.min[1], [b.min[1], direita.bounds().min[1]]];
    });
    expect(pecas).toBe(1);
    expect(altura).toBeGreaterThan(99.5);
    expect(altura).toBeLessThan(103); // o O passa um pouco da linha de base
    expect(Math.abs(pes[0] - pes[1])).toBeLessThan(2);
  });

  it("acento, ponto e cedilha entram na letra, sem ponte", () => {
    const r = comEscopo(M, (guardar) =>
      ["Ã", "É", "Ç", "Ô", "i", "j"].map((l) => {
        const caminho = caminhoDoTexto(lilita(), l);
        const sec = guardar(new M.CrossSection(achatarCaminho(caminho.commands, 0.02), "NonZero"));
        const antes = sec.decompose().map(guardar).length;
        const depois = embutirAcentos(M, guardar, sec);
        return [l, antes, depois.decompose().map(guardar).length, depois.area() / sec.area()];
      }),
    );
    expect(r.filter(([, antes]) => antes === 2).map(([l]) => l)).toEqual(expect.arrayContaining(["Ã", "É", "i", "j"]));
    for (const [, , depois, area] of r) {
      expect(depois).toBe(1);
      // só sobrepõe: não ganha área de ponte
      expect(area).toBeLessThanOrEqual(1);
      expect(area).toBeGreaterThan(0.9);
    }
  });

  it("palavra com acento sai numa peça", () => {
    for (const palavra of ["MAMÃE", "CORAÇÃO", "FÉ"]) {
      const pecas = comEscopo(M, (guardar) => secaoDaPalavra(M, guardar, lilita(), palavra, 60).sec.decompose().map(guardar).length);
      expect(pecas).toBe(1);
    }
  });

  it("espaço não separa a palavra", () => {
    const pecas = comEscopo(M, (guardar) => secaoDaPalavra(M, guardar, lilita(), "PAI NOSSO", 60).sec.decompose().map(guardar).length);
    expect(pecas).toBe(1);
  });

  it("letra com perna abaixo dos pés dá aviso", () => {
    const avisos = comEscopo(M, (guardar) => secaoDaPalavra(M, guardar, lilita(), "pg", 80).avisos);
    expect(avisos.join(" ")).toMatch(/desce abaixo dos pés/);
  });

  it("PAPAI alto demais: a altura desce até caber na mesa", () => {
    const r = gerarLetreiro(M, fontes, { ...semFrases, palavra: "PAPAI", altura: 200 });
    const c = caixa(peca(r, "Palavra"));
    expect(c.max[0] - c.min[0]).toBeLessThanOrEqual(250);
    expect(r.opcoes.altura).toBeLessThan(200);
    expect(r.avisos.join(" ")).toMatch(/Altura ajustada para/);
    expect(r.cabe).toBe(true);
  });
});

describe("frases", () => {
  const frase = (extra = {}) => ({ ...PADRAO_LETREIRO.frases[0], texto: "eu te amo", tamanho: 40, x: 0, y: 0, ...extra });

  it("emoji entra na mesma linha, mais larga e numa peça", () => {
    const [semEmoji, comEmoji, pecas, pecasSem] = comEscopo(M, (guardar) => {
      const sa = secaoDaFrase(M, guardar, pacifico(), frase()).sec;
      const a = sa.bounds();
      const s = secaoDaFrase(M, guardar, pacifico(), frase({ texto: "eu te amo ❤" })).sec;
      const b = s.bounds();
      return [(a.max[0] - a.min[0]) / (a.max[1] - a.min[1]), (b.max[0] - b.min[0]) / (b.max[1] - b.min[1]), s.decompose().map(guardar).length, sa.decompose().map(guardar).length];
    });
    expect(comEmoji).toBeGreaterThan(semEmoji * 1.1);
    // cada palavra cursiva é um pedaço; o coração soma no máximo um (ganha ponte ao encaixar)
    expect(pecas).toBeLessThanOrEqual(pecasSem + 1);
  });

  it("emoji sem figura vira aviso; frase só com emoji é válida", () => {
    const avisos = comEscopo(M, (guardar) => secaoDaFrase(M, guardar, pacifico(), frase({ texto: "oi 👍" })).avisos);
    expect(avisos.join(" ")).toMatch(/Esse emoji não tem figura: 👍/);
    const r = gerarLetreiro(M, fontes, { palavra: "ORE", frases: [frase({ texto: "❤", tamanho: 30 }), { ligado: false }] });
    expect(conferirFechada(peca(r, "Frase 1"))).toBe(0);
  });

  it("arabesco embaixo deixa a frase mais alta; dos lados, mais larga", () => {
    const medir = (extra) =>
      comEscopo(M, (guardar) => {
        // tamanho = altura do bloco todo: compara as proporções
        const b = secaoDaFrase(M, guardar, pacifico(), frase(extra)).sec.bounds();
        return (b.max[0] - b.min[0]) / (b.max[1] - b.min[1]);
      });
    const nada = medir({ posicaoArabesco: "nenhum" });
    expect(medir({ posicaoArabesco: "embaixo", arabesco: "espiral" })).toBeLessThan(nada * 0.9);
    expect(medir({ posicaoArabesco: "lados", arabesco: "folhas" })).toBeGreaterThan(nada * 1.1);
  });

  it("frase abaixo dos pés é cortada reto; toda abaixo dá erro", () => {
    const r = gerarLetreiro(M, fontes, { palavra: "ORE", altura: 100, frases: [frase({ texto: "e confie", y: -45 }), { ligado: false }] });
    expect(caixa(peca(r, "Frase 1")).min[1]).toBeGreaterThanOrEqual(caixa(peca(r, "Palavra")).min[1] - 0.01);
    expect(() => gerarLetreiro(M, fontes, { palavra: "ORE", altura: 100, frases: [frase({ texto: "e confie", y: -150 }), { ligado: false }] })).toThrow(
      /A frase 1 fica toda abaixo dos pés/,
    );
  });
});

describe("letreiro inteiro", () => {
  it("os 3 modelos prontos geram, cabem e têm malhas fechadas", () => {
    expect(Object.keys(MODELOS_LETREIRO)).toEqual(["oreConfie", "melhorPapai", "paraSempre"]);
    for (const [id, modelo] of Object.entries(MODELOS_LETREIRO)) {
      const r = gerarLetreiro(M, fontes, { ...PADRAO_LETREIRO, ...modelo.opcoes });
      expect(r.cabe, id).toBe(true);
      for (const p of r.partes) expect(conferirFechada(p), `${id} ${p.nome}`).toBe(0);
    }
  });

  it("modelos prontos saem retos (frases sem giro)", () => {
    for (const [id, m] of Object.entries(MODELOS_LETREIRO)) for (const f of m.opcoes.frases) expect(f.giro ?? 0, id).toBe(0);
  });

  it("padrão abre em Ore e confie", () => {
    expect(PADRAO_LETREIRO.palavra).toBe("ORE");
    expect(PADRAO_LETREIRO.frases[0].texto).toBe("e confie");
  });

  it("frente na mesa: padrão vira as três; exportar duas vezes dá igual", () => {
    const r = gerarLetreiro(M, fontes, PADRAO_LETREIRO);
    expect(pecasViradas(r.opcoes)).toEqual({ palavra: true, frase: true, enfeites: true });
    const a = objetosDoLetreiro(r.partes, r.virar).map((o) => Float32Array.from(o.partes[0].geometria.getAttribute("position").array));
    const b = objetosDoLetreiro(r.partes, r.virar).map((o) => o.partes[0].geometria);
    expect(b.map((g) => Float32Array.from(g.getAttribute("position").array))).toEqual(a);
    for (const g of b) {
      g.computeBoundingBox();
      expect(g.boundingBox.min.z).toBeCloseTo(0, 3);
    }
  });

  it("validação", () => {
    expect(() => validarOpcoesLetreiro({ palavra: "" })).toThrow(/Palavra: digite uma palavra/);
    expect(() => validarOpcoesLetreiro({ palavra: "ABCDEFGHIJKLM" })).toThrow(/Palavra: use até 12 letras/);
    expect(() => validarOpcoesLetreiro({ frases: [{ texto: "x".repeat(31) }] })).toThrow(/Frase 1: use até 30 letras/);
    expect(() => validarOpcoesLetreiro({ frases: [{ texto: "oi", arabesco: "x" }] })).toThrow(/Arabesco/);
    expect(validarOpcoesLetreiro({ palavra: "Pietra" }).palavra).toBe("Pietra");
  });
});

describe("revisão final", () => {
  it("palavra com espaço avisa que o espaço sai", () => {
    const r = gerarLetreiro(M, fontes, { ...semFrases, palavra: "PAI NOSSO", altura: 60 });
    expect(r.avisos.join(" ")).toMatch(/O espaço da palavra grande foi tirado/);
  });

  it("frase só com emoji sem figura não derruba o letreiro: fica de fora com aviso", () => {
    const r = gerarLetreiro(M, fontes, { palavra: "ORE", frases: [{ ...PADRAO_LETREIRO.frases[0], texto: "👍" }, { ligado: false }] });
    expect(r.partes.map((x) => x.nome)).toEqual(["Palavra"]);
    expect(r.avisos.join(" ")).toMatch(/Esse emoji não tem figura: 👍/);
  });
});

describe("tamanho automático", () => {
  const largura = (r) => r.caixa.max[0] - r.caixa.min[0];

  it("Grande: palavra comprida enche a mesa, curta para nos 120 mm", () => {
    const longo = ajustarTamanho(M, fontes, { ...PADRAO_LETREIRO, ...semFrases, palavra: "MAMÃE", altura: 40 });
    const r = gerarLetreiro(M, fontes, longo.opcoes);
    expect(r.cabe).toBe(true);
    expect(largura(r)).toBeGreaterThan(240);
    expect(r.opcoes.altura).toBe(longo.grande);

    const curto = ajustarTamanho(M, fontes, { ...PADRAO_LETREIRO, ...semFrases, palavra: "FÉ", altura: 40 });
    expect(curto.grande).toBe(ALTURA_GRANDE);
    expect(curto.opcoes.altura).toBe(120);
  });

  it("frases crescem junto e o encaixe continua no mesmo lugar", () => {
    const base = { ...PADRAO_LETREIRO, ...MODELOS_LETREIRO.melhorPapai.opcoes };
    const { opcoes } = ajustarTamanho(M, fontes, base, 50);
    const f = opcoes.altura / base.altura;
    expect(opcoes.frases[0].tamanho).toBeCloseTo(base.frases[0].tamanho * f, 0);
    expect(opcoes.frases[0].x).toBeCloseTo(base.frases[0].x * f, 0);
    expect(opcoes.frases[1].y).toBeCloseTo(base.frases[1].y * f, 0);
    expect(gerarLetreiro(M, fontes, opcoes).cabe).toBe(true);
  });

  it("Pequeno e Médio são metade e 3/4 do Grande; acima de 100% para na mesa", () => {
    const base = { ...PADRAO_LETREIRO, ...MODELOS_LETREIRO.oreConfie.opcoes };
    const g = ajustarTamanho(M, fontes, base, 100);
    expect(ajustarTamanho(M, fontes, base, 50).opcoes.altura).toBe(Math.round(g.grande / 2));
    expect(ajustarTamanho(M, fontes, base, 75).opcoes.altura).toBe(Math.round(g.grande * 0.75));
    const enorme = ajustarTamanho(M, fontes, base, 300);
    expect(enorme.opcoes.altura).toBe(enorme.mesa);
    expect(gerarLetreiro(M, fontes, enorme.opcoes).cabe).toBe(true);
  });

  it("escalar mexe em frases e enfeites", () => {
    const o = escalarLetreiro({ altura: 100, frases: [{ tamanho: 40, x: 10, y: -20 }], enfeites: [{ tamanho: 30, x: 50, y: 5 }] }, 0.5);
    expect(o).toMatchObject({ altura: 50, frases: [{ tamanho: 20, x: 5, y: -10 }], enfeites: [{ tamanho: 15, x: 25, y: 2.5 }] });
  });
});
