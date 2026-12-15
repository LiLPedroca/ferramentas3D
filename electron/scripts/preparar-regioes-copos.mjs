// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Separa as partes (regiões) de cada copo para a pintura "Por partes". Rodar de novo só quando um copo
// mudar (precisa de memória: node --max-old-space-size=12000).
//
//   node --max-old-space-size=12000 scripts/preparar-regioes-copos.mjs [--so-medir] [ids...]
//
// Grava, a partir do copo nativo (assets/copos/<id>.3mf):
//   <id>.bin.gz          prévia: uma parte por região visível (mesmo formato de antes, com "regiao" e "grupo")
//   <id>-regioes.bin.gz  região de cada folha da pintura, para recolorir o 3MF exportado
//
// Como separa: folhas da pintura do mesmo filamento que encostam (vértice em comum) formam um pedaço.
// Os lados de dentro e de fora da mesma faixa (mesma cor, mesma altura) viram uma parte só. Pedaços
// pequenos (textura, migalhas) entram no pedaço da mesma cor mais perto. A assinatura do fundo
// (até 0,3 mm de altura) fica numa região escondida que segue a cor do grupo dela.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { unzipSync, strFromU8 } from "three/examples/jsm/libs/fflate.module.js";
import { folhasDoTriangulo, gravarPacoteRegioes, lerMalhaPintada } from "../src/renderer/modelos/copos-regioes.js";

const args = parseArgs({ allowPositionals: true, options: { "so-medir": { type: "boolean" }, "so-multipartes": { type: "boolean" } } });
const ids = args.positionals.length ? args.positionals.map(Number) : [1, 2, 3, 4];
const pasta = new URL("../src/renderer/assets/copos/", import.meta.url);

const AREA_MINIMA = 150; // mm²: pedaço menor não vira parte própria
const ALTURA_ASSINATURA = 0.3; // mm
const SOBREPOSICAO = 0.6; // dentro e fora: quanto da altura do menor tem que coincidir

function lerPacoteAntigo(id) {
  const b = gunzipSync(readFileSync(new URL(`${id}.bin.gz`, pasta)));
  const n = b.readUInt32LE(0);
  const info = JSON.parse(b.subarray(4, 4 + n).toString());
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of info.partes) {
    const f = new Float32Array(b.buffer.slice(b.byteOffset + 4 + n + p.offset, b.byteOffset + 4 + n + p.offset + p.count * 4));
    for (let i = 0; i < f.length; i++) { const k = i % 3; if (f[i] < min[k]) min[k] = f[i]; if (f[i] > max[k]) max[k] = f[i]; }
  }
  return { info, min, max };
}

function filamentoColour(id) {
  const zip = unzipSync(new Uint8Array(readFileSync(new URL(`${id}.3mf`, pasta))), { filter: (f) => f.name === "Metadata/project_settings.config" });
  return JSON.parse(strFromU8(zip["Metadata/project_settings.config"])).filament_colour.map((c) => c.slice(0, 7).toLowerCase());
}

