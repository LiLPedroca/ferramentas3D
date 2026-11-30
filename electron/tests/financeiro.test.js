import { describe, expect, it } from "vitest";
import fin from "../src/core/financeiro.cjs";
import orc from "../src/core/orcamento.cjs";

const {
  montarDespesa,
  montarVendaManual,
  orcamentosSemVenda,
  periodoDe,
  recebido,
  registrarPagamento,
  restante,
  resumoFinanceiro,
  situacaoVenda,
  sincronizarVendaDoOrcamento,
  lucroVenda,
} = fin;
const { montarOrcamento, valorSinal, sinalParaTexto } = orc;

const ID = (n) => `id-teste-${String(n).padStart(4, "0")}`;
const agora = "2026-11-11T12:00:00.000Z";
const hoje = "2026-11-11";

function orcamento(itens, extra = {}) {
  return montarOrcamento(
    { cliente: { nome: "Marcos" }, itens, validadeDias: "7", situacao: "finalizado", ...extra },
    { id: ID(1), existentes: [], agora },
  );
}

describe("vendas ligadas a orçamentos", () => {
  it("orçamento de R$ 100 com sinal de R$ 30 recebido", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "100", custoUnitarioCentavos: "4000" }]);
    const v = sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "3000", formas: ["pix"], idPagamento: ID(2), idVenda: ID(3), agora, hoje });
    expect(v.valorCentavos).toBe("10000");
    expect(recebido(v)).toBe(3000n);
    expect(restante(v)).toBe(7000n);
    expect(situacaoVenda(v)).toBe("parcial");
    expect(lucroVenda(v)).toBe(6000n); // lucro pelo valor total, mesmo antes de quitar
    expect(v.orcamentoId).toBe(o.id);
  });

  it("nada recebido fica pendente; integral fica quitado", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "2", preco: "50" }]);
    const pend = sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "0", idVenda: ID(3), agora, hoje });
    expect(situacaoVenda(pend)).toBe("pendente");
    expect(pend.pagamentos).toEqual([]);
    expect(pend.custoCentavos).toBeNull();
    const quit = sincronizarVendaDoOrcamento(o, pend, { recebidoTotalCentavos: "10000", formas: ["dinheiro"], idPagamento: ID(4), agora, hoje });
    expect(situacaoVenda(quit)).toBe("quitado");
    expect(quit.id).toBe(pend.id);
  });

  it("salvar de novo reaproveita a venda e só registra a diferença", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "100" }]);
    const v1 = sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "3000", formas: ["pix"], idPagamento: ID(2), idVenda: ID(3), agora, hoje });
    const igual = sincronizarVendaDoOrcamento(o, v1, { recebidoTotalCentavos: "3000", idPagamento: ID(5), agora, hoje });
    expect(igual.pagamentos).toHaveLength(1);
    const mais = sincronizarVendaDoOrcamento(o, v1, { recebidoTotalCentavos: "5000", formas: ["credito"], idPagamento: ID(6), agora, hoje });
    expect(mais.pagamentos.map((p) => p.valorCentavos)).toEqual(["3000", "2000"]);
    // sem informar recebimento (só salvou): pagamentos preservados
    expect(sincronizarVendaDoOrcamento(o, mais, { agora, hoje }).pagamentos).toHaveLength(2);
  });

  it("não deixa o total do orçamento ficar abaixo do já recebido", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "100" }]);
    const v = sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "8000", idPagamento: ID(2), idVenda: ID(3), agora, hoje });
    const menor = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "50" }]);
    expect(() => sincronizarVendaDoOrcamento(menor, v, { agora, hoje })).toThrow(/já recebido/);
    expect(() => sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "20000", idVenda: ID(3), agora, hoje })).toThrow(/passar do total/);
  });
});

