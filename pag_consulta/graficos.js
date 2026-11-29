
"use strict";

let graficoEvolucao = null;
let graficoDistribuicao = null;

const formatador = new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 2
});

function formatarNumero(valor) {
    return formatador.format(valor);
}

function normalizarProduto(nome) {
    return String(nome ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

// ======================================================
// DESTRUIR GRÁFICOS
// ======================================================

function destruirGraficos() {
    if (graficoEvolucao) {
        graficoEvolucao.destroy();
        graficoEvolucao = null;
    }

    if (graficoDistribuicao) {
        graficoDistribuicao.destroy();
        graficoDistribuicao = null;
    }
}

// ======================================================
// CRIAR GRÁFICOS
// ======================================================

function criarGraficos(dados, todosOsDados, variavel) {
    const canvasEvolucao = document.getElementById("grafico-evolucao");
    const canvasDistribuicao = document.getElementById("grafico-distribuicao");

    if (typeof Chart === "undefined") {
        throw new Error("Chart.js não foi carregado.");
    }

    if (!canvasEvolucao || !canvasDistribuicao) {
        throw new Error("Os elementos dos gráficos não foram encontrados.");
    }

    destruirGraficos();

    criarGraficoEvolucao(
        canvasEvolucao,
        dados,
        variavel
    );

    criarGraficoDistribuicao(
        canvasDistribuicao,
        todosOsDados
    );
}

// ======================================================
// EVOLUÇÃO
// ======================================================

function criarGraficoEvolucao(canvas, dados, variavel) {
    const registros = dados.filter(item => {
        return item.tipoVariavel === variavel;
    });

    const agrupados = new Map();

    registros.forEach(item => {
        if (!agrupados.has(item.ano)) {
            agrupados.set(item.ano, []);
        }

        agrupados.get(item.ano).push(item);
    });

    const anos = [...agrupados.keys()]
        .sort((a, b) => Number(a) - Number(b));

    const valores = anos.map(ano => {
        const itens = agrupados.get(ano);

        if (variavel === "valor") {
            const semTotal = itens.filter(item => {
                return normalizarProduto(item.produto) !== "total";
            });

            const utilizados = semTotal.length ? semTotal : itens;

            return utilizados.reduce(
                (soma, item) => soma + item.valor,
                0
            );
        }

        // Evita somar quantidades de produtos com unidades diferentes.
        if (itens.length === 1) {
            return itens[0].valor;
        }

        const produtos = new Set(
            itens.map(item => item.produto)
        );

        return produtos.size === 1
            ? itens[0].valor
            : null;
    });

    const titulo = variavel === "valor"
        ? "Valor da produção"
        : "Quantidade produzida";

    graficoEvolucao = new Chart(canvas, {
        type: "line",

        data: {
            labels: anos,

            datasets: [{
                label: titulo,
                data: valores,
                borderColor: "#1351B4",
                backgroundColor: "rgba(19, 81, 180, 0.12)",
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: 4,
                pointHoverRadius: 6,
                spanGaps: false
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                intersect: false,
                mode: "index"
            },

            plugins: {
                legend: {
                    display: true,
                    position: "bottom"
                },

                tooltip: {
                    callbacks: {
                        label: contexto => {
                            if (contexto.parsed.y === null) {
                                return "Selecione um produto para visualizar a quantidade.";
                            }

                            return `${titulo}: ${formatarNumero(contexto.parsed.y)}`;
                        }
                    }
                }
            },

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: valor => formatarNumero(valor)
                    }
                }
            }
        }
    });

    const subtitulo = document.getElementById("subtitulo-evolucao");

    if (subtitulo) {
        subtitulo.textContent = variavel === "valor"
            ? "Evolução do valor da produção"
            : "Evolução da quantidade produzida";
    }
}

// ======================================================
// DISTRIBUIÇÃO
// ======================================================

function criarGraficoDistribuicao(canvas, dados) {
    const registros = dados.filter(item => {
        return (
            item.tipoVariavel === "valor" &&
            normalizarProduto(item.produto) !== "total"
        );
    });

    const subtitulo = document.getElementById("subtitulo-distribuicao");

    if (!registros.length) {
        if (subtitulo) {
            subtitulo.textContent =
                "Não há dados de valor da produção disponíveis.";
        }

        return;
    }

    const anos = registros
        .map(item => Number(item.ano))
        .filter(Number.isFinite);

    if (!anos.length) return;

    const ultimoAno = Math.max(...anos);

    const registrosAno = registros.filter(item => {
        return Number(item.ano) === ultimoAno;
    });

    const produtos = new Map();

    registrosAno.forEach(item => {
        produtos.set(
            item.produto,
            (produtos.get(item.produto) || 0) + item.valor
        );
    });

    const ranking = [...produtos.entries()]
        .filter(([, valor]) => valor > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    if (!ranking.length) return;

    graficoDistribuicao = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels: ranking.map(item => item[0]),

            datasets: [{
                data: ranking.map(item => item[1]),

                backgroundColor: [
                    "#1351B4",
                    "#2670E8",
                    "#168821",
                    "#FFCD07",
                    "#E52207",
                    "#0C326F",
                    "#60A5FA",
                    "#86B98A",
                    "#A78BFA",
                    "#94A3B8"
                ],

                borderColor: "#FFFFFF",
                borderWidth: 2
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    position: "bottom"
                },

                tooltip: {
                    callbacks: {
                        label: contexto => {
                            return `${contexto.label}: ${formatarNumero(contexto.parsed)}`;
                        }
                    }
                }
            }
        }
    });

    if (subtitulo) {
        subtitulo.textContent =
            `Valor da produção por produto — ${ultimoAno}`;
    }
}

// ======================================================
// TABELA DE RESULTADOS
// ======================================================

function preencherTabela(dados) {
    const corpo = document.getElementById("corpo-resultados");

    if (!corpo) return;

    corpo.replaceChildren();

    if (!dados || dados.length === 0) {
        const linha = document.createElement("tr");
        const celula = document.createElement("td");

        celula.colSpan = 4;
        celula.textContent =
            "Nenhum dado encontrado para os filtros selecionados.";

        linha.appendChild(celula);
        corpo.appendChild(linha);

        const total = document.getElementById("total-resultados");

        if (total) {
            total.textContent = "0 registros";
        }

        return;
    }

    const agrupados = new Map();

    dados.forEach(item => {
        const chave = [
            item.ano,
            item.produto,
            item.localidade
        ].join("|");

        if (!agrupados.has(chave)) {
            agrupados.set(chave, {
                ano: item.ano,
                produto: item.produto,
                quantidade: "",
                valor: ""
            });
        }

        const registro = agrupados.get(chave);

        if (item.tipoVariavel === "quantidade") {
            registro.quantidade = formatarNumero(item.valor);
        }

        if (item.tipoVariavel === "valor") {
            registro.valor = formatarNumero(item.valor);
        }
    });

    agrupados.forEach(item => {
        const linha = document.createElement("tr");

        [
            item.ano,
            item.produto,
            item.quantidade,
            item.valor
        ].forEach(valor => {
            const celula = document.createElement("td");

            celula.textContent = valor;

            linha.appendChild(celula);
        });

        corpo.appendChild(linha);
    });

    const total = document.getElementById("total-resultados");

    if (total) {
        total.textContent =
            `${agrupados.size.toLocaleString("pt-BR")} registros`;
    }
}
