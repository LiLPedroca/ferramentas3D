// Tela da Inicial decorativa com nome: letra grande + 1 ou 2 nomes e enfeites encaixados, prévia 3D montada.
// Nomes e enfeites podem ser arrastados na prévia.
// Cada peça sai numa placa própria do 3MF (sem AMS, sem pausas).
import { calcularCustoModelo, enviarModeloAoFatiador, salvarModeloComo } from "./modelos-acoes.js";
import { densidadeDoMaterial } from "./modelos/estimativa.js";
import { gerar3mfVarios } from "./modelos/exportar.js";
import { carregarFonte } from "./modelos/fontes.js";
import { geometriaDaMalha } from "./modelos/geometria.js";
import { abrirImagem } from "./imagem-arquivo.js";
import { CATEGORIAS_ENFEITE, caminhoDoIcone, FORMAS_ENFEITE, ICONES_ENFEITE, lacosDaImagem } from "./modelos/enfeites.js";
import { ENFEITE_PADRAO, gerarInicial, iniciaisDoNome, LIMITES_INICIAL, MAX_ENFEITES, objetosDoInicial, PADRAO_INICIAL, textoDasMedidas, VIRAR_PADRAO } from "./modelos/inicial.js";
import { coresDoSvg } from "./modelos/logo.js";
import { motorDaTela } from "./modelos/manifold.js";
import { criarPrevia } from "./modelos/previa3d.js";
import { miniatura } from "./modelos/previa2d.js";
import { criarPaleta, escolherFonte, marcarPaleta, mostrarFonte, registrarAbridor, salvarEmMeusModelos } from "./modelos-ui.js";
import { estado, mostrarAviso, registrarAoAbrir } from "./shell.js";
import { el } from "./util-tela.js";
import { vetorizar } from "./vetorizar.js";

const $ = (id) => document.getElementById(id);
const formatar = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const numero = (texto) => Number(String(texto).replace(",", "."));

// campo numérico → onde fica nas opções
const CAMPOS_LETRA = { "in-altura": "altura", "in-espessura": "espessura", "in-borda": "borda", "in-preenchimento": "preenchimento", "in-folga": "folga" };
const CAMPOS_NOME = { tamanho: "tamanho", esp: "espessura", x: "x", y: "y", giro: "giro" };
// campos de cada enfeite: [chave, rótulo, unidade]
const CAMPOS_ENFEITE = [
  ["tamanho", "Tamanho", "mm"],
  ["espessura", "Espessura", "mm"],
  ["x", "Posição X", "mm"],
  ["y", "Posição Y", "mm"],
  ["giro", "Giro", "°"],
];

// "Imprimir com a frente na mesa": lembra a última escolha (vale para peças novas)
const CHAVE_VIRAR = "inicial-frente-na-mesa";
function virarLembrado() {
  try {
    return { ...VIRAR_PADRAO, ...(JSON.parse(localStorage.getItem(CHAVE_VIRAR) ?? "null") ?? {}) };
  } catch {
    return { ...VIRAR_PADRAO };
  }
}
const CAMPOS_VIRAR = { "in-virar-letra": "letra", "in-virar-nome": "nome", "in-virar-enfeites": "enfeites" };
const LADO_IMAGEM = 600; // a imagem do usuário é reduzida antes de vetorizar

let opcoes = { ...structuredClone(PADRAO_INICIAL), virar: virarLembrado() };
let modelo = null;
let partes = null; // [{ nome, cor, geometria }] para a prévia (montada)
let previa3d = null;
let projetoAtual = null; // { id, nome } quando veio de Meus modelos
let temporizador = null;
let geracao = 0;
let ultimo = null; // { M, fontes } da última peça gerada (para achar onde pôr um enfeite novo)

const status = (texto, erro = false) => {
  $("in-status").textContent = texto;
  $("in-status").classList.toggle("erro", erro);
};

