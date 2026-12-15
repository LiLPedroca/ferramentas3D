// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// PDV (caixa): venda no balcão com produtos do catálogo ou item avulso, recebimento de vendas a
// receber, vendas de hoje (recibo e cancelar) e consulta de produtos.
// "Abrir PDV" deixa ESTE computador no modo caixa (guardado só aqui, no localStorage): a tela fica
// só com o PDV, sem menu nem topo. "Fechar PDV" volta ao programa completo.
import modeloEstoque from "../core/estoque-produtos.cjs";
import fin from "../core/financeiro.cjs";
import { normalizar } from "../core/inicio.js";
import { reais } from "./orcamentos.js";
import { abrirRecibos } from "./recibos-ui.js";
import { confirmar, irPara, mostrarAviso, registrarAoAbrir } from "./shell.js";
import { el } from "./util-tela.js";

const { CLIENTE_ANONIMO, FORMAS, ROTULOS_FORMA, diaLocal, restante, situacaoVenda, vendasValidas } = fin;
const { controlaEstoque, disponiveis, faltasParaVenda } = modeloEstoque;

const $ = (id) => document.getElementById(id);
const CHAVE_MODO = "modo-pdv";
const centavos = (texto) => {
  const t = String(texto ?? "").trim().replace(/\./g, "").replace(",", ".");
  if (!t) return 0n;
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const [i, d = ""] = t.split(".");
  return BigInt(i) * 100n + BigInt(d.padEnd(2, "0"));
};

let produtos = [];
let clientes = [];
let vendas = [];
let carrinho = []; // [{ chave, produtoId?, descricao, quantidade, precoUnitarioCentavos, custoUnitarioCentavos? }]
let formas = []; // formas marcadas; ["receber"] = fica a receber
let abaAtual = "vender";
let ultimaVenda = null;

export const pdvLigado = () => localStorage.getItem(CHAVE_MODO) === "1";

// ---------- Modo do computador ----------
function ligarModo() {
  localStorage.setItem(CHAVE_MODO, "1");
  document.body.classList.add("modo-pdv");
  window.conta?.modoPdv?.(true);
}

async function fecharPdv() {
  localStorage.removeItem(CHAVE_MODO);
  document.body.classList.remove("modo-pdv");
  window.conta?.modoPdv?.(false);
  irPara("inicio");
}

// ---------- Dados ----------
async function carregar() {
  const [rp, rc, rf, ro] = await Promise.all([window.dados.produtos.listar(), window.dados.clientes.listar(), window.dados.financeiro.listar(), window.dados.orcamentos.listar()]);
  produtos = rp.ok ? rp.dados : [];
  clientes = rc.ok ? rc.dados : [];
  vendas = rf.ok ? rf.dados.vendas : [];
  const orcamentos = ro.ok ? ro.dados : [];
  vendas.validas = vendasValidas(vendas, orcamentos);
  desenharGrade();
  desenharClientes();
  desenharAba();
}

// ---------- Abas ----------
function trocarAba(aba) {
  abaAtual = aba;
  for (const b of document.querySelectorAll("[data-pdv-aba]")) b.setAttribute("aria-pressed", String(b.dataset.pdvAba === aba));
  for (const a of ["vender", "receber", "hoje", "produtos"]) $(`pdv-${a}`).hidden = a !== aba;
  desenharAba();
}

function desenharAba() {
  if (abaAtual === "receber") desenharReceber();
  else if (abaAtual === "hoje") desenharHoje();
  else if (abaAtual === "produtos") desenharProdutos();
}

// ---------- Vender: catálogo ----------
const textoEstoque = (p) => {
  if (!controlaEstoque(p)) return "";
  const n = disponiveis(p);
  return n > 0 ? `${n} em estoque` : "Sem estoque";
};

