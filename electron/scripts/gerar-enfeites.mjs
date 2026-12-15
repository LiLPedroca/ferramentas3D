// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Gera src/renderer/modelos/enfeites-catalogo.js a partir dos ícones preenchidos (fill) do pacote
// @phosphor-icons/core (licença MIT). Cada ícone vira laços de pontos (inteiros, décimos de unidade
// do quadro 256 × 256, Y para cima), já sem curvas: a tela e os testes não precisam ler SVG.
// Rodar de novo só ao mudar a lista: node scripts/gerar-enfeites.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Window } from "happy-dom";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const pacote = join(raiz, "node_modules", "@phosphor-icons", "core");

// SVGLoader usa DOMParser
const janela = new Window();
globalThis.DOMParser = janela.DOMParser;
const { SVGLoader } = await import("three/examples/jsm/loaders/SVGLoader.js");

// [categoria, [[id do Phosphor, nome em português], ...]]
export const LISTA = [
  ["Amor e festa", [
    ["heart", "Coração"], ["heart-straight", "Coração reto"], ["heart-half", "Meio coração"], ["hand-heart", "Mão com coração"],
    ["gift", "Presente"], ["balloon", "Balão"], ["cake", "Bolo"], ["confetti", "Confete"], ["champagne", "Champanhe"],
    ["cheers", "Brinde"], ["crown", "Coroa"], ["crown-simple", "Coroa simples"], ["diamond", "Diamante"], ["sparkle", "Brilho"],
    ["star", "Estrela"], ["star-four", "Estrela de 4 pontas"], ["shooting-star", "Estrela cadente"],
  ]],
  ["Infantil", [
    ["baby", "Bebê"], ["baby-carriage", "Carrinho de bebê"], ["rabbit", "Coelho"], ["ghost", "Fantasminha"], ["alien", "Alienígena"],
    ["robot", "Robô"], ["rocket", "Foguete"], ["rocket-launch", "Foguete subindo"], ["flying-saucer", "Disco voador"], ["planet", "Planeta"],
    ["rainbow", "Arco-íris"], ["rainbow-cloud", "Nuvem com arco-íris"], ["cloud", "Nuvem"], ["moon-stars", "Lua e estrelas"],
    ["smiley", "Carinha feliz"], ["smiley-wink", "Carinha piscando"], ["lego-smiley", "Bonequinho"], ["puzzle-piece", "Quebra-cabeça"],
    ["castle-turret", "Castelo"], ["pinwheel", "Cata-vento"], ["ice-cream", "Sorvete"], ["popsicle", "Picolé"], ["balloon", null],
  ]],
  ["Animais", [
    ["cat", "Gato"], ["dog", "Cachorro"], ["paw-print", "Patinha"], ["bird", "Passarinho"], ["butterfly", "Borboleta"],
    ["fish", "Peixe"], ["fish-simple", "Peixe simples"], ["horse", "Cavalo"], ["cow", "Vaca"], ["bug-beetle", "Joaninha"],
    ["shrimp", "Camarão"], ["bone", "Osso"], ["feather", "Pena"], ["egg", "Ovo"],
  ]],
  ["Natureza", [
    ["flower", "Flor"], ["flower-tulip", "Tulipa"], ["flower-lotus", "Flor de lótus"], ["leaf", "Folha"], ["plant", "Planta"],
    ["potted-plant", "Vaso de planta"], ["cactus", "Cacto"], ["clover", "Trevo"], ["tree", "Árvore"], ["tree-evergreen", "Pinheiro"],
    ["tree-palm", "Coqueiro"], ["acorn", "Bolota"], ["sun", "Sol"], ["moon", "Lua"], ["cloud-sun", "Sol com nuvem"],
    ["snowflake", "Floco de neve"], ["drop", "Gota"], ["lightning", "Raio"], ["fire", "Fogo"], ["mountains", "Montanhas"],
    ["island", "Ilha"],
  ]],
  ["Esporte", [
    ["soccer-ball", "Bola de futebol"], ["basketball", "Basquete"], ["volleyball", "Vôlei"], ["football", "Futebol americano"],
    ["baseball", "Beisebol"], ["tennis-ball", "Bola de tênis"], ["racquet", "Raquete"], ["ping-pong", "Pingue-pongue"],
    ["bowling-ball", "Boliche"], ["golf", "Golfe"], ["hockey", "Hóquei"], ["boxing-glove", "Luva de boxe"], ["barbell", "Academia"],
    ["trophy", "Troféu"], ["medal", "Medalha"], ["person-simple-run", "Corrida"], ["person-simple-bike", "Ciclismo"],
    ["person-simple-swim", "Natação"], ["bicycle", "Bicicleta"], ["sneaker", "Tênis"], ["flag-checkered", "Bandeira quadriculada"],
    ["steering-wheel", "Volante"], ["motorcycle", "Moto"], ["target", "Alvo"],
  ]],
  ["Música e jogos", [
    ["music-note", "Nota musical"], ["music-notes", "Notas musicais"], ["guitar", "Violão"], ["piano-keys", "Teclado"],
    ["headphones", "Fone de ouvido"], ["microphone-stage", "Microfone"], ["vinyl-record", "Disco de vinil"],
    ["game-controller", "Controle de videogame"], ["joystick", "Joystick"], ["dice-five", "Dado"], ["club", "Paus"],
    ["spade", "Espadas"], ["mask-happy", "Máscara de teatro"], ["film-slate", "Claquete"], ["camera", "Câmera"], ["popcorn", "Pipoca"],
  ]],
  ["Comida e bebida", [
    ["pizza", "Pizza"], ["hamburger", "Hambúrguer"], ["cookie", "Biscoito"], ["coffee", "Café"], ["coffee-bean", "Grão de café"],
    ["beer-stein", "Caneca de chope"], ["beer-bottle", "Garrafa de cerveja"], ["wine", "Vinho"], ["martini", "Drinque"],
    ["cheese", "Queijo"], ["avocado", "Abacate"], ["carrot", "Cenoura"], ["pepper", "Pimenta"], ["cherries", "Cerejas"],
    ["orange-slice", "Laranja"], ["bread", "Pão"], ["chef-hat", "Chapéu de chef"], ["fork-knife", "Garfo e faca"],
  ]],
  ["Profissões e escola", [
    ["graduation-cap", "Formatura"], ["book-open", "Livro"], ["pencil", "Lápis"], ["paint-brush", "Pincel"], ["palette", "Paleta"],
    ["scissors", "Tesoura"], ["wrench", "Chave inglesa"], ["hammer", "Martelo"], ["stethoscope", "Estetoscópio"], ["tooth", "Dente"],
    ["first-aid", "Cruz da saúde"], ["scales", "Balança da justiça"], ["lightbulb", "Lâmpada"], ["student", "Estudante"],
    ["hard-hat", "Capacete de obra"], ["tractor", "Trator"],
  ]],
  ["Viagem e casa", [
    ["house", "Casa"], ["airplane", "Avião"], ["car", "Carro"], ["truck", "Caminhão"], ["sailboat", "Veleiro"], ["anchor", "Âncora"],
    ["compass-rose", "Rosa dos ventos"], ["globe", "Globo"], ["lighthouse", "Farol"], ["tent", "Barraca"], ["campfire", "Fogueira"],
    ["key", "Chave"], ["map-pin", "Marcador de mapa"], ["umbrella", "Guarda-chuva"], ["suitcase-rolling", "Mala"],
  ]],
  ["Símbolos e fé", [
    ["cross", "Cruz"], ["church", "Igreja"], ["hands-praying", "Mãos orando"], ["peace", "Paz"], ["yin-yang", "Yin-yang"],
    ["star-of-david", "Estrela de Davi"], ["star-and-crescent", "Lua crescente e estrela"], ["hand-peace", "Mão de paz"],
    ["eye", "Olho"], ["fingerprint", "Digital"], ["shield-star", "Escudo"], ["skull", "Caveira"], ["magic-wand", "Varinha mágica"],
    ["cowboy-hat", "Chapéu de caubói"], ["sunglasses", "Óculos de sol"], ["high-heel", "Salto alto"], ["t-shirt", "Camiseta"],
    ["footprints", "Pegadas"],
  ]],
];