function preencherCampos() {
  $("in-inicial").value = opcoes.inicial;
  $("in-inicial").placeholder = iniciaisDoNome(opcoes.nomes[0].texto).join("").toLocaleUpperCase("pt-BR");
  mostrarFonte($("in-fonte-letra"), opcoes.fonteLetra);
  for (const [id, chave] of Object.entries(CAMPOS_LETRA)) $(id).value = formatar(opcoes[chave]);
  for (const b of document.querySelectorAll("[data-in-estilo]")) b.setAttribute("aria-pressed", String(b.dataset.inEstilo === opcoes.estilo));
  $("campo-in-borda").hidden = opcoes.estilo !== "contorno";
  marcarPaleta($("in-paleta-letra"), opcoes.corLetra);
  opcoes.nomes.forEach((n, i) => {
    const k = i + 1;
    $(`in-texto-${k}`).value = n.texto;
    mostrarFonte($(`in-fonte-${k}`), n.fonte);
    for (const [sufixo, chave] of Object.entries(CAMPOS_NOME)) $(`in-${sufixo}-${k}`).value = formatar(n[chave] ?? 0);
    marcarPaleta($(`in-paleta-${k}`), n.cor);
  });
  $("in-ligado-2").checked = opcoes.nomes[1].ligado;
  $("in-campos-2").hidden = !opcoes.nomes[1].ligado;
  for (const b of document.querySelectorAll("[data-in-montagem]")) b.setAttribute("aria-pressed", String(b.dataset.inMontagem === opcoes.montagem));
  for (const b of document.querySelectorAll("[data-in-material]")) b.setAttribute("aria-pressed", String(b.dataset.inMaterial === opcoes.material));
  preencherEnfeites();
  const v = opcoes.virar ?? VIRAR_PADRAO;
  $("in-frente-mesa").checked = v.ligado;
  $("in-virar-pecas").hidden = !v.ligado;
  for (const [id, chave] of Object.entries(CAMPOS_VIRAR)) $(id).checked = v[chave];
  $("campo-in-virar-letra").hidden = opcoes.estilo === "contorno";
  $("in-montagem-ajuda").textContent =
    opcoes.montagem === "empe" ? "Sai uma base com encaixe para a letra ficar em pé." : "Furo atrás da letra para pendurar num parafuso.";
}

// ---------- Enfeites ----------
function campoNumero(id, rotulo, unidade) {
  const label = document.createElement("label");
  label.className = "campo";
  const span = document.createElement("span");
  span.textContent = rotulo;
  const entrada = document.createElement("div");
  entrada.className = "entrada";
  const input = document.createElement("input");
  input.id = id;
  input.inputMode = "decimal";
  const em = document.createElement("em");
  em.textContent = unidade;
  entrada.append(input, em);
  label.append(span, entrada);
  return label;
}

// Monta os cartões só quando muda a lista (assim digitar não perde o foco); os valores vêm depois.
function desenharEnfeites() {
  const lista = $("in-lista-enfeites");
  const assinatura = opcoes.enfeites.map((e) => e.forma).join(",");
  if (lista.dataset.assinatura === assinatura) return;
  lista.dataset.assinatura = assinatura;
  lista.replaceChildren(
    ...opcoes.enfeites.map((e, i) => {
      const cartao = document.createElement("div");
      cartao.className = "in-enfeite";
      const topo = document.createElement("div");
      topo.className = "in-enfeite-topo";
      const titulo = document.createElement("strong");
      titulo.textContent = `${FORMAS_ENFEITE[e.forma]?.nome ?? "Enfeite"} ${i + 1}`;
      const remover = document.createElement("button");
      remover.type = "button";
      remover.className = "botao-texto";
      remover.textContent = "Remover";
      remover.addEventListener("click", () => mudar({ enfeites: opcoes.enfeites.filter((_, k) => k !== i) }));
      topo.append(titulo, remover);
      const campos = CAMPOS_ENFEITE.map(([chave, rotulo, unidade]) => {
        const label = campoNumero(`in-enf-${i}-${chave}`, rotulo, unidade);
        const input = label.querySelector("input");
        input.addEventListener("input", () => {
          const v = numero(input.value);
          if (!Number.isFinite(v)) {
            invalidar();
            status("Digite um número.", true);
            return;
          }
          mudarEnfeite(i, { [chave]: v });
        });
        input.addEventListener("change", () => {
          preencherCampos();
          gerar();
        });
        return label;
      });
      const linhas = [];
      for (let k = 0; k < campos.length; k += 2) {
        const linha = document.createElement("div");
        linha.className = "linha";
        linha.append(...campos.slice(k, k + 2));
        linhas.push(linha);
      }
      const paleta = document.createElement("div");
      paleta.className = "ch-paleta";
      paleta.id = `in-enf-${i}-paleta`;
      criarPaleta(paleta, (cor) => {
        mudarEnfeite(i, { cor }, true);
      });
      const rotuloCor = document.createElement("span");
      rotuloCor.className = "ch-rotulo";
      rotuloCor.textContent = "Cor";
      cartao.append(topo, ...linhas, rotuloCor, paleta);
      return cartao;
    }),
  );
}

