// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Emojis nas frases do Letreiro: as fontes não têm emoji, então cada emoji comum vira uma figura do
// catálogo de enfeites (Phosphor), desenhada na mesma linha do texto.

export const EMOJIS = {
  "❤": "heart",
  "♥": "heart",
  "💖": "heart-straight",
  "💗": "heart-straight",
  "⭐": "star",
  "★": "star",
  "✨": "sparkle",
  "✝": "cross",
  "🙏": "hands-praying",
  "🌸": "flower",
  "🌷": "flower-tulip",
  "👑": "crown",
  "☀": "sun",
  "🌙": "moon",
  "🎵": "music-note",
  "🎶": "music-notes",
  "⚽": "soccer-ball",
  "🏀": "basketball",
  "🐾": "paw-print",
  "🐶": "dog",
  "🐱": "cat",
  "🎂": "cake",
  "🎁": "gift",
  "☕": "coffee",
  "🍺": "beer-stein",
  "🏆": "trophy",
  "🕊": "bird",
  "☘": "clover",
  "🍀": "clover",
  "🦋": "butterfly",
};

// variação de emoji (FE0F), junção (200D) e tons de pele não mudam a figura
const LIMPAR = /[️‍\u{1F3FB}-\u{1F3FF}]/gu;
const EMOJI = /\p{Extended_Pictographic}/u;
const segmentador = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

// "eu te amo ❤️" → { partes: [{ tipo: "texto", texto: "eu te amo " }, { tipo: "emoji", id: "heart" }], desconhecidos: [] }
// Emoji sem figura sai do texto e vai para "desconhecidos" (a tela avisa).
export function separarEmojis(texto) {
  const partes = [];
  const desconhecidos = [];
  for (const { segment } of segmentador.segment(String(texto ?? ""))) {
    const limpo = segment.replace(LIMPAR, "");
    const id = EMOJIS[limpo];
    if (id) {
      partes.push({ tipo: "emoji", id });
    } else if (EMOJI.test(limpo)) {
      desconhecidos.push(limpo);
    } else {
      // sinal de variação e de tecla (1️⃣) soltos não têm desenho na fonte
      const texto = segment.replace(/[️⃣]/g, "");
      if (!texto) continue;
      const ultima = partes[partes.length - 1];
      if (ultima?.tipo === "texto") ultima.texto += texto;
      else partes.push({ tipo: "texto", texto });
    }
  }
  return { partes, desconhecidos };
}
