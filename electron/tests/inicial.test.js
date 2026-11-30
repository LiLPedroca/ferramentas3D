import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as opentype from "opentype.js";
import { strFromU8, unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { beforeAll, describe, expect, it } from "vitest";
import { gerar3mfVarios } from "../src/renderer/modelos/exportar.js";
import { comEscopo, carregarManifold } from "../src/renderer/modelos/manifold.js";
import { CATEGORIAS_ENFEITE, FORMAS_ANTIGAS, ICONES_ENFEITE, lacosDaImagem, secaoDoEnfeite } from "../src/renderer/modelos/enfeites.js";
import { FUNDO, REBAIXO, gerarInicial, MAXIMO, objetosDoInicial, pecasViradas, secaoDoNome, textoDasMedidas, solidosDoInicial, validarOpcoesInicial, volumeImpresso } from "../src/renderer/modelos/inicial.js";

const pastaFontes = join(__dirname, "..", "src", "renderer", "assets", "fontes");
const fontes = new Map();
for (const nome of ["LilitaOne", "Pacifico", "Fredoka", "Sacramento"]) {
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
  it("altura fora do limite é recusada", () => {
    expect(() => validarOpcoesInicial({ altura: 260 })).toThrow(/Altura da letra/);
  });
});

describe("duas iniciais", () => {
  it("aceita duas letras e põe em maiúscula", () => {
    expect(validarOpcoesInicial({ inicial: "ac" }).inicial).toBe("AC");
  });
  it("três letras são recusadas", () => {
    expect(() => validarOpcoesInicial({ inicial: "ABC" })).toThrow(/Inicial: use uma ou duas letras/);
  });
  it("vazia: nome composto dá as duas iniciais, nome simples dá uma", () => {
    expect(validarOpcoesInicial({ inicial: "", nomes: [{ texto: "ana clara" }] }).inicial).toBe("AC");
    expect(validarOpcoesInicial({ inicial: "", nomes: [{ texto: "Pedro" }] }).inicial).toBe("P");
  });
  it("as duas letras ficam encostadas, numa peça só, com a altura pedida", () => {
    const [pecas, largura, larguraA, sobre] = comEscopo(M, (guardar) => {
      const umaSo = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial({ ...soLetra, inicial: "A", altura: 150, montagem: "nenhuma" }));
      const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial({ ...soLetra, inicial: "AC", altura: 150, montagem: "nenhuma" }));
      const b = s.secLetra.bounds();
      const a = umaSo.secLetra.bounds();
      return [s.secLetra.decompose().map(guardar).length, b.max[0] - b.min[0], a.max[0] - a.min[0], b.max[1] - b.min[1]];
    });
    expect(pecas).toBe(1);
    expect(largura).toBeGreaterThan(larguraA * 1.4);
    expect(largura).toBeLessThan(larguraA * 2.1);
    expect(sobre).toBeCloseTo(150, 0);
  });
  it("duas letras: malha fechada no Sólido e no Contorno", () => {
    for (const estilo of ["solido", "contorno"]) {
      const r = gerarInicial(M, fontes, { ...soLetra, inicial: "AC", estilo, altura: 120 });
      expect(conferirFechada(peca(r, "Letra")).ruins).toBe(0);
    }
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

const umNome = (nome, extra = {}) => ({ inicial: "P", nomes: [{ texto: "Pedro", ...nome }, { ligado: false }], ...extra });

describe("nomes", () => {
  it("letras apoiadas na letra ficam soltas, sem ponte aparente (P e edro no Pacifico)", () => {
    const [pecas, volume, esperado] = comEscopo(M, (guardar) => {
      const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial(umNome({}, { montagem: "nenhuma" })));
      return [s.nomes[0].decompose().map(guardar).length, s.nomes[0].volume(), s.secNomes[0].area() * 6];
    });
    expect(pecas).toBeGreaterThan(1); // cada parte entra no seu encaixe
    expect(volume).toBeCloseTo(esperado, 0); // só o texto, nenhuma ponte
  });

  it("letra fina (Sacramento): partes que encostam pouco também ficam soltas, sem ponte", () => {
    const [pecas, volume, esperado] = comEscopo(M, (guardar) => {
      const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial(umNome({}, { fonteLetra: "Sacramento", montagem: "nenhuma" })));
      return [s.nomes[0].decompose().map(guardar).length, s.nomes[0].volume(), s.secNomes[0].area() * 6];
    });
    expect(pecas).toBeGreaterThan(1);
    expect(volume).toBeCloseTo(esperado, 0);
  });

  it("parte do nome fora da letra é ligada ao resto (nada fica solto no ar)", () => {
    const { foraAntes, soltas } = comEscopo(M, (guardar) => {
      const o = validarOpcoesInicial(umNome({ texto: "I I I", fonte: "Fredoka", tamanho: 40, x: 80, y: 0 }, { montagem: "nenhuma" }));
      const s = solidosDoInicial(M, guardar, fontes, o);
      const sobre = (sec) => guardar(sec.intersect(s.secLetra)).area();
      const foraAntes = secaoDoNome(M, guardar, fontes.get("Fredoka"), o.nomes[0]).decompose().map(guardar).filter((p) => sobre(p) < 1).length;
      const pecas = s.nomes[0].decompose().map(guardar).map((p) => guardar(p.slice(o.espessura - REBAIXO + 1)));
      return { foraAntes, soltas: pecas.filter((p) => sobre(p) < 1).length };
    });
    expect(foraAntes).toBeGreaterThan(0);
    expect(soltas).toBe(0);
  });

  it("rebaixo: o nome entra 2 mm na letra, com folga", () => {
    const r = gerarInicial(M, fontes, umNome({}, { espessura: 20 }));
    const nome = peca(r, "Nome 1");
    expect(conferirFechada(nome).ruins).toBe(0);
    expect(caixaDa(nome).min[2]).toBeCloseTo(20 - REBAIXO, 3);
    const [cheia, rebaixada, encosta] = comEscopo(M, (guardar) => {
      const o = validarOpcoesInicial(umNome({}, { espessura: 20, montagem: "nenhuma" }));
      const s = solidosDoInicial(M, guardar, fontes, o);
      const inter = guardar(s.secNomes[0].intersect(s.secLetra)).area();
      return [guardar(s.letra.slice(1)).area(), guardar(s.letra.slice(20 - REBAIXO / 2)).area(), inter];
    });
    const rebaixo = cheia - rebaixada;
    expect(rebaixo).toBeGreaterThan(encosta);
    expect(rebaixo).toBeLessThan(encosta * 1.15);
  });

  it("contorno: o nome desce até o fundo dentro da letra", () => {
    const r = gerarInicial(M, fontes, umNome({}, { estilo: "contorno" }));
    const nome = peca(r, "Nome 1");
    expect(conferirFechada(nome).ruins).toBe(0);
    expect(caixaDa(nome).min[2]).toBeCloseTo(FUNDO, 3);
  });

  it("nome fora da letra é recusado", () => {
    expect(() => gerarInicial(M, fontes, umNome({ texto: "Ana", x: 140, y: 140 }))).toThrow(/O nome 1 não encosta na letra/);
  });

  it("nome que encosta pouco gera aviso de cola", () => {
    const r = gerarInicial(M, fontes, umNome({ texto: "Ana", tamanho: 40, x: 95, y: 0 }));
    expect(r.avisos.join(" ")).toMatch(/use cola/);
  });

  it("caractere que a fonte não tem dá mensagem clara", () => {
    expect(() => gerarInicial(M, fontes, umNome({ texto: "Ana名" }))).toThrow(/A fonte não tem o caractere/);
  });

  it("nome 2 ligado vira a peça Nome 2", () => {
    const r = gerarInicial(M, fontes, { inicial: "P", nomes: [{ texto: "Pedro" }, { texto: "Ana", ligado: true }] });
    expect(r.partes.map((p) => p.nome)).toEqual(expect.arrayContaining(["Letra", "Nome 1", "Nome 2"]));
  });
});