function preencherEnfeites() {
  desenharEnfeites();
  opcoes.enfeites.forEach((e, i) => {
    for (const [chave] of CAMPOS_ENFEITE) $(`in-enf-${i}-${chave}`).value = formatar(e[chave]);
    marcarPaleta($(`in-enf-${i}-paleta`), e.cor);
  });
  for (const id of ["in-add-figura", "in-add-imagem"]) $(id).disabled = opcoes.enfeites.length >= MAX_ENFEITES;
}

function mudarEnfeite(i, mudancas, imediato = false) {
  opcoes.enfeites = opcoes.enfeites.map((e, k) => (k === i ? { ...e, ...mudancas } : e));
  if (imediato) mudar({});
  else agendar();
}

// Lugar para um enfeite novo: o primeiro ponto (perto do topo, para a coroa) em que ele encosta na letra.
function lugarDoEnfeite(forma, extra = {}) {
  const h = opcoes.altura;
  const tamanho = Math.round(h * 0.25);
  const pontos =
    ["coroa", "crown", "crown-simple"].includes(forma)
      ? [[0, h * 0.5], [0, h * 0.42], [0, h * 0.3]]
      : [[h * 0.15, h * 0.3], [-h * 0.15, h * 0.3], [h * 0.15, -h * 0.3], [-h * 0.15, -h * 0.3], [0, h * 0.35], [0, 0]];
  const candidatos = pontos.map(([x, y]) => ({ ...ENFEITE_PADRAO, forma, tamanho, x: Math.round(x), y: Math.round(y), ...extra }));
  if (!ultimo) return candidatos[0];
  for (const c of candidatos) {
    try {
      gerarInicial(ultimo.M, ultimo.fontes, { ...opcoes, enfeites: [...opcoes.enfeites, c] });
      return c;
    } catch {
      // tenta o próximo ponto
    }
  }
  return candidatos[0];
}

function adicionarEnfeite(forma, extra = {}) {
  if (opcoes.enfeites.length >= MAX_ENFEITES) return;
  mudar({ enfeites: [...opcoes.enfeites, lugarDoEnfeite(forma, extra)] });
}

// ---------- Janela das figuras ----------
let escolherFigura = null;
const semAcento = (t) => t.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function iconeSvg(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 256 256");
  svg.setAttribute("aria-hidden", "true");
  const caminho = document.createElementNS("http://www.w3.org/2000/svg", "path");
  caminho.setAttribute("d", caminhoDoIcone(id));
  svg.append(caminho);
  return svg;
}

