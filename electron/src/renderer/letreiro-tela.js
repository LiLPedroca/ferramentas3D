// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Tela do Letreiro com frase: palavra grande em pé + até 2 frases (com emoji e arabesco) e enfeites
// encaixados, prévia 3D montada. Frases e enfeites podem ser arrastados na prévia.
// Cada peça sai numa placa própria do 3MF (sem AMS, sem pausas).
import { calcularCustoModelo, enviarModeloAoFatiador, salvarModeloComo } from "./modelos-acoes.js";
import { ARABESCOS, caminhoDoArabesco } from "./modelos/arabescos.js";
import { FORMAS_ENFEITE } from "./modelos/enfeites.js";
import { densidadeDoMaterial } from "./modelos/estimativa.js";
import { gerar3mfVarios } from "./modelos/exportar.js";
import { carregarFonte } from "./modelos/fontes.js";
import { geometriaDaMalha } from "./modelos/geometria.js";
import { textoDasMedidas } from "./modelos/inicial.js";
import {
  ajustarTamanho,
  ENFEITE_LETREIRO,
  ESCALA_LETREIRO,
  gerarLetreiro,
  LIMITES_LETREIRO,
  MAX_ENFEITES_LETREIRO,
  MODELOS_LETREIRO,
  objetosDoLetreiro,
  PADRAO_LETREIRO,
  TAMANHOS_LETREIRO,
  VIRAR_LETREIRO,
} from "./modelos/letreiro.js";
import { motorDaTela } from "./modelos/manifold.js";
import { criarPrevia } from "./modelos/previa3d.js";
import { miniatura } from "./modelos/previa2d.js";
import { criarPaleta, enfeiteDaImagem, escolherFigura, escolherFonte, marcarPaleta, mostrarFonte, registrarAbridor, salvarEmMeusModelos } from "./modelos-ui.js";
import { estado, mostrarAviso, registrarAoAbrir } from "./shell.js";
import { el } from "./util-tela.js";

const $ = (id) => document.getElementById(id);
const formatar = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const numero = (texto) => Number(String(texto).replace(",", "."));

const CAMPOS_PALAVRA = { "lt-altura": "altura", "lt-espessura": "espessura", "lt-preenchimento": "preenchimento", "lt-folga": "folga" };
const CAMPOS_FRASE = { tamanho: "tamanho", esp: "espessura", x: "x", y: "y", giro: "giro" };
const CAMPOS_ENFEITE = [
  ["tamanho", "Tamanho", "mm"],
  ["espessura", "Espessura", "mm"],
  ["x", "Posição X", "mm"],
  ["y", "Posição Y", "mm"],
  ["giro", "Giro", "°"],
];
const CHAVE_VIRAR = "letreiro-frente-na-mesa";
const CAMPOS_VIRAR = { "lt-virar-palavra": "palavra", "lt-virar-frase": "frase", "lt-virar-enfeites": "enfeites" };

function virarLembrado() {
  try {
    return { ...VIRAR_LETREIRO, ...(JSON.parse(localStorage.getItem(CHAVE_VIRAR) ?? "null") ?? {}) };
  } catch {
    return { ...VIRAR_LETREIRO };
  }
}

const novasOpcoes = (extra = {}) => ({ ...structuredClone(PADRAO_LETREIRO), escala: 50, virar: virarLembrado(), ...structuredClone(extra) });

let opcoes = novasOpcoes();
let modelo = null;
let previa3d = null;
let projetoAtual = null;
let temporizador = null;
let geracao = 0;
let ultimo = null; // { M, fontes } da última peça gerada
// Tamanho automático: ao trocar a palavra, a fonte, o modelo ou a escala, tudo é redimensionado para a
// escala pedida do Grande (a maior altura que cabe na mesa, até 120 mm).
let reajustar = true;
let grandeAtual = null; // altura do Grande da última vez que ajustou

const status = (texto, erro = false) => {
  $("lt-status").textContent = texto;
  $("lt-status").classList.toggle("erro", erro);
};