describe("letra (fechada)", () => {
  it("contorno com nome: letra continua fechada", () => {
    const r = gerarInicial(M, fontes, umNome({}, { estilo: "contorno" }));
    expect(conferirFechada(peca(r, "Letra")).ruins).toBe(0);
  });
});

describe("montagem, limite e 3MF", () => {
  const combinacoes = [
    ["solido", "pendurar"],
    ["solido", "empe"],
    ["contorno", "pendurar"],
    ["contorno", "empe"],
  ];
  it.each(combinacoes)("%s + %s: todas as peças são malhas fechadas", (estilo, montagem) => {
    const r = gerarInicial(M, fontes, umNome({}, { estilo, montagem }));
    for (const p of r.partes) expect(conferirFechada(p).ruins, p.nome).toBe(0);
  });

  it("pendurar: a letra tem o furo atrás e não há base", () => {
    const com = gerarInicial(M, fontes, umNome({}, { montagem: "pendurar" }));
    const sem = gerarInicial(M, fontes, umNome({}, { montagem: "nenhuma" }));
    expect(peca(com, "Letra").volume).toBeLessThan(peca(sem, "Letra").volume - 300);
    expect(peca(com, "Base")).toBeUndefined();
  });

  it("pendurar em letra aberta em cima (V): furo nas duas pontas", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "V", montagem: "pendurar" });
    expect(r.furos).toBe(2);
    expect(r.avisos.join(" ")).not.toMatch(/Sem espaço/);
  });

  it("em pé: peça Base com rasgo da espessura + 0,2", () => {
    const r = gerarInicial(M, fontes, umNome({}, { montagem: "empe", espessura: 20 }));
    const base = peca(r, "Base");
    const c = caixaDa(base);
    const comprimento = c.max[0] - c.min[0];
    expect(c.max[1] - c.min[1]).toBeCloseTo(20 + 16, 1);
    expect(c.max[2] - c.min[2]).toBeCloseTo(12, 1);
    expect(base.volume).toBeCloseTo((20 + 16) * comprimento * 12 - 20.2 * comprimento * 8, -1);
  });

  it("passou de 250 mm: cabe=false e aviso", () => {
    const r = gerarInicial(M, fontes, umNome({ texto: "Maximiliano", tamanho: 150 }, { altura: 250 }));
    expect(r.cabe).toBe(false);
    expect(r.avisos.join(" ")).toMatch(/passou de 250 mm/);
  });

  it("padrão cabe na mesa", () => {
    expect(gerarInicial(M, fontes, umNome({})).cabe).toBe(true);
  });

  it("nome 2 desligado: 2 peças; 3MF com uma placa por peça", () => {
    const r = gerarInicial(M, fontes, umNome({}, { montagem: "pendurar" }));
    expect(r.partes).toHaveLength(2);
    const zip = unzipSync(gerar3mfVarios(objetosDoInicial(r.partes), { titulo: "Inicial" }));
    const config = strFromU8(zip["Metadata/model_settings.config"]);
    expect(config.match(/<plate>/g)).toHaveLength(2);
    expect(config.match(/<model_instance>/g)).toHaveLength(2);
    expect(zip["Metadata/custom_gcode_per_layer.xml"]).toBeUndefined();
  });

  it("3MF: nome sai de cabeça para baixo e tudo começa em z = 0", () => {
    const r = gerarInicial(M, fontes, umNome({}));
    const objetos = objetosDoInicial(r.partes);
    for (const o of objetos) {
      const g = o.partes[0].geometria;
      g.computeBoundingBox();
      expect(g.boundingBox.min.z).toBeCloseTo(0, 3);
      expect(g.boundingBox.max.x).toBeLessThanOrEqual(250);
    }
    // nome de cabeça para baixo: a área maior (a face de cima do nome) fica na mesa
    expect(objetos[1].partes[0].geometria.boundingBox.max.z).toBeCloseTo(6, 3);
  });
});

