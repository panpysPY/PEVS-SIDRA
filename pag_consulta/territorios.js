
document.addEventListener("DOMContentLoaded", () => {

    const API = "https://servicodados.ibge.gov.br/api/v1/localidades";

    const seletores = document.querySelectorAll(".seletor-territorio");

    seletores.forEach((seletor, indice) => {

        const container = document.getElementById(
            `subfiltros-territorio-${indice + 1}`
        );

        async function buscar(endpoint) {
            const resposta = await fetch(`${API}/${endpoint}`);

            if (!resposta.ok) {
                throw new Error("Erro ao consultar a API do IBGE");
            }

            return resposta.json();
        }

        function criarCampo(id, titulo, placeholder) {
            const grupo = document.createElement("div");
            grupo.className = "grupo-subfiltro";

            const label = document.createElement("label");
            label.htmlFor = id;
            label.textContent = titulo;

            const select = document.createElement("select");
            select.id = id;
            select.name = id;

            const opcao = document.createElement("option");
            opcao.value = "";
            opcao.textContent = placeholder;

            select.appendChild(opcao);
            grupo.append(label, select);

            container.appendChild(grupo);

            return select;
        }

        function preencher(select, dados, valor, texto) {
            select.innerHTML = '<option value="">Selecione</option>';

            dados.forEach(item => {
                const option = document.createElement("option");
                option.value = valor(item);
                option.textContent = texto(item);
                select.appendChild(option);
            });
        }

        function mostrarErro(mensagem) {
            const aviso = document.createElement("p");
            aviso.className = "aviso-territorial";
            aviso.textContent = mensagem;
            container.appendChild(aviso);
        }

        seletor.addEventListener("change", async () => {

            const nivel = seletor.value;

            // Limpa os campos anteriores
            container.innerHTML = "";
            container.hidden = true;

            // Brasil não precisa de subdivisões
            if (!nivel || nivel === "BR") {
                return;
            }

            container.hidden = false;

            try {

                // GRANDE REGIÃO
                if (nivel === "GR") {

                    const regiao = criarCampo(
                        `regiao-${indice}`,
                        "Grande Região",
                        "Selecione a região"
                    );

                    const regioes = await buscar("regioes");

                    preencher(
                        regiao,
                        regioes,
                        item => item.id,
                        item => item.nome
                    );

                    return;
                }

                // DEMAIS NÍVEIS: PRIMEIRO SELECIONA O ESTADO
                const estado = criarCampo(
                    `estado-${indice}`,
                    "Unidade da Federação",
                    "Selecione o estado"
                );

                const estados = await buscar("estados");

                preencher(
                    estado,
                    estados,
                    item => item.id,
                    item => `${item.nome} (${item.sigla})`
                );

                estado.addEventListener("change", async () => {

                    // Remove os campos dependentes anteriores
                    while (container.children.length > 1) {
                        container.removeChild(container.lastChild);
                    }

                    const estadoId = estado.value;

                    if (!estadoId || nivel === "UF") {
                        return;
                    }

                    try {

                        // MUNICÍPIO
                        if (nivel === "MU") {

                            const municipio = criarCampo(
                                `municipio-${indice}`,
                                "Município",
                                "Selecione o município"
                            );

                            const municipios = await buscar(
                                `estados/${estadoId}/municipios`
                            );

                            preencher(
                                municipio,
                                municipios,
                                item => item.id,
                                item => item.nome
                            );

                            return;
                        }

                        // MESORREGIÃO
                        const mesorregiao = criarCampo(
                            `mesorregiao-${indice}`,
                            "Mesorregião Geográfica",
                            "Selecione a mesorregião"
                        );

                        const mesorregioes = await buscar(
                            `estados/${estadoId}/mesorregioes`
                        );

                        preencher(
                            mesorregiao,
                            mesorregioes,
                            item => item.id,
                            item => item.nome
                        );

                        if (nivel === "ME") {
                            return;
                        }

                        // MICRORREGIÃO
                        mesorregiao.addEventListener("change", async () => {

                            const campoAntigo = document.getElementById(
                                `micro-${indice}`
                            );

                            if (campoAntigo) {
                                campoAntigo.parentElement.remove();
                            }

                            if (!mesorregiao.value) {
                                return;
                            }

                            try {

                                const micro = criarCampo(
                                    `micro-${indice}`,
                                    "Microrregião Geográfica",
                                    "Selecione a microrregião"
                                );

                                const micros = await buscar(
                                    `mesorregioes/${mesorregiao.value}/microrregioes`
                                );

                                preencher(
                                    micro,
                                    micros,
                                    item => item.id,
                                    item => item.nome
                                );

                            } catch (erro) {
                                mostrarErro(
                                    "Não foi possível carregar as microrregiões."
                                );
                            }

                        });

                    } catch (erro) {
                        mostrarErro(
                            "Erro ao carregar as subdivisões territoriais."
                        );
                    }

                });

            } catch (erro) {
                mostrarErro(
                    "Não foi possível carregar os dados do IBGE. Verifique sua conexão."
                );
            }

        });

    });

});
