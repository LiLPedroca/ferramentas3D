// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Modelo de orçamento: itens, totais, condições e situação.
// CommonJS: usado no processo principal (grava e gera o PDF) e na tela (totais ao vivo).
"use strict";

const { ErroValidacao, ID, dataValida, texto, textoLongo } = require("./validacao.cjs");
const { centavosDeTexto, medidaDeTexto } = require("./produto.cjs");
const { validarCalculo } = require("./calculo-salvo.cjs");

const LIMITES = {
  itens: 200,
  descricao: 160,
  quantidade: 100_000,
  observacoes: 1000,
  pagamento: 160,
  prazo: 80,
  validadeMaxDias: 365,
  orcamentos: 20_000,
  centavos: 99_999_999_99n,
};

const SITUACOES = ["rascunho", "enviado", "aprovado", "recusado", "finalizado"];
const ROTULOS_SITUACAO = { rascunho: "Rascunho", enviado: "Enviado", aprovado: "Aprovado", recusado: "Cancelado", finalizado: "Finalizado" };
const FORMAS = ["debito", "credito", "pix", "dinheiro"];
const ENTREGAS = ["retirada", "entrega", "envio"];
const ROTULOS_ENTREGA = { retirada: "Retirada", entrega: "Entrega no endereço", envio: "Envio pelos Correios ou transportadora" };
const CAMPOS_PDF = ["numero", "nome", "quantidade", "precoUnitario", "dimensoes"];
const PDF_PADRAO = { numero: true, nome: true, quantidade: true, precoUnitario: true, dimensoes: true };

const DIGITOS = /^\d{1,13}$/;

function inteiro(valor, nome, minimo, maximo) {
  const t = String(valor ?? "").trim();
  if (!/^\d{1,7}$/.test(t)) throw new ErroValidacao(`${nome}: use um número inteiro.`);
  const n = Number(t);
  if (n < minimo || n > maximo) throw new ErroValidacao(`${nome}: use um valor entre ${minimo} e ${maximo}.`);
  return n;
}

function montarItem(v, i) {
  const n = i + 1;
  const item = {
    descricao: texto(v?.descricao, `Descrição do item ${n}`, LIMITES.descricao, { obrigatorio: true }),
    quantidade: inteiro(v?.quantidade, `Quantidade do item ${n}`, 1, LIMITES.quantidade),
    precoUnitarioCentavos: centavosDeTexto(v?.preco, `Preço do item ${n}`, { obrigatorio: true }),
  };
  const produtoId = String(v?.produtoId ?? "");
  if (produtoId) {
    if (!ID.test(produtoId)) throw new ErroValidacao(`Item ${n}: produto inválido.`);
    item.produtoId = produtoId;
  }
  const custo = String(v?.custoUnitarioCentavos ?? "");
  if (custo) {
    if (!DIGITOS.test(custo)) throw new ErroValidacao(`Item ${n}: custo inválido.`);
    item.custoUnitarioCentavos = custo;
  }
  if (v?.calculo) item.calculo = validarCalculo(v.calculo);
  // Duas versões do item (Calculadora gravação a laser: frente / frente e verso).
  if (v?.opcoes !== undefined && v.opcoes !== null) {
    item.opcoes = opcoesDe(v.opcoes, n);
    item.opcao = v.opcao === 1 ? 1 : 0;
  }
  // Dimensões do produto (para a coluna do PDF), em mm.
  const dims = ["alturaMm", "larguraMm", "comprimentoMm"].map((k) => medidaDeTexto(v?.[k], "Dimensão"));
  if (dims.some(Boolean)) [item.alturaMm, item.larguraMm, item.comprimentoMm] = dims;
  return item;
}