describe("miniatura", () => {
  it("camadas: letra e cada nome, com as cores", () => {
    const r = gerarInicial(M, fontes, { inicial: "P", corLetra: "#2463d8", nomes: [{ texto: "Pedro", cor: "#f4f4f4" }, { texto: "Ana", ligado: true }] });
    expect(r.camadas).toHaveLength(3);
    expect(r.camadas[0].cor).toBe("#2463d8");
    expect(r.camadas[1].cor).toBe("#f4f4f4");
    expect(r.camadas[0].lacos.length).toBeGreaterThan(0);
  });
});

describe("impressão: folga, material e preenchimento", () => {
  it("padrões: folga 0,2 mm, PLA e 15% de preenchimento", () => {
    const o = validarOpcoesInicial({});
    expect([o.folga, o.material, o.preenchimento]).toEqual([0.2, "PLA", 15]);
  });
  it("valores fora do limite são recusados", () => {
    expect(() => validarOpcoesInicial({ folga: 1.5 })).toThrow(/Folga do encaixe: use de 0 a 1 mm/);
    expect(() => validarOpcoesInicial({ preenchimento: 120 })).toThrow(/Preenchimento: use de 0 a 100%/);
    expect(() => validarOpcoesInicial({ material: "ABS" })).toThrow(/Material/);
  });
  it("3MF leva o material e o preenchimento escolhidos", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", altura: 80, material: "PETG", preenchimento: 30 });
    const zip = unzipSync(gerar3mfVarios(objetosDoInicial(r.partes), { titulo: "t", material: r.opcoes.material, preenchimento: r.opcoes.preenchimento }));
    const projeto = JSON.parse(strFromU8(zip["Metadata/project_settings.config"]));
    expect(projeto.sparse_infill_density).toBe("30%");
    expect(projeto.filament_type[0]).toBe("PETG");
  });

  it("folga maior abre um rebaixo maior na letra", () => {
    const rebaixo = (folga) =>
      comEscopo(M, (guardar) => {
        const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial(umNome({}, { folga, montagem: "nenhuma" })));
        return guardar(s.letra.slice(1)).area() - guardar(s.letra.slice(20 - REBAIXO / 2)).area();
      });
    expect(rebaixo(1)).toBeGreaterThan(rebaixo(0.2) * 1.05);
  });
  it("preenchimento: 15% como antes, 100% é a peça maciça, mais % pesa mais", () => {
    expect(volumeImpresso(1000, 400, 15)).toBeCloseTo(volumeImpresso(1000, 400), 6);
    expect(volumeImpresso(1000, 400, 100)).toBeCloseTo(1000, 6);
    expect(volumeImpresso(1000, 400, 30)).toBeGreaterThan(volumeImpresso(1000, 400, 15));
    const peso = (preenchimento) => gerarInicial(M, fontes, { ...soLetra, inicial: "P", preenchimento }).malhas[0].volume;
    expect(peso(30)).toBeGreaterThan(peso(15));
  });
});

