import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as opentype from "opentype.js";
import { beforeAll, describe, expect, it } from "vitest";
import { comEscopo, carregarManifold } from "../src/renderer/modelos/manifold.js";
import { FUNDO, gerarInicial, solidosDoInicial, validarOpcoesInicial } from "../src/renderer/modelos/inicial.js";

const pastaFontes = join(__dirname, "..", "src", "renderer", "assets", "fontes");
const fontes = new Map();
for (const nome of ["LilitaOne", "Pacifico", "Fredoka"]) {
  const b = readFileSync(join(pastaFontes, `${nome}-Regular.ttf`));
  fontes.set(nome, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
}

let M;
beforeAll(async () => {
  M = await carregarManifold();
});

// toda aresta em exatamente dois triângulos, percorrida uma vez em cada sentido, e volume positivo
function conferirFechada({ vertices, triangulos }) {
  const arestas = new Map();
  let volume = 0;
  for (let i = 0; i < triangulos.length; i += 3) {
    const t = [triangulos[i], triangulos[i + 1], triangulos[i + 2]];
    for (let k = 0; k < 3; k++) {
      const a = t[k];
      const b = t[(k + 1) % 3];
      const chave = a < b ? `${a}-${b}` : `${b}-${a}`;
      const e = arestas.get(chave) ?? [0, 0];
      e[0]++;
      e[1] += a < b ? 1 : -1;
      arestas.set(chave, e);
    }
    const [p, q, r] = t.map((k) => [vertices[k * 3], vertices[k * 3 + 1], vertices[k * 3 + 2]]);
    volume += (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }
  const ruins = [...arestas.values()].filter(([n, s]) => n !== 2 || s !== 0).length;
  return { ruins, volume };
}

function caixaDa({ vertices }) {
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
const soLetra = { nomes: [{ texto: "Pedro", ligado: false }, { ligado: false }] };

describe("validação", () => {
  it("inicial vazia vem do nome 1, em maiúscula", () => {
    expect(validarOpcoesInicial({ inicial: "", nomes: [{ texto: "érica" }] }).inicial).toBe("É");
  });
  it("inicial minúscula vira maiúscula", () => {
    expect(validarOpcoesInicial({ inicial: "p" }).inicial).toBe("P");
  });
  it("inicial com mais de um caractere é recusada", () => {
    expect(() => validarOpcoesInicial({ inicial: "AB" })).toThrow(/Inicial/);
  });
  it("altura fora do limite é recusada", () => {
    expect(() => validarOpcoesInicial({ altura: 260 })).toThrow(/Altura da letra/);
  });
});

describe("letra", () => {
  it("letra sólida: malha fechada, altura 200 e espessura 20", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", estilo: "solido", altura: 200, espessura: 20 });
    const letra = peca(r, "Letra");
    const { ruins, volume } = conferirFechada(letra);
    expect(ruins).toBe(0);
    expect(volume).toBeGreaterThan(0);
    const c = caixaDa(letra);
    expect(c.max[1] - c.min[1]).toBeCloseTo(200, 0);
    expect(c.min[2]).toBeCloseTo(0, 3);
    expect(c.max[2]).toBeCloseTo(20, 3);
  });

  it("contorno: fundo de 4 mm cheio e só a borda acima dele", () => {
    const corte = (estilo, z) =>
      comEscopo(M, (guardar) => {
        const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial({ ...soLetra, inicial: "P", estilo, montagem: "nenhuma" }));
        return guardar(s.letra.slice(z)).area();
      });
    // no fundo, o contorno cobre a mesma área da letra sólida (o miolo do P continua vazado)
    expect(corte("contorno", FUNDO / 2)).toBeCloseTo(corte("solido", FUNDO / 2), -1);
    // acima do fundo, só a borda
    expect(corte("contorno", 10)).toBeLessThan(corte("solido", 10) * 0.8);
    expect(corte("contorno", 10)).toBeGreaterThan(0);
  });

  it("contorno: malha fechada", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "A", estilo: "contorno" });
    expect(conferirFechada(peca(r, "Letra")).ruins).toBe(0);
  });
});
