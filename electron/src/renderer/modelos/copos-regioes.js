// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Partes (regiões) dos copos para a pintura "Por partes".
//
// O copo nativo (assets/copos/<id>.3mf) é uma malha única pintada triângulo a triângulo (paint_color,
// inclusive triângulos subdivididos). Cada "folha" da pintura (o triângulo inteiro ou um pedaço dele)
// pertence a uma região. As regiões são separadas UMA VEZ no script scripts/preparar-regioes-copos.mjs
// e ficam gravadas em assets/copos/<id>-regioes.bin.gz:
//   [u32 tamanho do JSON][JSON { regioes: [{ nome, filamento }], folhas }][u16 região de cada folha]
// As folhas seguem a ordem dos triângulos no arquivo e, dentro de cada triângulo, a ordem de lerPintura.
import { lerPintura } from "./ler3mf.js";

// Lê a malha única do copo: vértices, triângulos e o código de pintura de cada um.
export function lerMalhaPintada(texto) {
  const vs = [];
  for (const m of texto.matchAll(/<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g)) vs.push(+m[1], +m[2], +m[3]);
  const tris = [], codigos = [];
  for (const m of texto.matchAll(/<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"([^>]*)>/g)) {
    tris.push(+m[1], +m[2], +m[3]);
    codigos.push(/paint_color="([^"]*)"/.exec(m[4])?.[1] ?? "");
  }
  return { vertices: Float64Array.from(vs), triangulos: Uint32Array.from(tris), codigos };
}

// Folhas de um triângulo: [{ v: [[x,y,z]x3], filamento }]. Sem pintura = uma folha, filamento 0.
export function folhasDoTriangulo(codigo, v) {
  return (codigo && lerPintura(codigo, v)) || [{ v, filamento: 0 }];
}

// ---------- Escrita da pintura ----------
// Mesmo formato que lerPintura lê (TriangleSelector do Orca/Bambu): bits em nibbles, o texto em hexadecimal
// de trás para frente. Troca só o filamento de cada folha, mantendo as divisões.
function bitsDe(codigo) {
  const bits = [];
  for (let i = codigo.length - 1; i >= 0; i--) {
    const d = parseInt(codigo[i], 16);
    for (let b = 0; b < 4; b++) bits.push((d >> b) & 1);
  }
  return bits;
}
function textoDe(bits) {
  let s = "";
  for (let i = 0; i < bits.length; i += 4) s = (bits[i] | (bits[i + 1] << 1) | (bits[i + 2] << 2) | (bits[i + 3] << 3)).toString(16).toUpperCase() + s;
  return s;
}
function escreverNibble(saida, n) {
  for (let b = 0; b < 4; b++) saida.push((n >> b) & 1);
}
function escreverFolha(saida, filamento) {
  if (filamento < 3) return escreverNibble(saida, filamento << 2);
  escreverNibble(saida, 0b1100);
  if (filamento < 18) return escreverNibble(saida, filamento - 3);
  escreverNibble(saida, 0b1111);
  escreverNibble(saida, filamento - 18);
}

// Código de pintura de um triângulo inteiro num filamento (1 → "4", 2 → "8", 3 → "0C", …).
export const codigoInteiro = (filamento) => {
  const bits = [];
  escreverFolha(bits, filamento);
  return textoDe(bits);
};

// Regrava o código trocando o filamento das folhas, na ordem de lerPintura: proxima() devolve o filamento
// da próxima folha. Triângulo sem pintura conta como uma folha.
export function repintar(codigo, proxima) {
  if (!codigo) return codigoInteiro(proxima());
  const bits = bitsDe(codigo);
  let i = 0;
  const nibble = () => {
    if (i + 4 > bits.length) throw new Error("Pintura do copo diferente do esperado.");
    const n = bits[i] | (bits[i + 1] << 1) | (bits[i + 2] << 2) | (bits[i + 3] << 3);
    i += 4;
    return n;
  };
  const saida = [];
  const ler = () => {
    const no = nibble();
    const lados = no & 0b11;
    if (!lados) {
      if (no >> 2 === 3 && nibble() === 0b1111) nibble();
      escreverFolha(saida, proxima());
      return;
    }
    escreverNibble(saida, no);
    for (let k = lados === 3 ? 4 : lados + 1; k > 0; k--) ler();
  };
  ler();
  return textoDe(saida);
}

// Repinta a malha única do copo (texto do 3D/3dmodel.model) pelas regiões. filamentoDaRegiao[r] = filamento
// (1, 2, 3…) da região r; folhas = região de cada folha, na ordem do arquivo.
export function repintarModelo(texto, folhas, filamentoDaRegiao) {
  let k = 0;
  const proxima = () => {
    if (k >= folhas.length) throw new Error("Partes do copo diferentes do arquivo.");
    return filamentoDaRegiao[folhas[k++]];
  };
  const simples = new Map(); // código de triângulo inteiro → já é uma folha só
  const saida = texto.replace(/<triangle\b([^>]*?)(\/?)>/g, (_m, attrs, fecha) => {
    const atual = /\spaint_color="([^"]*)"/.exec(attrs)?.[1] ?? "";
    let novo;
    if (atual.length <= 2 && (simples.get(atual) ?? simples.set(atual, !atual || lerPintura(atual, [[0, 0, 0], [1, 0, 0], [0, 1, 0]])?.length === 1).get(atual))) novo = codigoInteiro(proxima());
    else novo = repintar(atual, proxima);
    const semCor = attrs.replace(/\spaint_color="[^"]*"/, "");
    return `<triangle${semCor} paint_color="${novo}"${fecha}>`;
  });
  if (k !== folhas.length) throw new Error("Partes do copo diferentes do arquivo.");
  return saida;
}

// ---------- Pacote das regiões ----------
export function lerPacoteRegioes(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = view.getUint32(0, true);
  const info = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  const inicio = bytes.byteOffset + 4 + n;
  const folhas = new Uint16Array(bytes.buffer.slice(inicio, inicio + info.folhas * 2));
  if (folhas.length !== info.folhas) throw new Error("Partes do copo incompletas.");
  // arquivos (só no multipartes): [{ caminho, inicio, quantidade }] = folhas de cada arquivo de malha do 3MF
  // objetos (só no multipartes): [{ caminho, objectid, inicio, quantidade }] = folhas de cada peça
  return { regioes: info.regioes, folhas, arquivos: info.arquivos, objetos: info.objetos };
}

export function gravarPacoteRegioes(regioes, folhas, extra = {}) {
  const json = new TextEncoder().encode(JSON.stringify({ regioes, folhas: folhas.length, ...extra }));
  const n = Math.ceil(json.length / 2) * 2;
  const saida = new Uint8Array(4 + n + folhas.length * 2);
  new DataView(saida.buffer).setUint32(0, n, true);
  saida.fill(32, 4, 4 + n);
  saida.set(json, 4);
  saida.set(new Uint8Array(folhas.buffer, folhas.byteOffset, folhas.byteLength), 4 + n);
  return saida;
}