describe("enfeites", () => {
  const enfeite = (extra = {}) => ({ forma: "coracao", tamanho: 50, espessura: 6, x: 0, y: 40, giro: 0, cor: "#e03a3a", ...extra });

  it("as 6 figuras antigas (modelos salvos): uma peça só, com a altura pedida", () => {
    expect(Object.keys(FORMAS_ANTIGAS)).toEqual(["coroa", "coracao", "nuvem", "estrela", "flor", "borboleta"]);
    for (const forma of Object.keys(FORMAS_ANTIGAS)) {
      const [pecas, altura] = comEscopo(M, (guardar) => {
        const sec = secaoDoEnfeite(M, guardar, { forma, tamanho: 40, x: 0, y: 0, giro: 0 });
        const b = sec.bounds();
        return [sec.decompose().map(guardar).length, b.max[1] - b.min[1]];
      });
      expect(pecas, forma).toBe(1);
      expect(altura, forma).toBeCloseTo(40, 1);
    }
  });

  it("enfeite vira a peça Enfeite 1, fechada, encaixada 2 mm na letra", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", espessura: 20, enfeites: [enfeite()] });
    const e = peca(r, "Enfeite 1");
    expect(e.cor).toBe("#e03a3a");
    expect(conferirFechada(e).ruins).toBe(0);
    expect(caixaDa(e).min[2]).toBeCloseTo(20 - REBAIXO, 3);
    expect(r.camadas).toHaveLength(2);
  });

  it("coroa pode passar de cima da letra, desde que encoste", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", enfeites: [enfeite({ forma: "coroa", tamanho: 60, y: 110 })] });
    expect(r.caixa.max[1]).toBeGreaterThan(110);
  });

  it("enfeite fora da letra é recusado", () => {
    expect(() => gerarInicial(M, fontes, { ...soLetra, inicial: "P", enfeites: [enfeite({ x: 140, y: 140 })] })).toThrow(/O enfeite 1 não encosta na letra/);
  });

  it("enfeite embaixo do nome é recortado (o nome fica inteiro por cima)", () => {
    const [sobra, inteiro] = comEscopo(M, (guardar) => {
      const o = validarOpcoesInicial(umNome({}, { montagem: "nenhuma", enfeites: [enfeite({ forma: "nuvem", tamanho: 80, y: -10 })] }));
      const s = solidosDoInicial(M, guardar, fontes, o);
      return [guardar(s.secEnfeites[0].intersect(s.secNomes[0])).area(), s.secNomes[0].area()];
    });
    expect(sobra).toBeLessThan(0.01);
    expect(inteiro).toBeGreaterThan(100);
  });

  it("giro: nome girado 90° fica em pé", () => {
    const [largura, altura] = comEscopo(M, (guardar) => {
      const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial(umNome({ giro: 90, y: 0 }, { montagem: "nenhuma" })));
      const b = s.secNomes[0].bounds();
      return [b.max[0] - b.min[0], b.max[1] - b.min[1]];
    });
    expect(altura).toBeGreaterThan(largura * 1.5);
  });

  it("validação: figura desconhecida, giro fora do limite e mais de 6 enfeites", () => {
    expect(() => validarOpcoesInicial({ enfeites: [enfeite({ forma: "foguete" })] })).toThrow(/Enfeite 1: figura inválida/);
    expect(() => validarOpcoesInicial({ enfeites: [enfeite({ giro: 200 })] })).toThrow(/Giro do enfeite 1: use de -180 a 180°/);
    expect(() => validarOpcoesInicial({ nomes: [{ texto: "Ana", giro: -181 }] })).toThrow(/Giro do nome 1/);
    expect(() => validarOpcoesInicial({ enfeites: Array(7).fill(enfeite()) })).toThrow(/até 6 enfeites/);
    expect(validarOpcoesInicial({}).enfeites).toEqual([]);
  });

  it("3MF: o enfeite sai numa placa própria, virado como o nome", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", altura: 120, enfeites: [enfeite({ y: 20 })] });
    const objetos = objetosDoInicial(r.partes);
    expect(objetos.map((o) => o.nome)).toEqual(["Letra", "Enfeite 1"]);
    expect(new Set(objetos.map((o) => o.placa)).size).toBe(2);
  });
});

