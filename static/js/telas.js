/* Telas do redesign que só montam HTML a partir dos dados já carregados (Entradas, e as próximas).
   Desenho: docs/design/telas/*.dc.html. Só desenha: gravar, excluir e editar continuam nas funções de sempre (script.js). */
(function (global) {
    'use strict';
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const moeda = (v) => global.formatarMoeda(v);
    const ddmm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
    const hojeIso = () => { const h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); };
    const ICO = (p, w) => '<svg width="' + (w || 15) + '" height="' + (w || 15) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';

    // texto do cartão preto: o que já entrou e o que ainda vem
    function notaEntradas(lista, ym, hoje) {
        if (!lista.length) return 'Nenhuma entrada neste mês.';
        const passadas = lista.filter(t => t.data <= hoje), futuras = lista.filter(t => t.data > hoje).sort((a, b) => a.data.localeCompare(b.data));
        if (ym > hoje.slice(0, 7)) return lista.length + (lista.length === 1 ? ' entrada prevista' : ' entradas previstas') + ' neste mês.';
        const ult = passadas.length ? 'Recebido em ' + ddmm(passadas.map(t => t.data).sort().pop()) + '. ' : '';
        return ult + (futuras.length ? 'Próxima entrada em ' + ddmm(futuras[0].data) + '.' : 'Nenhuma entrada prevista nos próximos dias.');
    }

    // pessoas de uma divisão: "Douglas", "Douglas e Ana", "Douglas, Ana e Bia"
    function listaNomes(nomes) { return nomes.length <= 1 ? (nomes[0] || '—') : nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1]; }
    // categorias sugeridas para um lançamento sem categoria: a de lançamentos com a mesma descrição primeiro, depois as mais usadas
    function sugerirCategorias(item, faturas, max) {
        const uso = {}, igual = {};
        faturas.forEach(f => { if (!f.cat_id) return; uso[f.cat_id] = (uso[f.cat_id] || 0) + 1; if (f.desc === item.desc) igual[f.cat_id] = (igual[f.cat_id] || 0) + 1; });
        const ordem = Object.keys(uso).sort((a, b) => (igual[b] || 0) - (igual[a] || 0) || uso[b] - uso[a]);
        return { ids: ordem.slice(0, max || 3), sugerida: ordem.length && igual[ordem[0]] ? ordem[0] : null };
    }
    function diasAte(deIso, paraIso) { return Math.round((Date.parse(paraIso + 'T12:00:00') - Date.parse(deIso + 'T12:00:00')) / 86400000); }
    global.TelasPuro = { notaEntradas, listaNomes, sugerirCategorias, diasAte };

    if (typeof document === 'undefined') return;

    function entradas(area, ym) {
        const hoje = hojeIso();
        const lista = db.transacoes.filter(t => t.data && t.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data));
        const total = lista.reduce((s, t) => s + (Number(t.valor) || 0), 0);
        const nome = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][Number(ym.slice(5)) - 1];
        const linhas = lista.map(t => {
            const rec = !!t.origem_regra, recebido = t.data <= hoje;
            return '<tr><td>' + ddmm(t.data) + '</td><th scope="row" style="font-weight:500">' + esc(t.desc) + '</th>' +
                '<td><span class="chip peq-chip">' + (rec ? 'Recorrente' : 'Pontual') + '</span></td>' +
                '<td class="' + (recebido ? 'ok' : 'mu') + '">' + (recebido ? 'Recebido' : 'Previsto') + '</td>' +
                '<td style="text-align:right"><button class="val-btn" onclick="Telas.editarValor(this,\'' + t.id + '\',' + t.valor + ')" title="Clique para editar" aria-label="Editar valor de ' + esc(t.desc) + '">' + moeda(t.valor) + '</button></td>' +
                '<td class="acao"><button class="ib mini" onclick="deletarTransacao(\'' + t.id + '\')" aria-label="' + (rec ? 'Remover só este mês' : 'Excluir') + '" title="' + (rec ? 'Remover só este mês' : 'Excluir') + '">' + ICO('<path d="M6 6l12 12M18 6L6 18"/>', 13) + '</button></td></tr>';
        }).join('');
        const regras = (db.regras_fixas || []).map(r => '<div class="row tile"><div><div style="font-weight:600">' + esc(r.desc) + '</div><div class="mu" style="font-size:12px">Todo dia ' + esc(r.dia) + '</div></div>' +
            '<div style="display:flex;gap:10px;align-items:center"><strong style="font-weight:600">' + moeda(r.valor) + '</strong>' +
            '<button class="ib mini" onclick="entAbrirEdicaoRegra(\'' + r.id + '\')" aria-label="Editar regra" title="Editar">' + ICO('<path d="M4 7h10"/><path d="M18 7h2"/><circle cx="16" cy="7" r="2"/><path d="M4 17h2"/><path d="M10 17h10"/><circle cx="8" cy="17" r="2"/>') + '</button>' +
            '<button class="ib mini" onclick="entExcluirRegra(\'' + r.id + '\')" aria-label="Excluir regra" title="Excluir">' + ICO('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/>') + '</button></div></div>').join('')
            || '<p class="mu">Nenhuma regra cadastrada.</p>';
        area.innerHTML = '<div class="ent dc">' +
            '<section class="g hero"><div class="mono">Total do mês</div><div class="row" style="align-items:flex-end"><div class="serif n ent-total">' + moeda(total) + '</div><p class="mu ent-nota">' + esc(global.TelasPuro.notaEntradas(lista, ym, hoje)) + '</p></div></section>' +
            '<section class="g ent-lanc"><div class="ph"><span>Lançamentos</span></div>' + (lista.length ?
                '<table class="t"><thead><tr><th style="width:12%">Data</th><th style="width:32%">Descrição</th><th style="width:16%">Tipo</th><th style="width:14%">Situação</th><th style="width:20%;text-align:right">Valor</th><th style="width:6%"></th></tr></thead><tbody>' + linhas + '</tbody></table>' : '') +
                '<p class="mu" style="margin-top:6px">' + (lista.length ? 'Nenhuma outra entrada em ' + nome + '.' : 'Nenhuma entrada em ' + nome + '.') + '</p></section>' +
            '<section class="g ent-reg"><div class="ph"><span>Regras recorrentes</span><a href="#" onclick="document.getElementById(\'ent-rec-desc\').focus();return false">Nova regra</a></div><div class="sc">' + regras + '</div></section></div>';
    }
    // troca o valor por um campo; ao sair, grava pela função de sempre (editarValorTransacao)
    function editarValor(btn, id, valor) {
        const i = document.createElement('input');
        i.type = 'number'; i.step = '0.01'; i.value = valor; i.className = 'val-edit';
        btn.replaceWith(i); i.focus(); i.select();
        let feito = false;
        const fim = () => { if (feito) return; feito = true; if (parseFloat(i.value) !== valor && !isNaN(parseFloat(i.value))) global.editarValorTransacao(id, i.value); else global.renderizarApp(); };
        i.addEventListener('blur', fim);
        i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = valor; i.blur(); } });
    }

    // ---- Cartão (Cartao.dc.html)
    const est = { cartao: null, escolhas: {} };
    const IC_ARQ = '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z"/><path d="M14 3v5h5"/>';
    function somaFatura(lista) { return lista.reduce((s, f) => s + (Number(f.valor_parcela) || 0), 0); }
    function proximoMes(ym) { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
    const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

    function faturas(area, ym) {
        const cartoes = db_cartoes;
        if (!cartoes.length) { area.innerHTML = '<div class="fat dc"><section class="g" style="grid-column:1/13"><div class="ph"><span>Cartão de Crédito</span></div><p class="mu">Nenhum cartão cadastrado.</p><div><button class="btn" onclick="Telas.novoCartao()">Cadastrar cartão</button></div></section></div>'; return; }
        if (!est.cartao || !cartoes.some(c => c.id === est.cartao)) est.cartao = cartoes[0].id;
        const c = cartoes.find(x => x.id === est.cartao), hoje = hojeIso();
        const doMes = db_faturas.filter(f => f.cartao_id === c.id && f.mes_fatura === ym);
        const ref = doMes.find(f => f.data_inicio || f.fechamento_dia) || {};
        const ini = ref.data_inicio || null, fim = ref.fechamento_dia || null;
        const dentro = doMes.filter(f => !f.data_compra || f.total_parcelas > 1 || (!(ini && f.data_compra < ini) && !(fim && f.data_compra > fim)));
        const fora = doMes.filter(f => f.data_compra && f.total_parcelas <= 1 && ((ini && f.data_compra < ini) || (fim && f.data_compra > fim)));
        const filtro = (typeof filtroFaturaPessoa !== 'undefined' ? filtroFaturaPessoa : {})[c.id] || null;
        const exibir = (filtro ? dentro.filter(t => t.divisao.some(d => d.pessoa_id === filtro)) : dentro).slice()
            .sort((a, b) => (b.total_parcelas > 1) - (a.total_parcelas > 1) || (a.data_compra || '').localeCompare(b.data_compra || ''));
        const total = somaFatura(dentro);
        const paga = global.isPagoFatura(c.id, ym);
        const venc = ym + '-' + String(Math.min(parseInt(c.vencimento, 10) || 1, new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate())).padStart(2, '0');
        const fecha = fim ? ddmm(fim) : (c.fechamento ? String(c.fechamento).padStart(2, '0') + '/' + ym.slice(5) : null);
        const dias = diasAte(hoje, venc);
        const notaVenc = paga ? 'Fatura paga.' : dias > 0 ? 'Vence em ' + ddmm(venc) + ', daqui a ' + dias + (dias === 1 ? ' dia.' : ' dias.') : dias === 0 ? 'Vence hoje (' + ddmm(venc) + ').' : 'Venceu em ' + ddmm(venc) + ', há ' + (-dias) + (dias === -1 ? ' dia.' : ' dias.');

        const chips = cartoes.map(x => '<button class="chip chip-cartao' + (x.id === c.id ? ' on' : '') + '" onclick="Telas.cartao(\'' + x.id + '\')"><i class="pt" style="background:' + esc(x.cor) + '"></i>' + esc(x.nome) + '</button>').join('') +
            '<button class="chip chip-cartao" onclick="Telas.novoCartao()">' + ICO('<path d="M12 5v14M5 12h14"/>', 13) + 'Cartão</button>';

        // pessoas (filtro) e janela da fatura
        const porPessoa = {};
        dentro.forEach(t => t.divisao.forEach(d => porPessoa[d.pessoa_id] = (porPessoa[d.pessoa_id] || 0) + d.valor));
        const pessoas = Object.keys(porPessoa).map(pid => { const p = db_pessoas.find(x => x.id === pid); return '<button class="chip peq-chip' + (filtro === pid ? ' on' : '') + '" onclick="toggleFiltroPessoa(\'' + c.id + '\',\'' + pid + '\')">' + esc(p ? p.nome : '…') + ' · ' + moeda(porPessoa[pid]) + '</button>'; }).join('');
        const barra = '<div class="fat-barra">' + pessoas +
            '<span class="mu peq" style="margin-left:auto">Início</span><input type="date" class="fld mini" value="' + (ini || '') + '" onchange="salvarAbrangenciaFatura(\'' + c.id + '\',\'' + ym + '\',\'inicio\',this.value)">' +
            '<span class="mu peq">Fecha</span><input type="date" class="fld mini" value="' + (fim || '') + '" onchange="salvarAbrangenciaFatura(\'' + c.id + '\',\'' + ym + '\',\'fechamento\',this.value)">' +
            '<button class="btn2 mini" onclick="abrirEstorno(\'' + c.id + '\',\'' + ym + '\')">' + ICO('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', 13) + 'Estorno</button></div>';

        const semCat = doMes.filter(f => !f.cat_id).length;
        const linhas = exibir.map(t => {
            const cat = db_categorias.find(x => x.id === t.cat_id);
            const sub = cat ? cat.subcategorias.find(x => x.id === t.subcat_id) : null;
            const estorno = t.valor_parcela < 0;
            const nomes = listaNomes(t.divisao.map(d => (db_pessoas.find(x => x.id === d.pessoa_id) || {}).nome || 'Pessoa'));
            const tags = (t.fixo ? '<span class="tag">Fixo</span>' : '') + (estorno ? '<span class="tag ok">Estorno</span>' : '');
            return '<tr class="lin" onclick="Telas.acoesLinha(this)"><td>' + (t.data_compra ? ddmm(t.data_compra) : '—') + '</td><th scope="row" style="font-weight:500">' + tags + esc(t.desc) + '</th>' +
                '<td>' + (cat ? esc(cat.nome) + (sub ? ' <span class="mu">· ' + esc(sub.nome) + '</span>' : '') : '<span class="chip peq-chip clas">Classificar</span>') + '</td>' +
                '<td>' + t.parcela_atual + '/' + t.total_parcelas + '</td><td class="mu">' + esc(nomes) + '</td><td class="' + (estorno ? 'ok ' : '') + 'val">' + moeda(t.valor_parcela) + '</td></tr>' +
                '<tr class="acoes" hidden><td colspan="6"><div class="acoes-in"><input type="number" step="0.01" class="fld mini" value="' + Number(t.valor_parcela).toFixed(2) + '" onchange="editarValorFatura(\'' + t.id + '\', this.value)" aria-label="Valor">' +
                '<button class="btn2 mini" onclick="alternarFixoFatura(\'' + t.id + '\')" title="Mostrar (ou tirar) esta dívida na aba Gastos Fixos, sem somar duas vezes">' + (t.fixo ? 'Tirar de fixos' : 'Marcar fixo') + '</button>' +
                '<button class="btn2 mini" onclick="abrirEdicaoFatura(\'' + t.id + '\')">Editar</button><button class="btn2 mini ruim" onclick="deletarFatura(\'' + t.id + '\')">Excluir</button></div></td></tr>';
        }).join('');
        const foraHtml = fora.length ? '<details class="fora"><summary>' + fora.length + (fora.length === 1 ? ' gasto fora' : ' gastos fora') + ' da janela ' + (ini ? ddmm(ini) : '') + (ini && fim ? ' → ' : '') + (fim ? ddmm(fim) : '') + '</summary>' +
            fora.map(t => '<div class="row" style="padding:6px 0"><span>' + esc(t.desc) + ' <span class="mu peq">' + (t.data_compra ? ddmm(t.data_compra) : '') + ' · ' + moeda(t.valor_parcela) + '</span></span><span><button class="btn2 mini" onclick="abrirEdicaoFatura(\'' + t.id + '\')">Editar</button> <button class="btn2 mini ruim" onclick="deletarFatura(\'' + t.id + '\')">Excluir</button></span></div>').join('') + '</details>' : '';

        // próximas faturas: outros cartões neste mês (se abertos) e todos no mês seguinte
        const prox = [];
        cartoes.forEach(x => { if (x.id === c.id) return; const t = somaFatura(db_faturas.filter(f => f.cartao_id === x.id && f.mes_fatura === ym)); if (t > 0 && !global.isPagoFatura(x.id, ym)) prox.push(['Fatura ' + x.nome + ' · ' + ddmm(ym + '-' + String(parseInt(x.vencimento, 10) || 1).padStart(2, '0')), t]); });
        const seg = proximoMes(ym);
        cartoes.forEach(x => { const t = somaFatura(db_faturas.filter(f => f.cartao_id === x.id && f.mes_fatura === seg)); if (t > 0) prox.push([x.nome + ' · ' + MES_NOME[Number(seg.slice(5)) - 1], t]); });
        const proxHtml = prox.length ? prox.map(p => '<div class="row lin2"><span>' + esc(p[0]) + '</span><span class="n2">' + moeda(p[1]) + '</span></div>').join('') : '<p class="mu">Nenhuma fatura a vencer nos próximos meses.</p>';

        // para classificar
        const todas = db_faturas;
        const clas = doMes.filter(f => !f.cat_id).slice(0, 6).map(t => {
            const sug = sugerirCategorias(t, todas, 3);
            const escolha = est.escolhas[t.id] !== undefined ? est.escolhas[t.id] : sug.sugerida;
            const ids = sug.ids.length ? sug.ids : db_categorias.slice(0, 3).map(x => x.id);
            const bt = ids.map(id => { const cat = db_categorias.find(x => x.id === id); return cat ? '<button class="chip peq-chip' + (escolha === id ? ' on' : '') + '" onclick="Telas.escolher(\'' + t.id + '\',\'' + id + '\')">' + esc(cat.nome) + '</button>' : ''; }).join('');
            const cartao = db_cartoes.find(x => x.id === t.cartao_id);
            return '<div class="tile"><div class="row"><b>' + esc(t.desc) + '</b><b class="n2">' + moeda(t.valor_parcela) + '</b></div><div class="mu peq">' + esc(cartao ? cartao.nome : '') + (t.data_compra ? ' · ' + ddmm(t.data_compra) : '') + ' · ' + (sug.sugerida ? 'categoria sugerida' : 'sem sugestão') + '</div><div class="fat-cat">' + bt + '</div></div>';
        }).join('') || '<p class="mu">Tudo classificado neste mês.</p>';

        area.innerHTML = '<div class="fat dc"><div class="fat-chips">' + chips + '</div>' +
            '<section class="g hero fat-hero"><div class="mono">Fatura ' + esc(c.nome) + (fecha ? ' · fechada em ' + fecha : '') + '</div><div class="row" style="align-items:flex-end"><div><div class="serif n ent-total">' + moeda(total) + '</div><p class="mu" style="margin-top:6px">' + notaVenc + '</p><p class="mu peq">' + esc(global.Conferencia ? global.Conferencia.texto(c.id, ym, somaFatura(doMes)) : '') + '</p></div>' +
            '<div class="fat-bt"><button class="btn2 claro" onclick="abrirImportacao()">' + ICO(IC_ARQ, 15) + 'Importar PDF</button><button class="btn2 claro" onclick="Conferencia.abrir(\'' + c.id + '\')">Conferir fatura</button><button class="btn claro" onclick="togglePagoFatura(\'' + c.id + '\',\'' + ym + '\')">' + ICO('<path d="M5 12.5l4.5 4.5L19 7"/>', 15) + (paga ? 'Desmarcar paga' : 'Marcar como paga') + '</button></div></div></section>' +
            '<section class="g fat-compras"><div class="ph"><span>Compras da fatura</span><span class="mono">' + dentro.length + (dentro.length === 1 ? ' lançamento' : ' lançamentos') + (semCat ? ' · ' + semCat + ' para classificar' : '') + '</span></div>' + barra + foraHtml +
            (exibir.length ? '<div class="sc"><table class="t"><thead><tr><th style="width:9%">Data</th><th style="width:29%">Descrição</th><th style="width:20%">Categoria</th><th style="width:10%">Parcela</th><th style="width:20%">De quem</th><th style="width:12%;text-align:right">Valor</th></tr></thead><tbody>' + linhas + '</tbody></table></div>' : '<p class="mu">Nenhum gasto registrado.</p>') + '</section>' +
            '<div class="fat-lat"><section class="g fat-prox"><div class="ph"><span>Próximas faturas</span></div>' + proxHtml + '<p class="mu peq">Já com as parcelas que continuam nos próximos meses.</p></section>' +
            (global.Bancos && global.Bancos.lateralCartao ? global.Bancos.lateralCartao(c.id) : '') +
            '<section class="g fat-clas"><div class="ph"><span>Para classificar</span></div><div class="sc">' + clas + '</div><button class="pf-btn" onclick="Telas.confirmarCategorias()">Confirmar categorias</button></section></div></div>';
    }
    function acoesLinha(tr) {
        const prox = tr.nextElementSibling, aberto = prox && !prox.hidden;
        document.querySelectorAll('.fat tr.acoes').forEach(x => x.hidden = true);
        if (prox && prox.classList.contains('acoes')) prox.hidden = aberto;
    }
    function escolher(id, cat) { est.escolhas[id] = est.escolhas[id] === cat ? null : cat; global.renderizarApp(); }
    function confirmarCategorias() {
        let n = 0;
        db_faturas.forEach(f => {
            if (f.cat_id) return;
            const ym = f.mes_fatura;
            const e = est.escolhas[f.id] !== undefined ? est.escolhas[f.id] : sugerirCategorias(f, db_faturas, 3).sugerida;
            if (e) { f.cat_id = e; n++; }
        });
        est.escolhas = {};
        if (!n) { if (global.mostrarAviso) global.mostrarAviso('Escolha uma categoria em cada lançamento.', 'info'); return; }
        global.sincronizarFaturas();
    }
    function cartao(id) { est.cartao = id; global.renderizarApp(); }
    function novoCartao() { global.abrirPainel('configs'); if (global.abrirConfigCartoes) global.abrirConfigCartoes(); }

    // ---- Pontuais (Pontuais.dc.html)
    function nomesDe(div) { return div.map(d => { const p = db_pessoas.find(x => x.id === d.pessoa_id); return p ? p.nome : '?'; }); }
    function pontuais(area, ym) {
        const lista = db_gastos_pontuais.filter(g => g.mes_ref === ym && !g.origem_regra).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
        const total = lista.reduce((s, g) => s + (Number(g.valor) || 0), 0);
        const porCat = {};
        lista.forEach(g => { const c = db_categorias.find(x => x.id === g.cat_id); const n = c ? c.nome : 'Sem categoria'; porCat[n] = (porCat[n] || 0) + g.valor; });
        const chips = Object.keys(porCat).sort((a, b) => porCat[b] - porCat[a]).map(n => '<span class="chip">' + esc(n) + ' · ' + moeda(porCat[n]) + '</span>').join('');
        const linhas = lista.map(g => {
            const cat = db_categorias.find(c => c.id === g.cat_id);
            const sub = cat && (cat.subcategorias || []).find(x => x.id === g.subcat_id);
            const parc = g.total_parcelas > 1 ? ' <span class="mu" style="font-size:11px">' + g.parcela_num + '/' + g.total_parcelas + '</span>' : '';
            const ed = g.valor_editado ? ' <span class="chip peq-chip">editado</span>' : '';
            return '<tr><td>' + (g.data ? ddmm(g.data) : '') + '</td><th scope="row" style="font-weight:500">' + esc(g.desc) + parc + ed + '</th>' +
                '<td class="mu">' + esc(cat ? cat.nome : 'Sem categoria') + (sub ? ' · ' + esc(sub.nome) : '') + '</td><td class="mu">' + esc(TelasPuro.listaNomes(nomesDe(g.divisao))) + '</td>' +
                '<td style="text-align:right;font-weight:600">' + moeda(g.valor) + '</td>' +
                '<td class="acao"><button class="ib mini" onclick="editarGastoPontual(\'' + g.id + '\')" aria-label="Editar" title="Editar">' + ICO('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 13) + '</button>' +
                '<button class="ib mini" onclick="deletarGastoPontual(\'' + g.id + '\')" aria-label="Excluir" title="Excluir">' + ICO('<path d="M6 6l12 12M18 6L6 18"/>', 13) + '</button></td></tr>';
        }).join('');
        const mes = MES_NOME[Number(ym.slice(5)) - 1];
        area.innerHTML = '<div class="pont dc">' +
            '<section class="g"><div class="mono">Total em ' + mes.replace(/^./, c => c.toUpperCase()) + '</div><div class="row" style="align-items:flex-end;gap:20px"><div class="serif n ent-total">' + moeda(total) + '</div><div class="pont-chips">' + chips + '</div></div></section>' +
            '<section class="g pont-lanc"><div class="ph"><span>Lançamentos</span><span class="mono">' + lista.length + (lista.length === 1 ? ' GASTO' : ' GASTOS') + '</span></div><div class="sc">' + (lista.length ?
                '<table class="t"><thead><tr><th style="width:9%">Data</th><th style="width:27%">Descrição</th><th style="width:25%">Categoria</th><th style="width:17%">De quem</th><th style="width:14%;text-align:right">Valor</th><th style="width:8%"></th></tr></thead><tbody>' + linhas + '</tbody></table>'
                : '<p class="mu">Nenhum gasto pontual registrado em ' + mes + '.</p>') + '</div></section></div>';
    }

    // ---- Fixos (Fixos.dc.html)
    function fixos(area, ym) {
        const pr = db_pessoas.find(p => p.tipo === 'principal');
        const idP = pr ? pr.id : 'p_principal';
        const minha = d => { const m = d.find(x => x.pessoa_id === idP); return m ? m.valor : 0; };
        const lista = db_gastos_pontuais.filter(g => g.origem_regra && g.mes_ref === ym && g.divisao.some(d => d.pessoa_id === idP)).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
        const cartao = db_faturas.filter(f => f.fixo && f.mes_fatura === ym && f.divisao.some(d => d.pessoa_id === idP));
        const total = lista.reduce((s, g) => s + minha(g.divisao), 0);
        const pago = lista.filter(g => g.pago).reduce((s, g) => s + minha(g.divisao), 0);
        const hoje = hojeIso(), diaHoje = hoje.startsWith(ym) ? Number(hoje.slice(8)) : 0;
        const editar = id => '<button class="ib mini" onclick="' + id + '" aria-label="Editar" title="Editar">' + ICO('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 13) + '</button>';
        const linhas = lista.map(g => {
            const cat = db_categorias.find(c => c.id === g.cat_id);
            const outros = g.divisao.some(d => d.pessoa_id !== idP);
            const ed = g.valor_editado ? ' <span class="chip peq-chip">editado</span>' : '';
            return '<tr><th scope="row" style="font-weight:500">' + esc(g.desc) + ed + '</th><td class="mu">' + esc(cat ? cat.nome : 'Sem categoria') + '</td><td class="mu">Dia ' + g.data.slice(8) + '</td>' +
                '<td><button class="val-btn ' + (g.pago ? 'ok' : 'mu') + '" onclick="togglePagoGasto(\'' + g.id + '\')" title="Alternar pago" aria-label="Alternar pago: ' + esc(g.desc) + '">' + (g.pago ? 'Pago' : 'Em aberto') + '</button></td>' +
                '<td style="text-align:right;font-weight:600">' + moeda(minha(g.divisao)) + (outros ? '<div class="mu" style="font-size:11px;font-weight:400">de ' + moeda(g.valor) + '</div>' : '') + '</td>' +
                '<td class="acao">' + editar("abrirEdicaoGastoFixo('" + g.id + "')") + '</td></tr>';
        }).join('');
        const linhasCartao = cartao.map(f => {
            const cat = db_categorias.find(c => c.id === f.cat_id), ct = db_cartoes.find(c => c.id === f.cartao_id);
            return '<tr><th scope="row" style="font-weight:500">' + esc(f.desc) + '</th><td class="mu">' + esc(cat ? cat.nome : 'Sem categoria') + '</td><td class="mu">' + esc(ct ? ct.nome : 'Cartão') + '</td><td class="mu">No cartão</td>' +
                '<td style="text-align:right;font-weight:600">' + moeda(minha(f.divisao)) + '</td><td class="acao">' + editar("abrirEdicaoFatura('" + f.id + "')") +
                '<button class="ib mini" onclick="alternarFixoFatura(\'' + f.id + '\')" aria-label="Tirar de fixos" title="Tirar de fixos">' + ICO('<path d="M6 6l12 12M18 6L6 18"/>', 13) + '</button></td></tr>';
        }).join('');
        const nDias = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate();
        let grade = '';
        for (let d = 1; d <= nDias; d++) {
            const doDia = lista.filter(g => Number(g.data.slice(8)) === d);
            const cls = 'dia' + (doDia.length ? (doDia.every(g => g.pago) ? ' pg' : ' ab') : '') + (d === diaHoje ? ' hj' : '');
            grade += '<span class="' + cls + '" title="' + esc(doDia.map(g => g.desc).join(', ')) + '">' + d + '</span>';
        }
        const prox = lista.filter(g => !g.pago && Number(g.data.slice(8)) >= diaHoje).sort((a, b) => a.data.localeCompare(b.data))[0];
        const sec = (txt, v, escuro) => '<section class="g' + (escuro ? ' hero' : '') + '"><div class="mono">' + txt + '</div><div class="serif n">' + moeda(v) + '</div></section>';
        area.innerHTML = '<div class="fix dc">' +
            sec('Total fixo do mês', total, true) + sec('Já pago', pago) + sec('Falta pagar', total - pago) +
            '<section class="g fix-rec"><div class="ph"><span>Recorrências</span></div><div class="sc"><table class="t"><thead><tr><th style="width:26%">Gasto</th><th style="width:20%">Categoria</th><th style="width:16%">Vencimento</th><th style="width:16%">Situação</th><th style="width:16%;text-align:right">Valor</th><th style="width:8%"></th></tr></thead><tbody>' +
                (linhas || '<tr><td colspan="6" class="mu">Nenhum gasto fixo neste mês. Cadastre ao lado.</td></tr>') + linhasCartao + '</tbody></table></div></section>' +
            '<section class="g fix-cal"><div class="ph"><span>Calendário de vencimentos</span>' + (diaHoje ? '<span class="mono">Hoje · dia ' + diaHoje + '</span>' : '') + '</div><div class="fix-grade">' + grade + '</div>' +
                '<div class="row mu" style="font-size:12px"><span>Contorno: pago · Preenchido: em aberto</span>' + (prox ? '<span>Próximo: ' + esc(prox.desc) + ', dia ' + Number(prox.data.slice(8)) + '</span>' : '<span></span>') + '</div></section></div>';
    }
    global.Telas = { pontuais, fixos, entradas, editarValor, faturas, acoesLinha, escolher, confirmarCategorias, cartao, novoCartao };
})(typeof globalThis !== 'undefined' ? globalThis : this);
