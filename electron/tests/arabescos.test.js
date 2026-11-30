import { beforeAll, describe, expect, it } from "vitest";
import { ARABESCOS, caminhoDoArabesco, POSICOES_ARABESCO, secaoDoArabesco } from "../src/renderer/modelos/arabescos.js";
import { comEscopo, carregarManifold } from "../src/renderer/modelos/manifold.js";

let M;
beforeAll(async () => {
  M = await carregarManifold();
});

describe("arabescos", () => {
  it("3 desenhos e 3 posições", () => {
    expect(Object.keys(ARABESCOS)).toEqual(["espiral", "onda", "folhas"]);
    expect(POSICOES_ARABESCO).toEqual(["nenhum", "embaixo", "lados"]);
  });

  it("cada desenho: uma peça só, 100 de largura, baixo, centrado", () => {
    for (const id of Object.keys(ARABESCOS)) {
      const [pecas, largura, altura, area, cx, cy] = comEscopo(M, (guardar) => {
        const sec = secaoDoArabesco(M, guardar, id);
        const b = sec.bounds();
        return [sec.decompose().map(guardar).length, b.max[0] - b.min[0], b.max[1] - b.min[1], sec.area(), (b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
      });
      expect(pecas, id).toBe(1);
      expect(largura, id).toBeCloseTo(100, 0);
      expect(altura, id).toBeLessThanOrEqual(30);
      expect(area, id).toBeGreaterThan(150);
      expect(Math.abs(cx), id).toBeLessThan(0.01);
      expect(Math.abs(cy), id).toBeLessThan(0.01);
    }
  });

  it("caminho SVG para os botões", () => {
    for (const id of Object.keys(ARABESCOS)) expect(caminhoDoArabesco(id), id).toMatch(/^M[\d.-]+ [\d.-]+L/);
    expect(caminhoDoArabesco("nada")).toBe("");
  });
});
