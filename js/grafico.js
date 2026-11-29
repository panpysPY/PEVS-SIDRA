// Funções de apresentação dos dados recebidos da API SIDRA.

let graficoEvolucao = null;
let graficoDistribuicao = null;

const formatadorNumero = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 2
});

function formatarNumero(valor) {
  return formatadorNumero.format(valor);
}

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

function criarGraficos(
  dados,
  variavel,
  produtoSelecionado,
  todosOsDados = dados
) {
  const canvasEvolucao = document.getElementById("grafico-evolucao");
  const canvasDistribuicao = document.getElementById("grafico-distribuicao");

  if (
    !canvasEvolucao ||
    !canvasDistribuicao ||
    typeof Chart === "undefined"
  ) {
    throw new Error(
      "Chart.js ou os elementos dos gráficos não foram encontrados."
    );
  }

  destruirGraficos();

  // Para a série temporal, usa o produto escolhido;
  // sem produto, usa a linha Total.
  let serie = dados;

  if (produtoSelecionado) {
    serie = dados.filter(
      item => item.codigoProduto === produtoSelecionado
    );
  } else {
    const totais = dados.filter(
      item => item.produto.toLowerCase() === "total"
    );

    if (totais.length) {
      serie = totais;
    }
  }

  const porAno = new Map();

  serie.forEach(item => {
    const chave = item.ano;

    if (!porAno.has(chave)) {
      porAno.set(chave, item.valor);
    }
  });

  const anos = [...porAno.keys()].sort(
    (a, b) => Number(a) - Number(b)
  );

  const unidade = serie[0]?.unidade || "";

  graficoEvolucao = new Chart(canvasEvolucao, {
    type: "line",

    data: {
      labels: anos,

      datasets: [{
        label: `${
          variavel === "valor"
            ? "Valor da produção"
            : "Quantidade produzida"
        }${unidade ? ` (${unidade})` : ""}`,

        data: anos.map(ano => porAno.get(ano)),

        borderColor: "#1351B4",
        backgroundColor: "rgba(19, 81, 180, 0.12)",

        fill: true,
        tension: 0.28,
        pointRadius: 3,
        pointHoverRadius: 5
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
            label: context =>
              `${context.dataset.label}: ${formatarNumero(context.parsed.y)}`
          }
        }
      },

      scales: {
        y: {
          beginAtZero: true,

          ticks: {
            callback: value => formatarNumero(value)
          }
        }
      }
    }
  });

  // O gráfico de distribuição usa apenas o ano mais recente da consulta.
  // Remove "Total" e categorias-pai para evitar dupla contagem.

  // A distribuição é calculada pelo valor da produção,
  // pois as quantidades podem estar em unidades diferentes
  // (toneladas, m³, kg etc.).

  const dadosValor = todosOsDados.filter(item =>
    item.tipoVariavel === "valor" &&
    (
      !produtoSelecionado ||
      item.codigoProduto === produtoSelecionado
    )
  );

  const anosValor = dadosValor
    .map(item => item.ano)
    .sort((a, b) => Number(a) - Number(b));

  const ultimoAnoValor = anosValor[anosValor.length - 1];

  const doUltimoAno = dadosValor.filter(item =>
    item.ano === ultimoAnoValor &&
    item.produto.toLowerCase() !== "total"
  );

  const nomes = doUltimoAno.map(item => item.produto);

  const folhas = doUltimoAno.filter(item => {
    const nome = item.produto.trim();

    const prefixo = nome.match(/^(\d+(?:\.\d+)*)\s*-/);

    if (!prefixo) {
      return true;
    }

    const codigo = prefixo[1];

    return !nomes.some(outro => {
      if (outro === nome) {
        return false;
      }

      const outroCodigo = outro.trim().match(/^(\d+(?:\.\d+)*)\s*-/);

      return outroCodigo &&
        outroCodigo[1].startsWith(codigo + ".");
    });
  });

  const distribuicao = folhas
    .filter(item => item.valor > 0)
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 10);

  graficoDistribuicao = new Chart(canvasDistribuicao, {
    type: "doughnut",

    data: {
      labels: distribuicao.map(item => item.produto),

      datasets: [{
        data: distribuicao.map(item => item.valor),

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

        borderWidth: 2,
        borderColor: "#FFFFFF"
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
            label: context =>
              `${context.label}: ${formatarNumero(context.parsed)}`
          }
        }
      }
    }
  });

  document.getElementById("subtitulo-evolucao").textContent =
    produtoSelecionado
      ? "Evolução do produto selecionado"
      : "Evolução do total informado pelo IBGE";

  document.getElementById("subtitulo-distribuicao").textContent =
    ultimoAnoValor
      ? `Participação no valor da produção em ${ultimoAnoValor} (até 10 itens)`
      : "Valor da produção indisponível para a seleção";

  document.getElementById("tag-periodo").textContent =
    anos.length
      ? `${anos[0]}–${anos[anos.length - 1]}`
      : "Sem período";
}

function preencherTabela(dados) {
  const corpo = document.getElementById("corpo-resultados");

  corpo.replaceChildren();

  if (!dados.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");

    td.colSpan = 6;
    td.className = "vazio";

    td.textContent =
      "A consulta não retornou registros para os filtros selecionados.";

    tr.appendChild(td);
    corpo.appendChild(tr);

  } else {
    dados.forEach(item => {
      const tr = document.createElement("tr");

      [
        item.ano,
        item.localidade,
        item.produto,
        item.nomeVariavel,
        formatarNumero(item.valor),
        item.unidade
      ].forEach(texto => {
        const td = document.createElement("td");

        td.textContent = texto ?? "";

        tr.appendChild(td);
      });

      corpo.appendChild(tr);
    });
  }

  document.getElementById("total-resultados").textContent =
    `${dados.length} ${
      dados.length === 1 ? "registro" : "registros"
    }`;
}