function marcarTamanhos() {
  const escala = opcoes.escala ?? 50;
  if (document.activeElement !== $("lt-escala")) $("lt-escala").value = formatar(escala);
  for (const b of $("lt-tamanhos").querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.escala) === escala));
}

function mudarEscala(escala) {
  opcoes = { ...opcoes, escala };
  reajustar = true;
}

function preencherCampos() {
  $("lt-palavra").value = opcoes.palavra;
  marcarTamanhos();
  mostrarFonte($("lt-fonte-palavra"), opcoes.fontePalavra);
  for (const [id, chave] of Object.entries(CAMPOS_PALAVRA)) $(id).value = formatar(opcoes[chave]);
  marcarPaleta($("lt-paleta-palavra"), opcoes.corPalavra);
  opcoes.frases.forEach((f, i) => {
    const k = i + 1;
    $(`lt-texto-${k}`).value = f.texto;
    mostrarFonte($(`lt-fonte-${k}`), f.fonte);
    for (const [sufixo, chave] of Object.entries(CAMPOS_FRASE)) $(`lt-${sufixo}-${k}`).value = formatar(f[chave] ?? 0);
    marcarPaleta($(`lt-paleta-${k}`), f.cor);
    for (const b of document.querySelectorAll(`[data-lt-posicao][data-frase="${k}"]`)) b.setAttribute("aria-pressed", String(b.dataset.ltPosicao === f.posicaoArabesco));
    $(`lt-arabescos-${k}`).hidden = f.posicaoArabesco === "nenhum";
    for (const b of $(`lt-arabescos-${k}`).querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.arabesco === f.arabesco));
  });
  $("lt-ligado-2").checked = opcoes.frases[1].ligado;
  $("lt-campos-2").hidden = !opcoes.frases[1].ligado;
  for (const b of document.querySelectorAll("[data-lt-material]")) b.setAttribute("aria-pressed", String(b.dataset.ltMaterial === opcoes.material));
  const v = opcoes.virar ?? VIRAR_LETREIRO;
  $("lt-frente-mesa").checked = v.ligado;
  $("lt-virar-pecas").hidden = !v.ligado;
  for (const [id, chave] of Object.entries(CAMPOS_VIRAR)) $(id).checked = v[chave];
  preencherEnfeites();
}

// ---------- Enfeites ----------
function campoNumero(id, rotulo, unidade) {
  const label = el("label", "campo");
  const entrada = el("div", "entrada");
  const input = document.createElement("input");
  input.id = id;
  input.inputMode = "decimal";
  entrada.append(input, el("em", "", unidade));
  label.append(el("span", "", rotulo), entrada);
  return label;
}

