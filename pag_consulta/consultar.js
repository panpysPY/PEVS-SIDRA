
"use strict";

// ======================================================
// CONFIGURAÇÃO DAS TABELAS
// ======================================================

const TABELAS_PEVS = {
    1: {
        id: 289,
        nome: "Extração vegetal",
        classificacao: 193,
        variavelQuantidade: 144,
        variavelValor: 145
    },
    2: {
        id: 291,
        nome: "Silvicultura",
        classificacao: 194,
        variavelQuantidade: 142,
        variavelValor: 143
    }
};

const API_SIDRA = "https://apisidra.ibge.gov.br/values";

const NIVEIS_TERRITORIAIS = {
    BR: { nivel: 1, localidade: "1" },
    GR: { nivel: 2, localidade: "all" },
    UF: { nivel: 3, localidade: "all" },
    ME: { nivel: 8, localidade: "all" },
    MI: { nivel: 9, localidade: "all" },
    MU: { nivel: 6, localidade: "all" }
};

let cardSelecionado = 1;
let dadosAtuais = [];
let configuracaoAtual = null;

// ======================================================
// FILTROS
// ======================================================

function obterPainelAtivo() {
    return document.getElementById(
        `filtros-tabela-${cardSelecionado}`
    );
}

function obterFiltros() {
    const painel = obterPainelAtivo();

    if (!painel) {
        throw new Error("Painel de filtros não encontrado.");
    }

    const selects = painel.querySelectorAll("select");

    return {
        painel,
        produto: selects[0] || null,
        ano: selects[1] || null,
        territorio: selects[2] || null,
        variavel: selects[3] || null,
        botao: painel.querySelector(".botao-consultar")
    };
}

// ======================================================
// UTILITÁRIOS
// ======================================================