function preparar(id) {
  const zip = unzipSync(new Uint8Array(readFileSync(new URL(`${id}.3mf`, pasta))), { filter: (f) => f.name === "3D/3dmodel.model" });
  const { vertices, triangulos, codigos } = lerMalhaPintada(strFromU8(zip["3D/3dmodel.model"]));
  // Folhas: filamento (1 ou 2), área, centro e posições.
  let n = 0;
  const v = (k) => [vertices[k * 3], vertices[k * 3 + 1], vertices[k * 3 + 2]];
  const folhasDe = (t) => folhasDoTriangulo(codigos[t], [v(triangulos[t * 3]), v(triangulos[t * 3 + 1]), v(triangulos[t * 3 + 2])]);
  for (let t = 0; t < codigos.length; t++) n += folhasDe(t).length;
  const filamentos = new Uint8Array(n), areas = new Float64Array(n), cz = new Float64Array(n), cxy = new Float64Array(n * 2), pos = new Float64Array(n * 9);
  const pai = new Int32Array(n).map((_x, i) => i);
  const raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  const unir = (a, b) => { a = raiz(a); b = raiz(b); if (a !== b) pai[a] = b; };
  const porVertice = new Map();
  let i = 0;
  for (let t = 0; t < codigos.length; t++) for (const f of folhasDe(t)) {
    const [a, b, c] = f.v;
    if (f.filamento > 2) throw new Error(`Copo ${id}: filamento ${f.filamento} na pintura (esperava 1 ou 2).`);
    filamentos[i] = f.filamento || 1;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    areas[i] = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    cz[i] = (a[2] + b[2] + c[2]) / 3;
    cxy[i * 2] = (a[0] + b[0] + c[0]) / 3; cxy[i * 2 + 1] = (a[1] + b[1] + c[1]) / 3;
    pos.set([...a, ...b, ...c], i * 9);
    for (const p of f.v) {
      const chave = filamentos[i] + "|" + p.map((x) => Math.round(x * 1000)).join(",");
      const j = porVertice.get(chave);
      if (j === undefined) porVertice.set(chave, i); else unir(i, j);
    }
    i++;
  }
  porVertice.clear();
  // Pedaços.
  const pedacos = new Map();
  for (let k = 0; k < n; k++) {
    const r = raiz(k);
    let p = pedacos.get(r);
    if (!p) pedacos.set(r, (p = { filamento: filamentos[k], area: 0, zMin: Infinity, zMax: -Infinity, sx: 0, sy: 0, sz: 0 }));
    p.area += areas[k];
    if (cz[k] < p.zMin) p.zMin = cz[k];
    if (cz[k] > p.zMax) p.zMax = cz[k];
    p.sx += cxy[k * 2] * areas[k]; p.sy += cxy[k * 2 + 1] * areas[k]; p.sz += cz[k] * areas[k];
  }
  const lista = [...pedacos.values()];
  for (const p of lista) { p.cx = p.sx / p.area; p.cy = p.sy / p.area; p.cz = p.sz / p.area; }
  // Fundo: o maior pedaço que encosta na mesa. Assinatura: o resto que fica até 0,3 mm.
  const fundo = lista.filter((p) => p.zMin <= 0.05).sort((a, b) => b.area - a.area)[0];
  // (as ilhas da assinatura na cor do fundo, como o miolo das letras, ficam no próprio fundo)
  for (const p of lista) p.assinatura = p !== fundo && p.zMax <= ALTURA_ASSINATURA && p.filamento !== fundo.filamento;
  for (const p of lista) if (p !== fundo && p.zMax <= ALTURA_ASSINATURA && p.filamento === fundo.filamento) p.grupo = fundo;
  const grandes = lista.filter((p) => p === fundo || (!p.assinatura && !p.grupo && p.area >= AREA_MINIMA));
  // Dentro e fora da mesma faixa: mesma cor, alturas quase iguais.
  for (const p of grandes) p.grupo = p;
  const dono = (p) => { while (p.grupo !== p) p = p.grupo; return p; };
  for (let a = 0; a < grandes.length; a++) for (let b = a + 1; b < grandes.length; b++) {
    const p = grandes[a], q = grandes[b];
    if (p.filamento !== q.filamento) continue;
    const comum = Math.min(p.zMax, q.zMax) - Math.max(p.zMin, q.zMin);
    const menor = Math.max(0.1, Math.min(p.zMax - p.zMin, q.zMax - q.zMin));
    if (comum / menor < SOBREPOSICAO) continue;
    // o fundo fica como dono (mantém o nome "Fundo")
    if (q === fundo) dono(p).grupo = dono(q); else dono(q).grupo = dono(p);
  }
  // Pedaços pequenos: para o grande da mesma cor mais perto (pelo centro).
  for (const p of lista) {
    if (p.assinatura || p.grupo) continue;
    let melhor = null, d = Infinity;
    for (const q of grandes) {
      if (q.filamento !== p.filamento) continue;
      const dq = Math.hypot(p.cx - q.cx, p.cy - q.cy, p.cz - q.cz);
      if (dq < d) { d = dq; melhor = q; }
    }
    p.grupo = melhor ?? fundo;
  }
  // Regiões visíveis, de cima para baixo, com nome.
  const donos = [...new Set(grandes.map(dono))];
  const info = new Map(donos.map((d) => [d, { area: 0, zMin: Infinity, zMax: -Infinity, filamento: d.filamento }]));
  for (const p of lista) {
    if (p.assinatura) continue;
    const r = info.get(dono(p));
    r.area += p.area; r.zMin = Math.min(r.zMin, p.zMin); r.zMax = Math.max(r.zMax, p.zMax);
  }
  donos.sort((a, b) => info.get(b).zMax - info.get(a).zMax || info.get(b).zMin - info.get(a).zMin);
  const maior = donos.reduce((m, d) => (info.get(d).area > info.get(m).area ? d : m), donos[0]);
  let faixa = 0;
  const regioes = donos.map((d) => {
    const r = info.get(d);
    const nome = d === fundo ? "Fundo" : d === maior ? "Corpo" : r.zMax >= 144 ? "Boca" : `Faixa ${++faixa}`;
    return { nome, filamento: r.filamento, zMin: +r.zMin.toFixed(1), zMax: +r.zMax.toFixed(1), area: Math.round(r.area) };
  });
  const indice = new Map(donos.map((d, k) => [d, k]));
  // Assinatura: uma região escondida por filamento, que segue o grupo.
  const escondidas = new Map();
  for (const f of [1, 2]) if (lista.some((p) => p.assinatura && p.filamento === f)) {
    escondidas.set(f, regioes.length);
    regioes.push({ nome: "Assinatura", filamento: f, oculta: true });
  }
  const regiaoDoPedaco = (p) => (p.assinatura ? escondidas.get(p.filamento) : indice.get(dono(p.grupo ?? p)));
  const regiaoDaRaiz = new Map();
  for (const [r, p] of pedacos) regiaoDaRaiz.set(r, regiaoDoPedaco(p));
  const folhas = new Uint16Array(n);
  for (let k = 0; k < n; k++) folhas[k] = regiaoDaRaiz.get(raiz(k));
  return { n, regioes, folhas, pos, filamentos };
}