function desenharEnfeites() {
  const lista = $("lt-lista-enfeites");
  const assinatura = opcoes.enfeites.map((e) => e.forma).join(",");
  if (lista.dataset.assinatura === assinatura) return;
  lista.dataset.assinatura = assinatura;
  lista.replaceChildren(
    ...opcoes.enfeites.map((e, i) => {
      const cartao = el("div", "in-enfeite");
      const topo = el("div", "in-enfeite-topo");
      const remover = el("button", "botao-texto", "Remover");
      remover.type = "button";
      remover.addEventListener("click", () => mudar({ enfeites: opcoes.enfeites.filter((_, k) => k !== i) }));
      topo.append(el("strong", "", `${FORMAS_ENFEITE[e.forma]?.nome ?? "Enfeite"} ${i + 1}`), remover);
      const campos = CAMPOS_ENFEITE.map(([chave, rotulo, unidade]) => {
        const label = campoNumero(`lt-enf-${i}-${chave}`, rotulo, unidade);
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
        const linha = el("div", "linha");
        linha.append(...campos.slice(k, k + 2));
        linhas.push(linha);
      }
      const paleta = el("div", "ch-paleta");
      paleta.id = `lt-enf-${i}-paleta`;
      criarPaleta(paleta, (cor) => mudarEnfeite(i, { cor }, true));
      cartao.append(topo, ...linhas, el("span", "ch-rotulo", "Cor"), paleta);
      return cartao;
    }),
  );
}

function preencherEnfeites() {
  desenharEnfeites();
  opcoes.enfeites.forEach((e, i) => {
    for (const [chave] of CAMPOS_ENFEITE) $(`lt-enf-${i}-${chave}`).value = formatar(e[chave]);
    marcarPaleta($(`lt-enf-${i}-paleta`), e.cor);
  });
  for (const id of ["lt-add-figura", "lt-add-imagem"]) $(id).disabled = opcoes.enfeites.length >= MAX_ENFEITES_LETREIRO;
}

function mudarEnfeite(i, mudancas, imediato = false) {
  opcoes.enfeites = opcoes.enfeites.map((e, k) => (k === i ? { ...e, ...mudancas } : e));
  if (imediato) mudar({});
  else agendar();
}

// Lugar para um enfeite novo: o primeiro ponto em que ele encosta na palavra.
function lugarDoEnfeite(forma, extra = {}) {
  const h = opcoes.altura;
  const tamanho = Math.round(h * 0.3);
  const pontos = [[h * 0.9, h * 0.25], [-h * 0.9, h * 0.25], [h * 0.5, 0], [-h * 0.5, 0], [0, h * 0.3], [0, 0]];
  const candidatos = pontos.map(([x, y]) => ({ ...ENFEITE_LETREIRO, forma, tamanho, x: Math.round(x), y: Math.round(y), ...extra }));
  if (!ultimo) return candidatos[0];
  for (const c of candidatos) {
    try {
      gerarLetreiro(ultimo.M, ultimo.fontes, { ...opcoes, enfeites: [...opcoes.enfeites, c] });
      return c;
    } catch {
      // tenta o próximo ponto
    }
  }
  return candidatos[0];
}

function adicionarEnfeite(forma, extra = {}) {
  if (opcoes.enfeites.length >= MAX_ENFEITES_LETREIRO) return;
  mudar({ enfeites: [...opcoes.enfeites, lugarDoEnfeite(forma, extra)] });
}

// ---------- Arrastar frases e enfeites na prévia ----------
function alvoDaParte(indice) {
  const nome = modelo?.partes[indice]?.nome ?? "";
  let m = nome.match(/^Frase (\d)$/);
  if (m) return { lista: "frases", i: Number(m[1]) - 1 };
  m = nome.match(/^Enfeite (\d+)$/);
  if (m) return { lista: "enfeites", i: Number(m[1]) - 1 };
  return null;
}

function ligarArrastar() {
  const palco = $("lt-3d");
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
    const [min, max] = LIMITES_LETREIRO.posicao;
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
    if (alvo.lista === "frases") mudarFrase(alvo.i, novo, true);
    else mudarEnfeite(alvo.i, novo, true);
  };
  palco.addEventListener("pointerup", soltar);
  palco.addEventListener("pointercancel", soltar);
}

// ---------- Gerar ----------
function habilitar(pronto) {
  for (const id of ["lt-3mf", "lt-stl", "lt-fatiador", "lt-custo", "lt-salvar-modelo"]) $(id).disabled = !pronto;
}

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

function mudarFrase(i, mudancas, imediato = false) {
  opcoes.frases = opcoes.frases.map((f, k) => (k === i ? { ...f, ...mudancas } : f));
  if (imediato) mudar({});
  else agendar();
}

const partesDaPrevia = (m) => m.partes.map((p) => ({ nome: p.nome, cor: p.cor, geometria: geometriaDaMalha(p).clone() }));

