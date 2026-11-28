import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { gerarChaveiro } from "../src/renderer/modelos/chaveiro.js";
import * as THREE from "three";
import { densidadeDoMaterial, gramasDaParte, pesoCurto, pesoDasMalhas, textoDoPeso } from "../src/renderer/modelos/estimativa.js";
import { carregarManifold } from "../src/renderer/modelos/manifold.js";

describe("peso estimado do filamento", () => {
  it.each([["PETG", 1.27], ["PLA", 1.24], ["PLA+", 1.24], ["Silk", 1.24], ["ABS", 1.05], ["ASA", 1.07], ["TPU", 1.22], ["Outro", 1.24]])("usa a densidade estimada do material %s", (material, densidade) => {
    expect(pesoDasMalhas([{ nome: "Peça", volume: 1000 }], densidadeDoMaterial(material)).total).toBeCloseTo(densidade, 5);
  });

  it("prévia curta e custo usam a mesma densidade de PETG", () => {
    const malhas = [{ nome: "Caneca", volume: 10000 }];
    expect(pesoDasMalhas(malhas, densidadeDoMaterial("PETG")).total).toBeCloseTo(12.7, 5);
    expect(pesoCurto(malhas, densidadeDoMaterial("PETG"))).toBe("≈ 13 g");
  });

  it("volume (mm³) × densidade do PLA", () => {
    // cubo de 10 mm = 1 cm³ → 1,24 g
    const r = pesoDasMalhas([{ nome: "Base", volume: 1000 }, { nome: "Texto", volume: 500 }]);
    expect(r.total).toBeCloseTo(1.86, 5);
    expect(r.partes[1].gramas).toBeCloseTo(0.62, 5);
    expect(textoDoPeso(r)).toBe("≈ 1,9 g de filamento (Base 1,2 g · Texto 0,6 g)");
    expect(pesoCurto([{ nome: "x", volume: 20000 }])).toBe("≈ 25 g");
  });

  it("chaveiro: volume das malhas confere com a área × espessura", async () => {
    const M = await carregarManifold();
    const b = readFileSync(join(__dirname, "..", "src", "renderer", "assets", "fontes", "Fredoka-Regular.ttf"));
    const fonte = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    const r = gerarChaveiro(M, fonte, { texto: "Ana", base: 2.4, relevo: 1.2, estilo: "retangular" });
    // base: largura × altura × 2,4 menos o furo e cantos, mais a argola → ordem de grandeza conhecida
    const [lx, ly] = r.dimensoes;
    expect(r.malhas[0].volume).toBeGreaterThan(lx * ly * 2.4 * 0.5);
    expect(r.malhas[0].volume).toBeLessThan(lx * ly * 2.4);
    const peso = pesoDasMalhas(r.malhas);
    expect(peso.total).toBeGreaterThan(1);
    expect(peso.total).toBeLessThan(20);
  });
});

describe("gramas de uma parte (aviso de falta de filamento)", () => {
  it("usa o volume impresso da parte quando ele existe", () => {
    const geometria = new THREE.BoxGeometry(10, 10, 10); // 1000 mm³ maciço
    expect(gramasDaParte({ geometria, volume: 200 }, 1)).toBeCloseTo(0.2, 5);
  });
  it("sem volume, conta a geometria maciça", () => {
    const geometria = new THREE.BoxGeometry(10, 10, 10);
    expect(gramasDaParte({ geometria }, 1)).toBeCloseTo(1, 3);
  });
});
