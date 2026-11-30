import { beforeAll, describe, expect, it } from "vitest";
import { criarEncaixe, extrudar, objetosDasPecas, REBAIXO } from "../src/renderer/modelos/encaixe.js";
import { comEscopo, carregarManifold, malhaDoSolido } from "../src/renderer/modelos/manifold.js";

let M;
beforeAll(async () => {
  M = await carregarManifold();
});

describe("motor de encaixe comum", () => {
  it("peça plana entra REBAIXO mm na base, que perde o volume do rebaixo", () => {
    const [zPeca, perda] = comEscopo(M, (guardar) => {
      const C = M.CrossSection;
      const secBase = guardar(guardar(C.square([100, 100])).translate([-50, -50]));
      const base = extrudar(guardar, secBase, 0, 20);
      const antes = base.volume();
      const { encaixar, base: final } = criarEncaixe(M, guardar, { base, secBase, espessura: 20, folga: 0, avisos: [] });
      const { solido } = encaixar(guardar(C.circle(20, 128)), 6, "O círculo");
      return [solido.boundingBox().min[2], antes - final().volume()];
    });
    expect(zPeca).toBeCloseTo(20 - REBAIXO, 3);
    expect(perda).toBeGreaterThan(Math.PI * 400 * REBAIXO * 0.95);
    expect(perda).toBeLessThan(Math.PI * 400 * REBAIXO * 1.05);
  });

  it("objetosDasPecas vira uma cópia: a malha de entrada não muda", () => {
    const peca = comEscopo(M, (guardar) => ({ nome: "Palavra", cor: "#f4f4f4", ...malhaDoSolido(guardar(M.Manifold.cube([10, 10, 5])), "p") }));
    const antes = Float32Array.from(peca.vertices);
    const [o] = objetosDasPecas([peca], () => true);
    o.partes[0].geometria.computeBoundingBox();
    expect(o.partes[0].geometria.boundingBox.min.z).toBeCloseTo(0, 5);
    expect(peca.vertices).toEqual(antes);
  });
});