async function gerar() {
  invalidar();
  const minha = ++geracao;
  let pedido = structuredClone(opcoes);
  try {
    const usadas = [...new Set([pedido.fontePalavra, ...pedido.frases.filter((f) => f.ligado && f.texto).map((f) => f.fonte)])];
    const [M, ...lista] = await Promise.all([motorDaTela(), ...usadas.map((id) => carregarFonte(id))]);
    if (minha !== geracao) return;
    const fontes = new Map(usadas.map((id, i) => [id, lista[i]]));
    ultimo = { M, fontes };
    if (reajustar) {
      const r = ajustarTamanho(M, fontes, pedido, pedido.escala ?? 50);
      reajustar = false;
      grandeAtual = r.grande;
      opcoes = { ...opcoes, altura: r.opcoes.altura, frases: r.opcoes.frases, enfeites: r.opcoes.enfeites };
      pedido = structuredClone(opcoes);
      preencherCampos();
    }
    modelo = gerarLetreiro(M, fontes, pedido);
    if (modelo.opcoes.altura !== pedido.altura) {
      opcoes = { ...opcoes, altura: modelo.opcoes.altura };
      if (document.activeElement !== $("lt-altura")) $("lt-altura").value = formatar(opcoes.altura);
    }
    previa3d ??= criarPrevia($("lt-3d"), { mesa: [260, 260] });
    previa3d.mostrar(partesDaPrevia(modelo));
    $("lt-medidas").textContent = textoDasMedidas(modelo, densidade());
    status(modelo.avisos.join(" ") || "Peça pronta. Confira a prévia antes de exportar.", !modelo.cabe);
    habilitar(modelo.cabe);
  } catch (erro) {
    if (minha !== geracao) return;
    modelo = null;
    status(erro.message, true);
    habilitar(false);
  }
}

const nomeArquivo = () =>
  `Letreiro ${modelo.opcoes.palavra} ${modelo.opcoes.frases.filter((f) => f.ligado && f.texto).map((f) => f.texto).join(" ")}`.replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 60);

function partesDeImpressao() {
  let x = 0;
  return objetosDoLetreiro(modelo.partes, modelo.virar).map((o, i) => {
    const p = { ...o.partes[0], volume: modelo.malhas[i].volume };
    p.geometria.computeBoundingBox();
    p.geometria.translate(x, 0, 0);
    x += p.geometria.boundingBox.max.x - p.geometria.boundingBox.min.x + 10;
    return p;
  });
}

const densidade = () => densidadeDoMaterial(modelo?.opcoes.material ?? opcoes.material);
const arquivo3mf = async (titulo) => ({
  bytes: gerar3mfVarios(objetosDoLetreiro(modelo.partes, modelo.virar), { titulo, material: modelo.opcoes.material, preenchimento: modelo.opcoes.preenchimento }),
  aviso: "",
});

// ---------- Início ----------
function montarModelosProntos() {
  $("lt-modelos").replaceChildren(
    ...Object.entries(MODELOS_LETREIRO).map(([id, m]) => {
      const b = el("button", "lt-modelo", m.nome);
      b.type = "button";
      b.dataset.modelo = id;
      b.addEventListener("click", () => {
        projetoAtual = null;
        opcoes = novasOpcoes({ ...m.opcoes, enfeites: [], escala: opcoes.escala ?? 50 });
        reajustar = true;
        preencherCampos();
        gerar();
      });
      return b;
    }),
  );
}

function montarArabescos(k) {
  $(`lt-arabescos-${k}`).replaceChildren(
    ...Object.entries(ARABESCOS).map(([id, a]) => {
      const b = el("button", "lt-arabesco");
      b.type = "button";
      b.dataset.arabesco = id;
      b.title = a.nome;
      b.setAttribute("aria-label", a.nome);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "-52 -20 104 40");
      svg.setAttribute("aria-hidden", "true");
      const caminho = document.createElementNS("http://www.w3.org/2000/svg", "path");
      caminho.setAttribute("d", caminhoDoArabesco(id));
      svg.append(caminho);
      b.append(svg);
      b.addEventListener("click", () => mudarFrase(k - 1, { arabesco: id }, true));
      return b;
    }),
  );
}