function listarFiguras() {
  const busca = semAcento($("enfeites-busca").value.trim());
  const blocos = [];
  for (const categoria of CATEGORIAS_ENFEITE) {
    const ids = categoria.ids.filter((id) => !busca || semAcento(ICONES_ENFEITE[id].nome).includes(busca) || semAcento(categoria.nome).includes(busca));
    if (!ids.length) continue;
    blocos.push(el("h3", "fontes-categoria", categoria.nome));
    const grade = el("div", "enfeites-grade");
    for (const id of ids) {
      const b = el("button", "enfeites-item");
      b.type = "button";
      b.title = ICONES_ENFEITE[id].nome;
      b.dataset.figura = id;
      b.append(iconeSvg(id), el("span", "", ICONES_ENFEITE[id].nome));
      b.addEventListener("click", () => fecharFiguras(id));
      grade.append(b);
    }
    blocos.push(grade);
  }
  if (!blocos.length) blocos.push(el("p", "ajuda", "Nenhuma figura com esse nome."));
  $("enfeites-lista").replaceChildren(...blocos);
}

function fecharFiguras(id) {
  if ($("dialogo-enfeites").open) $("dialogo-enfeites").close();
  const r = escolherFigura;
  escolherFigura = null;
  r?.(id);
}

function abrirFiguras() {
  fecharFiguras(null);
  $("enfeites-busca").value = "";
  listarFiguras();
  $("dialogo-enfeites").showModal();
  $("enfeites-busca").focus();
  return new Promise((r) => {
    escolherFigura = r;
  });
}

// ---------- Minha imagem ----------
// A imagem vira uma silhueta numa cor só (o fundo sai), guardada nas opções.
async function carregarImagem(arquivo) {
  try {
    status("Lendo a imagem…");
    const bitmap = await abrirImagem(arquivo);
    const escala = Math.min(1, LADO_IMAGEM / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * escala));
    const h = Math.max(1, Math.round(bitmap.height * escala));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, w, h);
    const imagem = { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data };
    const { svg } = vetorizar(imagem, { modo: "cores", cores: 4, detalhe: "medio", suavizar: true, removerFundo: true });
    const lacos = lacosDaImagem(await motorDaTela(), coresDoSvg(svg));
    adicionarEnfeite("imagem", { lacos, nomeImagem: arquivo.name });
  } catch (erro) {
    status(erro?.message?.startsWith("A imagem") ? erro.message : "Não foi possível usar essa imagem. Use PNG, JPEG, WebP ou HEIC.", true);
  }
}

// ---------- Arrastar nome e enfeites na prévia ----------
// índice da peça na prévia → onde ela fica nas opções
function alvoDaParte(indice) {
  const nome = modelo?.partes[indice]?.nome ?? "";
  let m = nome.match(/^Nome (\d)$/);
  if (m) return { lista: "nomes", i: Number(m[1]) - 1 };
  m = nome.match(/^Enfeite (\d+)$/);
  if (m) return { lista: "enfeites", i: Number(m[1]) - 1 };
  return null;
}

function ligarArrastar() {
  const palco = $("in-3d");
  let arrasto = null;
  palco.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.button !== 0 || !previa3d || !modelo) return;
      const indice = previa3d.parteNoPonto(ev.clientX, ev.clientY);
      const alvo = indice === null ? null : alvoDaParte(indice);
      if (!alvo) return;
      const inicio = previa3d.pontoNoPlano(ev.clientX, ev.clientY, opcoes.espessura);
      if (!inicio) return;
      const item = opcoes[alvo.lista][alvo.i];
      arrasto = { indice, alvo, inicio, x: item.x, y: item.y, dx: 0, dy: 0, id: ev.pointerId };
      previa3d.travarGiro(true);
      try {
        palco.setPointerCapture(ev.pointerId);
      } catch {
        // sem captura: o arrasto segue enquanto o mouse estiver na prévia
      }
      ev.preventDefault();
    },
    true,
  );
  palco.addEventListener("pointermove", (ev) => {
    if (!arrasto || ev.pointerId !== arrasto.id) return;
    const p = previa3d.pontoNoPlano(ev.clientX, ev.clientY, opcoes.espessura);
    if (!p) return;
    const [min, max] = LIMITES_INICIAL.posicao;
    arrasto.dx = Math.min(max, Math.max(min, arrasto.x + p[0] - arrasto.inicio[0])) - arrasto.x;
    arrasto.dy = Math.min(max, Math.max(min, arrasto.y + p[1] - arrasto.inicio[1])) - arrasto.y;
    previa3d.moverParte(arrasto.indice, arrasto.dx, arrasto.dy);
  });
  const soltar = (ev) => {
    if (!arrasto || ev.pointerId !== arrasto.id) return;
    const { alvo, x, y, dx, dy } = arrasto;
    arrasto = null;
    previa3d.travarGiro(false);
    if (Math.hypot(dx, dy) < 0.5) return;
    const novo = { x: Math.round((x + dx) * 2) / 2, y: Math.round((y + dy) * 2) / 2 };
    if (alvo.lista === "nomes") mudarNome(alvo.i, novo, true);
    else mudarEnfeite(alvo.i, novo, true);
  };
  palco.addEventListener("pointerup", soltar);
  palco.addEventListener("pointercancel", soltar);
}

