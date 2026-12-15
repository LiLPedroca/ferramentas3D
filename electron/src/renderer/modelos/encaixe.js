// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Motor de encaixe comum à Inicial decorativa e ao Letreiro: uma peça grande (a "base": letra ou
// palavra) com peças planas (nomes, frases, enfeites) encaixadas num rebaixo da face da frente.
// Também: validação dos campos, peso impresso e as peças viradas para a mesa no 3MF.
import { FORMAS_ENFEITE, validarLacos } from "./enfeites.js";
import { geometriaDaMalha, posicionarNaOrigem } from "./geometria.js";

export const REBAIXO = 2; // mm que a peça plana entra na base
export const FOLGA = 0.2; // mm de folga total do encaixe (deslizante): padrão do campo "Folga do encaixe"
export const MAXIMO = 250; // mm: limite em X e Y para caber na Kobra X (mesa de 260 mm)

export const COR = /^#[0-9a-f]{6}$/i;
const fmt = (n) => n.toLocaleString("pt-BR");

export function numero(valor, nome, [min, max]) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nome}: use de ${fmt(min)} a ${fmt(max)} mm.`);
  return n;
}

export function graus(valor, nome, [min, max] = [-180, 180]) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${nome}: use de ${min} a ${max}°.`);
  return n;
}