function montarTamanhos() {
  $("lt-tamanhos").replaceChildren(
    ...TAMANHOS_LETREIRO.map((t) => {
      const b = el("button", "", t.nome);
      b.type = "button";
      b.dataset.escala = String(t.escala);
      b.addEventListener("click", () => {
        mudarEscala(t.escala);
        preencherCampos();
        gerar();
      });
      return b;
    }),
  );
}

export function iniciarLetreiro() {
  montarModelosProntos();
  montarTamanhos();
  criarPaleta($("lt-paleta-palavra"), (cor) => mudar({ corPalavra: cor }));
  for (const i of [0, 1]) {
    const k = i + 1;
    montarArabescos(k);
    criarPaleta($(`lt-paleta-${k}`), (cor) => mudarFrase(i, { cor }, true));
    $(`lt-texto-${k}`).addEventListener("input", () => mudarFrase(i, { texto: $(`lt-texto-${k}`).value }));
    $(`lt-fonte-${k}`).addEventListener("click", async () => {
      const id = await escolherFonte(opcoes.frases[i].fonte);
      if (id && id !== opcoes.frases[i].fonte) mudarFrase(i, { fonte: id }, true);
    });
    for (const [sufixo, chave] of Object.entries(CAMPOS_FRASE)) {
      const campo = $(`lt-${sufixo}-${k}`);
      campo.addEventListener("input", () => {
        const v = numero(campo.value);
        if (!Number.isFinite(v)) {
          invalidar();
          status("Digite um número.", true);
          return;
        }
        mudarFrase(i, { [chave]: v });
      });
      campo.addEventListener("change", () => {
        preencherCampos();
        gerar();
      });
    }
  }
  for (const b of document.querySelectorAll("[data-lt-posicao]")) {
    b.addEventListener("click", () => mudarFrase(Number(b.dataset.frase) - 1, { posicaoArabesco: b.dataset.ltPosicao }, true));
  }
  $("lt-ligado-2").addEventListener("change", () => mudarFrase(1, { ligado: $("lt-ligado-2").checked }, true));

  $("lt-palavra").addEventListener("input", () => {
    opcoes = { ...opcoes, palavra: $("lt-palavra").value };
    reajustar = true;
    agendar();
  });
  $("lt-fonte-palavra").addEventListener("click", async () => {
    const id = await escolherFonte(opcoes.fontePalavra);
    if (id && id !== opcoes.fontePalavra) {
      reajustar = true;
      mudar({ fontePalavra: id });
    }
  });
  for (const [id, chave] of Object.entries(CAMPOS_PALAVRA)) {
    $(id).addEventListener("input", () => {
      const v = numero($(id).value);
      if (!Number.isFinite(v)) {
        invalidar();
        status("Digite um número.", true);
        return;
      }
      opcoes = { ...opcoes, [chave]: v };
      // altura digitada à mão: a escala mostra quanto ela é do Grande
      if (chave === "altura" && grandeAtual) {
        opcoes.escala = Math.round((v / grandeAtual) * 100);
        marcarTamanhos();
      }
      agendar();
    });
    $(id).addEventListener("change", () => {
      preencherCampos();
      gerar();
    });
  }
  $("lt-escala").addEventListener("input", () => {
    const v = numero($("lt-escala").value);
    if (!Number.isFinite(v) || v <= 0) {
      invalidar();
      status("Digite um número.", true);
      return;
    }
    mudarEscala(v);
    marcarTamanhos();
    agendar();
  });
  $("lt-escala").addEventListener("change", () => {
    const [min, max] = ESCALA_LETREIRO;
    const v = numero($("lt-escala").value);
    if (Number.isFinite(v)) mudarEscala(Math.min(max, Math.max(min, v)));
    $("lt-escala").value = formatar(opcoes.escala);
    preencherCampos();
    gerar();
  });
  for (const b of document.querySelectorAll("[data-lt-material]")) b.addEventListener("click", () => mudar({ material: b.dataset.ltMaterial }));

  $("lt-add-figura").addEventListener("click", async () => {
    const id = await escolherFigura();
    if (id) adicionarEnfeite(id);
  });
  $("lt-add-imagem").addEventListener("click", () => $("lt-imagem-arquivo").click());
  $("lt-imagem-arquivo").addEventListener("change", async () => {
    const arquivo = $("lt-imagem-arquivo").files[0];
    $("lt-imagem-arquivo").value = "";
    if (!arquivo) return;
    try {
      status("Lendo a imagem…");
      adicionarEnfeite("imagem", await enfeiteDaImagem(arquivo));
    } catch (erro) {
      status(erro.message, true);
    }
  });
  const mudarVirar = (mudancas) => {
    const virar = { ...(opcoes.virar ?? VIRAR_LETREIRO), ...mudancas };
    localStorage.setItem(CHAVE_VIRAR, JSON.stringify(virar));
    mudar({ virar });
  };
  $("lt-frente-mesa").addEventListener("change", () => mudarVirar({ ligado: $("lt-frente-mesa").checked }));
  for (const [id, chave] of Object.entries(CAMPOS_VIRAR)) $(id).addEventListener("change", () => mudarVirar({ [chave]: $(id).checked }));

  ligarArrastar();
  for (const b of document.querySelectorAll("#tela-letreiro .ch-abas button")) {
    b.addEventListener("click", () => $(b.dataset.alvo).scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  $("lt-zoom-menos").addEventListener("click", () => previa3d?.zoom(1.25));
  $("lt-zoom-mais").addEventListener("click", () => previa3d?.zoom(0.8));
  $("lt-ajustar").addEventListener("click", () => previa3d?.enquadrar());

  $("lt-3mf").addEventListener("click", () => modelo && salvarModeloComo("3mf", partesDeImpressao(), nomeArquivo(), arquivo3mf));
  $("lt-stl").addEventListener("click", () => modelo && salvarModeloComo("stl", partesDeImpressao(), nomeArquivo()));
  $("lt-fatiador").addEventListener("click", () => modelo && enviarModeloAoFatiador(partesDeImpressao(), nomeArquivo(), arquivo3mf, densidade()));
  $("lt-custo").addEventListener("click", () => modelo && calcularCustoModelo(modelo, nomeArquivo(), densidade()));
  $("lt-salvar-modelo").addEventListener("click", async () => {
    if (!modelo) return;
    const r = await salvarEmMeusModelos({
      tipo: "letreiro",
      atual: projetoAtual,
      nomePadrao: nomeArquivo(),
      montar: async () => ({ opcoes: structuredClone(opcoes), miniatura: miniatura(modelo) }),
    });
    if (r) {
      projetoAtual = r;
      mostrarAviso(`"${r.nome}" salvo em Meus modelos.`);
    }
  });
  registrarAbridor("letreiro", (p) => {
    const salvo = p.opcoes ?? {};
    opcoes = {
      ...novasOpcoes(),
      ...salvo,
      frases: PADRAO_LETREIRO.frases.map((f, i) => ({ ...f, ...(salvo.frases?.[i] ?? {}) })),
      enfeites: Array.isArray(salvo.enfeites) ? salvo.enfeites.map((e) => ({ ...ENFEITE_LETREIRO, ...e })) : [],
      virar: { ...virarLembrado(), ...(salvo.virar ?? {}) },
    };
    opcoes.escala ??= 50;
    reajustar = false; // modelo salvo abre do jeito que foi salvo
    projetoAtual = { id: p.id, nome: p.nome };
    preencherCampos();
    gerar();
  });

  preencherCampos();
  registrarAoAbrir("letreiro", () => {
    const nome = estado.config.fatiador?.nome;
    $("lt-fatiador").textContent = nome ? `Abrir no ${nome}` : "Abrir no fatiador";
    status("Preparando a peça…");
    gerar();
  });
}
