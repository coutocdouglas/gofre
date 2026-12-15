// Conferir a fatura fechada: lê o PDF e compara com o que já está lançado. Não altera lançamentos.
(function (global) {
    'use strict';
    // Situação mostrada na tela do cartão. total = soma atual do Gofre no mês.
    function situacao(c, total) {
        if (!c) return 'Ainda não conferida com o PDF.';
        const d = c.conferido_em.slice(8, 10) + '/' + c.conferido_em.slice(5, 7);
        if (Math.abs(total - c.total_gofre) > 0.01) return 'Mudou depois da conferência de ' + d + ': confira de novo.';
        return c.confere ? 'Conferida com o PDF em ' + d + ': os valores batem.' : 'Conferida em ' + d + ': há diferenças.';
    }
    // Mesmo dia em outro mês (dia 31 vira o último dia do mês).
    function noMes(mes, dia, desloca) {
        const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + desloca, 1));
        const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        d.setUTCDate(Math.min(dia, ultimo));
        return d.toISOString().slice(0, 10);
    }
    // Sugere abertura e fechamento da fatura do mês. Nada é gravado sem a pessoa confirmar.
    function sugerirPeriodo(faturas, cartao, mes, fechPdf) {
        const anterior = noMes(mes, 1, -1).slice(0, 7);
        const doMes = m => faturas.filter(f => f.cartao_id === cartao.id && f.mes_fatura === m);
        const salvo = (m, campo) => (doMes(m).find(f => f[campo]) || {})[campo] || '';
        const dia = parseInt(cartao.fechamento, 10) || 0;
        // fechamento de um mês que já passou: o salvo, o dia do cartão ou a última compra à vista
        let ini = salvo(anterior, 'fechamento_dia'), origemIni = 'fatura anterior';
        if (!ini && dia) {
            const venc = parseInt(cartao.vencimento, 10) || 31;
            ini = noMes(anterior, dia, dia < venc ? 0 : -1); origemIni = 'dia de fechamento do cartão';
        }
        if (!ini) {
            ini = doMes(anterior).filter(f => f.data_compra && f.total_parcelas <= 1).map(f => f.data_compra).sort().pop() || '';
            origemIni = 'última compra da fatura anterior (estimativa)';
        }
        let fim = fechPdf || '', origemFim = 'PDF';
        if (!fim) { fim = salvo(mes, 'fechamento_dia'); origemFim = 'período já salvo'; }
        if (!fim && ini) { fim = noMes(ini.slice(0, 7), dia || Number(ini.slice(8)), 1); origemFim = 'um mês após a abertura'; }
        return { inicio: ini, fim: fim, origemInicio: ini ? origemIni : '', origemFim: fim ? origemFim : '' };
    }
    // Compras à vista que sairiam do total da fatura com esse período (mesma regra da tela de Cartões).
    function foraDoPeriodo(faturas, cartaoId, mes, ini, fim) {
        return faturas.filter(f => f.cartao_id === cartaoId && f.mes_fatura === mes && f.data_compra && f.total_parcelas <= 1 &&
            ((ini && f.data_compra < ini) || (fim && f.data_compra > fim)));
    }
    // Aplica as correções numa cópia da lista. dividir(valor, divisaoAntiga, valorAntigo) reparte entre as pessoas.
    function corrigir(faturas, res, acoes, ctx, dividir) {
        let lista = faturas.map(f => Object.assign({}, f));
        acoes.forEach((a, n) => {
            if (a.tipo === 'ajustar') {
                const p = res.diferentes[a.i], f = lista.find(x => x.id === p.gofre.id);
                if (!f) return;
                f.divisao = dividir(p.pdf.valor, f.divisao, f.valor_parcela);
                f.valor_parcela = p.pdf.valor;
            } else if (a.tipo === 'lancar') {
                const l = res.faltando[a.i], s = l.sugestao, ref = lista.find(x => x.cartao_id === ctx.cartaoId && x.mes_fatura === ctx.mes && (x.data_inicio || x.fechamento_dia)) || {};
                const id = 'conf_' + ctx.agora + '_' + n;
                lista.push({ id: id, id_compra_pai: id, cartao_id: ctx.cartaoId, desc: s.nome, data_compra: l.data, mes_fatura: ctx.mes,
                    valor_parcela: l.valor, parcela_atual: l.parcela_atual, total_parcelas: l.total_parcelas, cat_id: s.cat_id, subcat_id: s.subcat_id,
                    divisao: dividir(l.valor, s.divisao_pct.map(d => ({ pessoa_id: d.pessoa_id, valor: d.pct })), 100),
                    data_inicio: ref.data_inicio || '', fechamento_dia: ref.fechamento_dia || '' });
            } else if (a.tipo === 'excluir') {
                lista = lista.filter(x => x.id !== res.sobrando[a.i].id);
            }
        });
        return lista;
    }
    global.ConferenciaPuras = { corrigir: corrigir, situacao: situacao, sugerirPeriodo: sugerirPeriodo, foraDoPeriodo: foraDoPeriodo };
    if (typeof document === 'undefined') return;

    let E = null, raiz = null, lista = null, buscando = false;
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const moeda = v => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const dia = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '—';
    const mesBR = m => m.slice(5) + '/' + m.slice(0, 4);

    function carregar() {
        if (buscando) return;
        buscando = true;
        fetch('/api/importacao/conferencias').then(r => r.json()).then(l => {
            lista = l;
            if (global.renderizarApp) global.renderizarApp();
        }).catch(() => { lista = []; }).finally(() => { buscando = false; });
    }
    function texto(cartaoId, mes, total) {
        if (!lista) { carregar(); return ''; }
        return situacao(lista.find(c => c.cartao_id === cartaoId && c.mes === mes), total);
    }

    function fechar() { raiz.classList.remove('active'); E = null; }
    function abrir(cartaoId) {
        if (!raiz) {
            raiz = document.createElement('div');
            raiz.className = 'imp-overlay';
            raiz.addEventListener('click', ev => {
                const a = ev.target.closest('[data-acao]');
                if (!a || !E) return;
                if (a.dataset.acao === 'fechar') fechar(); else if (a.dataset.acao === 'ler') ler();
                else if (a.dataset.acao === 'outra') { E.res = null; E.periodo = null; E.aplicado = false; desenhar(); }
                else if (a.dataset.acao === 'periodo') aplicarPeriodo();
                else if (a.dataset.acao === 'tudo') resolver(E.res.diferentes.map((_, i) => ({ tipo: 'ajustar', i })).concat(E.res.faltando.map((_, i) => ({ tipo: 'lancar', i }))));
                else if (a.dataset.acao === 'resolver') {
                    const i = Number(a.dataset.i), tipo = a.dataset.tipo;
                    if (tipo !== 'excluir' || global.confirm('Excluir “' + E.res.sobrando[i].descricao + '” desta fatura?')) resolver([{ tipo, i }]);
                }
            });
            raiz.addEventListener('change', ev => {
                if (E && ev.target.dataset.periodo) { E.periodo[ev.target.dataset.periodo] = ev.target.value; E.aplicado = false; desenhar(); }
            });
            raiz.addEventListener('change', ev => { if (E && ev.target.type === 'file') { E.arquivo = ev.target.files[0] || null; E.erro = ''; desenhar(); } });
            document.body.appendChild(raiz);
        }
        const c = db_cartoes.find(x => x.id === cartaoId);
        E = { cartao: c, arquivo: null, senha: false, erro: '', res: null, carregando: false };
        raiz.classList.add('active');
        desenhar();
    }
    // Depois de importar um PDF: abre só a sugestão do período.
    function periodo(cartaoId, mes, fechPdf) {
        abrir(cartaoId);
        E.soPeriodo = true; E.mes = mes; sugestao(fechPdf);
        desenhar();
    }
    async function resolver(acoes) {
        const P = global.ImportacaoPuras;
        const dividir = (valor, div, antigo) => P.dividirValor(valor, P.pctsDe(div, antigo));
        const eu = E;
        db_faturas = corrigir(db_faturas, E.res, acoes, { cartaoId: E.cartao.id, mes: E.mes, agora: Date.now() }, dividir);
        E.res = null; E.carregando = true; desenhar();
        await sincronizarFaturas();
        if (E !== eu) return;
        await comparar();
        E.carregando = false;
        desenhar();
    }
    function botao(acao, i, texto) { return '<button class="imp-btn imp-btn-peq" data-acao="resolver" data-tipo="' + acao + '" data-i="' + i + '">' + texto + '</button>'; }
    function item(titulo, p, dica, acao) {
        return '<div class="imp-regra-item"><div><b>' + esc(titulo) + '</b><div class="imp-mudo imp-peq">' + dia(p.data) +
            (p.total_parcelas > 1 ? ' · parcela ' + p.parcela_atual + '/' + p.total_parcelas : '') + '</div>' + (dica ? '<div class="imp-peq">' + esc(dica) + '</div>' : '') + '</div><b>' + moeda(p.valor) + '</b>' + (acao || '') + '</div>';
    }
    function grupo(titulo, itens) { return itens.length ? '<h3>' + titulo + ' (' + itens.length + ')</h3>' + itens.join('') : ''; }
    function sugestao(fechPdf) { E.periodo = sugerirPeriodo(db_faturas, E.cartao, E.mes, fechPdf); }
    function blocoPeriodo() {
        const p = E.periodo;
        if (!p || !db_faturas.some(f => f.cartao_id === E.cartao.id && f.mes_fatura === E.mes)) return '';
        const fora = foraDoPeriodo(db_faturas, E.cartao.id, E.mes, p.inicio, p.fim);
        const campo = (rotulo, nome, valor, origem) => '<label>' + rotulo + ' <input type="date" data-periodo="' + nome + '" value="' + valor + '"></label>' +
            '<span class="imp-mudo imp-peq">' + (origem ? 'de: ' + origem : '') + '</span>';
        return '<h3>Período da fatura</h3><div class="imp-sec">' + campo('Abertura', 'inicio', p.inicio, p.origemInicio) +
            campo('Fechamento', 'fim', p.fim, p.origemFim) + '</div>' +
            (fora.length ? '<div class="imp-alerta-caixa">Com essas datas, ' + fora.length + (fora.length === 1 ? ' compra sai' : ' compras saem') +
                ' do total: ' + fora.map(f => esc(f.desc) + ' (' + dia(f.data_compra) + ', ' + moeda(f.valor_parcela) + ')').join('; ') + '</div>' : '') +
            (E.aplicado ? '<p class="imp-ok">Período aplicado.</p>' : '<button class="imp-btn" data-acao="periodo">Aplicar período</button>');
    }
    function aplicarPeriodo() {
        const p = E.periodo;
        salvarAbrangenciaFatura(E.cartao.id, E.mes, 'inicio', p.inicio);
        salvarAbrangenciaFatura(E.cartao.id, E.mes, 'fechamento', p.fim);
        E.aplicado = true;
        if (global.renderizarApp) global.renderizarApp();
        desenhar();
    }
    function resultado() {
        const r = E.res;
        return '<div class="imp-resumo-pdf"><div><span class="imp-mudo">Fatura</span><b>' + mesBR(E.mes) + '</b></div>' +
            '<div><span class="imp-mudo">Compras no PDF</span><b>' + moeda(r.total_pdf) + '</b></div>' +
            '<div><span class="imp-mudo">Lançado no Gofre</span><b>' + moeda(r.total_gofre) + '</b></div>' +
            '<div><span class="imp-mudo">Resultado</span><b class="' + (r.confere ? 'imp-ok' : 'imp-alerta') + '">' +
            (r.confere ? 'Os valores batem' : 'Há diferenças') + '</b></div></div>' +
            (r.leitura_ok ? '' : '<div class="imp-alerta-caixa">A soma das linhas lidas não bate com o total impresso no PDF. Confira o PDF à mão.</div>') +
            (r.diferentes.length + r.faltando.length > 1 ? '<button class="imp-btn imp-primario" data-acao="tudo">Corrigir valores e lançar o que falta (' +
                (r.diferentes.length + r.faltando.length) + ')</button>' : '') +
            grupo('Valor diferente', r.diferentes.map((p, i) => item(p.pdf.descricao + ' · no Gofre ' + moeda(p.gofre.valor) + ' (' + p.gofre.descricao + ')', p.pdf,
                'Sugestão: usar o valor do PDF. A divisão entre as pessoas é mantida na mesma proporção.', botao('ajustar', i, 'Usar ' + moeda(p.pdf.valor))))) +
            grupo('Está no PDF e falta lançar', r.faltando.map((p, i) => item(p.descricao, p,
                (p.valor < 0 ? 'Sugestão: lançar o estorno' : 'Sugestão: lançar') + (p.sugestao.base ? ', com a mesma categoria e divisão de “' + p.sugestao.base + '”.' : ', sem categoria.'),
                botao('lancar', i, 'Lançar')))) +
            grupo('Está no Gofre e não está no PDF', r.sobrando.map((p, i) => item(p.descricao, p,
                'O banco não cobrou nesta fatura. Se a compra já acabou, foi antecipada ou lançada em dobro, exclua.', botao('excluir', i, 'Excluir')))) +
            (r.confere ? '' : '<p class="imp-mudo imp-peq">Ctrl+Z desfaz qualquer correção.</p>') +
            (r.iguais.length ? '<details><summary>Conferem (' + r.iguais.length + ')</summary>' +
                r.iguais.map(p => item(p.pdf.descricao + ' = ' + p.gofre.descricao, p.pdf)).join('') + '</details>' : '') +
            blocoPeriodo() +
            '<div class="imp-rodape"><button class="imp-btn" data-acao="outra">Conferir outro PDF</button>' +
            '<button class="imp-btn imp-primario" data-acao="fechar">Fechar</button></div>';
    }
    function formulario() {
        return '<p class="imp-ajuda">Escolha o PDF da fatura fechada. Ele é só lido e <b>nenhum lançamento é alterado</b>.</p>' +
            '<label class="imp-arquivo"><input type="file" accept="application/pdf,.pdf"><span>' +
            esc(E.arquivo ? E.arquivo.name : 'Clique para escolher o arquivo…') + '</span></label>' +
            (E.senha ? '<div class="imp-senha"><label>Senha do PDF</label><input type="password" id="conf-senha" autocomplete="off"></div>' : '') +
            (E.erro ? '<div class="imp-erro">' + esc(E.erro) + '</div>' : '') +
            '<div class="imp-rodape"><button class="imp-btn" data-acao="fechar">Cancelar</button>' +
            '<button class="imp-btn imp-primario" data-acao="ler"' + (E.carregando ? ' disabled' : '') + '>' + (E.carregando ? 'Conferindo…' : 'Conferir') + '</button></div>';
    }
    function desenhar() {
        raiz.innerHTML = '<div class="imp-janela" style="left:10%;top:8%;width:80%;height:84%">' +
            '<div class="imp-topo"><div><h2>Conferir fatura ' + esc(E.cartao.nome) + '</h2></div>' +
            '<div class="imp-botoes-topo"><button class="imp-x" data-acao="fechar" title="Fechar"><svg class="ic"><use href="#i-x"/></svg></button></div></div>' +
            '<div class="imp-corpo">' + (E.soPeriodo ? blocoPeriodo() + '<div class="imp-rodape"><button class="imp-btn" data-acao="fechar">Fechar</button></div>'
                : E.res ? resultado() : formulario()) + '</div></div>';
    }
    async function comparar() {
        const eu = E;
        try {
            const c = await (await fetch('/api/importacao/conferir', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fatura: E.fatura, cartao_id: E.cartao.id, mes_fatura: E.mes, secoes: E.secoes }) })).json();
            if (E !== eu) return;
            if (c.ok) { E.res = c; if (!E.periodo) sugestao(E.fatura.fechamento); carregar(); } else E.erro = c.mensagem;
        } catch (e) { E.erro = 'Não consegui falar com o programa. Tente de novo.'; }
    }
    async function ler() {
        if (!E.arquivo) { E.erro = 'Escolha um arquivo primeiro.'; return desenhar(); }
        const eu = E, campo = document.getElementById('conf-senha');
        const fd = new FormData();
        fd.append('arquivo', E.arquivo);
        if (campo && campo.value) fd.append('senha', campo.value);
        E.carregando = true; E.erro = ''; desenhar();
        try {
            const r = await (await fetch('/api/importacao/ler', { method: 'POST', body: fd })).json();
            if (E !== eu) return;
            if (!r.ok) {
                E.senha = r.erro === 'senha_necessaria' || r.erro === 'senha_incorreta';
                E.erro = r.mensagem || 'Não foi possível ler este PDF.';
            } else {
                // partes do PDF que são deste cartão (ou sem cartão reconhecido); as de outro cartão ficam de fora
                const secoes = [];
                r.fatura.secoes.forEach((s, i) => {
                    const dono = global.ImportacaoPuras.chaveCartaoPadrao(s, r.fatura.emissor, db_cartoes);
                    if (!dono || dono === E.cartao.id) secoes.push(i);
                });
                if (!secoes.length) { E.erro = 'Este PDF parece ser de outro cartão.'; }
                else {
                    E.mes = r.fatura.mes_fatura; E.fatura = r.fatura; E.secoes = secoes;
                    await comparar();
                    if (E !== eu) return;
                }
            }
        } catch (e) { E.erro = 'Não consegui falar com o programa. Tente de novo.'; }
        E.carregando = false;
        desenhar();
    }
    global.Conferencia = { abrir, texto, periodo };
})(typeof window !== 'undefined' ? window : globalThis);