// ---------- Multipartes ----------
// As peças do <id>-multipartes.3mf (base, tubo, argola) ficam em outro lugar e em outra altura. Cada peça é
// encaixada no copo inteiro pelo perfil (maior raio em cada altura) e cada folha dela fica com a região da
// folha do copo inteiro mais perto, da mesma cor original. Grava <id>-multipartes-regioes.bin.gz.
const atributosDe = (t) => Object.fromEntries([...t.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const matriz = (s) => (s ? s.trim().split(/\s+/).map(Number) : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
const aplicar = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]];
const PASSO = 0.5; // mm por faixa do perfil
// Pontos espalhados num triângulo, a cada ~1,4 mm (triângulo pequeno: só o centro).
function amostrar(a, b, c, cb) {
  const lado = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
  const s = Math.max(1, Math.ceil(lado / 1.4));
  for (let i = 0; i < s; i++) for (let j = 0; j < s - i; j++) {
    const u = (i + 1 / 3) / s, w = (j + 1 / 3) / s;
    cb(a[0] + u * (b[0] - a[0]) + w * (c[0] - a[0]), a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]), a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2]));
  }
}
const centroDe = (f) => [0, 1, 2].map((e) => (f.v[0][e] + f.v[1][e] + f.v[2][e]) / 3);

