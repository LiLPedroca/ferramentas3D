// Enfeites da Inicial decorativa: figuras planas (desenhos nossos, feitos com círculos e polígonos).
// Cada figura sai com ~100 de altura em volta da origem; colocar() deixa na altura, posição e giro pedidos.

export const FORMAS_ENFEITE = {
  coroa: { nome: "Coroa" },
  coracao: { nome: "Coração" },
  nuvem: { nome: "Nuvem" },
  estrela: { nome: "Estrela" },
  flor: { nome: "Flor" },
  borboleta: { nome: "Borboleta" },
};

const circulo = (C, guardar, x, y, r) => guardar(guardar(C.circle(r, 64)).translate([x, y]));

const DESENHOS = {
  coracao(C, guardar) {
    const ponta = circulo(C, guardar, 0, -50, 1);
    const esquerda = guardar(C.hull([circulo(C, guardar, -24, 20, 27), ponta]));
    const direita = guardar(C.hull([circulo(C, guardar, 24, 20, 27), ponta]));
    return guardar(esquerda.add(direita));
  },
  estrela(C, guardar) {
    const pontos = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 21 : 50;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      pontos.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    // pontas levemente arredondadas (não quebram na impressão)
    return guardar(guardar(guardar(new C([pontos], "Positive")).offset(-1.5, "Round", 2, 32)).offset(1.5, "Round", 2, 32));
  },
  nuvem(C, guardar) {
    const bolhas = [
      [-32, -6, 16],
      [-12, 8, 22],
      [14, 12, 24],
      [36, -2, 16],
    ].map(([x, y, r]) => circulo(C, guardar, x, y, r));
    const baixo = guardar(C.hull([circulo(C, guardar, -34, -12, 10), circulo(C, guardar, 40, -12, 10)]));
    return guardar(C.union([...bolhas, baixo]));
  },
  coroa(C, guardar) {
    const corpo = guardar(
      new C(
        [
          [
            [-45, -35],
            [45, -35],
            [45, 22],
            [22, 0],
            [0, 30],
            [-22, 0],
            [-45, 22],
          ],
        ],
        "Positive",
      ),
    );
    const bolas = [
      [-45, 24],
      [0, 34],
      [45, 24],
    ].map(([x, y]) => circulo(C, guardar, x, y, 7));
    return guardar(C.union([corpo, ...bolas]));
  },
  flor(C, guardar) {
    const petalas = [];
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / 5;
      petalas.push(circulo(C, guardar, 27 * Math.cos(a), 27 * Math.sin(a), 20));
    }
    return guardar(C.union([...petalas, circulo(C, guardar, 0, 0, 16)]));
  },
  borboleta(C, guardar) {
    const asa = (x, y, rx, ry) => guardar(guardar(guardar(C.circle(1, 64)).scale([rx, ry])).translate([x, y]));
    const corpo = guardar(C.hull([circulo(C, guardar, 0, 26, 5), circulo(C, guardar, 0, -30, 4)]));
    return guardar(C.union([asa(-24, 14, 24, 20), asa(24, 14, 24, 20), asa(-18, -18, 16, 14), asa(18, -18, 16, 14), corpo]));
  },
};

// Seção com a altura pedida, centrada na origem, girada (graus, anti-horário) e levada para (x, y).
export function colocar(guardar, sec, altura, x = 0, y = 0, giro = 0) {
  const b = sec.bounds();
  const k = altura / (b.max[1] - b.min[1]);
  const e = guardar(sec.scale([k, k]));
  const eb = e.bounds();
  const centrada = guardar(e.translate([-(eb.min[0] + eb.max[0]) / 2, -(eb.min[1] + eb.max[1]) / 2]));
  const girada = giro ? guardar(centrada.rotate(giro)) : centrada;
  return guardar(girada.translate([x, y]));
}

// enfeite: { forma, tamanho, x, y, giro }
export function secaoDoEnfeite(M, guardar, enfeite) {
  const desenho = DESENHOS[enfeite.forma];
  if (!desenho) throw new Error("Figura de enfeite inválida.");
  return colocar(guardar, desenho(M.CrossSection, guardar), enfeite.tamanho, enfeite.x, enfeite.y, enfeite.giro);
}
