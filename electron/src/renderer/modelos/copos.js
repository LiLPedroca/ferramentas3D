// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
import { BufferGeometry, Float32BufferAttribute } from "three";
import { corPronta } from "./cores-prontas.js";

export const CATALOGO_COPOS = [{ id: 1, nome: "Copo 1" }, { id: 2, nome: "Copo 2" }, { id: 3, nome: "Copo 3" }, { id: 4, nome: "Copo 4" }];
// Copos que já têm o projeto em peças separadas (assets/copos/<id>-multipartes.3mf).
export const COPOS_MULTIPARTES = [1, 2, 3, 4];
// Copos que aparecem no catálogo mas ainda não podem ser usados (passando por ajustes).
export const COPOS_EM_AJUSTE = [];
const CORES_PADRAO = ["#1b1b1b", "#f4f4f4"]; // Preto e Branco das cores prontas
// Onde cada copo fica na mesa do 3MF original (mm): as logos vão ao lado.
export const COPO_NA_MESA = {
  1: { min: [86.4, 86.4], max: [173.6, 174.1] },
  2: { min: [92.6, 93.1], max: [183.0, 183.3] },
  3: { min: [79.3, 79.6], max: [176.8, 176.4] },
  4: { min: [84.4, 84.4], max: [171.6, 171.6] },
};
// As duas cores do copo (Principal e Detalhes). Cada parte segue a do grupo dela, se não foi pintada à parte.
export const coresIniciais = (_partes, salvas = []) => CORES_PADRAO.map((padrao, i) => corPronta(salvas[i], padrao));
// Partes pintadas à parte (modo "Por partes"): { [região]: cor }. Só ficam regiões e cores válidas.
export function pintadasValidas(partes, salvas) {
  const saida = {};
  if (!salvas || typeof salvas !== "object") return saida;
  for (const p of partes) {
    const cor = salvas[p.regiao];
    if (typeof cor === "string" && /^#[0-9a-f]{6}$/i.test(cor)) saida[p.regiao] = corPronta(cor, cor);
  }
  return saida;
}
// Prévia sem a assinatura Criae3D do fundo. A assinatura é pintura nas faces de baixo e uma lâmina de
// até 0,2 mm (paredes e teto dela), em duas cores. Só trocar a cor deixava o desenho aparecendo como
// relevo, então na prévia tudo o que fica até 0,25 mm de altura sai e o fundo vira um disco liso, na cor
// que mais aparece embaixo. O arquivo exportado continua com a assinatura.
export function semAssinaturaNoFundo(posicoes) {
  const noFundo = (a, i) => a[i + 2] <= 0.01 && a[i + 5] <= 0.01 && a[i + 8] <= 0.01;
  const naLamina = (a, i) => a[i + 2] <= 0.25 && a[i + 5] <= 0.25 && a[i + 8] <= 0.25;
  const area = (a, i) => Math.abs((a[i + 3] - a[i]) * (a[i + 7] - a[i + 1]) - (a[i + 4] - a[i + 1]) * (a[i + 6] - a[i])) / 2;
  const areas = posicoes.map((a) => {
    let s = 0;
    for (let i = 0; i < a.length; i += 9) if (noFundo(a, i)) s += area(a, i);
    return s;
  });
  if (!areas.some(Boolean)) return posicoes;
  const para = areas.indexOf(Math.max(...areas));
  // Centro e raio do fundo, pelos vértices em z = 0.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const a of posicoes) for (let i = 0; i < a.length; i += 3) if (a[i + 2] <= 0.01) {
    minX = Math.min(minX, a[i]); maxX = Math.max(maxX, a[i]); minY = Math.min(minY, a[i + 1]); maxY = Math.max(maxY, a[i + 1]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  let raio = 0;
  for (const a of posicoes) for (let i = 0; i < a.length; i += 3) if (a[i + 2] <= 0.01) raio = Math.max(raio, Math.hypot(a[i] - cx, a[i + 1] - cy));
  const LADOS = 160;
  const disco = new Float32Array(LADOS * 9);
  for (let k = 0; k < LADOS; k++) {
    const a0 = (k / LADOS) * 2 * Math.PI, a1 = ((k + 1) / LADOS) * 2 * Math.PI;
    // sentido horário visto de cima: a face olha para baixo, como o fundo do copo
    disco.set([cx, cy, 0, cx + raio * Math.cos(a1), cy + raio * Math.sin(a1), 0, cx + raio * Math.cos(a0), cy + raio * Math.sin(a0), 0], k * 9);
  }
  return posicoes.map((a, k) => {
    const fica = [];
    for (let i = 0; i < a.length; i += 9) if (!naLamina(a, i)) fica.push(i);
    const r = new Float32Array(fica.length * 9 + (k === para ? disco.length : 0));
    fica.forEach((i, n) => r.set(a.subarray(i, i + 9), n * 9));
    if (k === para) r.set(disco, fica.length * 9);
    return r;
  });
}

export function lerPacoteCopo(bytes) {
  if (bytes.byteLength < 4) throw new Error("Arquivo do copo incompleto.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = view.getUint32(0, true);
  if (n % 4 || n + 4 > bytes.length) throw new Error("Arquivo do copo inválido.");
  const info = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  const lidas = info.partes.map((p) => {
    if (p.count % 9 || p.offset < 0 || n + 4 + p.offset + p.count * 4 > bytes.length) throw new Error("Geometria do copo incompleta.");
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset + 4 + n + p.offset, bytes.byteOffset + 4 + n + p.offset + p.count * 4));
  });
  const posicoes = semAssinaturaNoFundo(lidas);
  const partes = info.partes.map((p, i) => {
    const pos = posicoes[i];
    const geometria = new BufferGeometry();
    geometria.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geometria.computeVertexNormals();
    // regiao: número da parte no arquivo de regiões; grupo: 0 = Principal, 1 = Detalhes
    const grupo = p.grupo ?? i;
    return { nome: p.nome ?? (i === 0 ? "Principal" : i === 1 ? "Detalhes" : `Cor ${i + 1}`), cor: p.cor, geometria, slot: i + 1, regiao: p.regiao ?? i, grupo };
  });
  return { ...info, cores: info.cores ?? info.partes.map((p) => p.cor), partes };
}
// Cor de cada parte: a pintada à parte (pintadas[região]) ou a do grupo dela.
const corValida = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
export const aplicarCores = (partes, cores, pintadas = {}) => partes.map((p, i) => {
  const cor = pintadas[p.regiao ?? i] ?? cores[p.grupo ?? i];
  return { ...p, cor: corValida(cor) ? cor : p.cor };
});