function prepararMultipartes(id, nativo) {
  const zip = unzipSync(new Uint8Array(readFileSync(new URL(`${id}-multipartes.3mf`, pasta))));
  const texto = (f) => strFromU8(zip[f]);
  const raiz = "3D/3dmodel.model";
  const objetosDe = new Map();
  const objetos = (f) => {
    if (!objetosDe.has(f)) objetosDe.set(f, new Map([...texto(f).matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)].map((m) => [atributosDe(m[1]).id, m[2]])));
    return objetosDe.get(f);
  };
  // extrusora de cada parte e de cada objeto (config)
  const cfg = zip["Metadata/model_settings.config"] ? texto("Metadata/model_settings.config") : "";
  const extrusoraDaParte = new Map(), extrusoraDoObjeto = new Map(), montagemDaParte = new Map();
  for (const o of cfg.matchAll(/<object id="(\d+)">([\s\S]*?)<\/object>/g)) {
    const antes = o[2].split("<part")[0];
    extrusoraDoObjeto.set(o[1], Number(/key="extruder" value="(\d+)"/.exec(antes)?.[1] ?? 1));
    for (const p of o[2].matchAll(/<part id="(\d+)"[^>]*>([\s\S]*?)<\/part>/g)) {
      extrusoraDaParte.set(p[1], Number(/key="extruder" value="(\d+)"/.exec(p[2])?.[1] ?? extrusoraDoObjeto.get(o[1])));
      // posição da parte no copo montado (quando o fatiador guardou): vértice + source_offset
      const off = ["x", "y", "z"].map((e) => new RegExp(`key="source_offset_${e}" value="([^"]+)"`).exec(p[2])?.[1]);
      if (off.every((x) => x !== undefined)) montagemDaParte.set(p[1], off.map(Number));
    }
  }
  // Malhas de cada peça (item da mesa), com a transformação do componente (sem a da mesa).
  const pecas = [];
  for (const it of texto(raiz).matchAll(/<item\b([^>]*)\/>/g)) {
    const a = atributosDe(it[1]);
    const corpo = objetos(raiz).get(a.objectid);
    const comps = [...corpo.matchAll(/<component\b([^>]*)\/>/g)].map((c) => atributosDe(c[1]));
    const lista = comps.length ? comps : [{ objectid: a.objectid, direto: true }];
    const malhas = lista.map((c) => ({
      arquivo: c["p:path"] ? c["p:path"].replace(/^\//, "") : raiz,
      objectid: c.objectid,
      // com a posição de montagem: só ela; senão, a transformação do componente
      m: montagemDaParte.has(c.objectid) ? [1, 0, 0, 0, 1, 0, 0, 0, 1, ...montagemDaParte.get(c.objectid)] : matriz(c.transform),
      montada: montagemDaParte.has(c.objectid),
      extrusora: c.direto ? extrusoraDoObjeto.get(a.objectid) ?? 1 : extrusoraDaParte.get(c.objectid) ?? extrusoraDoObjeto.get(a.objectid) ?? 1,
    }));
    pecas.push({ item: a.objectid, malhas, montada: malhas.some((m) => m.montada) });
  }
  // Copo inteiro (centrado): pontos espalhados na superfície de cada folha (a cada ~1,4 mm), cada um com a
  // folha dele. Os triângulos grandes (paredes lisas) viram vários pontos; os pequenos, um só.
  const nn = nativo.n;
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  for (let k = 0; k < nativo.pos.length; k += 3) for (let e = 0; e < 2; e++) { min[e] = Math.min(min[e], nativo.pos[k + e]); max[e] = Math.max(max[e], nativo.pos[k + e]); }
  const ncx = (min[0] + max[0]) / 2, ncy = (min[1] + max[1]) / 2;
  const px = [], py = [], pz = [], dono = [];
  const v = (f, i) => [nativo.pos[f * 9 + i * 3] - ncx, nativo.pos[f * 9 + i * 3 + 1] - ncy, nativo.pos[f * 9 + i * 3 + 2]];
  for (let f = 0; f < nn; f++) amostrar(v(f, 0), v(f, 1), v(f, 2), (x, y, z) => { px.push(x); py.push(y); pz.push(z); dono.push(f); });
  const np = dono.length;
  // Grades (CSR) por cor e geral: célula → lista de pontos.
  const CEL = 1.5;
  const celula = (ix, iy, iz) => ((ix + 400) * 800 + (iy + 400)) * 800 + (iz + 400);
  const criarGrade = (filtro) => {
    const ids = [];
    for (let i = 0; i < np; i++) if (filtro(i)) ids.push(i);
    const chaves = ids.map((i) => celula(Math.floor(px[i] / CEL), Math.floor(py[i] / CEL), Math.floor(pz[i] / CEL)));
    const ordem = ids.map((_x, k) => k).sort((a, b) => chaves[a] - chaves[b]);
    const pontos = Int32Array.from(ordem, (k) => ids[k]);
    const faixa = new Map();
    ordem.forEach((k, j) => { const c = chaves[k]; const r = faixa.get(c); if (r) r[1] = j + 1; else faixa.set(c, [j, j + 1]); });
    return { pontos, faixa };
  };
  const grades = { 0: criarGrade(() => true), 1: criarGrade((i) => nativo.filamentos[dono[i]] === 1), 2: criarGrade((i) => nativo.filamentos[dono[i]] === 2) };
  // folha do copo inteiro mais perto do ponto (x, y, z); -1 se não houver nada até ~9 mm
  let distancia = 0; // da última busca
  const maisPerto = (g, x, y, z) => {
    const ix = Math.floor(x / CEL), iy = Math.floor(y / CEL), iz = Math.floor(z / CEL);
    let melhor = -1, d = Infinity;
    for (let raio = 1; raio <= 6; raio++) {
      for (let a = -raio; a <= raio; a++) for (let b = -raio; b <= raio; b++) for (let c = -raio; c <= raio; c++) {
        if (raio > 1 && Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < raio) continue; // só a casca nova
        const r = g.faixa.get(celula(ix + a, iy + b, iz + c));
        if (!r) continue;
        for (let j = r[0]; j < r[1]; j++) {
          const i = g.pontos[j];
          const dd = (px[i] - x) ** 2 + (py[i] - y) ** 2 + (pz[i] - z) ** 2;
          if (dd < d) { d = dd; melhor = i; }
        }
      }
      if (melhor >= 0 && Math.sqrt(d) <= raio * CEL) { distancia = Math.sqrt(d); return dono[melhor]; }
    }
    distancia = Math.sqrt(d);
    return melhor >= 0 ? dono[melhor] : -1;
  };
  // perfil do copo inteiro: maior raio em cada faixa de altura
  const rn = new Map();
  for (let i = 0; i < np; i++) {
    const b = Math.round(pz[i] / PASSO), d = Math.hypot(px[i], py[i]);
    if (!(rn.get(b) >= d)) rn.set(b, d);
  }
  const porArquivo = new Map(); // arquivo → [{ objectid, regs }]
  let total = 0, iguais = 0;
  for (const peca of pecas) {
    const folhasDaPeca = [];
    for (const malha of peca.malhas) {
      const corpo = objetos(malha.arquivo).get(malha.objectid);
      const vs = [];
      for (const v of corpo.matchAll(/<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g)) vs.push(aplicar(malha.m, +v[1], +v[2], +v[3]));
      const lista = [];
      for (const t of corpo.matchAll(/<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"([^>]*)>/g)) {
        const cod = /paint_color="([^"]*)"/.exec(t[4])?.[1] ?? "";
        for (const f of folhasDoTriangulo(cod, [vs[+t[1]], vs[+t[2]], vs[+t[3]]])) lista.push({ v: f.v, fil: f.filamento || malha.extrusora });
      }
      malha.folhas = lista;
      for (const f of lista) folhasDaPeca.push(f);
    }
    // centro e perfil da peça
    const a = [Infinity, Infinity], b = [-Infinity, -Infinity];
    for (const f of folhasDaPeca) for (const p of f.v) for (let e = 0; e < 2; e++) { a[e] = Math.min(a[e], p[e]); b[e] = Math.max(b[e], p[e]); }
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    const rp = new Map();
    for (const f of folhasDaPeca) amostrar(f.v[0], f.v[1], f.v[2], (x, y, z) => {
      const bb = Math.round(z / PASSO), d = Math.hypot(x - cx, y - cy);
      if (!(rp.get(bb) >= d)) rp.set(bb, d);
    });
    // altura: a que deixa o perfil da peça mais parecido com o do copo inteiro
    let melhorDz = 0, menor = Infinity;
    for (let dz = -600; dz <= 600; dz++) {
      const difs = [];
      for (const [bb, r] of rp) { const rr = rn.get(bb + dz); difs.push(rr === undefined ? 50 : Math.abs(rr - r)); }
      difs.sort((x, y) => x - y);
      const mediana = difs[Math.floor(difs.length / 2)];
      if (mediana < menor - 1e-9) { menor = mediana; melhorDz = dz; }
    }
    // peça já na posição de montagem, ou que já encaixa sem subir: fica onde está
    const semSubir = (() => {
      const difs = [];
      for (const [bb, r] of rp) { const rr = rn.get(bb); difs.push(rr === undefined ? 50 : Math.abs(rr - r)); }
      difs.sort((x, y) => x - y);
      return difs[Math.floor(difs.length / 2)];
    })();
    if (peca.montada || semSubir <= menor + 0.3) { melhorDz = 0; menor = semSubir; }
    const dz = melhorDz * PASSO;
    // giro em volta do eixo: o que acerta mais as cores originais (numa amostra)
    const passo = Math.max(1, Math.floor(folhasDaPeca.length / 1500));
    const amostra = folhasDaPeca.filter((_f, i) => i % passo === 0);
    const acerto = (ang) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      let ok = 0;
      for (const f of amostra) {
        const [x, y, z] = centroDe(f);
        const k = maisPerto(grades[0], c * (x - cx) - s * (y - cy), s * (x - cx) + c * (y - cy), z + dz);
        if (k >= 0 && nativo.filamentos[k] === f.fil) ok++;
      }
      return ok / amostra.length;
    };
    let melhorAng = 0, melhorAcerto = acerto(0);
    if (melhorAcerto < 0.97) for (let g = 3; g < 360; g += 3) { const r = acerto((g * Math.PI) / 180); if (r > melhorAcerto + 0.01) { melhorAcerto = r; melhorAng = (g * Math.PI) / 180; } }
    console.log(`  peça ${peca.item}: sobe ${dz.toFixed(1)} mm, gira ${Math.round((melhorAng * 180) / Math.PI)}°, perfil ${menor.toFixed(2)} mm, cores ${(melhorAcerto * 100).toFixed(1)}%`);
    const c = Math.cos(melhorAng), s = Math.sin(melhorAng);
    // 1ª passada: folha do copo inteiro mais perto. A folha da peça que fica longe da superfície do copo
    // inteiro está escondida (encaixe dentro de outra peça) e vai para a parte principal da peça, na cor dela.
    const ESCONDIDA = 0.8; // mm
    const achadas = peca.malhas.map((malha) => malha.folhas.map((f) => {
      const [x, y, z] = centroDe(f);
      const X = c * (x - cx) - s * (y - cy), Y = s * (x - cx) + c * (y - cy), Z = z + dz;
      maisPerto(grades[0], X, Y, Z);
      const longe = distancia > ESCONDIDA;
      let k = maisPerto(grades[f.fil] ?? grades[0], X, Y, Z);
      if (k < 0) k = maisPerto(grades[0], X, Y, Z);
      if (k < 0) throw new Error(`Copo ${id}: folha da peça ${peca.item} longe do copo.`);
      return { k, longe, fil: f.fil, z: Z };
    }));
    // altura da peça no copo montado: parte que fica toda fora dela também não pega pedaço da peça
    let zPeca = [Infinity, -Infinity];
    for (const lista of achadas) for (const a of lista) { zPeca[0] = Math.min(zPeca[0], a.z); zPeca[1] = Math.max(zPeca[1], a.z); }
    for (const lista of achadas) for (const a of lista) {
      const r = nativo.regioes[nativo.folhas[a.k]];
      if (!r.oculta && (r.zMin >= zPeca[1] - 0.3 || r.zMax <= zPeca[0] - 0.3)) a.longe = true;
    }
    // Partes de cada cor que aparecem por fora nesta peça (com quantos pedaços). O pedaço escondido vai para
    // a dessas partes, da mesma cor, que fica na altura dele (a maior, se mais de uma); senão, a mais perto.
    const visiveis = new Map(); // filamento → Map(região → quantidade)
    for (const lista of achadas) for (const a of lista) if (!a.longe) {
      const r = nativo.folhas[a.k];
      if (!visiveis.has(a.fil)) visiveis.set(a.fil, new Map());
      visiveis.get(a.fil).set(r, (visiveis.get(a.fil).get(r) ?? 0) + 1);
    }
    const escondidaPara = (a) => {
      const cand = visiveis.get(a.fil);
      if (!cand) return nativo.folhas[a.k];
      let melhor = -1, chave = -Infinity;
      for (const [r, q] of cand) {
        const reg = nativo.regioes[r];
        const fora = reg.oculta ? 1e9 : Math.max(0, reg.zMin - 0.3 - a.z, a.z - reg.zMax - 0.3);
        const nota = -fora * 1e9 + q; // primeiro a altura, depois o tamanho
        if (nota > chave) { chave = nota; melhor = r; }
      }
      return melhor;
    };
    const contagem = new Map();
    let escondidas = 0;
    peca.malhas.forEach((malha, m) => {
      const regs = new Uint16Array(malha.folhas.length);
      achadas[m].forEach((a, i) => {
        const r = a.longe ? escondidaPara(a) : nativo.folhas[a.k];
        if (a.longe) escondidas++;
        regs[i] = r;
        contagem.set(r, (contagem.get(r) ?? 0) + 1);
        total++;
        if (nativo.filamentos[a.k] === a.fil) iguais++;
      });
      if (!porArquivo.has(malha.arquivo)) porArquivo.set(malha.arquivo, []);
      porArquivo.get(malha.arquivo).push({ objectid: malha.objectid, regs });
      malha.folhas = null;
    });
    console.log(`    escondidas (encaixes): ${escondidas}`);
    console.log('    ' + [...contagem].sort((x, y) => y[1] - x[1]).map(([r, q]) => nativo.regioes[r].nome + ' ' + q).join(', '));
  }
  const extras = [];
  const semUso = (fil) => {
    let k = extras.findIndex((r) => r.filamento === fil);
    if (k < 0) k = extras.push({ nome: "Sem uso", filamento: fil, oculta: true }) - 1;
    return nativo.regioes.length + k;
  };
  // Na ordem do texto de cada arquivo.
  const arquivos = [], blocos = [], objetosComFolhas = [];
  let inicio = 0;
  for (const [arquivo, lista] of porArquivo) {
    const ordem = [...texto(arquivo).matchAll(/<object\b([^>]*)>[\s\S]*?<\/object>/g)].map((m) => atributosDe(m[1]).id);
    const comMalha = ordem.filter((o) => /<triangle\b/.test(objetos(arquivo).get(o)));
    const mapa = new Map(lista.map((l) => [l.objectid, l.regs]));
    // malha que nenhuma peça usa (sobra do arquivo): fica numa região escondida da cor dela
    for (const o of comMalha) if (!mapa.has(o)) {
      const regs = [];
      for (const t of objetos(arquivo).get(o).matchAll(/<triangle\b([^>]*)>/g)) {
        const cod = /paint_color="([^"]*)"/.exec(t[1])?.[1] ?? "";
        for (const f of folhasDoTriangulo(cod, [[0, 0, 0], [1, 0, 0], [0, 1, 0]])) regs.push(semUso(f.filamento || 1));
      }
      console.log(`  malha ${o} de ${arquivo} sem peça: ${regs.length} folhas escondidas`);
      mapa.set(o, Uint16Array.from(regs));
    }
    let quantidade = 0;
    for (const o of comMalha) {
      objetosComFolhas.push({ caminho: arquivo, objectid: o, inicio: inicio + quantidade, quantidade: mapa.get(o).length });
      blocos.push(mapa.get(o));
      quantidade += mapa.get(o).length;
    }
    arquivos.push({ caminho: arquivo, inicio, quantidade });
    inicio += quantidade;
  }
  const folhas = new Uint16Array(inicio);
  let o = 0;
  for (const b of blocos) { folhas.set(b, o); o += b.length; }
  console.log(`  multipartes: ${total} folhas, ${((iguais / total) * 100).toFixed(1)}% na mesma cor do copo inteiro`);
  const regioes = [...nativo.regioes, ...extras].map(({ nome, filamento, oculta }) => (oculta ? { nome, filamento, oculta } : { nome, filamento }));
  writeFileSync(new URL(`${id}-multipartes-regioes.bin.gz`, pasta), gzipSync(gravarPacoteRegioes(regioes, folhas, { arquivos, objetos: objetosComFolhas }), { level: 9 }));
}