function habilitar(pronto) {
  for (const id of ["in-3mf", "in-stl", "in-fatiador", "in-custo", "in-salvar-modelo"]) $(id).disabled = !pronto;
}

// Cancela pedidos antigos e impede exportar a peça anterior enquanto há alterações.
function invalidar() {
  clearTimeout(temporizador);
  geracao += 1;
  habilitar(false);
}

function agendar() {
  invalidar();
  status("Atualizando a peça…");
  temporizador = setTimeout(gerar, 300);
}

function mudar(mudancas) {
  opcoes = { ...opcoes, ...mudancas };
  preencherCampos();
  gerar();
}

function mudarNome(i, mudancas, imediato = false) {
  opcoes.nomes = opcoes.nomes.map((n, k) => (k === i ? { ...n, ...mudancas } : n));
  if (imediato) mudar({});
  else agendar();
}

// Peças montadas para a prévia; a base fica embaixo da letra, afastada.
function partesDaPrevia(m) {
  return m.partes.map((p) => {
    const geometria = geometriaDaMalha(p);
    if (p.nome === "Base") {
      geometria.computeBoundingBox();
      const b = geometria.boundingBox;
      const cx = (m.caixa.min[0] + m.caixa.max[0]) / 2;
      geometria.translate(cx - (b.min.x + b.max.x) / 2, m.caixa.min[1] - 15 - b.max.y, 0);
    }
    return { nome: p.nome, cor: p.cor, geometria };
  });
}

async function gerar() {
  invalidar();
  const minha = ++geracao;
  const pedido = structuredClone(opcoes);
  try {
    const usadas = [...new Set([pedido.fonteLetra, ...pedido.nomes.filter((n) => n.ligado && n.texto).map((n) => n.fonte)])];
    const [M, ...lista] = await Promise.all([motorDaTela(), ...usadas.map((id) => carregarFonte(id))]);
    if (minha !== geracao) return;
    const fontes = new Map(usadas.map((id, i) => [id, lista[i]]));
    ultimo = { M, fontes };
    modelo = gerarInicial(M, fontes, pedido);
    // altura ajustada para caber na mesa: o campo mostra o valor real
    if (modelo.opcoes.altura !== pedido.altura) {
      opcoes = { ...opcoes, altura: modelo.opcoes.altura };
      if (document.activeElement !== $("in-altura")) $("in-altura").value = formatar(opcoes.altura);
    }
    partes = partesDaPrevia(modelo);
    previa3d ??= criarPrevia($("in-3d"), { mesa: [260, 260] });
    previa3d.mostrar(partes);
    $("in-medidas").textContent = textoDasMedidas(modelo, densidade());
    status(modelo.avisos.join(" ") || "Peça pronta. Confira a prévia antes de exportar.", !modelo.cabe);
    habilitar(modelo.cabe);
  } catch (erro) {
    if (minha !== geracao) return;
    modelo = null;
    status(erro.message, true);
    habilitar(false);
  }
}

