// Programa Ferramentas 3D. Copyright (c) 2026 Pedro Henrique Marques Silva. Todos os direitos reservados.
// Uso, cópia, modificação ou distribuição sem autorização escrita do autor são proibidos. Ver LICENSE.
// Ponte entre a tela e o processo principal. A tela só enxerga estas funções.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("atualizacao", {
  verificar: () => ipcRenderer.invoke("atualizacao:verificar"),
  // funcao({ versao }) é chamada uma vez quando a versão nova termina de baixar.
  aoFicarPronta: (funcao) => {
    ipcRenderer.on("atualizacao:pronta", (_e, dados) => funcao(dados));
    return ipcRenderer.invoke("atualizacao:ouvir");
  },
  instalar: () => ipcRenderer.invoke("atualizacao:instalar"),
});

const cadastro = (nome) => ({
  listar: () => ipcRenderer.invoke(`${nome}:listar`),
  salvar: (valores, id) => ipcRenderer.invoke(`${nome}:salvar`, valores, id ?? null),
  excluir: (id) => ipcRenderer.invoke(`${nome}:excluir`, id),
});

contextBridge.exposeInMainWorld("arquivos", {
  salvarCopias: (lista) => ipcRenderer.invoke("arquivos:salvar-copias", lista),
  abrirPasta: (caminho) => ipcRenderer.invoke("arquivos:abrir-pasta", caminho),
});

contextBridge.exposeInMainWorld("stl", {
  printables: (termo, pagina) => ipcRenderer.invoke("stl:printables", termo, pagina ?? 1),
  miniatura: (url) => ipcRenderer.invoke("stl:miniatura", url),
});

contextBridge.exposeInMainWorld("imagens", {
  heicParaRgba: (bytes) => ipcRenderer.invoke("imagens:heic", bytes),
});

contextBridge.exposeInMainWorld("modelos", {
  lerCopo: (id, original = false) => ipcRenderer.invoke("copos:ler", id, original),
  lerCopoMultipartes: id => ipcRenderer.invoke("copos:multipartes", id),
  lerFonte: (nome) => ipcRenderer.invoke("fontes:ler", nome),
  lerMotor: () => ipcRenderer.invoke("modelos:wasm"),
  salvar: (bytes, nome, extensao) => ipcRenderer.invoke("modelos:salvar", bytes, nome, extensao),
  gravar: (bytes, nome, extensao) => ipcRenderer.invoke("modelos:gravar", bytes, nome, extensao),
  mostrar: (caminho) => ipcRenderer.invoke("modelos:mostrar", caminho),
});

contextBridge.exposeInMainWorld("fatiador", {
  detectar: () => ipcRenderer.invoke("fatiador:detectar"),
  procurar: () => ipcRenderer.invoke("fatiador:procurar"),
  nomes: () => ipcRenderer.invoke("fatiador:nomes"),
  icone: (caminho) => ipcRenderer.invoke("fatiador:icone", caminho),
  abrir: (bytes, nome, extensao) => ipcRenderer.invoke("fatiador:abrir", bytes ?? null, nome ?? null, extensao ?? null),
});

contextBridge.exposeInMainWorld("conta", {
  estado: () => ipcRenderer.invoke("conta:estado"),
  entrar: (email, senha) => ipcRenderer.invoke("conta:entrar", email, senha),
  criar: (email, senha) => ipcRenderer.invoke("conta:criar", email, senha),
  google: () => ipcRenderer.invoke("conta:google"),
  esqueci: (email) => ipcRenderer.invoke("conta:esqueci", email),
  sincronizar: () => ipcRenderer.invoke("conta:sincronizar"),
  modoPdv: (ligado) => ipcRenderer.invoke("conta:modo-pdv", ligado),
  sair: () => ipcRenderer.invoke("conta:sair"),
  // funcao({ nomes, estado }): dados que desceram da nuvem e a situação da sincronização.
  aoMudar: (funcao) => ipcRenderer.on("conta:mudou", (_e, aviso) => funcao(aviso)),
});

contextBridge.exposeInMainWorld("drive", {
  estado: () => ipcRenderer.invoke("drive:estado"),
  usar: () => ipcRenderer.invoke("drive:usar"),
  baixar: () => ipcRenderer.invoke("drive:baixar"),
});

contextBridge.exposeInMainWorld("backup", {
  resumo: () => ipcRenderer.invoke("backup:resumo"),
  exportar: () => ipcRenderer.invoke("backup:exportar"),
  escolher: (arquivo) => ipcRenderer.invoke("backup:escolher", arquivo ? webUtils.getPathForFile(arquivo) : undefined),
  escolherAutomatico: (nome) => ipcRenderer.invoke("backup:escolher-automatico", nome),
  restaurar: () => ipcRenderer.invoke("backup:restaurar"),
});