// Douglas-Peucker num laço fechado (pontos [x, y])
function reduzir(pts, tol) {
  const n = pts.length;
  if (n < 8) return pts;
  let longe = 0;
  let maior = -1;
  for (let i = 1; i < n; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > maior) {
      maior = d;
      longe = i;
    }
  }
  const manter = new Uint8Array(n);
  manter[0] = manter[longe] = 1;
  const pilha = [[0, longe], [longe, n]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    if (b - a < 2) continue;
    const A = pts[a];
    const B = pts[b % n];
    const dx = B[0] - A[0];
    const dy = B[1] - A[1];
    const l2 = dx * dx + dy * dy;
    let pior = -1;
    let dpior = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const P = pts[i];
      const d = l2 < 1e-12 ? (P[0] - A[0]) ** 2 + (P[1] - A[1]) ** 2 : (dx * (P[1] - A[1]) - dy * (P[0] - A[0])) ** 2 / l2;
      if (d > dpior) {
        dpior = d;
        pior = i;
      }
    }
    if (pior >= 0) {
      manter[pior] = 1;
      pilha.push([a, pior], [pior, b]);
    }
  }
  return pts.filter((_, i) => manter[i]);
}

function lacosDoIcone(id) {
  const svg = readFileSync(join(pacote, "assets", "fill", `${id}-fill.svg`), "utf8");
  const dados = new SVGLoader().parse(svg);
  const lacos = [];
  for (const caminho of dados.paths) {
    for (const sub of caminho.subPaths) {
      let pts = sub.getPoints(16).map((p) => [p.x, 256 - p.y]);
      // tira o ponto repetido do fechamento e pontos colados
      pts = pts.filter((p, i) => {
        const q = pts[(i + 1) % pts.length];
        return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01;
      });
      pts = reduzir(pts, 0.12);
      if (pts.length < 3) continue;
      lacos.push(pts.flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]));
    }
  }
  if (!lacos.length) throw new Error(`Ícone vazio: ${id}`);
  return lacos;
}

