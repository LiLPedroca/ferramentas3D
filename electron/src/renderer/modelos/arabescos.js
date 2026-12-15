// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Arabescos (floreios) das frases do Letreiro: desenhos nossos, feitos de curvas engrossadas.
// Cada desenho é uma lista de traços (linhas de pontos) e de folhas (gota = casco de dois círculos).
// secaoDoArabesco devolve a peça com 100 de largura, centrada na origem.

export const ARABESCOS = {
  espiral: { nome: "Espiral" },
  onda: { nome: "Onda" },
  folhas: { nome: "Folhas" },
};
export const POSICOES_ARABESCO = ["nenhum", "embaixo", "lados"];

const RAIO = 1.6; // meia espessura do traço, nas unidades do desenho
const N = 60;

const amostrar = (f, n = N) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// espiral que começa em p0 (no ponto mais baixo de um círculo de raio r0, centro acima/abaixo) e enrola
// para dentro por "voltas"; sentido +1 (anti-horário) ou -1
function espiral([x0, y0], r0, voltas, sentido, lado) {
  const centro = [x0, y0 + lado * r0];
  const inicio = lado > 0 ? -Math.PI / 2 : Math.PI / 2;
  return amostrar((t) => {
    const a = inicio + sentido * t * voltas * 2 * Math.PI;
    const r = r0 * (1 - 0.72 * t);
    return [centro[0] + r * Math.cos(a), centro[1] + r * Math.sin(a)];
  }, 90);
}

const DESENHOS = {
  espiral() {
    const onda = amostrar((t) => [-35 + 70 * t, 4 * Math.sin(2 * Math.PI * t)]);
    return {
      tracos: [onda, espiral([35, 0], 5.5, 1.3, 1, 1), espiral([-35, 0], 5.5, 1.3, 1, -1)],
      folhas: [],
    };
  },
  onda() {
    const a = amostrar((t) => [-42 + 84 * t, 5 * Math.sin(3 * Math.PI * t)]);
    const b = amostrar((t) => [-42 + 84 * t, -5 * Math.sin(3 * Math.PI * t)]);
    return { tracos: [a, b, espiral([42, 0], 4, 1, 1, 1), espiral([-42, 0], 4, 1, -1, 1)], folhas: [] };
  },
  folhas() {
    const y = (x) => 3 * Math.sin((2 * Math.PI * (x + 45)) / 90);
    const caule = amostrar((t) => [-45 + 90 * t, y(-45 + 90 * t)]);
    const folhas = [-30, -10, 10, 30].map((x, i) => {
      const lado = i % 2 ? -1 : 1;
      return { a: [x - 2, y(x - 2)], ra: 0.9, b: [x + 3, y(x) + lado * 7], rb: 3.6 };
    });
    return { tracos: [caule], folhas };
  },
};

export function secaoDoArabesco(M, guardar, id) {
  const desenho = DESENHOS[id];
  if (!desenho) throw new Error("Arabesco inválido.");
  const C = M.CrossSection;
  const { tracos, folhas } = desenho();
  const circulo = ([x, y], r) => guardar(guardar(C.circle(r, 20)).translate([x, y]));
  const pedacos = [];
  for (const pts of tracos) {
    for (let i = 1; i < pts.length; i++) pedacos.push(guardar(C.hull([circulo(pts[i - 1], RAIO), circulo(pts[i], RAIO)])));
  }
  for (const f of folhas) pedacos.push(guardar(C.hull([circulo(f.a, f.ra), circulo(f.b, f.rb)])));
  const sec = guardar(C.union(pedacos));
  const b = sec.bounds();
  const k = 100 / (b.max[0] - b.min[0]);
  const e = guardar(sec.scale([k, k]));
  const eb = e.bounds();
  return guardar(e.translate([-(eb.min[0] + eb.max[0]) / 2, -(eb.min[1] + eb.max[1]) / 2]));
}

// Linhas do desenho em SVG (Y para baixo), para os botões de escolha; desenhar com stroke.
export function caminhoDoArabesco(id) {
  const desenho = DESENHOS[id];
  if (!desenho) return "";
  const { tracos, folhas } = desenho();
  const linhas = [...tracos, ...folhas.map((f) => [f.a, f.b])];
  const r = (n) => Math.round(n * 10) / 10;
  return linhas.map((pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${r(x)} ${r(-y)}`).join("")).join("");
}
