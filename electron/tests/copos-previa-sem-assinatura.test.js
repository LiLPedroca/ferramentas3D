import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { lerPacoteCopo } from "../src/renderer/modelos/copos.js";

// A assinatura Criae3D do fundo só aparece no arquivo exportado: na prévia o fundo fica liso (sem o
// relevo da logo), numa cor só.
const pasta = new URL("../src/renderer/assets/copos/", import.meta.url);

describe("prévia dos copos sem a assinatura do fundo", () => {
  it.each([1, 2, 3, 4])("copo %i: fundo liso, sem o relevo da logo, e de uma cor só", (id) => {
    const pacote = lerPacoteCopo(new Uint8Array(gunzipSync(readFileSync(new URL(`${id}.bin.gz`, pasta)))));
    let naLamina = 0, noFundo = 0;
    for (const p of pacote.partes) {
      const a = p.geometria.attributes.position.array;
      for (let i = 0; i < a.length; i += 9) {
        const alto = Math.max(a[i + 2], a[i + 5], a[i + 8]);
        if (alto <= 0.01) noFundo++;
        else if (alto <= 0.25) naLamina++;
      }
    }
    expect(naLamina).toBe(0); // nada da lâmina da assinatura (paredes e teto)
    expect(noFundo).toBe(160); // só o disco liso
    const comFundo = pacote.partes.filter((p) => {
      const a = p.geometria.attributes.position.array;
      for (let i = 0; i < a.length; i += 9) if (a[i + 2] <= 0.01 && a[i + 5] <= 0.01 && a[i + 8] <= 0.01) return true;
      return false;
    });
    expect(comFundo).toHaveLength(1);
  }, 60000);
});