const nomeArquivo = () => `Inicial ${modelo.opcoes.inicial} ${modelo.opcoes.nomes.filter((n) => n.ligado && n.texto).map((n) => n.texto).join(" ")}`.trim().slice(0, 60);

// STL: as peças lado a lado, cada uma já na posição de impressão (nome de cabeça para baixo).
// volume = o que o fatiador imprime (para o aviso de falta de filamento).
function partesDeImpressao() {
  let x = 0;
  return objetosDoInicial(modelo.partes, modelo.virar).map((o, i) => {
    const p = { ...o.partes[0], volume: modelo.malhas[i].volume };
    p.geometria.computeBoundingBox();
    p.geometria.translate(x, 0, 0);
    x += p.geometria.boundingBox.max.x - p.geometria.boundingBox.min.x + 10;
    return p;
  });
}

const densidade = () => densidadeDoMaterial(modelo?.opcoes.material ?? opcoes.material);
const arquivo3mf = async (titulo) => ({
  bytes: gerar3mfVarios(objetosDoInicial(modelo.partes, modelo.virar), { titulo, material: modelo.opcoes.material, preenchimento: modelo.opcoes.preenchimento }),
  aviso: "",
});

export function iniciarInicial() {
  criarPaleta($("in-paleta-letra"), (cor) => mudar({ corLetra: cor }));
  for (const i of [0, 1]) {
    const k = i + 1;
    criarPaleta($(`in-paleta-${k}`), (cor) => mudarNome(i, { cor }, true));
    $(`in-texto-${k}`).addEventListener("input", () => {
      mudarNome(i, { texto: $(`in-texto-${k}`).value });
      if (i === 0) $("in-inicial").placeholder = iniciaisDoNome($("in-texto-1").value).join("").toLocaleUpperCase("pt-BR");
    });
    $(`in-fonte-${k}`).addEventListener("click", async () => {
      const id = await escolherFonte(opcoes.nomes[i].fonte);
      if (id && id !== opcoes.nomes[i].fonte) mudarNome(i, { fonte: id }, true);
    });
    for (const [sufixo, chave] of Object.entries(CAMPOS_NOME)) {
      const campo = $(`in-${sufixo}-${k}`);
      campo.addEventListener("input", () => {
        const v = numero(campo.value);
        if (!Number.isFinite(v)) {
          invalidar();
          status("Digite um número.", true);
          return;
        }
        mudarNome(i, { [chave]: v });
      });
      campo.addEventListener("change", () => {
        preencherCampos();
        gerar();
      });
    }
  }
  $("in-ligado-2").addEventListener("change", () => mudarNome(1, { ligado: $("in-ligado-2").checked }, true));

  $("in-inicial").addEventListener("input", () => {
    opcoes = { ...opcoes, inicial: $("in-inicial").value.trim() };
    agendar();
  });
  $("in-fonte-letra").addEventListener("click", async () => {
    const id = await escolherFonte(opcoes.fonteLetra);
    if (id && id !== opcoes.fonteLetra) mudar({ fonteLetra: id });
  });
  for (const [id, chave] of Object.entries(CAMPOS_LETRA)) {
    $(id).addEventListener("input", () => {
      const v = numero($(id).value);
      if (!Number.isFinite(v)) {
        invalidar();
        status("Digite um número.", true);
        return;
      }
      opcoes = { ...opcoes, [chave]: v };
      agendar();
    });
    $(id).addEventListener("change", () => {
      preencherCampos();
      gerar();
    });
  }
  for (const b of document.querySelectorAll("[data-in-estilo]")) b.addEventListener("click", () => mudar({ estilo: b.dataset.inEstilo }));
  for (const b of document.querySelectorAll("[data-in-montagem]")) b.addEventListener("click", () => mudar({ montagem: b.dataset.inMontagem }));
  for (const b of document.querySelectorAll("[data-in-material]")) b.addEventListener("click", () => mudar({ material: b.dataset.inMaterial }));
  $("in-add-figura").addEventListener("click", async () => {
    const id = await abrirFiguras();
    if (id) adicionarEnfeite(id);
  });
  $("enfeites-busca").addEventListener("input", listarFiguras);
  $("enfeites-fechar").addEventListener("click", () => fecharFiguras(null));
  $("dialogo-enfeites").addEventListener("close", () => fecharFiguras(null));
  $("in-add-imagem").addEventListener("click", () => $("in-imagem-arquivo").click());
  $("in-imagem-arquivo").addEventListener("change", () => {
    const arquivo = $("in-imagem-arquivo").files[0];
    $("in-imagem-arquivo").value = "";
    if (arquivo) carregarImagem(arquivo);
  });
  const mudarVirar = (mudancas) => {
    const virar = { ...(opcoes.virar ?? VIRAR_PADRAO), ...mudancas };
    localStorage.setItem(CHAVE_VIRAR, JSON.stringify(virar));
    mudar({ virar });
  };
  $("in-frente-mesa").addEventListener("change", () => mudarVirar({ ligado: $("in-frente-mesa").checked }));
  for (const [id, chave] of Object.entries(CAMPOS_VIRAR)) $(id).addEventListener("change", () => mudarVirar({ [chave]: $(id).checked }));
  ligarArrastar();
  for (const b of document.querySelectorAll("#tela-inicial .ch-abas button")) {
    b.addEventListener("click", () => $(b.dataset.alvo).scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  $("in-zoom-menos").addEventListener("click", () => previa3d?.zoom(1.25));
  $("in-zoom-mais").addEventListener("click", () => previa3d?.zoom(0.8));
  $("in-ajustar").addEventListener("click", () => previa3d?.enquadrar());

  $("in-3mf").addEventListener("click", () => modelo && salvarModeloComo("3mf", partesDeImpressao(), nomeArquivo(), arquivo3mf));
  $("in-stl").addEventListener("click", () => modelo && salvarModeloComo("stl", partesDeImpressao(), nomeArquivo()));
  $("in-fatiador").addEventListener("click", () => modelo && enviarModeloAoFatiador(partesDeImpressao(), nomeArquivo(), arquivo3mf, densidade()));
  $("in-custo").addEventListener("click", () => modelo && calcularCustoModelo(modelo, nomeArquivo(), densidade()));
  $("in-salvar-modelo").addEventListener("click", async () => {
    if (!modelo) return;
    const r = await salvarEmMeusModelos({
      tipo: "inicial",
      atual: projetoAtual,
      nomePadrao: nomeArquivo(),
      montar: async () => ({ opcoes: structuredClone(opcoes), miniatura: miniatura(modelo) }),
    });
    if (r) {
      projetoAtual = r;
      mostrarAviso(`"${r.nome}" salvo em Meus modelos.`);
    }
  });
  registrarAbridor("inicial", (p) => {
    const salvo = p.opcoes ?? {};
    opcoes = {
      ...structuredClone(PADRAO_INICIAL),
      ...salvo,
      nomes: PADRAO_INICIAL.nomes.map((n, i) => ({ ...n, ...(salvo.nomes?.[i] ?? {}) })),
      enfeites: Array.isArray(salvo.enfeites) ? salvo.enfeites.map((e) => ({ ...ENFEITE_PADRAO, ...e })) : [],
      virar: { ...virarLembrado(), ...(salvo.virar ?? {}) },
    };
    projetoAtual = { id: p.id, nome: p.nome };
    preencherCampos();
    gerar();
  });

  preencherCampos();
  registrarAoAbrir("inicial", () => {
    const nome = estado.config.fatiador?.nome;
    $("in-fatiador").textContent = nome ? `Abrir no ${nome}` : "Abrir no fatiador";
    status("Preparando a peça…");
    gerar();
  });
}
