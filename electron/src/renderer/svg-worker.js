// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Worker do Conversor SVG: vetoriza fora da tela principal.
import { vetorizar } from "./vetorizar.js";

self.onmessage = (evento) => {
  const { id, imagem, opcoes } = evento.data;
  try {
    self.postMessage({ id, ...vetorizar(imagem, opcoes) });
  } catch (erro) {
    self.postMessage({ id, erro: erro?.message ?? String(erro) });
  }
};