function opcoesDe(lista, n) {
  if (!Array.isArray(lista) || lista.length !== 2) throw new ErroValidacao(`Item ${n}: versões inválidas.`);
  return lista.map((o) => {
    if (!o || typeof o !== "object" || !DIGITOS.test(String(o.precoUnitarioCentavos))) throw new ErroValidacao(`Item ${n}: versões inválidas.`);
    return {
      rotulo: texto(o.rotulo, `Versão do item ${n}`, 40, { obrigatorio: true }),
      descricao: texto(o.descricao, `Descrição do item ${n}`, LIMITES.descricao, { obrigatorio: true }),
      precoUnitarioCentavos: String(o.precoUnitarioCentavos),
    };
  });
}

// Troca todos os itens com duas versões para a versão "indice" (0 ou 1). Devolve itens novos.
// Funciona com itens do formulário (preco em texto) e com itens gravados (precoUnitarioCentavos).
function itensNaVersao(itens, indice) {
  return itens.map((i) => {
    if (!Array.isArray(i.opcoes) || !i.opcoes[indice]) return i;
    const o = i.opcoes[indice];
    const novo = { ...i, opcao: indice, descricao: o.descricao };
    if ("preco" in i) novo.preco = centavosParaTexto(o.precoUnitarioCentavos);
    if ("precoUnitarioCentavos" in i) novo.precoUnitarioCentavos = o.precoUnitarioCentavos;
    return novo;
  });
}

// Rótulos das duas versões do orçamento (do primeiro item que tem versões), ou null.
function versoesDo(itens) {
  const i = itens.find((x) => Array.isArray(x.opcoes) && x.opcoes.length === 2);
  return i ? i.opcoes.map((o) => o.rotulo) : null;
}

// Sinal: { tipo: "reais" | "percentual", valor } — reais em centavos; percentual em centésimos de % ("3000" = 30%).
function validarSinal(s) {
  if (!s || typeof s !== "object" || !["reais", "percentual"].includes(s.tipo) || !DIGITOS.test(String(s.valor))) {
    throw new ErroValidacao("Sinal inválido.");
  }
  if (s.tipo === "percentual" && BigInt(s.valor) > 10000n) throw new ErroValidacao("Sinal: use no máximo 100%.");
  return { tipo: s.tipo, valor: String(s.valor) };
}

function sinalDeFormulario(v) {
  const tipo = v?.tipo === "percentual" ? "percentual" : "reais";
  const t = String(v?.valor ?? "").trim();
  if (!t) return { tipo, valor: "0" };
  if (tipo === "reais") return { tipo, valor: centavosDeTexto(t, "Sinal") };
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(t.replace("%", "").trim());
  if (!m) throw new ErroValidacao("Sinal: use uma porcentagem como 30 ou 12,5.");
  const valor = BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2, "0") || "0");
  if (valor > 10000n) throw new ErroValidacao("Sinal: use no máximo 100%.");
  return { tipo, valor: valor.toString() };
}