describe("peso estimado", () => {
  // referência: Anycubic Slicer Next, 0.20mm Standard @Kobra X (2 paredes, 15% de preenchimento), PLA
  it("conta paredes e preenchimento, perto do que o fatiador mostra", () => {
    const perto = (r, nome, fatiador) => {
      const g = (r.malhas.find((m) => m.nome === nome).volume / 1000) * 1.24;
      expect(g, nome).toBeGreaterThan(fatiador * 0.9);
      expect(g, nome).toBeLessThan(fatiador * 1.1);
    };
    const solido = gerarInicial(M, fontes, { inicial: "P", montagem: "pendurar" });
    perto(solido, "Letra", 113.62);
    perto(solido, "Nome 1", 12.26);
    const contorno = gerarInicial(M, fontes, { inicial: "P", estilo: "contorno", montagem: "empe", nomes: [{ texto: "Pedro" }, { texto: "Ana", ligado: true }] });
    perto(contorno, "Letra", 84.35);
    perto(contorno, "Nome 1", 26.15);
    perto(contorno, "Base", 11.9);
  });
});

describe("correções da revisão", () => {
  it("inicial com acento vira uma peça só (acento ligado à letra)", () => {
    for (const inicial of ["É", "Ã"]) {
      const n = comEscopo(M, (guardar) => {
        const s = solidosDoInicial(M, guardar, fontes, validarOpcoesInicial({ ...soLetra, inicial, montagem: "nenhuma" }));
        return s.letra.decompose().map(guardar).length;
      });
      expect(n, inicial).toBe(1);
    }
  });

  it("linha de medidas mostra o peso impresso, não o maciço", () => {
    const r = gerarInicial(M, fontes, { inicial: "P", montagem: "pendurar" });
    const texto = textoDasMedidas(r, 1.24);
    const gramas = Number(texto.match(/≈ ([\d.]+) g/)[1].replace(".", ""));
    expect(gramas).toBeGreaterThan(110);
    expect(gramas).toBeLessThan(150);
    expect(texto).toMatch(/2 peças/);
  });
});

