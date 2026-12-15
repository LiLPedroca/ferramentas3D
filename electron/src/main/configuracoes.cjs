// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Serviço de configurações: ler e alterar, validando no processo principal.
"use strict";

const { Documento } = require("./armazenamento.cjs");
const { aplicarAlteracao, normalizarGravado } = require("../core/configuracoes.cjs");
const { ErroValidacao } = require("../core/validacao.cjs");
const { marcarDatas } = require("../core/sincronizacao.cjs");

function criarServicoConfiguracoes(pasta) {
  const documento = new Documento(pasta, "configuracoes");
  return {
    documento,
    async ler() {
      return normalizarGravado(await documento.ler());
    },
    salvar(alteracao) {
      return documento.alterarValor(async (atual) => {
        const novo = aplicarAlteracao(atual, alteracao);
        // Quando cada configuração da conta mudou aqui: na nuvem vale a mudança mais nova.
        const datasNuvem = marcarDatas(normalizarGravado(atual), novo, atual?.datasNuvem);
        // Mantém campos que esta versão não conhece (vindos de versões futuras).
        return { novo: { ...atual, ...novo, datasNuvem }, resultado: novo };
      });
    },
  };
}

async function responderConfig(promessa) {
  try {
    return { ok: true, dados: await promessa };
  } catch (erro) {
    const mensagem = erro instanceof ErroValidacao ? erro.message : `Não foi possível concluir: ${erro.message}`;
    return { ok: false, erro: mensagem };
  }
}

module.exports = { criarServicoConfiguracoes, responderConfig };