contextBridge.exposeInMainWorld("dados", {
  clientes: cadastro("clientes"),
  favoritos: cadastro("favoritos"),
  projetos: cadastro("projetos"),
  etiquetas: (pedido) => ipcRenderer.invoke("etiquetas:pdf", pedido),
  filamentos: {
    ...cadastro("filamentos"),
    descontar: (id, gramas) => ipcRenderer.invoke("filamentos:descontar", id, gramas),
    descontarVarios: (lista) => ipcRenderer.invoke("filamentos:descontarVarios", lista),
    pesar: (id, balancaG, carretelG) => ipcRenderer.invoke("filamentos:pesar", id, balancaG, carretelG),
    abrirRoloNovo: (id) => ipcRenderer.invoke("filamentos:abrirRoloNovo", id),
    posicionar: (id, posicao) => ipcRenderer.invoke("filamentos:posicionar", id, posicao),
  },
  orcamentos: {
    ...cadastro("orcamentos"),
    pdf: (id) => ipcRenderer.invoke("orcamentos:pdf", id),
    pdfVersoes: (id) => ipcRenderer.invoke("orcamentos:pdf-versoes", id),
    comPdf: () => ipcRenderer.invoke("orcamentos:com-pdf"),
    whatsapp: (id) => ipcRenderer.invoke("orcamentos:whatsapp", id),
    reciboGerar: (vendaId, pagamentoId, opcoes) => ipcRenderer.invoke("recibos:gerar", vendaId, pagamentoId, opcoes),
    reciboWhatsapp: (vendaId, pagamentoId, opcoes) => ipcRenderer.invoke("recibos:whatsapp", vendaId, pagamentoId, opcoes),
    situacao: (id, situacao) => ipcRenderer.invoke("orcamentos:situacao", id, situacao),
    cancelar: (id) => ipcRenderer.invoke("orcamentos:cancelar", id),
    reativar: (id) => ipcRenderer.invoke("orcamentos:reativar", id),
    vencer: () => ipcRenderer.invoke("orcamentos:vencer"),
  },
  impressoes: {
    listar: () => ipcRenderer.invoke("impressoes:listar"),
    salvar: (valores, id) => ipcRenderer.invoke("impressoes:salvar", valores, id ?? null),
    adicionar: (novo) => ipcRenderer.invoke("impressoes:adicionar", novo),
    excluir: (id) => ipcRenderer.invoke("impressoes:excluir", id),
    ler: (id) => ipcRenderer.invoke("impressoes:ler", id),
    imprimi: (id, hoje) => ipcRenderer.invoke("impressoes:imprimi", id, hoje),
    fatiador: (id) => ipcRenderer.invoke("impressoes:fatiador", id),
  },
  teste: {
    recriar: () => ipcRenderer.invoke("teste:recriar"),
    limpar: () => ipcRenderer.invoke("teste:limpar"),
  },
  rascunho: {
    ler: () => ipcRenderer.invoke("rascunho:ler"),
    salvar: (dados) => ipcRenderer.invoke("rascunho:salvar", dados),
  },
  financeiro: {
    listar: () => ipcRenderer.invoke("financeiro:listar"),
    salvarVenda: (valores, id) => ipcRenderer.invoke("financeiro:salvar-venda", valores, id ?? null),
    excluirVenda: (id) => ipcRenderer.invoke("financeiro:excluir-venda", id),
    pagamento: (id, pagamento) => ipcRenderer.invoke("financeiro:pagamento", id, pagamento),
    venderPdv: (valores) => ipcRenderer.invoke("financeiro:vender-pdv", valores),
    cancelarPdv: (id) => ipcRenderer.invoke("financeiro:cancelar-pdv", id),
    producao: (id, producao) => ipcRenderer.invoke("financeiro:producao", id, producao),
    sincronizar: (orcamentoId, resposta) => ipcRenderer.invoke("financeiro:sincronizar", orcamentoId, resposta),
    vincular: (orcamentoId, vendaId) => ipcRenderer.invoke("financeiro:vincular", orcamentoId, vendaId),
    salvarDespesa: (valores, id) => ipcRenderer.invoke("financeiro:salvar-despesa", valores, id ?? null),
    excluirDespesa: (id) => ipcRenderer.invoke("financeiro:excluir-despesa", id),
  },
  abrirPasta: () => ipcRenderer.invoke("dados:abrir-pasta"),
  pastas: {
    listar: () => ipcRenderer.invoke("pastas:listar"),
    abrir: (tipo) => ipcRenderer.invoke("pastas:abrir", tipo),
    mudar: (tipo, padrao = false) => ipcRenderer.invoke("pastas:mudar", tipo, padrao),
  },
  config: {
    ler: () => ipcRenderer.invoke("config:ler"),
    salvar: (alteracao) => ipcRenderer.invoke("config:salvar", alteracao),
  },
  produtos: {
    listar: () => ipcRenderer.invoke("produtos:listar"),
    salvar: (valores, id) => ipcRenderer.invoke("produtos:salvar", valores, id ?? null),
    excluir: (id) => ipcRenderer.invoke("produtos:excluir", id),
    exportar: () => ipcRenderer.invoke("produtos:exportar"),
    importarAbrir: () => ipcRenderer.invoke("produtos:importar-abrir"),
    importarAplicar: (escolha) => ipcRenderer.invoke("produtos:importar-aplicar", escolha),
  },
});
