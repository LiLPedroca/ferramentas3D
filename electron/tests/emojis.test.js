import { describe, expect, it } from "vitest";
import { ICONES_ENFEITE } from "../src/renderer/modelos/enfeites.js";
import { EMOJIS, separarEmojis } from "../src/renderer/modelos/emojis.js";

describe("emojis no texto", () => {
  it("coração com variação vira a figura, o texto fica antes", () => {
    expect(separarEmojis("eu te amo ❤️")).toEqual({
      partes: [
        { tipo: "texto", texto: "eu te amo " },
        { tipo: "emoji", id: "heart" },
      ],
      desconhecidos: [],
    });
  });

  it("emoji sem figura (com tom de pele) sai do texto e vira aviso", () => {
    expect(separarEmojis("👍🏽 oi")).toEqual({ partes: [{ tipo: "texto", texto: " oi" }], desconhecidos: ["👍"] });
  });

  it("texto sem emoji fica numa parte só; letras com acento não são emoji", () => {
    expect(separarEmojis("Ore e confié")).toEqual({ partes: [{ tipo: "texto", texto: "Ore e confié" }], desconhecidos: [] });
  });

  it("emoji sozinho e emoji no meio", () => {
    expect(separarEmojis("❤").partes).toEqual([{ tipo: "emoji", id: "heart" }]);
    expect(separarEmojis("a🙏b").partes).toEqual([
      { tipo: "texto", texto: "a" },
      { tipo: "emoji", id: "hands-praying" },
      { tipo: "texto", texto: "b" },
    ]);
  });

  it("todo emoji do mapa tem figura no catálogo", () => {
    expect(Object.keys(EMOJIS).length).toBeGreaterThanOrEqual(20);
    for (const [emoji, id] of Object.entries(EMOJIS)) expect(ICONES_ENFEITE[id], emoji).toBeTruthy();
  });

  it("sinal de variação solto não fica no texto", () => {
    expect(separarEmojis("nº 1️").partes).toEqual([{ tipo: "texto", texto: "nº 1" }]);
  });
});