function filtrados(termo) {
  const t = normalizar(termo);
  return produtos.filter((p) => !t || normalizar(`${p.nome} ${p.categoria ?? ""}`).includes(t)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function desenharGrade() {
  const lista = filtrados($("pdv-busca").value);
  $("pdv-grade").replaceChildren(
    ...(lista.length
      ? lista.map((p) => {
          const b = el("button", "pdv-produto");
          b.type = "button";
          const foto = el("span", "pdv-foto");
          if (p.foto) {
            const img = document.createElement("img");
            img.src = p.foto;
            img.alt = "";
            foto.append(img);
          } else foto.textContent = p.nome.trim().charAt(0).toUpperCase();
          const est = textoEstoque(p);
          b.append(foto, el("span", "pdv-nome", p.nome), el("strong", "pdv-preco", reais(p.precoCentavos ?? "0")));
          if (est) b.append(el("span", `pdv-estoque${disponiveis(p) > 0 ? "" : " sem"}`, est));
          b.addEventListener("click", () => adicionarProduto(p));
          return b;
        })
      : [el("p", "ajuda", produtos.length ? "Nenhum produto com esse nome." : "Nenhum produto cadastrado. Use Item avulso.")]),
  );
}

function adicionarProduto(p) {
  const existente = carrinho.find((i) => i.produtoId === p.id);
  if (existente) existente.quantidade += 1;
  else {
    const item = { chave: p.id, produtoId: p.id, descricao: p.nome, quantidade: 1, precoUnitarioCentavos: String(p.precoCentavos ?? "0") };
    if (p.custo?.custoUnitarioCentavos) item.custoUnitarioCentavos = p.custo.custoUnitarioCentavos;
    carrinho.push(item);
  }
  desenharCarrinho();
}

// ---------- Vender: carrinho ----------
function totais() {
  const subtotal = carrinho.reduce((s, i) => s + BigInt(i.precoUnitarioCentavos) * BigInt(i.quantidade), 0n);
  const desconto = centavos($("pdv-desconto").value);
  return { subtotal, desconto, total: desconto === null ? null : subtotal - desconto };
}

function desenharCarrinho() {
  $("pdv-itens").replaceChildren(
    ...(carrinho.length
      ? carrinho.map((i) => {
          const linha = el("div", "pdv-item");
          const menos = el("button", "botao-icone", "−");
          menos.type = "button";
          menos.setAttribute("aria-label", `Tirar um ${i.descricao}`);
          menos.addEventListener("click", () => {
            i.quantidade -= 1;
            if (i.quantidade < 1) carrinho = carrinho.filter((x) => x !== i);
            desenharCarrinho();
          });
          const mais = el("button", "botao-icone", "+");
          mais.type = "button";
          mais.setAttribute("aria-label", `Mais um ${i.descricao}`);
          mais.addEventListener("click", () => {
            i.quantidade += 1;
            desenharCarrinho();
          });
          linha.append(
            el("span", "pdv-item-nome", i.descricao),
            el("span", "pdv-item-qtd-caixa"),
            el("strong", "pdv-item-total", reais(BigInt(i.precoUnitarioCentavos) * BigInt(i.quantidade))),
          );
          linha.querySelector(".pdv-item-qtd-caixa").append(menos, el("span", "pdv-item-qtd", String(i.quantidade)), mais);
          return linha;
        })
      : [el("p", "ajuda", "Toque num produto para adicionar.")]),
  );
  const faltas = faltasParaVenda({ itens: carrinho }, produtos);
  $("pdv-falta").textContent = faltas.length ? `Sem estoque suficiente: ${faltas.map((f) => `${f.nome} (faltam ${f.faltam})`).join(", ")}. Vai precisar imprimir.` : "";
  atualizarTotal();
}

function atualizarTotal() {
  const t = totais();
  $("pdv-total").textContent = t.total === null ? "—" : reais(t.total < 0n ? 0n : t.total);
  desenharDivisao();
  atualizarTroco();
}

// ---------- Vender: pagamento ----------
function desenharFormas() {
  const opcoes = [...FORMAS.map((f) => [f, ROTULOS_FORMA[f]]), ["receber", "A receber"]];
  $("pdv-formas").replaceChildren(
    ...opcoes.map(([id, nome]) => {
      const b = el("button", "pdv-forma", nome);
      b.type = "button";
      b.dataset.forma = id;
      b.setAttribute("aria-pressed", String(formas.includes(id)));
      b.addEventListener("click", () => {
        if (id === "receber") formas = formas.includes("receber") ? [] : ["receber"];
        else formas = formas.includes(id) ? formas.filter((f) => f !== id) : [...formas.filter((f) => f !== "receber"), id];
        formas = [...FORMAS.filter((f) => formas.includes(f)), ...(formas.includes("receber") ? ["receber"] : [])];
        desenharFormas();
        desenharDivisao();
        atualizarTroco();
      });
      return b;
    }),
  );
  $("pdv-receber-ajuda").hidden = !formas.includes("receber");
}

function desenharDivisao() {
  const caixa = $("pdv-divisao");
  const pagas = formas.filter((f) => f !== "receber");
  if (pagas.length < 2) {
    caixa.replaceChildren();
    return;
  }
  const atuais = new Map([...caixa.querySelectorAll("input")].map((i) => [i.dataset.forma, i.value]));
  caixa.replaceChildren(
    el("span", "ch-rotulo", "Quanto em cada forma"),
    ...pagas.map((f) => {
      const label = el("label", "campo");
      const entrada = el("div", "entrada");
      const input = document.createElement("input");
      input.inputMode = "decimal";
      input.dataset.forma = f;
      input.value = atuais.get(f) ?? "";
      input.addEventListener("input", atualizarTroco);
      entrada.append(input, el("em", "", "R$"));
      label.append(el("span", "", ROTULOS_FORMA[f]), entrada);
      return label;
    }),
  );
}

// Parte em dinheiro: o total (só dinheiro) ou o valor digitado na divisão.
function parteDinheiro() {
  if (!formas.includes("dinheiro")) return null;
  const pagas = formas.filter((f) => f !== "receber");
  if (pagas.length === 1) return totais().total;
  return centavos($("pdv-divisao").querySelector('input[data-forma="dinheiro"]')?.value);
}

function atualizarTroco() {
  const parte = parteDinheiro();
  $("pdv-dinheiro-campo").hidden = parte === null;
  if (parte === null) {
    $("pdv-troco").textContent = "";
    return;
  }
  const recebido = centavos($("pdv-dinheiro").value);
  $("pdv-troco").textContent = !$("pdv-dinheiro").value.trim() || recebido === null || parte === null ? "" : recebido < parte ? `Faltam ${reais(parte - recebido)}` : `Troco: ${reais(recebido - parte)}`;
}

function limparVenda() {
  carrinho = [];
  formas = [];
  $("pdv-desconto").value = "";
  $("pdv-dinheiro").value = "";
  $("pdv-cliente").value = "";
  $("pdv-erro").textContent = "";
  desenharFormas();
  desenharCarrinho();
}

async function finalizar() {
  $("pdv-erro").textContent = "";
  if (!carrinho.length) return ($("pdv-erro").textContent = "Adicione pelo menos um item.");
  if (!formas.length) return ($("pdv-erro").textContent = "Escolha a forma de pagamento.");
  const clienteId = $("pdv-cliente").value;
  const cliente = clientes.find((c) => c.id === clienteId);
  const aReceber = formas.includes("receber");
  const pagas = formas.filter((f) => f !== "receber");
  const divisao = pagas.length > 1 ? [...$("pdv-divisao").querySelectorAll("input")].map((i) => ({ forma: i.dataset.forma, valor: i.value })) : undefined;
  const valores = {
    itens: carrinho.map(({ chave, ...i }) => i),
    desconto: $("pdv-desconto").value,
    cliente: cliente?.nome ?? "",
    clienteId: cliente?.id,
    aReceber,
    formas: pagas,
    divisao,
  };
  $("pdv-finalizar").disabled = true;
  try {
    const r = await window.dados.financeiro.venderPdv(valores);
    if (!r.ok) return ($("pdv-erro").textContent = r.erro);
    ultimaVenda = r.dados;
    $("pdv-aviso-texto").textContent = `${r.dados.descricao} finalizada: ${reais(r.dados.valorCentavos)}${aReceber ? " (a receber)" : ""}.`;
    $("pdv-aviso-recibo").hidden = aReceber;
    $("pdv-aviso").hidden = false;
    limparVenda();
    await carregar();
  } finally {
    $("pdv-finalizar").disabled = false;
  }
}

// ---------- Clientes ----------
function desenharClientes() {
  const atual = $("pdv-cliente").value;
  const ordem = [...clientes].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  $("pdv-cliente").replaceChildren(new Option(CLIENTE_ANONIMO, ""), ...ordem.map((c) => new Option(c.nome, c.id)));
  $("pdv-cliente").value = clientes.some((c) => c.id === atual) ? atual : "";
}

async function salvarCliente(ev) {
  ev.preventDefault();
  const r = await window.dados.clientes.salvar({ nome: $("pdv-cli-nome").value, telefone: $("pdv-cli-telefone").value });
  if (!r.ok) return ($("pdv-cli-erro").textContent = r.erro);
  $("dialogo-pdv-cliente").close();
  const rc = await window.dados.clientes.listar();
  clientes = rc.ok ? rc.dados : clientes;
  desenharClientes();
  $("pdv-cliente").value = r.dados.id;
  mostrarAviso(`Cliente ${r.dados.nome} cadastrado.`);
}

// ---------- Item avulso ----------
function salvarAvulso(ev) {
  ev.preventDefault();
  const descricao = $("pdv-av-nome").value.trim();
  const preco = centavos($("pdv-av-preco").value);
  const quantidade = Number($("pdv-av-qtd").value || "1");
  if (!descricao) return ($("pdv-av-erro").textContent = "Digite o nome do item.");
  if (preco === null || preco <= 0n) return ($("pdv-av-erro").textContent = "Digite um preço maior que zero.");
  if (!Number.isInteger(quantidade) || quantidade < 1) return ($("pdv-av-erro").textContent = "Quantidade inválida.");
  carrinho.push({ chave: crypto.randomUUID(), descricao, quantidade, precoUnitarioCentavos: preco.toString() });
  $("dialogo-pdv-avulso").close();
  desenharCarrinho();
}

// ---------- Receber (vendas a receber) ----------
function desenharReceber() {
  const t = normalizar($("pdv-rec-busca").value);
  const abertas = (vendas.validas ?? []).filter((v) => v.teste !== true && situacaoVenda(v) !== "quitado" && (!t || normalizar(`${v.cliente} ${v.descricao}`).includes(t)));
  $("pdv-rec-lista").replaceChildren(
    ...(abertas.length
      ? abertas.map((v) => {
          const linha = el("div", "pdv-linha");
          const info = el("div", "pdv-linha-info");
          info.append(el("strong", "", v.cliente || CLIENTE_ANONIMO), el("span", "ajuda", `${v.descricao} · ${dataBr(v.data)}`));
          const falta = el("strong", "pdv-linha-valor", `Falta ${reais(restante(v))}`);
          const b = el("button", "botao-secundario", "Receber");
          b.type = "button";
          b.addEventListener("click", () => abrirRecebimento(v));
          linha.append(info, falta, b);
          return linha;
        })
      : [el("p", "ajuda", t ? "Nenhuma venda a receber para essa busca." : "Nenhuma venda a receber.")]),
  );
}

let recebendo = null;
function abrirRecebimento(v) {
  recebendo = v;
  $("pdv-rc-titulo").textContent = `${v.cliente || CLIENTE_ANONIMO} · falta ${reais(restante(v))}`;
  $("pdv-rc-valor").value = (Number(restante(v)) / 100).toFixed(2).replace(".", ",");
  $("pdv-rc-forma").value = "pix";
  $("pdv-rc-erro").textContent = "";
  $("dialogo-pdv-receber").showModal();
}

async function confirmarRecebimento(ev) {
  ev.preventDefault();
  if (!recebendo) return;
  const r = await window.dados.financeiro.pagamento(recebendo.id, { valor: $("pdv-rc-valor").value, formas: [$("pdv-rc-forma").value], data: diaLocal() });
  if (!r.ok) return ($("pdv-rc-erro").textContent = r.erro);
  $("dialogo-pdv-receber").close();
  const id = recebendo.id;
  recebendo = null;
  await carregar();
  mostrarAviso("Pagamento registrado.");
  abrirRecibos(id, carregar);
}

// ---------- Vendas de hoje ----------
const dataBr = (dia) => dia.split("-").reverse().join("/");

function desenharHoje() {
  const hoje = diaLocal();
  const lista = vendas.filter((v) => v.origem === "pdv" && v.data === hoje).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
  const validas = lista.filter((v) => !v.cancelada);
  const total = validas.reduce((s, v) => s + BigInt(v.valorCentavos), 0n);
  $("pdv-hoje-resumo").textContent = `${validas.length} venda(s) · ${reais(total)}`;
  $("pdv-hoje-lista").replaceChildren(
    ...(lista.length
      ? lista.map((v) => {
          const linha = el("div", `pdv-linha${v.cancelada ? " cancelada" : ""}`);
          const info = el("div", "pdv-linha-info");
          const hora = new Date(v.criadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
          info.append(el("strong", "", `${v.descricao} · ${hora}`), el("span", "ajuda", `${v.cliente} · ${v.itens.map((i) => `${i.quantidade}× ${i.descricao}`).join(", ")}`));
          const situacao = v.cancelada ? "Cancelada" : situacaoVenda(v) === "quitado" ? "Paga" : "A receber";
          const acoes = el("div", "pdv-linha-acoes");
          if (!v.cancelada && v.pagamentos.length) {
            const recibo = el("button", "botao-secundario", "Recibo");
            recibo.type = "button";
            recibo.addEventListener("click", () => abrirRecibos(v.id, carregar));
            acoes.append(recibo);
          }
          if (!v.cancelada) {
            const cancelar = el("button", "botao-texto perigo", "Cancelar");
            cancelar.type = "button";
            cancelar.addEventListener("click", () => cancelarVenda(v));
            acoes.append(cancelar);
          }
          linha.append(info, el("strong", "pdv-linha-valor", `${reais(v.valorCentavos)} · ${situacao}`), acoes);
          return linha;
        })
      : [el("p", "ajuda", "Nenhuma venda hoje.")]),
  );
}

async function cancelarVenda(v) {
  const ok = await confirmar({
    titulo: "Cancelar venda?",
    texto: `${v.descricao} (${reais(v.valorCentavos)}) fica como cancelada e sai das contas. As peças voltam para o estoque.${v.pagamentos.length ? " Devolva o dinheiro ao cliente." : ""}`,
    botao: "Cancelar venda",
    botaoNao: "Voltar",
  });
  if (!ok) return;
  const r = await window.dados.financeiro.cancelarPdv(v.id);
  if (!r.ok) return mostrarAviso(r.erro);
  mostrarAviso(`${v.descricao} cancelada.`);
  await carregar();
}

// ---------- Produtos (consulta) ----------
function desenharProdutos() {
  const lista = filtrados($("pdv-prod-busca").value);
  $("pdv-prod-lista").replaceChildren(
    ...(lista.length
      ? lista.map((p) => {
          const linha = el("div", "pdv-linha");
          const foto = el("span", "pdv-foto pequena");
          if (p.foto) {
            const img = document.createElement("img");
            img.src = p.foto;
            img.alt = "";
            foto.append(img);
          }
          const info = el("div", "pdv-linha-info");
          info.append(el("strong", "", p.nome), el("span", "ajuda", [p.categoria, p.material].filter(Boolean).join(" · ")));
          linha.append(foto, info, el("span", "ajuda", textoEstoque(p) || "Sem controle de estoque"), el("strong", "pdv-linha-valor", reais(p.precoCentavos ?? "0")));
          return linha;
        })
      : [el("p", "ajuda", "Nenhum produto.")]),
  );
}

// ---------- Sincronização ----------
async function atualizarAgora() {
  $("pdv-atualizar").disabled = true;
  $("pdv-sinc").textContent = "Atualizando…";
  try {
    const r = await window.conta.sincronizar();
    if (r?.ok && !r.dados?.conta) $("pdv-sinc").textContent = "Sem conta: os dados ficam só neste computador.";
    else if (r?.ok && r.dados?.erro) $("pdv-sinc").textContent = r.dados.erro;
    else $("pdv-sinc").textContent = `Atualizado às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
    await carregar();
  } finally {
    $("pdv-atualizar").disabled = false;
  }
}

// ---------- Início ----------
export function iniciarPdv() {
  for (const b of document.querySelectorAll("[data-pdv-aba]")) b.addEventListener("click", () => trocarAba(b.dataset.pdvAba));
  $("pdv-busca").addEventListener("input", desenharGrade);
  $("pdv-desconto").addEventListener("input", atualizarTotal);
  $("pdv-dinheiro").addEventListener("input", atualizarTroco);
  $("pdv-finalizar").addEventListener("click", finalizar);
  $("pdv-limpar").addEventListener("click", limparVenda);
  $("pdv-avulso").addEventListener("click", () => {
    for (const id of ["pdv-av-nome", "pdv-av-preco"]) $(id).value = "";
    $("pdv-av-qtd").value = "1";
    $("pdv-av-erro").textContent = "";
    $("dialogo-pdv-avulso").showModal();
  });
  $("form-pdv-avulso").addEventListener("submit", salvarAvulso);
  $("pdv-av-cancelar").addEventListener("click", () => $("dialogo-pdv-avulso").close());
  $("pdv-novo-cliente").addEventListener("click", () => {
    for (const id of ["pdv-cli-nome", "pdv-cli-telefone", "pdv-cli-erro"]) $(id)[id.endsWith("erro") ? "textContent" : "value"] = "";
    $("dialogo-pdv-cliente").showModal();
  });
  $("form-pdv-cliente").addEventListener("submit", salvarCliente);
  $("pdv-cli-cancelar").addEventListener("click", () => $("dialogo-pdv-cliente").close());
  $("pdv-rc-forma").replaceChildren(...FORMAS.map((f) => new Option(ROTULOS_FORMA[f], f)));
  $("form-pdv-receber").addEventListener("submit", confirmarRecebimento);
  $("pdv-rc-cancelar").addEventListener("click", () => $("dialogo-pdv-receber").close());
  $("pdv-rec-busca").addEventListener("input", desenharReceber);
  $("pdv-prod-busca").addEventListener("input", desenharProdutos);
  $("pdv-aviso-recibo").addEventListener("click", () => ultimaVenda && abrirRecibos(ultimaVenda.id, carregar));
  $("pdv-aviso-fechar").addEventListener("click", () => ($("pdv-aviso").hidden = true));
  $("pdv-atualizar").addEventListener("click", atualizarAgora);
  $("pdv-fechar").addEventListener("click", fecharPdv);
  // Produtos, preços e vendas que chegam do outro computador.
  window.conta?.aoMudar?.((aviso) => {
    if (pdvLigado() && aviso?.nomes?.some((n) => ["produtos", "clientes", "vendas", "orcamentos"].includes(n))) carregar();
  });
  desenharFormas();
  desenharCarrinho();
  registrarAoAbrir("pdv", () => {
    ligarModo();
    carregar();
  });
}