for (const id of ids) {
  const { n, regioes, folhas, pos, filamentos } = preparar(id);
  console.log(`Copo ${id}: ${n} folhas`);
  regioes.forEach((r, k) => console.log(`  ${k} ${r.nome.padEnd(11)} fil ${r.filamento}${r.oculta ? " (escondida)" : `  z ${r.zMin}–${r.zMax}  área ${r.area}`}`));
  if (args.values["so-medir"]) continue;
  prepararMultipartes(id, { n, regioes, folhas, pos, filamentos });
  if (args.values["so-multipartes"]) continue;
  // Prévia: posições centradas como o pacote antigo (centro x, y da caixa; z a partir de 0).
  const antigo = lerPacoteAntigo(id);
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < pos.length; k++) { const e = k % 3; if (pos[k] < min[e]) min[e] = pos[k]; if (pos[k] > max[e]) max[e] = pos[k]; }
  const centro = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  const tam = (a, b) => b.map((x, k) => (x - a[k]).toFixed(2)).join(" × ");
  console.log(`  caixa nova ${tam(min, max)}  antiga ${tam(antigo.min, antigo.max)}`);
  // cor original de cada filamento: a do perfil do 3MF nativo (filamento 1 = Principal, 2 = Detalhes)
  const cores = filamentoColour(id).slice(0, 2);
  const partes = [], pedacos = [];
  let offset = 0;
  regioes.forEach((r, k) => {
    if (r.oculta) return;
    let conta = 0;
    for (let f = 0; f < n; f++) if (folhas[f] === k) conta++;
    const arr = new Float32Array(conta * 9);
    let o = 0;
    for (let f = 0; f < n; f++) if (folhas[f] === k) for (let e = 0; e < 9; e++) arr[o++] = pos[f * 9 + e] - centro[e % 3];
    partes.push({ cor: cores[r.filamento - 1], offset, count: arr.length, regiao: k, grupo: r.filamento - 1, nome: r.nome });
    pedacos.push(Buffer.from(arr.buffer));
    offset += arr.byteLength;
  });
  const info = { ...antigo.info, cores, partes };
  if (cores.length !== 2) throw new Error(`Copo ${id}: esperava 2 filamentos no perfil.`);
  const j = Buffer.from(JSON.stringify(info));
  const tamanho = Math.ceil(j.length / 4) * 4;
  const cabeca = Buffer.alloc(4 + tamanho);
  cabeca.writeUInt32LE(tamanho);
  cabeca.fill(32, 4);
  j.copy(cabeca, 4);
  writeFileSync(new URL(`${id}.bin.gz`, pasta), gzipSync(Buffer.concat([cabeca, ...pedacos]), { level: 9 }));
  writeFileSync(new URL(`${id}-regioes.bin.gz`, pasta), gzipSync(gravarPacoteRegioes(regioes.map(({ nome, filamento, oculta }) => (oculta ? { nome, filamento, oculta } : { nome, filamento })), folhas), { level: 9 }));
}
