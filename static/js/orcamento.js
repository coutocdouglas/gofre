/* Orçamento do redesign (docs/design/telas/Orcamento.dc.html): organizador do mês + orçamento deste mês.
   Parte 1 (OrcamentoPuro): contas puras, testadas sem navegador.  Parte 2: desenho da tela.
   O organizador só SUGERE: nada é gravado até clicar em "Aplicar ao mês" (que só preenche categorias sem limite e pode ser desfeito). */
(function (global) {
    'use strict';
    const r10 = (n) => Math.round(n / 10) * 10;

    /* cats: [{id, nome}], medias: {catId: média dos últimos meses}, limites: {catId: limite já definido neste mês}
       Limite sugerido = o já definido, ou a média arredondada para 10. */
    function organizar(renda, certas, cats, medias, limites) {
        const linhas = cats.map(c => {
            const media = Math.round((medias[c.id] || 0) * 100) / 100;
            const definido = limites[c.id] || 0;
            return { id: c.id, nome: c.nome, media, limite: definido > 0 ? definido : r10(media), definido: definido > 0 };
        }).filter(l => l.limite > 0 || l.media > 0).sort((a, b) => b.limite - a.limite);
        const flex = linhas.reduce((s, l) => s + l.limite, 0);
        const sobra = Math.round((renda - certas - flex) * 100) / 100;
        return { renda, certas, flex, sobra, linhas };
    }

    // cor da barra: estourou (100%), atenção (a partir de 70%) ou neutra
    function nivel(pct) { return pct >= 100 ? 'bad' : pct >= 70 ? 'warn' : ''; }

    global.OrcamentoPuro = { organizar, nivel, r10 };

    if (typeof document === 'undefined') return;
    const moeda = (v) => global.formatarMoeda(v);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const mesAtual = () => dataAtual.getFullYear() + '-' + String(dataAtual.getMonth() + 1).padStart(2, '0');
    let ultimo = null;

    function calcular(ym) {
        const R = global.RelatoriosPuro;
        const principal = db_pessoas.find(p => p.tipo === 'principal');
        const d = { faturas: db_faturas, pontuais: db_gastos_pontuais, transacoes: db.transacoes, categorias: db_categorias, cartoes: db_cartoes,
            pagamentosFatura: db_pagamentos_fatura, idPrincipal: principal ? principal.id : 'p_principal' };
        const atual = R.calcularMes(d, ym);
        const anteriores = R.intervalo(R.somarMes(ym, -1), 3).map(m => R.calcularMes(d, m)).filter(m => m.gastos > 0);
        const medias = {};
        db_categorias.forEach(c => {
            medias[c.id] = anteriores.length ? anteriores.reduce((s, m) => s + ((m.categorias[c.id] || {}).total || 0), 0) / anteriores.length : 0;
        });
        const limites = {};
        db_categorias.forEach(c => { limites[c.id] = getOrcamento(c.id, ym); });
        return { atual, org: organizar(atual.entradas, atual.fixos + atual.cartao, db_categorias, medias, limites), nMedia: anteriores.length };
    }

    function organizadorHtml(c) {
        const o = c.org, tot = Math.max(o.renda, o.certas + o.flex, 1);
        const w = (v) => Math.max(0, v / tot * 100).toFixed(1);
        const linhas = o.linhas.slice(0, 6), maior = Math.max(1, ...linhas.map(l => l.limite));
        const corpo = linhas.map(l => '<tr><th scope="row">' + esc(l.nome) + '</th><td class="mu">' + (l.media ? moeda(l.media) : '—') + '</td><td class="n2">' + moeda(l.limite) +
            (l.definido ? '' : ' <span class="mu peq">sugerido</span>') + '</td><td><div class="bar"><i style="width:' + (l.limite / maior * 100).toFixed(0) + '%"></i></div></td></tr>').join('');
        return '<section class="g org"><div class="ph"><span class="ph-ia"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/></svg>Organizador do mês</span>' +
            '<span class="org-bt"><button class="btn2" onclick="Orcamento.ajustar()">Ajustar</button><button class="btn" onclick="Orcamento.aplicar()">Aplicar ao mês</button></span></div>' +
            '<div><div class="mono">Renda do mês</div><div class="serif n org-renda">' + moeda(o.renda) + '</div></div>' +
            '<div class="org-seg"><i style="width:' + w(o.certas) + '%;background:var(--text-main)"></i><i style="width:' + w(o.flex) + '%;background:var(--accent);opacity:.9"></i><i style="flex:1;background:var(--text-muted);opacity:.7"></i></div>' +
            '<div class="org-leg mu peq"><span>Contas e faturas certas · ' + moeda(o.certas) + '</span><span>Categorias flexíveis · ' + moeda(o.flex) + '</span><span>' + (o.sobra >= 0 ? 'Sobra' : 'Falta') + ' · ' + moeda(Math.abs(o.sobra)) + '</span></div>' +
            (linhas.length ? '<table class="t"><thead><tr><th>Categoria</th><th>Média ' + (c.nMedia || 3) + ' meses</th><th>Limite sugerido</th><th></th></tr></thead><tbody>' + corpo + '</tbody></table>' : '<p class="mu">Cadastre categorias e lançamentos para o organizador sugerir limites.</p>') + '</section>';
    }

    function mesHtml(ym) {
        const itens = db_categorias.map(cat => {
            const orc = getOrcamento(cat.id, ym); if (!(orc > 0)) return null;
            const gasto = gastoCategoriaMes(cat.id, ym), pct = gasto / orc * 100;
            return { nome: cat.nome, gasto, pct };
        }).filter(Boolean).sort((a, b) => b.pct - a.pct);
        const corpo = itens.map(o => { const n = nivel(o.pct); return '<div class="orc"><div class="row"><span class="orc-n">' + esc(o.nome) + '</span><span class="orc-v ' + n + '">' + Math.round(o.pct) + '% · ' + moeda(o.gasto) + '</span></div>' +
            '<div class="bar"><i style="width:' + Math.min(100, o.pct).toFixed(0) + '%;' + (n ? 'background:var(--' + n + ')' : '') + '"></i></div></div>'; }).join('')
            || '<p class="mu">Defina valores ao lado (ou use "Aplicar ao mês") para acompanhar o orçamento.</p>';
        return '<section class="g orc-mes"><div class="ph"><span>Orçamento deste mês</span><span class="mono">Alertas em 70%, 90% e 100%</span></div><div class="orc-grade">' + corpo + '</div></section>';
    }

    const Orcamento = {
        renderizar(area, legadoHtml) {
            const ym = mesAtual(); ultimo = calcular(ym);
            area.innerHTML = '<div class="orcs dc">' + organizadorHtml(ultimo) + mesHtml(ym) +
                '<details class="g orc-det"><summary>Detalhes por categoria e subcategoria</summary><div class="orc-det-corpo">' + legadoHtml + '</div></details></div>';
        },
        ajustar() { const i = document.querySelector('#orc-lista-form .orc-input'); if (i) { i.focus(); i.select(); } },
        aplicar() {
            if (!ultimo) return;
            const ym = mesAtual(); let n = 0;
            ultimo.org.linhas.forEach(l => {
                if (l.definido || !(l.limite > 0)) return;
                db_orcamentos.push({ cat_id: l.id, subcat_id: '', mes: ym, valor: l.limite }); n++;
            });
            if (!n) { if (global.mostrarAviso) global.mostrarAviso('Todas as categorias já têm limite neste mês.', 'info'); return; }
            sincronizarOrcamentos();
            if (global.orcInicializarForm) orcInicializarForm();
            if (global.mostrarAviso) global.mostrarAviso(n + (n === 1 ? ' limite aplicado' : ' limites aplicados') + '. Dá para desfazer com Ctrl+Z.', 'sucesso');
        },
    };
    global.Orcamento = Orcamento;
})(typeof globalThis !== 'undefined' ? globalThis : this);
