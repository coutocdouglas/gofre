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
    global.TelasPuro = { notaEntradas };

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
    global.Telas = { entradas, editarValor };
})(typeof globalThis !== 'undefined' ? globalThis : this);