describe("v0.85: frente na mesa, altura que cabe e enfeites novos", () => {
  const enfeite = (extra = {}) => ({ forma: "heart", tamanho: 50, espessura: 6, x: 0, y: 40, giro: 0, cor: "#e03a3a", ...extra });
  const pontosEmZ = (g, z) => {
    const p = g.getAttribute("position");
    let n = 0;
    for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 1e-3) n++;
    return n;
  };

  it("padrão: frente na mesa ligada para letra, nome e enfeites", () => {
    expect(validarOpcoesInicial({}).virar).toEqual({ ligado: true, letra: true, nome: true, enfeites: true });
    expect(pecasViradas(validarOpcoesInicial({}))).toEqual({ letra: true, nome: true, enfeites: true });
    expect(pecasViradas(validarOpcoesInicial({ virar: { ligado: false } }))).toEqual({ letra: false, nome: false, enfeites: false });
    expect(pecasViradas(validarOpcoesInicial({ virar: { nome: false } }))).toEqual({ letra: true, nome: false, enfeites: true });
    // no Contorno a letra nunca vira (o fundo fino ficaria no ar)
    expect(pecasViradas(validarOpcoesInicial({ estilo: "contorno" })).letra).toBe(false);
  });

  it("exportar duas vezes dá o mesmo arquivo e não mexe na malha do modelo", () => {
    const r = gerarInicial(M, fontes, umNome({}, { enfeites: [enfeite()] }));
    const antes = r.partes.map((p) => Float32Array.from(p.vertices));
    const a = objetosDoInicial(r.partes, r.virar).map((o) => Float32Array.from(o.partes[0].geometria.getAttribute("position").array));
    const b = objetosDoInicial(r.partes, r.virar).map((o) => Float32Array.from(o.partes[0].geometria.getAttribute("position").array));
    expect(b).toEqual(a);
    expect(r.partes.map((p) => p.vertices)).toEqual(antes);
  });

  it("peça virada: a frente (face de cima) fica em z = 0", () => {
    const r = gerarInicial(M, fontes, umNome({}, { montagem: "nenhuma", enfeites: [enfeite()] }));
    const topo = Object.fromEntries(r.partes.map((p) => [p.nome, caixaDa(p).max[2] - caixaDa(p).min[2]]));
    const semVirar = { letra: false, nome: false, enfeites: false };
    for (const p of r.partes) {
      const [reto] = objetosDoInicial([p], semVirar);
      const [virado] = objetosDoInicial([p], r.virar);
      const g = virado.partes[0].geometria;
      g.computeBoundingBox();
      expect(g.boundingBox.min.z, p.nome).toBeCloseTo(0, 3);
      // os pontos que estavam em cima agora estão na mesa, e os da mesa foram para cima
      expect(pontosEmZ(g, 0), p.nome).toBe(pontosEmZ(reto.partes[0].geometria, topo[p.nome]));
      expect(pontosEmZ(g, topo[p.nome]), p.nome).toBe(pontosEmZ(reto.partes[0].geometria, 0));
    }
  });

  it("virar desligado: nada vira", () => {
    const r = gerarInicial(M, fontes, umNome({}, { montagem: "nenhuma", virar: { ligado: false } }));
    expect(r.virar).toEqual({ letra: false, nome: false, enfeites: false });
    const nome = peca(r, "Nome 1");
    const [g] = objetosDoInicial([nome], r.virar).map((o) => o.partes[0].geometria);
    const original = caixaDa(nome);
    // sem virar, só desce até a mesa: z continua na mesma ordem
    expect(g.getAttribute("position").getZ(0)).toBeCloseTo(nome.vertices[2] - original.min[2], 3);
  });

  it("duas letras largas: a altura desce sozinha até caber na mesa, com aviso", () => {
    for (const inicial of ["PH", "AM", "MW"]) {
      const r = gerarInicial(M, fontes, { ...soLetra, inicial, altura: 200 });
      const c = caixaDa(peca(r, "Letra"));
      expect(c.max[0] - c.min[0], inicial).toBeLessThanOrEqual(MAXIMO);
      expect(c.max[0] - c.min[0], inicial).toBeGreaterThan(MAXIMO - 6);
      expect(r.cabe, inicial).toBe(true);
      expect(r.opcoes.altura, inicial).toBeLessThan(200);
      expect(r.avisos.join(" "), inicial).toMatch(new RegExp(`Altura ajustada para ${r.opcoes.altura} mm`));
    }
  });

  it("letra que já cabe não muda de altura", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", altura: 200 });
    expect(r.opcoes.altura).toBe(200);
    expect(r.avisos.join(" ")).not.toMatch(/Altura ajustada/);
  });

  it("catálogo: 100 a 200 figuras em categorias, todas com a altura pedida", () => {
    const ids = Object.keys(ICONES_ENFEITE);
    expect(ids.length).toBeGreaterThanOrEqual(100);
    expect(ids.length).toBeLessThanOrEqual(200);
    expect(CATEGORIAS_ENFEITE.flatMap((c) => c.ids).sort()).toEqual([...ids].sort());
    for (const forma of ids) {
      const [altura, area] = comEscopo(M, (guardar) => {
        const sec = secaoDoEnfeite(M, guardar, { forma, tamanho: 40, x: 0, y: 0, giro: 0 });
        const b = sec.bounds();
        return [b.max[1] - b.min[1], sec.area()];
      });
      expect(altura, forma).toBeCloseTo(40, 1);
      expect(area, forma).toBeGreaterThan(100);
    }
  });

  it("figuras com furos (carinha): os olhos e a boca ficam vazados", () => {
    const lacos = comEscopo(M, (guardar) => secaoDoEnfeite(M, guardar, { forma: "smiley", tamanho: 40, x: 0, y: 0, giro: 0 }).toPolygons().length);
    // contorno + 2 olhos + boca
    expect(lacos).toBe(4);
  });

  it("enfeite do catálogo vira peça fechada e encaixada", () => {
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", espessura: 20, enfeites: [enfeite({ forma: "paw-print" })] });
    const e = peca(r, "Enfeite 1");
    expect(conferirFechada(e).ruins).toBe(0);
    expect(caixaDa(e).min[2]).toBeCloseTo(20 - REBAIXO, 3);
  });

  it("Minha imagem: a silhueta (com furo) vira enfeite e fica salva nas opções", () => {
    const quadrado = [[0, 0], [100, 0], [100, 100], [0, 100]];
    const furo = [[30, 30], [30, 70], [70, 70], [70, 30]];
    const lacos = lacosDaImagem(M, [{ cor: "#000000", formas: [[quadrado, furo]] }]);
    expect(lacos.length).toBe(2);
    const o = validarOpcoesInicial({ enfeites: [enfeite({ forma: "imagem", lacos, nomeImagem: "logo.png" })] });
    expect(o.enfeites[0].lacos).toEqual(lacos);
    expect(o.enfeites[0].nomeImagem).toBe("logo.png");
    const area = comEscopo(M, (guardar) => secaoDoEnfeite(M, guardar, { ...o.enfeites[0], tamanho: 100 }).area());
    expect(area).toBeGreaterThan(8300);
    expect(area).toBeLessThan(8500);
    const r = gerarInicial(M, fontes, { ...soLetra, inicial: "P", enfeites: [{ ...o.enfeites[0], y: 20 }] });
    expect(conferirFechada(peca(r, "Enfeite 1")).ruins).toBe(0);
  });

  it("Minha imagem inválida ou vazia é recusada", () => {
    expect(() => validarOpcoesInicial({ enfeites: [enfeite({ forma: "imagem" })] })).toThrow(/Enfeite 1: imagem inválida/);
    expect(() => validarOpcoesInicial({ enfeites: [enfeite({ forma: "imagem", lacos: [[1, 2, 3]] })] })).toThrow(/imagem inválida/);
    expect(() => lacosDaImagem(M, [])).toThrow(/A imagem ficou vazia/);
  });
});