describe("pagamentos", () => {
  const base = () => montarVendaManual({ descricao: "Chaveiros", valor: "100", data: hoje }, { id: ID(7), agora });

  it("impede receber acima do saldo e depois de quitado", () => {
    const v = registrarPagamento(base(), { valor: "60", formas: ["pix", "dinheiro"], divisao: [{ forma: "pix", valor: "40" }, { forma: "dinheiro", valor: "20" }] }, { id: ID(8), agora, hoje });
    expect(() => registrarPagamento(v, { valor: "50" }, { id: ID(9), agora, hoje })).toThrow(/falta receber \(R\$ 40,00\)/);
    const q = registrarPagamento(v, { valor: "40" }, { id: ID(9), agora, hoje });
    expect(situacaoVenda(q)).toBe("quitado");
    expect(() => registrarPagamento(q, { valor: "1" }, { id: ID(10), agora, hoje })).toThrow(/quitada/);
  });

  it("produção é independente do pagamento", () => {
    const v = { ...base(), producao: "finalizado" };
    expect(fin.validarVenda(v).producao).toBe("finalizado");
    expect(situacaoVenda(v)).toBe("pendente");
  });

  it("venda manual tem custo desconhecido, não zero", () => {
    expect(base().custoCentavos).toBeNull();
    expect(lucroVenda(base())).toBeNull();
  });

  it("recusa valores e datas inválidos", () => {
    expect(() => montarVendaManual({ descricao: "x", valor: "0", data: hoje }, { id: ID(7), agora })).toThrow(/maior que zero/);
    expect(() => montarDespesa({ descricao: "Filamento", valor: "10", data: "2026-02-30" }, { id: ID(7), agora })).toThrow(/data/i);
    expect(() => registrarPagamento(base(), { valor: "10", formas: ["boleto"] }, { id: ID(8), agora, hoje })).toThrow(/Débito/);
  });
});

describe("indicadores do painel", () => {
  it("vendas, recebido, despesas, a receber, lucro e caixa", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "100", custoUnitarioCentavos: "4000" }]);
    const v1 = sincronizarVendaDoOrcamento(o, null, { recebidoTotalCentavos: "3000", idPagamento: ID(2), idVenda: ID(3), agora, hoje });
    // venda antiga, fora do período, ainda devendo
    const antiga = { ...montarVendaManual({ descricao: "Antiga", valor: "50", data: "2026-01-10" }, { id: ID(11), agora }) };
    const semCusto = montarVendaManual({ descricao: "Avulsa", valor: "20", data: hoje }, { id: ID(12), agora });
    const negativa = { ...montarVendaManual({ descricao: "Prejuízo", valor: "10", data: hoje }, { id: ID(13), agora }), custoCentavos: "1500" };
    const desp = montarDespesa({ descricao: "Filamento", valor: "25", data: hoje }, { id: ID(14), agora });
    const r = resumoFinanceiro([v1, antiga, semCusto, negativa], [desp], periodoDe("30", hoje));
    expect(r.vendas).toBe(13000n);
    expect(r.recebido).toBe(3000n);
    expect(r.despesas).toBe(2500n);
    expect(r.aReceber).toBe(7000n + 5000n + 2000n + 1000n);
    expect(r.lucro).toBe(6000n - 500n); // venda sem custo fica fora e é contada
    expect(r.vendasSemCusto).toBe(1);
    expect(r.caixa).toBe(500n);
    expect(r.porDia).toEqual([{ dia: hoje, recebido: 3000n, despesas: 2500n }]);
  });

  it("períodos: 30, 90 dias e todo o histórico", () => {
    expect(periodoDe("30", "2026-11-11")).toEqual({ inicio: "2026-10-13", fim: "2026-11-11" });
    expect(periodoDe("90", "2026-11-11").inicio).toBe("2026-08-14");
    expect(periodoDe("tudo", "2026-11-11")).toEqual({ inicio: null, fim: "2026-11-11" });
  });

  it("orçamentos antigos sem venda, fora rascunhos e cancelados", () => {
    const lista = [
      { id: "a1", situacao: "enviado" },
      { id: "a2", situacao: "rascunho" },
      { id: "a3", situacao: "recusado" },
      { id: "a4", situacao: "aprovado" },
    ];
    expect(orcamentosSemVenda(lista, [{ orcamentoId: "a4" }]).map((o) => o.id)).toEqual(["a1"]);
  });
});

