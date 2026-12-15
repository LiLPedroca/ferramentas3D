// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Tela de Clientes: lista, busca, cadastro, edição, exclusão e atalho para o WhatsApp.
import { formatarDocumento, formatarTelefone, iniciais, linkWhatsApp } from "../core/formatos.js";
import { normalizar } from "../core/inicio.js";
import { icone } from "./icones.js";
import { confirmar, mostrarAviso } from "./shell.js";
import { abrirEditor as abrirOrcamento, listarOrcamentos, numeroOrcamento, reais } from "./orcamentos.js";
import modeloOrcamento from "../core/orcamento.cjs";

const { ROTULOS_SITUACAO, calcularTotais } = modeloOrcamento;

const $ = (id) => document.getElementById(id);

let clientes = [];
let editandoId = null;

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function listaDeClientes() {
  return clientes;
}

// ---------- Lista ----------
function linhaCliente(c) {
  const linha = el("button", "linha-cliente");
  linha.type = "button";
  linha.setAttribute("aria-label", `Editar ${c.nome}`);

  const avatar = el("span", "avatar", iniciais(c.nome));
  const principal = el("span", "cliente-principal");
  const nome = el("span", "cliente-nome", c.nome);
  if (c.teste) nome.append(el("span", "chip chip-teste", "Teste"));
  principal.append(nome);
  if (c.cidade) principal.append(el("span", "cliente-sub", c.cidade));

  const contato = el("span", "cliente-contato");
  if (c.telefone) contato.append(el("span", "", formatarTelefone(c.telefone)));
  if (c.email) contato.append(el("span", "cliente-sub", c.email));

  const seta = el("span", "cliente-seta");
  seta.innerHTML = icone("seta", 16);

  linha.append(avatar, principal, contato, seta);
  linha.addEventListener("click", () => abrirEditor(c));
  return linha;
}

function renderizar() {
  const palavras = normalizar($("busca-clientes").value).split(/\s+/).filter(Boolean);
  const filtrados = clientes.filter((c) => {
    const texto = normalizar(`${c.nome} ${c.cidade} ${c.email} ${c.telefone} ${c.documento}`);
    return palavras.every((p) => texto.includes(p));
  });
  $("lista-clientes").replaceChildren(...filtrados.map(linhaCliente));
  $("lista-clientes").hidden = filtrados.length === 0;
  $("vazio-clientes").hidden = clientes.length > 0;
  $("sem-resultado-clientes").hidden = clientes.length === 0 || filtrados.length > 0;
  $("clientes-resumo").textContent =
    clientes.length === 1 ? "1 cliente cadastrado" : `${clientes.length} clientes cadastrados`;
}

export async function carregarClientes() {
  const resposta = await window.dados.clientes.listar();
  if (!resposta.ok) {
    $("erro-clientes").textContent = resposta.erro;
    return [];
  }
  $("erro-clientes").textContent = "";
  clientes = resposta.dados;
  renderizar();
  return clientes;
}

// ---------- Editor ----------
function atualizarWhatsApp() {
  const link = linkWhatsApp($("cl-telefone").value);
  $("cl-whatsapp").hidden = !link;
}

export function abrirEditor(c) {
  editandoId = c?.id ?? null;
  $("titulo-dialogo-cliente").textContent = c ? "Editar cliente" : "Novo cliente";
  $("cl-nome").value = c?.nome ?? "";
  $("cl-telefone").value = formatarTelefone(c?.telefone);
  $("cl-email").value = c?.email ?? "";
  $("cl-documento").value = formatarDocumento(c?.documento);
  $("cl-cidade").value = c?.cidade ?? "";
  $("cl-obs").value = c?.observacoes ?? "";
  $("erro-cliente").textContent = "";
  $("excluir-cliente").hidden = !c;
  atualizarWhatsApp();
  mostrarHistorico(c);
  $("dialogo-cliente").showModal();
  $("cl-nome").focus();
}

