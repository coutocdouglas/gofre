/* Janela do Windows "Resumo do mês" (docs/design/telas/Janelas.dc.html, parte de baixo).
   Parte 1 (JanelaPuro): contas puras, testadas sem navegador (tests/test_janela.test.js).
   Parte 2: desenho da janela. Lê os mesmos dados do Gofre (rotas GET), nunca grava nada.
   Privacidade: valores em reais começam ocultos; com os valores ocultos o texto real nem chega à tela.
   Usa DashboardPuro (dashboard.js) para as contas do mês, então bate com o Dashboard. */
(function (global) {
    'use strict';

    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const MAX_CATEGORIAS = 3;      // categorias do orçamento mais perto do limite
    const MAX_CONTAS = 4;          // contas a pagar visíveis (as que vencem até amanhã aparecem sempre)
    const MASCARA = '••••';
    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

    function mesDe(hoje) { return hoje.slice(0, 7); }
    function diasEntre(deIso, paraIso) { return Math.round((Date.parse(paraIso + 'T12:00:00') - Date.parse(deIso + 'T12:00:00')) / 86400000); }
    function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

    // Quanto do orçamento de cada categoria já foi gasto no mês (só a parte da pessoa principal, como no resto do Gofre)
    function orcamentos(d, ym) {
        const minhaParte = (div) => ((div || []).find(x => x.pessoa_id === d.idPrincipal) || {}).valor || 0;
        const out = [];
        (d.categorias || []).forEach(cat => {
            const o = (d.orcamentos || []).find(x => x.cat_id === cat.id && !(x.subcat_id || '') && x.mes === ym);
            const orcado = o ? Number(o.valor) || 0 : 0;
            if (!(orcado > 0)) return;
            let gasto = 0;
            (d.gastos || []).filter(g => g.cat_id === cat.id && g.mes_ref === ym).forEach(g => { gasto += minhaParte(g.divisao); });
            (d.faturas || []).filter(f => f.cat_id === cat.id && f.mes_fatura === ym).forEach(f => { gasto += minhaParte(f.divisao); });
            out.push({ id: cat.id, nome: cat.nome, orcado, gasto: r2(gasto), pct: gasto / orcado * 100 });
        });
        return out.sort((a, b) => b.pct - a.pct);
    }

    // nível da barra: estourou (100%), atenção (a partir de 70%) ou neutra
    function nivel(pct) { return pct >= 100 ? 'bad' : pct >= 70 ? 'warn' : ''; }

    // Contas ainda não pagas do mês, da mais antiga para a mais nova; as que vencem amanhã ganham destaque.
    function contasAPagar(c, hoje) {
        const itens = c.fixos.concat(c.cartoes, c.pontuais).filter(i => !i.pago).map(i => {
            const n = i.venc ? diasEntre(hoje, i.venc) : null;
            let rotulo, destaque = '';
            if (n === null) rotulo = 'Em aberto';
            else if (n < 0) { rotulo = 'Venceu ' + ddmm(i.venc); destaque = 'atraso'; }
            else if (n === 0) { rotulo = 'Hoje'; destaque = 'hoje'; }
            else if (n === 1) { rotulo = 'Amanhã'; destaque = 'amanha'; }
            else rotulo = ddmm(i.venc);
            return { nome: i.nome, valor: i.valor, venc: i.venc, dias: n, rotulo, destaque };
        });
        itens.sort((a, b) => (a.dias === null) - (b.dias === null) || (a.dias - b.dias) || a.nome.localeCompare(b.nome, 'pt-BR'));
        const urgentes = itens.filter(i => i.dias !== null && i.dias <= 1).length;
        const mostrar = Math.max(MAX_CONTAS, urgentes);
        return { itens: itens.slice(0, mostrar), mais: Math.max(0, itens.length - mostrar), total: itens.length };
    }

    /* d: { idPrincipal, pessoas, gastos, faturas, cartoes, transacoes, pagFatura, pagPessoas, categorias, orcamentos }
       hoje: 'AAAA-MM-DD'. Regra do "disponível" (decidida): entradas do mês − já pago − a pagar (B). */
    function resumo(d, hoje) {
        const ym = mesDe(hoje);
        const c = D().calcular(d, ym, hoje, 'todos');
        const orcs = orcamentos(d, ym);
        return {
            ym, mes: MESES[Number(ym.slice(5)) - 1],
            entradas: c.entradas, pago: c.pago, aPagar: c.aPagar, disponivel: c.disponivel,
            porDia: c.porDia, diasRestantes: c.diasRestantes,
            categorias: orcs.slice(0, MAX_CATEGORIAS),
            contas: contasAPagar(c, hoje),
        };
    }
    function D() { return global.DashboardPuro; }

    const FORMATO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    // Dinheiro na tela: oculto => "R$ ••••" (o valor real não é nem gerado)
    function dinheiro(v, oculto) { return oculto ? 'R$ ' + MASCARA : FORMATO.format(Number(v) || 0); }

    global.JanelaPuro = { resumo, orcamentos, contasAPagar, nivel, dinheiro, MASCARA, MESES };

    // ================= tela =================
    if (typeof document === 'undefined') return;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const svg = (p, w) => '<svg width="' + w + '" height="' + w + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
    const ICONE_OLHO = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
    const ICONE_OLHO_RISCADO = ICONE_OLHO + '<path d="M4 4l16 16"/>';
    const ESTADO = { oculto: true, dados: null, erro: false, altura: 0 };

    function hojeIso() { const h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); }
    function json(url) { return fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(url); return r.json(); }); }

    async function carregar() {
        const [ent, cartoes, pessoas, categorias, faturas, gastos, pagFat, pagPes, orcs] = await Promise.all(
            ['/api/entradas', '/api/cartoes', '/api/pessoas', '/api/categorias', '/api/faturas', '/api/gastos_pontuais',
                '/api/pagamentos_fatura', '/api/pagamentos_pessoas', '/api/orcamentos'].map(json));
        const principal = pessoas.find(p => p.tipo === 'principal');
        return { idPrincipal: principal ? principal.id : 'p_principal', pessoas, gastos, faturas, cartoes, transacoes: ent.transacoes || [],
            pagFatura: pagFat, pagPessoas: pagPes, categorias, orcamentos: orcs };
    }

    function linhaCategoria(o) {
        const n = nivel(o.pct);
        return '<div><div class="row" style="font-size:13px"><span>' + esc(o.nome) + '</span><span class="' + n + '">' + Math.round(o.pct) + '%</span></div>' +
            '<div class="bar" style="margin-top:5px"><i style="width:' + Math.min(100, o.pct).toFixed(0) + '%' + (n ? ';background:var(--' + (n === 'bad' ? 'danger' : 'warning') + ')' : '') + '"></i></div></div>';
    }
    function linhaConta(i, oculto) {
        const cls = i.destaque === 'amanha' ? ' amanha' : i.destaque === 'atraso' ? ' atraso' : i.destaque === 'hoje' ? ' amanha' : '';
        return '<div class="row conta' + cls + '"><span class="conta-n"><b class="quando">' + esc(i.rotulo) + '</b> · ' + esc(i.nome) + '</span><span class="valor">' + dinheiro(i.valor, oculto) + '</span></div>';
    }

    function html(r, oculto) {
        const sub = r.porDia === null ? 'Mês encerrado'
            : r.disponivel <= 0 ? 'Nada sobrando por dia · ' + r.diasRestantes + (r.diasRestantes === 1 ? ' dia' : ' dias')
                : '≈ ' + dinheiro(r.porDia, oculto) + ' por dia · ' + r.diasRestantes + (r.diasRestantes === 1 ? ' dia' : ' dias');
        const negativo = !oculto && r.disponivel < 0;
        const cats = r.categorias.length ? '<div class="sep bloco">' + r.categorias.map(linhaCategoria).join('') + '</div>' : '';
        const contas = r.contas.total
            ? '<div class="sep bloco">' + r.contas.itens.map(i => linhaConta(i, oculto)).join('') + (r.contas.mais ? '<div class="mu mais">e mais ' + r.contas.mais + (r.contas.mais === 1 ? ' conta' : ' contas') + ' neste mês</div>' : '') + '</div>'
            : '<div class="sep bloco"><div class="mu">Nada a pagar este mês.</div></div>';
        return '<div class="row"><span class="mono">' + esc(r.mes.charAt(0).toUpperCase() + r.mes.slice(1)) + ' até hoje</span><span class="acoes">' +
            '<button class="ib" id="jOlho" aria-pressed="' + (!oculto) + '" aria-label="' + (oculto ? 'Mostrar valores' : 'Ocultar valores') + '" title="' + (oculto ? 'Mostrar valores' : 'Ocultar valores') + '">' + svg(oculto ? ICONE_OLHO : ICONE_OLHO_RISCADO, 15) + '</button>' +
            '<button class="ib" id="jAbrir" aria-label="Abrir o Gofre" title="Abrir o Gofre">' + svg('<path d="M7 17L17 7M9 7h8v8"/>', 15) + '</button>' +
            '<button class="ib" id="jFechar" aria-label="Fechar" title="Fechar">' + svg('<path d="M6 6l12 12M18 6L6 18"/>', 15) + '</button></span></div>' +
            '<div><div class="mono">Disponível para gastar</div><div class="serif n grande' + (negativo ? ' bad' : '') + '">' + dinheiro(r.disponivel, oculto) + '</div><div class="mu sub">' + sub + '</div></div>' +
            '<div class="row tres"><span class="mu">Entradas<br><strong>' + dinheiro(r.entradas, oculto) + '</strong></span><span class="mu">Já pago<br><strong>' + dinheiro(r.pago, oculto) + '</strong></span><span class="mu">A pagar<br><strong>' + dinheiro(r.aPagar, oculto) + '</strong></span></div>' +
            cats + contas;
    }

    function acao(nome, corpo) {
        return fetch('/desktop/janela/' + nome, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }).catch(() => { });
    }

    function desenhar() {
        const el = document.getElementById('janela');
        if (!el) return;
        el.innerHTML = ESTADO.dados ? html(ESTADO.dados, ESTADO.oculto)
            : '<div class="mu">' + (ESTADO.erro ? 'Não consegui ler os dados. Tentando de novo…' : 'Carregando…') + '</div>';
        document.getElementById('jOlho')?.addEventListener('click', () => { ESTADO.oculto = !ESTADO.oculto; desenhar(); });
        document.getElementById('jAbrir')?.addEventListener('click', () => acao('abrir_gofre'));
        document.getElementById('jFechar')?.addEventListener('click', () => acao('fechar_resumo'));
        // a janela do Windows se ajusta ao conteúdo
        const h = Math.ceil(el.getBoundingClientRect().height);
        if (h && h !== ESTADO.altura) { ESTADO.altura = h; acao('ajustar_resumo', { altura: h }); }
    }

    async function atualizar() {
        try { ESTADO.dados = resumo(await carregar(), hojeIso()); ESTADO.erro = false; } catch (e) { ESTADO.erro = true; }
        desenhar();
    }

    global.JanelaResumo = { atualizar, estado: ESTADO };
    document.addEventListener('DOMContentLoaded', () => {
        desenhar();
        atualizar();
        setInterval(atualizar, 60000);                       // pega o que mudou no Gofre
        document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizar(); });
    });
})(typeof globalThis !== 'undefined' ? globalThis : this);
