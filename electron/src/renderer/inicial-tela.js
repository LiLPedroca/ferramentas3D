// Tela da Inicial decorativa com nome: letra grande + 1 ou 2 nomes encaixados, prévia 3D montada.
// Cada peça sai numa placa própria do 3MF (sem AMS, sem pausas).
import { calcularCustoModelo, enviarModeloAoFatiador, salvarModeloComo } from "./modelos-acoes.js";
import { densidadeDoMaterial } from "./modelos/estimativa.js";
import { gerar3mfVarios } from "./modelos/exportar.js";
import { carregarFonte } from "./modelos/fontes.js";
import { geometriaDaMalha } from "./modelos/geometria.js";
import { gerarInicial, iniciaisDoNome, objetosDoInicial, PADRAO_INICIAL, textoDasMedidas } from "./modelos/inicial.js";
import { motorDaTela } from "./modelos/manifold.js";
import { criarPrevia } from "./modelos/previa3d.js";
import { miniatura } from "./modelos/previa2d.js";
import { criarPaleta, escolherFonte, marcarPaleta, mostrarFonte, registrarAbridor, salvarEmMeusModelos } from "./modelos-ui.js";
import { estado, mostrarAviso, registrarAoAbrir } from "./shell.js";

const $ = (id) => document.getElementById(id);
const formatar = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const numero = (texto) => Number(String(texto).replace(",", "."));

// campo numérico → onde fica nas opções
const CAMPOS_LETRA = { "in-altura": "altura", "in-espessura": "espessura", "in-borda": "borda", "in-preenchimento": "preenchimento", "in-folga": "folga" };
const CAMPOS_NOME = { tamanho: "tamanho", esp: "espessura", x: "x", y: "y" };

let opcoes = structuredClone(PADRAO_INICIAL);
let modelo = null;
let partes = null; // [{ nome, cor, geometria }] para a prévia (montada)
let previa3d = null;
let projetoAtual = null; // { id, nome } quando veio de Meus modelos
let temporizador = null;
let geracao = 0;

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
    for (const [sufixo, chave] of Object.entries(CAMPOS_NOME)) $(`in-${sufixo}-${k}`).value = formatar(n[chave]);
    marcarPaleta($(`in-paleta-${k}`), n.cor);
  });
  $("in-ligado-2").checked = opcoes.nomes[1].ligado;
  $("in-campos-2").hidden = !opcoes.nomes[1].ligado;
  for (const b of document.querySelectorAll("[data-in-montagem]")) b.setAttribute("aria-pressed", String(b.dataset.inMontagem === opcoes.montagem));
  for (const b of document.querySelectorAll("[data-in-material]")) b.setAttribute("aria-pressed", String(b.dataset.inMaterial === opcoes.material));
  $("in-montagem-ajuda").textContent =
    opcoes.montagem === "empe" ? "Sai uma base com encaixe para a letra ficar em pé." : "Furo atrás da letra para pendurar num parafuso.";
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
    modelo = gerarInicial(M, new Map(usadas.map((id, i) => [id, lista[i]])), pedido);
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
  return objetosDoInicial(modelo.partes).map((o, i) => {
    const p = { ...o.partes[0], volume: modelo.malhas[i].volume };
    p.geometria.computeBoundingBox();
    p.geometria.translate(x, 0, 0);
    x += p.geometria.boundingBox.max.x - p.geometria.boundingBox.min.x + 10;
    return p;
  });
}

const densidade = () => densidadeDoMaterial(modelo?.opcoes.material ?? opcoes.material);
const arquivo3mf = async (titulo) => ({
  bytes: gerar3mfVarios(objetosDoInicial(modelo.partes), { titulo, material: modelo.opcoes.material, preenchimento: modelo.opcoes.preenchimento }),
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