const licenca = readFileSync(join(pacote, "LICENSE"), "utf8").trim();
const icones = {};
const categorias = [];
for (const [categoria, itens] of LISTA) {
  const ids = [];
  for (const [id, nome] of itens) {
    if (nome === null) continue; // repetido em outra categoria
    if (icones[id]) throw new Error(`Ícone repetido: ${id}`);
    icones[id] = { nome, lacos: lacosDoIcone(id) };
    ids.push(id);
  }
  categorias.push({ nome: categoria, ids });
}

const linhas = [
  "// GERADO por scripts/gerar-enfeites.mjs: não editar à mão.",
  "// Enfeites da Inicial decorativa: ícones preenchidos do Phosphor Icons (https://phosphoricons.com),",
  "// convertidos em laços de pontos (décimos do quadro 256 × 256, Y para cima). Licença do Phosphor:",
  "/*",
  licenca,
  "*/",
  "",
  `export const CATEGORIAS_ENFEITE = ${JSON.stringify(categorias)};`,
  "",
  "export const ICONES_ENFEITE = {",
  ...Object.entries(icones).map(([id, { nome, lacos }]) => `  ${JSON.stringify(id)}: { nome: ${JSON.stringify(nome)}, lacos: ${JSON.stringify(lacos)} },`),
  "};",
  "",
];
const destino = join(raiz, "src", "renderer", "modelos", "enfeites-catalogo.js");
writeFileSync(destino, linhas.join("\n"));
const total = Object.values(icones).reduce((s, i) => s + i.lacos.reduce((t, l) => t + l.length / 2, 0), 0);
console.log(`${Object.keys(icones).length} ícones, ${total} pontos, ${(readFileSync(destino).length / 1024).toFixed(0)} KB`);
await janela.happyDOM.close();