describe("sinal do orçamento", () => {
  it("em reais ou porcentagem sobre o total com desconto", () => {
    const o = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "200" }], { desconto: "100", cobrarSinal: true, sinal: { tipo: "percentual", valor: "30" } });
    expect(valorSinal(o)).toBe(3000n);
    expect(sinalParaTexto(o.sinal)).toBe("30");
    const r = orcamento([{ descricao: "Vaso", quantidade: "1", preco: "200" }], { cobrarSinal: true, sinal: { tipo: "reais", valor: "50,00" } });
    expect(valorSinal(r)).toBe(5000n);
    expect(sinalParaTexto(r.sinal)).toBe("50,00");
    expect(valorSinal({ ...r, cobrarSinal: false })).toBe(0n);
    expect(() => orcamento([{ descricao: "V", quantidade: "1", preco: "1" }], { sinal: { tipo: "percentual", valor: "150" } })).toThrow(/100%/);
  });

  it("número escolhido precisa ser único e a numeração pode começar em outro valor", () => {
    const existentes = [{ id: "outro-orc-1", numero: 40592 }];
    const o = montarOrcamento({ itens: [{ descricao: "V", quantidade: "1", preco: "1" }], proximoNumero: 40000 }, { id: ID(1), existentes, agora });
    expect(o.numero).toBe(40593);
    const n = montarOrcamento({ itens: [{ descricao: "V", quantidade: "1", preco: "1" }], proximoNumero: 50000 }, { id: ID(1), existentes, agora });
    expect(n.numero).toBe(50000);
    expect(() => montarOrcamento({ itens: [{ descricao: "V", quantidade: "1", preco: "1" }], numero: "40592" }, { id: ID(1), existentes, agora })).toThrow(/Já existe/);
  });
});

describe("divisão do pagamento entre formas", () => {
  const vendaBase = () => ({
    id: "venda-0001",
    descricao: "Teste",
    cliente: "",
    data: "2026-11-11",
    valorCentavos: "10000",
    freteCentavos: "0",
    custoCentavos: null,
    itens: [],
    pagamentos: [],
    producao: "em-producao",
    criadoEm: "2026-11-11T10:00:00.000Z",
    atualizadoEm: "2026-11-11T10:00:00.000Z",
  });

  it("guarda o valor de cada forma quando a soma bate", () => {
    const v = fin.registrarPagamento(vendaBase(), { valor: "100", formas: ["dinheiro", "pix"], divisao: [{ forma: "pix", valor: "70" }, { forma: "dinheiro", valor: "30" }] }, { id: "pag-00001" });
    expect(v.pagamentos).toHaveLength(1);
    expect(v.pagamentos[0].divisao).toEqual([{ forma: "pix", valorCentavos: "7000" }, { forma: "dinheiro", valorCentavos: "3000" }]);
    expect(fin.situacaoVenda(v)).toBe("quitado");
  });

  it("sinal de R$ 30 dividido: soma R$ 30 e os R$ 70 continuam pendentes", () => {
    const v = fin.registrarPagamento(vendaBase(), { valor: "30", formas: ["pix", "dinheiro"], divisao: [{ forma: "pix", valor: "20" }, { forma: "dinheiro", valor: "10" }] }, { id: "pag-00001" });
    expect(fin.restante(v)).toBe(7000n);
    expect(fin.situacaoVenda(v)).toBe("parcial");
  });

  it("recusa divisão que não bate ou que falta", () => {
    const pag = (divisao) => () => fin.registrarPagamento(vendaBase(), { valor: "100", formas: ["pix", "dinheiro"], divisao }, { id: "pag-00001" });
    expect(pag([{ forma: "pix", valor: "70" }, { forma: "dinheiro", valor: "20" }])).toThrow(/soma R\$ 90,00/);
    expect(pag(undefined)).toThrow(/Distribua/);
    expect(pag([{ forma: "pix", valor: "100" }])).toThrow(/Dinheiro/);
  });

  it("uma forma só não precisa de divisão", () => {
    const v = fin.registrarPagamento(vendaBase(), { valor: "100", formas: ["pix"] }, { id: "pag-00001" });
    expect(v.pagamentos[0].divisao).toBeUndefined();
  });

  it("orçamento finalizado com sinal dividido grava um pagamento só", () => {
    const o = {
      id: "orc-00000001", numero: 1, cliente: null, itens: [{ descricao: "A", quantidade: 1, precoUnitarioCentavos: "10000" }],
      descontoCentavos: "0", freteCentavos: "0",
    };
    const v = fin.sincronizarVendaDoOrcamento(o, null, {
      recebidoTotalCentavos: "3000", formas: ["pix", "dinheiro"], divisao: [{ forma: "pix", valor: "15" }, { forma: "dinheiro", valor: "15" }],
      idPagamento: "pag-00001", idVenda: "venda-0001",
    });
    expect(v.pagamentos).toHaveLength(1);
    expect(v.pagamentos[0].divisao.map((d) => d.valorCentavos)).toEqual(["1500", "1500"]);
    // Confirmar de novo com o mesmo total não duplica.
    const de_novo = fin.sincronizarVendaDoOrcamento(o, v, { recebidoTotalCentavos: "3000", formas: ["pix"], idPagamento: "pag-00002" });
    expect(de_novo.pagamentos).toHaveLength(1);
  });
});