export function porcento(valor, [min, max] = [0, 100]) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Preenchimento: use de ${min} a ${max}%.`);
  return n;
}

// limites: { tamanhoEnfeite, espessuraNome, posicao, giro }
export function validarEnfeite(entrada, i, limites, padrao) {
  const e = { ...padrao, ...(entrada ?? {}) };
  const rotulo = `enfeite ${i + 1}`;
  if (!Object.hasOwn(FORMAS_ENFEITE, e.forma)) throw new Error(`Enfeite ${i + 1}: figura inválida.`);
  const imagem = e.forma === "imagem" ? { lacos: validarLacos(e.lacos, `Enfeite ${i + 1}`), nomeImagem: String(e.nomeImagem ?? "").slice(0, 80) } : {};
  return {
    forma: e.forma,
    ...imagem,
    tamanho: numero(e.tamanho, `Tamanho do ${rotulo}`, limites.tamanhoEnfeite),
    espessura: numero(e.espessura, `Espessura do ${rotulo}`, limites.espessuraNome),
    x: numero(e.x, `Posição X do ${rotulo}`, limites.posicao),
    y: numero(e.y, `Posição Y do ${rotulo}`, limites.posicao),
    giro: graus(e.giro, `Giro do ${rotulo}`, limites.giro),
    cor: COR.test(e.cor) ? e.cor : padrao.cor,
  };
}

export const extrudar = (guardar, secao, de, ate) => guardar(guardar(secao.extrude(ate - de)).translate([0, 0, de]));

// Volume (mm³) que o fatiador imprime: casca (paredes, topo e fundo) maciça e o miolo com o
// preenchimento. Valores ajustados ao Anycubic Slicer Next (0.20mm Standard da Kobra X, 2 paredes,
// 15% de preenchimento): ficam a ±5% do peso que o fatiador mostra.
// Outro preenchimento: a fração do miolo vai em linha reta de 0,13 (15%) até 1 (100%, maciça).
export const CASCA = 0.75;
export const PREENCHIMENTO = 0.13;
export function volumeImpresso(volume, area, preenchimento = 15) {
  const casca = Math.min(volume, area * CASCA);
  const fracao = Math.min(1, Math.max(0, PREENCHIMENTO + ((preenchimento - 15) * (1 - PREENCHIMENTO)) / 85));
  return casca + (volume - casca) * fracao;
}

// Parte da peça plana que não encosta na base ficaria no ar: liga cada uma à parte mais próxima com uma
// ponte, até todas encostarem. As que encostam (mesmo pouco) não ganham ponte: encaixam no seu rebaixo.
export function ligarSoltas(M, guardar, sec, secBase, rotulo = "O nome", nomeBase = "letra") {
  const C = M.CrossSection;
  const amostra = (p) => {
    const todos = p.toPolygons().flat();
    const passo = Math.max(1, Math.ceil(todos.length / 150));
    return todos.filter((_, i) => i % passo === 0);
  };
  for (let passada = 0; passada < 60; passada++) {
    const partes = sec.decompose().map(guardar);
    if (partes.length <= 1) return sec;
    const i = partes.findIndex((p) => guardar(p.intersect(secBase)).area() < 1);
    if (i < 0) return sec;
    const deI = amostra(partes[i]);
    let melhor = null;
    partes.forEach((p, k) => {
      if (k === i) return;
      for (const b of amostra(p)) {
        for (const a of deI) {
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (!melhor || d < melhor.d) melhor = { a, b, d };
        }
      }
    });
    const ponta = (q) => guardar(guardar(C.circle(1.2, 32)).translate(q));
    sec = guardar(sec.add(guardar(C.hull([ponta(melhor.a), ponta(melhor.b)]))));
  }
  throw new Error(`${rotulo} tem partes demais fora da ${nomeBase}. Mude a posição.`);
}

// Encaixe das peças planas na base (sólido de 0 a "espessura", seção secBase).
// Cada peça: chapa apoiada REBAIXO abaixo da face; a base ganha o rebaixo com a folga. As primeiras
// peças ficam inteiras; a que passa embaixo de outra já encaixada é recortada.
// contorno (só a Inicial): { miolo, calcos, fundo } → a peça desce até o fundo dentro da letra vazada.
export function criarEncaixe(M, guardar, { base, secBase, espessura, folga, avisos, contorno = null, nomeBase = "letra", recorte = null }) {
  const apoio = espessura - REBAIXO;
  let solidoBase = base;
  let ocupado = null;
  const encaixar = (bruta, espessuraPeca, rotulo) => {
    let sec = bruta;
    if (ocupado) {
      sec = guardar(sec.subtract(guardar(ocupado.offset(folga, "Round", 2, 32))));
      // pedaços recortados que não encostam na base ficariam no ar (e uma ponte passaria por cima da outra peça)
      const pedacos = sec.decompose().map(guardar).filter((p) => guardar(p.intersect(secBase)).area() >= 1);
      sec = pedacos.length ? guardar(M.CrossSection.union(pedacos)) : guardar(sec.subtract(sec));
    }
    if (sec.area() < 1) throw new Error(`${rotulo} fica todo embaixo de outra peça. Mude a posição.`);
    // partes que encostam na base ficam soltas (cada uma no seu encaixe); só as que não encostam ganham ponte
    sec = ligarSoltas(M, guardar, sec, secBase, rotulo, nomeBase);
    // a ponte também não passa da área permitida (no Letreiro: acima dos pés)
    if (recorte) sec = guardar(sec.intersect(recorte));
    const encosta = guardar(sec.intersect(secBase));
    if (encosta.area() < 1) throw new Error(`${rotulo} não encosta na ${nomeBase}. Mude a posição.`);
    if (encosta.area() < 0.3 * sec.area()) avisos.push(`${rotulo} encosta pouco na ${nomeBase}: use cola.`);
    solidoBase = guardar(solidoBase.subtract(extrudar(guardar, guardar(encosta.offset(folga / 2, "Round", 2, 32)), apoio, espessura + 1)));
    let solido = extrudar(guardar, sec, apoio, apoio + espessuraPeca);
    if (contorno) {
      let livre = contorno.miolo;
      if (contorno.calcos) livre = guardar(livre.subtract(contorno.calcos));
      const dentro = guardar(guardar(sec.intersect(livre)).offset(-folga / 2, "Round", 2, 32));
      if (dentro.area() > 1) solido = guardar(solido.add(extrudar(guardar, dentro, contorno.fundo, apoio + 0.01)));
    }
    ocupado = ocupado ? guardar(ocupado.add(sec)) : sec;
    return { solido, sec };
  };
  return { encaixar, base: () => solidoBase };
}

// Peças → objetos do gerar3mfVarios: uma placa por peça, no meio da mesa. vira(nome) diz quais vão com a
// frente na mesa: giro de 180° em Y (vista de cima, o texto aparece espelhado e em pé). Vira sempre uma
// CÓPIA: a malha do modelo não muda (exportar duas vezes dá igual).
export function objetosDasPecas(partes, vira, mesa = [260, 260]) {
  const cores = [...new Set(partes.map((p) => p.cor))];
  return partes.map((p, i) => {
    const geometria = geometriaDaMalha(p).clone();
    if (vira(p.nome)) geometria.rotateY(Math.PI);
    const t = posicionarNaOrigem([geometria]);
    return {
      nome: p.nome,
      partes: [{ nome: p.nome, cor: p.cor, geometria, slot: cores.indexOf(p.cor) + 1 }],
      placa: i,
      posicao: [Math.max(0, (mesa[0] - t.x) / 2), Math.max(0, (mesa[1] - t.y) / 2)],
    };
  });
}
