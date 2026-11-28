import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { codigoInteiro, folhasDoTriangulo, lerMalhaPintada, lerPacoteRegioes, repintar, repintarModelo } from "../src/renderer/modelos/copos-regioes.js";
import { lerPintura } from "../src/renderer/modelos/ler3mf.js";
import { lerPacoteCopo } from "../src/renderer/modelos/copos.js";
import { colorir3mf, colorir3mfMultipartes, pinturaPorPartes } from "../src/renderer/modelos/copos-exportar.js";

const pasta = new URL("../src/renderer/assets/copos/", import.meta.url);
const modeloDe = (id) => strFromU8(unzipSync(new Uint8Array(readFileSync(new URL(`${id}.3mf`, pasta))), { filter: (f) => f.name === "3D/3dmodel.model" })["3D/3dmodel.model"]);
const regioesDe = (id) => lerPacoteRegioes(new Uint8Array(gunzipSync(readFileSync(new URL(`${id}-regioes.bin.gz`, pasta)))));
const TRI = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];

describe("pintura por partes dos copos", () => {
  it("escreve o código de triângulo inteiro como o fatiador", () => {
    expect([1, 2, 3, 4, 17, 18].map(codigoInteiro)).toEqual(["4", "8", "0C", "1C", "EC", "0FC"]);
    for (const f of [1, 2, 3, 9, 17, 18, 20]) expect(lerPintura(codigoInteiro(f), TRI)).toEqual([{ v: TRI, filamento: f }]);
  });

  it("regrava triângulos subdivididos sem mudar as divisões", () => {
    const texto = modeloDe(2);
    const codigos = [...new Set([...texto.matchAll(/paint_color="([^"]{3,})"/g)].map((m) => m[1]))].slice(0, 60);
    expect(codigos.length).toBeGreaterThan(5);
    for (const codigo of codigos) {
      const folhas = lerPintura(codigo, TRI);
      let k = 0;
      expect(repintar(codigo, () => folhas[k++].filamento)).toBe(codigo.toUpperCase());
      // tudo no filamento 5: mesmas folhas, outra cor
      const outra = lerPintura(repintar(codigo, () => 5), TRI);
      expect(outra.map((f) => f.v)).toEqual(folhas.map((f) => f.v));
      expect(outra.every((f) => f.filamento === 5)).toBe(true);
    }
  }, 120000);

  it("copo 4: as partes cobrem todas as folhas e repintar sem mudar cor devolve a mesma pintura", () => {
    const texto = modeloDe(4);
    const { vertices, triangulos, codigos } = lerMalhaPintada(texto);
    const v = (k) => [vertices[k * 3], vertices[k * 3 + 1], vertices[k * 3 + 2]];
    const originais = [];
    codigos.forEach((c, t) => folhasDoTriangulo(c, [v(triangulos[t * 3]), v(triangulos[t * 3 + 1]), v(triangulos[t * 3 + 2])]).forEach((f) => originais.push(f.filamento || 1)));
    const { regioes, folhas } = regioesDe(4);
    expect(folhas.length).toBe(originais.length);
    folhas.forEach((r, k) => expect(regioes[r].filamento).toBe(originais[k]));
    const mesma = repintarModelo(texto, folhas, regioes.map((r) => r.filamento));
    expect(lerMalhaPintada(mesma).codigos).toEqual(codigos.map((c) => (c || "4").toUpperCase()));
  });

  it("prévia: uma parte por região visível, com o grupo dela", () => {
    for (const id of [1, 2, 3, 4]) {
      const pacote = lerPacoteCopo(new Uint8Array(gunzipSync(readFileSync(new URL(`${id}.bin.gz`, pasta)))));
      const { regioes } = regioesDe(id);
      const visiveis = regioes.map((r, k) => ({ ...r, k })).filter((r) => !r.oculta);
      expect(pacote.partes.map((p) => p.regiao)).toEqual(visiveis.map((r) => r.k));
      expect(pacote.partes.map((p) => p.grupo)).toEqual(visiveis.map((r) => r.filamento - 1));
      // filamento 1 = Principal (preto no original), 2 = Detalhes (branco)
      expect(pacote.cores).toEqual(["#000000", "#ffffff"]);
      expect(pacote.partes.map((p) => p.cor)).toEqual(pacote.partes.map((p) => pacote.cores[p.grupo]));
      expect(new Set(pacote.partes.map((p) => p.nome)).size).toBe(pacote.partes.length);
    }
  }, 120000);

  it("exporta o 3MF com a parte pintada num filamento novo", () => {
    const bytes = new Uint8Array(readFileSync(new URL("4.3mf", pasta)));
    const regioes = regioesDe(4);
    const boca = regioes.regioes.findIndex((r) => r.nome === "Boca");
    const pintura = pinturaPorPartes(regioes, ["#1b1b1b", "#f4f4f4"], { [boca]: "#d6322f" });
    expect(pintura.filamentos).toEqual(["#1b1b1b", "#f4f4f4", "#d6322f"]);
    const zip = unzipSync(colorir3mf(bytes, ["#000000", "#ffffff"], ["#1b1b1b", "#f4f4f4"], { pintura }));
    const perfil = JSON.parse(strFromU8(zip["Metadata/project_settings.config"]));
    expect(perfil.filament_colour.map((c) => c.toLowerCase())).toEqual(["#1b1b1b", "#f4f4f4", "#d6322f"]);
    const { vertices, triangulos, codigos } = lerMalhaPintada(strFromU8(zip["3D/3dmodel.model"]));
    const v = (k) => [vertices[k * 3], vertices[k * 3 + 1], vertices[k * 3 + 2]];
    let k = 0, naBoca = 0;
    codigos.forEach((c, t) => folhasDoTriangulo(c, [v(triangulos[t * 3]), v(triangulos[t * 3 + 1]), v(triangulos[t * 3 + 2])]).forEach((f) => {
      const r = regioes.folhas[k++];
      const esperado = r === boca ? 3 : regioes.regioes[r].filamento;
      if (r === boca) naBoca++;
      expect(f.filamento).toBe(esperado);
    }));
    expect(naBoca).toBeGreaterThan(0);
  });

  it("multipartes do copo 4: boca vermelha na argola, com a extrusora da peça na cor nova", () => {
    const pacote = lerPacoteRegioes(new Uint8Array(gunzipSync(readFileSync(new URL("4-multipartes-regioes.bin.gz", pasta)))));
    const boca = pacote.regioes.findIndex((r) => r.nome === "Boca");
    const pintura = pinturaPorPartes(pacote, ["#1b1b1b", "#f4f4f4"], { [boca]: "#d6322f" });
    const zip = unzipSync(colorir3mfMultipartes(new Uint8Array(readFileSync(new URL("4-multipartes.3mf", pasta))), ["#1b1b1b", "#f4f4f4"], { material: "PETG", pintura }));
    expect(JSON.parse(strFromU8(zip["Metadata/project_settings.config"])).filament_colour.map((c) => c.toLowerCase())).toEqual(["#1b1b1b", "#f4f4f4", "#d6322f"]);
    const modelo = strFromU8(zip["3D/3dmodel.model"]);
    const objetos = Object.fromEntries([...modelo.matchAll(/<object id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g)].map((m) => [m[1], m[2]]));
    const config = strFromU8(zip["Metadata/model_settings.config"]);
    const extrusora = (id) => new RegExp(`<part id="${id}"[^>]*>[\\s\\S]*?key="extruder" value="(\\d+)"`).exec(config)[1];
    // argola (3): toda na Boca → filamento 3; tubo (2): Corpo → 1; base (1): Fundo → 2
    expect(new Set(objetos["3"].match(/paint_color="[^"]+"/g))).toEqual(new Set(['paint_color="0C"']));
    expect([extrusora(3), extrusora(2), extrusora(1)]).toEqual(["3", "1", "2"]);
  });
});