describe("PDV", () => {
  const { montarVendaPdv, cancelarVendaPdv, proximoNumeroPdv, vendasValidas, CLIENTE_ANONIMO, resumoFinanceiro } = fin;
  const ID = "11111111-2222-3333-4444-555555555555";
  const PG = "22222222-2222-3333-4444-555555555555";
  const PID = "33333333-2222-3333-4444-555555555555";
  const itens = [
    { produtoId: PID, descricao: "Chaveiro", quantidade: 3, precoUnitarioCentavos: "1500", custoUnitarioCentavos: "400" },
    { descricao: "Gravação avulsa", quantidade: 1, preco: "10,00" },
  ];
  const base = { id: ID, idPagamento: PG, numero: 7, hoje: "2026-11-30", agora: "2026-11-30T15:00:00.000Z" };

  it("paga na hora: total com desconto, entregue, sem cliente vira não identificado", () => {
    const v = montarVendaPdv({ itens, desconto: "5", formas: ["dinheiro"] }, base);
    expect(v).toMatchObject({ descricao: "Venda PDV #0007", cliente: CLIENTE_ANONIMO, valorCentavos: "5000", descontoCentavos: "500", producao: "entregue", origem: "pdv", pdvNumero: 7 });
    expect(v.custoCentavos).toBeNull(); // o item avulso não tem custo
    expect(v.pagamentos).toEqual([{ id: PG, data: "2026-11-30", valorCentavos: "5000", formas: ["dinheiro"] }]);
    expect(v.itens[0].produtoId).toBe(PID);
  });

  it("a receber fica sem pagamento; divisão precisa somar o total", () => {
    const v = montarVendaPdv({ itens: [itens[0]], cliente: "Ana", aReceber: true }, base);
    expect(v.pagamentos).toEqual([]);
    expect(v.custoCentavos).toBe("1200");
    expect(resumoFinanceiro([v], [], { inicio: null, fim: "2026-11-30" }).aReceber).toBe(4500n);
    const dividida = montarVendaPdv({ itens: [itens[0]], formas: ["pix", "dinheiro"], divisao: [{ forma: "pix", valor: "20" }, { forma: "dinheiro", valor: "25" }] }, base);
    expect(dividida.pagamentos[0].divisao).toHaveLength(2);
    expect(() => montarVendaPdv({ itens: [itens[0]], formas: ["pix", "dinheiro"], divisao: [{ forma: "pix", valor: "20" }, { forma: "dinheiro", valor: "5" }] }, base)).toThrow(/divisão soma/);
  });

  it("recusa carrinho vazio, sem forma, desconto maior que o total", () => {
    expect(() => montarVendaPdv({ itens: [], formas: ["pix"] }, base)).toThrow(/pelo menos um item/);
    expect(() => montarVendaPdv({ itens, formas: [] }, base)).toThrow(/forma de pagamento/);
    expect(() => montarVendaPdv({ itens, desconto: "100", formas: ["pix"] }, base)).toThrow(/desconto/);
  });

  it("número segue a sequência; cancelar só hoje e sai das contas", () => {
    const v = montarVendaPdv({ itens, formas: ["pix"] }, base);
    expect(proximoNumeroPdv([v, { pdvNumero: 3 }, {}])).toBe(8);
    expect(() => cancelarVendaPdv(v, { hoje: "2026-12-01" })).toThrow(/feita hoje/);
    const c = cancelarVendaPdv(v, { hoje: "2026-11-30" });
    expect(c.cancelada).toBe(true);
    expect(vendasValidas([c, v], [])).toEqual([v]);
    expect(() => cancelarVendaPdv(c, { hoje: "2026-11-30" })).toThrow(/já foi cancelada/);
  });
});