function normalizarTexto(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function converterValor(valor) {
    if (
        valor === null ||
        valor === undefined ||
        valor === "" ||
        valor === "-" ||
        valor === "..."
    ) {
        return null;
    }

    const numero = Number(String(valor).replace(",", "."));

    return Number.isFinite(numero) ? numero : null;
}

// ======================================================
// MENSAGENS
// ======================================================

function mostrarStatus(mensagem, tipo = "info") {
    const painel = obterPainelAtivo();

    if (!painel) {
        console.log(mensagem);
        return;
    }

    let elemento = painel.querySelector(".mensagem-status");

    if (!elemento) {
        elemento = document.createElement("p");
        elemento.className = "mensagem-status";

        const botao = painel.querySelector(".botao-consultar");

        if (botao) {
            botao.insertAdjacentElement("afterend", elemento);
        } else {
            painel.appendChild(elemento);
        }
    }

    elemento.textContent = mensagem;
    elemento.className = `mensagem-status ${tipo}`;
}

// ======================================================
// PERÍODO
// ======================================================

function obterPeriodo(selectAno) {
    if (!selectAno || selectAno.selectedIndex <= 0) {
        return "last 7";
    }

    const texto = normalizarTexto(
        selectAno.options[selectAno.selectedIndex].textContent
    );

    if (texto.includes("todos os anos")) {
        return "all";
    }

    const resultado = texto.match(/\b(?:19|20)\d{2}\b/);

    return resultado ? resultado[0] : "last 7";
}

// ======================================================
// CABEÇALHO SIDRA
// ======================================================

function localizarColuna(cabecalho, termos) {
    const entradas = Object.entries(cabecalho);

    for (const termo of termos) {
        const procurado = normalizarTexto(termo);

        const encontrada = entradas.find(([chave, descricao]) => {
            return (
                /^D\d+N$/.test(chave) &&
                normalizarTexto(descricao).includes(procurado)
            );
        });

        if (encontrada) {
            return encontrada[0];
        }
    }

    return null;
}

function colunaCodigo(colunaNome) {
    if (!colunaNome) return null;

    const resultado = colunaNome.match(/^D(\d+)N$/);

    return resultado ? `D${resultado[1]}C` : null;
}

// ======================================================
// INTERPRETAR DADOS
// ======================================================

function interpretarDadosSIDRA(resposta) {
    if (!Array.isArray(resposta) || resposta.length < 2) {
        throw new Error("O SIDRA não retornou dados.");
    }

    const cabecalho = resposta[0];

    const colunaAno = localizarColuna(cabecalho, ["Ano"]);

    const colunaVariavel = localizarColuna(cabecalho, ["Variável"]);

    const colunaProduto = localizarColuna(cabecalho, [
        "Tipo de produto extrativo",
        "Tipo de produto da silvicultura",
        "Produto"
    ]);

    const colunaLocalidade = localizarColuna(cabecalho, [
        "Município",
        "Microrregião Geográfica",
        "Mesorregião Geográfica",
        "Unidade da Federação",
        "Grande Região",
        "Brasil"
    ]);

    const colunaCodigoProduto = colunaCodigo(colunaProduto);

    if (!colunaAno || !colunaVariavel) {
        console.error("Cabeçalho SIDRA:", cabecalho);

        throw new Error(
            "Não foi possível identificar as colunas retornadas pelo SIDRA."
        );
    }

    return resposta.slice(1).map(linha => {
        const nomeVariavel = String(linha[colunaVariavel] || "");
        const variavel = normalizarTexto(nomeVariavel);

        let tipoVariavel = "";

        if (variavel.includes("quantidade produzida")) {
            tipoVariavel = "quantidade";
        } else if (variavel.includes("valor da producao")) {
            tipoVariavel = "valor";
        }

        if (!tipoVariavel) return null;

        const valor = converterValor(linha.V);

        if (valor === null) return null;

        return {
            ano: String(linha[colunaAno] || ""),
            localidade: colunaLocalidade
                ? String(linha[colunaLocalidade] || "")
                : "Brasil",
            produto: colunaProduto
                ? String(linha[colunaProduto] || "Total")
                : "Total",
            codigoProduto: colunaCodigoProduto
                ? String(linha[colunaCodigoProduto] || "")
                : "",
            nomeVariavel,
            tipoVariavel,
            valor,
            unidade: ""
        };
    }).filter(Boolean);
}

// ======================================================
// MONTAR URL
// ======================================================

function montarURLConsulta() {
    const filtros = obterFiltros();
    const configuracao = TABELAS_PEVS[cardSelecionado];

    if (!configuracao) {
        throw new Error(
            "Esta tabela ainda não está disponível para consulta."
        );
    }

    const codigoTerritorio = filtros.territorio?.value || "BR";
    const territorio = NIVEIS_TERRITORIAIS[codigoTerritorio];

    if (!territorio) {
        throw new Error("Selecione um território válido.");
    }

    const periodo = obterPeriodo(filtros.ano);

    const variaveis = [
        configuracao.variavelQuantidade,
        configuracao.variavelValor
    ].join(",");

    return (
        `${API_SIDRA}/t/${configuracao.id}` +
        `/n${territorio.nivel}/${territorio.localidade}` +
        `/v/${variaveis}` +
        `/p/${encodeURIComponent(periodo)}` +
        `/c${configuracao.classificacao}/all`
    );
}

// ======================================================
// CONSULTAR API
// ======================================================

async function buscarDadosSIDRA() {
    const url = montarURLConsulta();

    console.log("URL SIDRA:", url);

    const resposta = await fetch(url, {
        headers: {
            Accept: "application/json"
        }
    });

    if (!resposta.ok) {
        throw new Error(
            `Erro HTTP ${resposta.status} ao consultar o SIDRA.`
        );
    }

    const dados = await resposta.json();

    return interpretarDadosSIDRA(dados);
}

// ======================================================
// FILTRO DE PRODUTO
// ======================================================

function produtoCorresponde(codigoSelecionado, nomeProduto, codigoProduto) {
    if (!codigoSelecionado) return true;

    if (
        codigoProduto &&
        codigoProduto === codigoSelecionado
    ) {
        return true;
    }

    const nome = normalizarTexto(nomeProduto);
    const codigo = normalizarTexto(codigoSelecionado);

    return nome === codigo || nome.startsWith(`${codigo} -`);
}

// ======================================================
// APLICAR FILTROS
// ======================================================

function filtrarDados(dados) {
    const filtros = obterFiltros();

    const produtoSelecionado = filtros.produto?.value || "";
    const variavelSelecionada = filtros.variavel?.value || "";

    return dados.filter(item => {
        const correspondeProduto = produtoCorresponde(
            produtoSelecionado,
            item.produto,
            item.codigoProduto
        );

        const correspondeVariavel =
            !variavelSelecionada ||
            item.tipoVariavel === variavelSelecionada;

        return correspondeProduto && correspondeVariavel;
    });
}

// ======================================================
// PREENCHER PRODUTOS SEM APAGAR OPÇÕES ORIGINAIS
// ======================================================

function preencherProdutos(dados) {
    const select = obterFiltros().produto;

    if (!select) return;

    const valorAnterior = select.value;

    const produtos = new Map();

    dados.forEach(item => {
        if (item.codigoProduto && item.produto) {
            produtos.set(item.codigoProduto, item.produto);
        }
    });

    // Preserva todas as opções originais do HTML.
    // Apenas acrescenta opções retornadas pelo SIDRA.
    produtos.forEach((nome, codigo) => {
        const jaExiste = [...select.options].some(opcao => {
            return opcao.value === codigo;
        });

        if (!jaExiste) {
            const opcao = document.createElement("option");

            opcao.value = codigo;
            opcao.textContent = nome;

            select.appendChild(opcao);
        }
    });

    select.value = valorAnterior;
}

// ======================================================
// CONSULTA PRINCIPAL
// ======================================================

async function consultarPEVS() {
    const filtros = obterFiltros();
    const botao = filtros.botao;

    if (!botao) {
        mostrarStatus("Botão de consulta não encontrado.", "erro");
        return;
    }

    const configuracao = TABELAS_PEVS[cardSelecionado];

    if (!configuracao) {
        mostrarStatus(
            "O card Área de silvicultura ainda não possui tabela SIDRA associada.",
            "aviso"
        );
        return;
    }

    if (!filtros.variavel?.value) {
        mostrarStatus(
            "Selecione uma variável antes de consultar.",
            "aviso"
        );
        return;
    }

    botao.disabled = true;
    botao.textContent = "Consultando...";

    try {
        mostrarStatus("Consultando os dados oficiais do IBGE/SIDRA...");

        const todosOsDados = await buscarDadosSIDRA();

        if (!todosOsDados.length) {
            throw new Error("Não foram encontrados registros.");
        }

        preencherProdutos(todosOsDados);

        const dadosFiltrados = filtrarDados(todosOsDados);

        if (!dadosFiltrados.length) {
            throw new Error(
                "Nenhum resultado encontrado para os filtros selecionados."
            );
        }

        configuracaoAtual = configuracao;
        dadosAtuais = dadosFiltrados;

        criarGraficos(
            dadosFiltrados,
            todosOsDados,
            filtros.variavel.value
        );

        preencherTabela(dadosFiltrados);

        const fonte = document.getElementById("status-fonte");
        const detalhe = document.getElementById("status-detalhe");

        if (fonte) {
            fonte.textContent = `IBGE/SIDRA — Tabela ${configuracao.id}`;
        }

        if (detalhe) {
            detalhe.textContent = configuracao.nome;
        }

        mostrarStatus(
            `${dadosFiltrados.length.toLocaleString("pt-BR")} registros encontrados.`,
            "sucesso"
        );

        document.getElementById("resultados-pevs")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (erro) {
        console.error("Erro na consulta:", erro);
        mostrarStatus(erro.message, "erro");

    } finally {
        botao.disabled = false;
        botao.textContent = "Consultar";
    }
}

// ======================================================
// EXPORTAR CSV
// ======================================================

function exportarCSV() {
    if (!dadosAtuais.length) {
        mostrarStatus("Faça uma consulta antes de exportar.", "aviso");
        return;
    }

    const cabecalho = [
        "Ano",
        "Localidade",
        "Produto",
        "Variável",
        "Valor"
    ];

    const linhas = dadosAtuais.map(item => [
        item.ano,
        item.localidade,
        item.produto,
        item.nomeVariavel,
        item.valor
    ]);

    const conteudo = [cabecalho, ...linhas]
        .map(linha =>
            linha.map(valor =>
                `"${String(valor ?? "").replace(/"/g, '""')}"`
            ).join(";")
        )
        .join("\r\n");

    const arquivo = new Blob(
        ["\uFEFF" + conteudo],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(arquivo);
    const link = document.createElement("a");

    link.href = url;
    link.download = `pevs-tabela-${configuracaoAtual.id}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

// ======================================================
// EXPORTAR PDF
// ======================================================

function exportarPDF() {
    if (!dadosAtuais.length) {
        mostrarStatus("Faça uma consulta antes de exportar.", "aviso");
        return;
    }

    window.print();
}

// ======================================================
// SELECIONAR TABELA
// ======================================================

function selecionarTabela(card) {
    document.querySelectorAll(".tabela-opcao").forEach(item => {
        item.classList.remove("ativa");
    });

    card.classList.add("ativa");

    cardSelecionado = Number(card.dataset.tabela);

    document.querySelectorAll(".tabela-filtros").forEach(painel => {
        painel.classList.remove("ativa");
    });

    const painel = obterPainelAtivo();

    if (painel) {
        painel.classList.add("ativa");
    }

    const identificacao = document.getElementById("identificacao-tabela");
    const titulo = document.getElementById("titulo-filtros");

    const configuracao = TABELAS_PEVS[cardSelecionado];

    if (identificacao) {
        identificacao.textContent = configuracao
            ? `TABELA ${configuracao.id}`
            : "TABELA 3";
    }

    if (titulo) {
        titulo.textContent = configuracao
            ? `Filtros — ${configuracao.nome}`
            : "Filtros — Área de silvicultura";
    }

    dadosAtuais = [];
    configuracaoAtual = null;

    destruirGraficos();
    preencherTabela([]);

    mostrarStatus(
        configuracao
            ? `Tabela ${configuracao.id} selecionada.`
            : "Esta opção ainda não possui integração com o SIDRA."
    );
}

// ======================================================
// INICIALIZAÇÃO
// ======================================================

document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".tabela-opcao").forEach(card => {
        card.addEventListener("click", () => {
            selecionarTabela(card);
        });
    });

    document.querySelectorAll(".botao-consultar").forEach(botao => {
        botao.addEventListener("click", evento => {
            evento.preventDefault();
            consultarPEVS();
        });
    });

    document.getElementById("exportar-resultados")
        ?.addEventListener("click", exportarCSV);

    document.getElementById("exportar-pdf")
        ?.addEventListener("click", exportarPDF);

    const primeiroCard = document.querySelector(
        '.tabela-opcao[data-tabela="1"]'
    );

    if (primeiroCard) {
        selecionarTabela(primeiroCard);
    }
});