// Orçamentos feitos para este cliente (mais recentes primeiro).
async function mostrarHistorico(c) {
  const secao = $("cl-historico");
  secao.hidden = !c;
  if (!c) return;
  const lista = (await listarOrcamentos()).filter((o) => o.cliente?.id === c.id);
  const itens = lista.map((o) => {
    const linha = el("button", "historico-item");
    linha.type = "button";
    linha.append(
      el("span", "orc-numero", numeroOrcamento(o.numero, o.teste)),
      el("span", "cliente-sub", new Date(o.criadoEm).toLocaleDateString("pt-BR")),
      el("span", "orc-total", reais(calcularTotais(o).total)),
      el("span", `chip-situacao ${o.situacao}`, ROTULOS_SITUACAO[o.situacao]),
    );
    linha.addEventListener("click", () => {
      $("dialogo-cliente").close();
      abrirOrcamento(o);
    });
    return linha;
  });
  if (itens.length === 0) itens.push(el("p", "ajuda", "Nenhum orçamento para este cliente ainda."));
  $("cl-historico-lista").replaceChildren(...itens);
}

async function salvar(ev) {
  ev.preventDefault();
  const botao = $("salvar-cliente");
  botao.disabled = true;
  try {
    const resposta = await window.dados.clientes.salvar(
      {
        nome: $("cl-nome").value,
        telefone: $("cl-telefone").value,
        email: $("cl-email").value,
        documento: $("cl-documento").value,
        cidade: $("cl-cidade").value,
        observacoes: $("cl-obs").value,
      },
      editandoId,
    );
    if (!resposta.ok) {
      $("erro-cliente").textContent = resposta.erro;
      return;
    }
    $("dialogo-cliente").close();
    mostrarAviso(editandoId ? "Cliente atualizado." : "Cliente cadastrado.");
    await carregarClientes();
  } finally {
    botao.disabled = false;
  }
}

async function excluir() {
  const cliente = clientes.find((c) => c.id === editandoId);
  if (!cliente) return;
  const ok = await confirmar({
    titulo: "Excluir cliente?",
    texto: `"${cliente.nome}" será excluído. Essa ação não pode ser desfeita.`,
    botao: "Excluir",
  });
  if (!ok) return;
  const resposta = await window.dados.clientes.excluir(editandoId);
  if (!resposta.ok) {
    $("erro-cliente").textContent = resposta.erro;
    return;
  }
  $("dialogo-cliente").close();
  mostrarAviso("Cliente excluído.");
  await carregarClientes();
}

export function iniciarClientes() {
  $("vazio-clientes-icone").innerHTML = icone("clientes", 40);
  $("novo-cliente").addEventListener("click", () => abrirEditor());
  $("vazio-novo-cliente").addEventListener("click", () => abrirEditor());
  $("busca-clientes").addEventListener("input", renderizar);

  $("form-cliente").addEventListener("submit", salvar);
  $("fechar-cliente").addEventListener("click", () => $("dialogo-cliente").close());
  $("cancelar-cliente").addEventListener("click", () => $("dialogo-cliente").close());
  $("excluir-cliente").addEventListener("click", excluir);
  $("cl-telefone").addEventListener("input", atualizarWhatsApp);
  $("cl-telefone").addEventListener("blur", () => {
    const formatado = formatarTelefone($("cl-telefone").value);
    if (formatado) $("cl-telefone").value = formatado;
  });
  $("cl-documento").addEventListener("blur", () => {
    $("cl-documento").value = formatarDocumento($("cl-documento").value) || $("cl-documento").value;
  });
  $("cl-novo-orcamento").addEventListener("click", () => {
    const id = editandoId;
    $("dialogo-cliente").close();
    abrirOrcamento(undefined, { clienteId: id });
  });
  $("cl-whatsapp").addEventListener("click", () => {
    const link = linkWhatsApp($("cl-telefone").value);
    if (link) window.open(link);
  });
}