// Para preencher o formulário com o sinal guardado.
function sinalParaTexto(s) {
  if (!s || s.valor === "0") return "";
  if (s.tipo === "reais") return centavosParaTexto(s.valor);
  const v = BigInt(s.valor);
  const frac = (v % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${v / 100n}${frac ? `,${frac}` : ""}`;
}

// Valor do sinal pedido (não quer dizer que foi pago). Percentual: sobre o total, já com desconto.
function valorSinal(o, total = calcularTotais(o).total) {
  if (!o.cobrarSinal || !o.sinal) return 0n;
  if (o.sinal.tipo === "reais") return BigInt(o.sinal.valor) > total ? total : BigInt(o.sinal.valor);
  return (total * BigInt(o.sinal.valor) + 5000n) / 10000n;
}

function exibirPdfDe(v) {
  const r = {};
  for (const k of CAMPOS_PDF) r[k] = v && typeof v === "object" && k in v ? v[k] === true : PDF_PADRAO[k];
  return r;
}

function formasDe(lista) {
  if (lista === undefined) return [];
  if (!Array.isArray(lista) || lista.some((f) => !FORMAS.includes(f))) throw new ErroValidacao("Formas de pagamento inválidas.");
  return FORMAS.filter((f) => lista.includes(f));
}

// Totais em centavos (BigInt). Lucro só quando todos os itens têm custo conhecido.
function calcularTotais(o) {
  let subtotal = 0n;
  let custo = 0n;
  let custoConhecido = o.itens.length > 0;
  for (const item of o.itens) {
    const q = BigInt(item.quantidade);
    subtotal += q * BigInt(item.precoUnitarioCentavos);
    if (item.custoUnitarioCentavos) custo += q * BigInt(item.custoUnitarioCentavos);
    else custoConhecido = false;
  }
  const desconto = BigInt(o.descontoCentavos || "0");
  const frete = BigInt(o.freteCentavos || "0");
  const total = subtotal - desconto + frete;
  const resultado = { subtotal, desconto, frete, total, custo: null, lucro: null };
  if (custoConhecido) {
    resultado.custo = custo;
    resultado.lucro = subtotal - desconto - custo; // o frete só passa pelo orçamento
  }
  return resultado;
}

function validarCliente(c) {
  if (c === null) return null;
  if (!c || typeof c !== "object") throw new ErroValidacao("Cliente do orçamento inválido.");
  const cliente = {
    nome: texto(c.nome, "Nome do cliente", 120, { obrigatorio: true }),
    telefone: String(c.telefone ?? ""),
    email: texto(c.email, "E-mail do cliente", 120),
    documento: String(c.documento ?? ""),
    cidade: texto(c.cidade, "Cidade do cliente", 80),
  };
  if (c.endereco) cliente.endereco = texto(c.endereco, "Endereço do cliente", 200);
  if (c.id !== undefined && c.id !== "") {
    if (typeof c.id !== "string" || !ID.test(c.id)) throw new ErroValidacao("Cliente do orçamento inválido.");
    cliente.id = c.id;
  }
  if (!/^\d{0,13}$/.test(cliente.telefone) || !/^\d{0,14}$/.test(cliente.documento)) {
    throw new ErroValidacao("Cliente do orçamento inválido.");
  }
  return cliente;
}

function validarOrcamento(o) {
  if (!o || typeof o !== "object") throw new ErroValidacao("Orçamento inválido.");
  if (typeof o.id !== "string" || !ID.test(o.id)) throw new ErroValidacao("Identificador inválido.");
  if (!Number.isInteger(o.numero) || o.numero < 1) throw new ErroValidacao("Número do orçamento inválido.");
  validarCliente(o.cliente);
  if (!Array.isArray(o.itens) || o.itens.length < 1 || o.itens.length > LIMITES.itens) {
    throw new ErroValidacao("O orçamento precisa ter pelo menos um item.");
  }
  o.itens.forEach((item, i) => {
    montarItem({ ...item, preco: item.precoUnitarioCentavos ? centavosParaTexto(item.precoUnitarioCentavos) : "" }, i);
  });
  for (const campo of ["descontoCentavos", "freteCentavos"]) {
    if (!DIGITOS.test(String(o[campo]))) throw new ErroValidacao("Valores do orçamento inválidos.");
  }
  if (calcularTotais(o).total < 0n) {
    throw new ErroValidacao("O desconto não pode ser maior que o subtotal mais o frete.");
  }
  inteiro(o.validadeDias, "Validade", 1, LIMITES.validadeMaxDias);
  texto(o.prazoProducao, "Prazo de produção", LIMITES.prazo);
  texto(o.formaPagamento, "Forma de pagamento", LIMITES.pagamento);
  textoLongo(o.observacoes, "Observações", LIMITES.observacoes);
  if (!SITUACOES.includes(o.situacao)) throw new ErroValidacao("Situação inválida.");
  // Campos da versão 0.43 (opcionais em orçamentos antigos).
  if (o.formasPagamento !== undefined) formasDe(o.formasPagamento);
  if (o.cobrarSinal !== undefined && typeof o.cobrarSinal !== "boolean") throw new ErroValidacao("Sinal inválido.");
  if (o.sinal !== undefined) validarSinal(o.sinal);
  if (o.entrega !== undefined && !ENTREGAS.includes(o.entrega)) throw new ErroValidacao("Entrega inválida.");
  if (o.descricaoComplementar !== undefined) textoLongo(o.descricaoComplementar, "Descrição complementar", LIMITES.observacoes);
  if (o.exibirPdf !== undefined && (!o.exibirPdf || typeof o.exibirPdf !== "object")) throw new ErroValidacao("Opções do PDF inválidas.");
  if (o.nomeArquivo !== undefined) texto(o.nomeArquivo, "Nome do arquivo PDF", 100);
  if (o.teste !== undefined && o.teste !== true) throw new ErroValidacao("Orçamento inválido.");
  // Cancelamento (0.88): "manual" (botão) ou "validade" (venceu sem pagamento); reativadoEm impede
  // que um orçamento reativado depois de vencer seja cancelado de novo pela validade.
  if (o.cancelamento !== undefined && !CANCELAMENTOS.includes(o.cancelamento)) throw new ErroValidacao("Cancelamento inválido.");
  if (o.reativadoEm !== undefined && !dataValida(o.reativadoEm)) throw new ErroValidacao("Data inválida.");
  if (!dataValida(o.criadoEm) || !dataValida(o.atualizadoEm)) throw new ErroValidacao("Data inválida.");
  return o;
}

// "123456" -> "1234,56" (para reaproveitar o leitor de valores).
function centavosParaTexto(centavos) {
  const c = String(centavos).padStart(3, "0");
  return `${c.slice(0, -2)},${c.slice(-2)}`;
}

// valores: { cliente (objeto já resolvido ou null), itens: [{ descricao, quantidade, preco, produtoId?, custoUnitarioCentavos? }],
//            desconto, frete, validadeDias, prazoProducao, formaPagamento, observacoes, situacao }
// existentes: os orçamentos já gravados (para o próximo número).
function montarOrcamento(valores, { id, anterior, existentes = [], agora = new Date().toISOString() }) {
  const v = valores ?? {};
  if (!Array.isArray(v.itens) || v.itens.length === 0) {
    throw new ErroValidacao("Adicione pelo menos um item ao orçamento.");
  }
  if (v.itens.length > LIMITES.itens) throw new ErroValidacao(`Use no máximo ${LIMITES.itens} itens.`);

  // Orçamentos de teste (do cliente de teste) têm numeração própria e não gastam a real.
  const teste = v.teste === true;
  const doGrupo = existentes.filter((o) => (o.teste === true) === teste);
  const proximo = Math.max(
    doGrupo.reduce((max, o) => Math.max(max, Number.isInteger(o.numero) ? o.numero : 0), 0) + 1,
    !teste && Number.isInteger(v.proximoNumero) ? v.proximoNumero : 1,
  );
  let situacao = SITUACOES.includes(v.situacao) ? v.situacao : "rascunho";
  // Editar um orçamento cancelado não o reativa (só o botão Reativar).
  if (anterior?.situacao === "recusado" && situacao !== "rascunho") situacao = "recusado";
  const mudouGrupo = anterior !== undefined && (anterior.teste === true) !== teste;
  // Número escolhido na tela: precisa ser único entre os do mesmo grupo.
  let numero = anterior && !mudouGrupo ? anterior.numero : proximo;
  const escolhido = v.numero !== undefined && String(v.numero).trim() !== "";
  if (escolhido && !(mudouGrupo && String(v.numero).trim() === String(anterior.numero))) {
    numero = inteiro(v.numero, "Número do orçamento", 1, 9_999_999);
    if (doGrupo.some((o) => o.numero === numero && o.id !== id)) {
      throw new ErroValidacao(`Já existe um orçamento${teste ? " de teste" : ""} com o número ${numero}.`);
    }
  }

  const orcamento = {
    id,
    numero,
    cliente: validarCliente(v.cliente ?? null),
    itens: v.itens.map(montarItem),
    descontoCentavos: centavosDeTexto(v.desconto, "Desconto") || "0",
    freteCentavos: centavosDeTexto(v.frete, "Frete") || "0",
    validadeDias: inteiro(v.validadeDias ?? "7", "Validade", 1, LIMITES.validadeMaxDias),
    prazoProducao: texto(v.prazoProducao, "Prazo de produção", LIMITES.prazo),
    formaPagamento: texto(v.formaPagamento, "Forma de pagamento", LIMITES.pagamento),
    observacoes: textoLongo(v.observacoes, "Observações", LIMITES.observacoes),
    situacao,
    formasPagamento: formasDe(v.formasPagamento ?? []),
    cobrarSinal: v.cobrarSinal === true,
    sinal: sinalDeFormulario(v.sinal), // da tela: { tipo, valor em texto ("30,00" ou "30") }
    entrega: ENTREGAS.includes(v.entrega) ? v.entrega : "retirada",
    descricaoComplementar: textoLongo(v.descricaoComplementar, "Descrição complementar", LIMITES.observacoes),
    exibirPdf: exibirPdfDe(v.exibirPdf),
    nomeArquivo: texto(v.nomeArquivo, "Nome do arquivo PDF", 100),
    criadoEm: anterior?.criadoEm ?? agora,
    atualizadoEm: agora,
  };
  if (teste) orcamento.teste = true;
  if (situacao === "recusado" && anterior?.cancelamento) orcamento.cancelamento = anterior.cancelamento;
  if (anterior?.reativadoEm) orcamento.reativadoEm = anterior.reativadoEm;
  return validarOrcamento(orcamento);
}

// ---------- Cancelar, reativar e vencer ----------
const CANCELAMENTOS = ["manual", "validade"];
const PRONTOS = ["enviado", "aprovado", "finalizado"];

// Dia local "AAAA-MM-DD" de uma data.
function diaLocalDe(data) {
  const d = new Date(data);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Pronto, sem pagamento e chegou o dia da validade (o próprio dia já conta).
function venceu(o, agora = new Date()) {
  if (!PRONTOS.includes(o.situacao)) return false;
  const dia = diaLocalDe(dataValidade(o));
  if (o.reativadoEm && diaLocalDe(o.reativadoEm) >= dia) return false;
  return diaLocalDe(agora) >= dia;
}

function cancelarOrcamento(o, motivo = "manual", agora = new Date().toISOString()) {
  if (!PRONTOS.includes(o.situacao)) throw new ErroValidacao("Só dá para cancelar um orçamento finalizado.");
  if (!CANCELAMENTOS.includes(motivo)) throw new ErroValidacao("Cancelamento inválido.");
  return validarOrcamento({ ...o, situacao: "recusado", cancelamento: motivo, atualizadoEm: agora });
}

function reativarOrcamento(o, agora = new Date().toISOString()) {
  if (o.situacao !== "recusado") throw new ErroValidacao("Este orçamento não está cancelado.");
  const { cancelamento, ...resto } = o;
  return validarOrcamento({ ...resto, situacao: "finalizado", reativadoEm: agora, atualizadoEm: agora });
}

// Rótulo da situação na lista: o cancelado pela validade aparece como "Vencido".
function rotuloSituacao(o) {
  if (o.situacao === "recusado" && o.cancelamento === "validade") return "Vencido";
  return ROTULOS_SITUACAO[o.situacao] ?? o.situacao;
}

// Data de validade = criação + dias (texto ISO).
function dataValidade(o) {
  const d = new Date(o.criadoEm);
  d.setDate(d.getDate() + o.validadeDias);
  return d.toISOString();
}

module.exports = {
  CANCELAMENTOS,
  cancelarOrcamento,
  reativarOrcamento,
  rotuloSituacao,
  venceu,
  CAMPOS_PDF,
  ENTREGAS,
  FORMAS,
  LIMITES,
  PDF_PADRAO,
  ROTULOS_ENTREGA,
  ROTULOS_SITUACAO,
  SITUACOES,
  exibirPdfDe,
  itensNaVersao,
  versoesDo,
  sinalDeFormulario,
  sinalParaTexto,
  valorSinal,
  calcularTotais,
  centavosParaTexto,
  dataValidade,
  montarOrcamento,
  validarOrcamento,
};
