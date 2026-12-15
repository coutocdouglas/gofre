/* Dashboard do redesign (docs/design/telas/Main.dc.html).
   Parte 1 (DashboardPuro): contas puras, testadas sem navegador.  Parte 2 (Dashboard): desenho da tela.
   Regra da casa: valores = o que sai do bolso (valor inteiro de cada conta); "Dívidas de outros" mostra o que cada pessoa deve
   e NÃO entra nos totais. Filtro por pessoa mostra só a parte dela. Não grava nada novo: usa os mesmos botões de pagar/receber de sempre. */
(function (global) {
    'use strict';

    const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const soma = (div, filtro) => (div || []).reduce((s, x) => s + (filtro === 'todos' || x.pessoa_id === filtro ? (Number(x.valor) || 0) : 0), 0);

    function diasDoMes(ym) { const [a, m] = ym.split('-').map(Number); return new Date(a, m, 0).getDate(); }
    function dataIso(ym, dia) { return ym + '-' + String(Math.min(Math.max(dia, 1), diasDoMes(ym))).padStart(2, '0'); }
    function diaDe(iso, ym) { return iso && iso.slice(0, 7) === ym ? Number(iso.slice(8, 10)) : null; }
    function ddmm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }
    function diasEntre(deIso, paraIso) { return Math.round((Date.parse(paraIso + 'T12:00:00') - Date.parse(deIso + 'T12:00:00')) / 86400000); }

    /* d: { idPrincipal, pessoas, gastos, faturas, cartoes, transacoes, pagFatura, pagPessoas }
       hoje: 'AAAA-MM-DD'.  filtro: 'todos' ou id de pessoa. */
    function calcular(d, ym, hoje, filtro) {
        filtro = filtro || 'todos';
        const nDias = diasDoMes(ym);
        const mesHoje = hoje.slice(0, 7);
        const diaHoje = ym === mesHoje ? Number(hoje.slice(8, 10)) : (ym < mesHoje ? nDias : 0);
        const pagoFat = (cid) => (d.pagFatura || []).some(p => p.cartao_id === cid && p.mes === ym && p.pago);
        const recebido = (pid) => (d.pagPessoas || []).some(p => p.pessoa_id === pid && p.mes === ym && p.recebido);

        const fixos = [], cartoes = [], pontuais = [], devem = [];
        (d.gastos || []).forEach(g => {
            if (g.mes_ref !== ym) return;
            const v = r2(soma(g.divisao, filtro)); if (!v) return;
            if (g.origem_regra) fixos.push({ id: g.id, nome: g.desc, valor: v, pago: !!g.pago, venc: g.data && g.data.slice(0, 7) === ym ? g.data : null, cat_id: g.cat_id });
            else pontuais.push({ id: g.id, nome: g.desc, valor: v, pago: !!g.pago, venc: g.data || null });
        });
        (d.cartoes || []).forEach(c => {
            const fs = (d.faturas || []).filter(f => f.cartao_id === c.id && f.mes_fatura === ym);
            const v = r2(fs.reduce((s, f) => s + soma(f.divisao, filtro), 0));
            if (!fs.length || !v) return;
            cartoes.push({ id: c.id, nome: 'Fatura ' + c.nome, valor: v, pago: pagoFat(c.id), venc: dataIso(ym, parseInt(c.vencimento, 10) || 1), n: fs.length });
        });
        // Fixos pagos no cartão: só para enxergar em "Contas fixas"; o valor já está na fatura e não soma de novo
        const fixosCartao = [];
        (d.faturas || []).forEach(f => {
            if (!f.fixo || f.mes_fatura !== ym) return;
            const c = (d.cartoes || []).find(x => x.id === f.cartao_id);
            const v = r2(soma(f.divisao, filtro)); if (!c || !v) return;
            fixosCartao.push({ id: f.id, nome: f.desc, valor: v, pago: pagoFat(c.id), cartao: c.nome });
        });
        if (filtro === 'todos' || filtro === d.idPrincipal) {
            const por = {};
            (d.gastos || []).forEach(g => { if (g.mes_ref === ym) (g.divisao || []).forEach(x => { if (x.pessoa_id !== d.idPrincipal && x.valor > 0) por[x.pessoa_id] = (por[x.pessoa_id] || 0) + x.valor; }); });
            (d.faturas || []).forEach(f => { if (f.mes_fatura === ym) (f.divisao || []).forEach(x => { if (x.pessoa_id !== d.idPrincipal && x.valor > 0) por[x.pessoa_id] = (por[x.pessoa_id] || 0) + x.valor; }); });
            Object.keys(por).forEach(pid => {
                const p = (d.pessoas || []).find(x => x.id === pid);
                devem.push({ id: pid, nome: p ? p.nome : '?', valor: r2(por[pid]), pago: recebido(pid) });
            });
        }

        const entradas = r2((d.transacoes || []).filter(t => t.data && t.data.startsWith(ym)).reduce((s, t) => s + (Number(t.valor) || 0), 0));
        const itens = fixos.concat(cartoes, pontuais);
        const pago = r2(itens.filter(i => i.pago).reduce((s, i) => s + i.valor, 0));
        const aPagar = r2(itens.filter(i => !i.pago).reduce((s, i) => s + i.valor, 0));
        const disponivel = r2(entradas - pago - aPagar);
        const diasRestantes = Math.max(nDias - diaHoje, 0);
        const porDia = diasRestantes > 0 ? r2(disponivel / diasRestantes) : null;

        // gasto acumulado: o que já foi pago, no dia do lançamento (nunca depois de hoje); fatura paga conta no vencimento
        const porDiaPago = new Array(nDias + 1).fill(0);
        const lim = diaHoje || nDias;
        itens.filter(i => i.pago).forEach(i => {
            const dia = i.venc ? (diaDe(i.venc, ym) || 1) : 1;
            porDiaPago[Math.min(dia, lim)] += i.valor;
        });
        const acumulado = []; let ac = 0;
        for (let k = 1; k <= lim; k++) { ac += porDiaPago[k]; acumulado.push(r2(ac)); }
        if (acumulado.length) acumulado[acumulado.length - 1] = pago;

        const diasSemana = [];
        for (let k = 1; k <= nDias; k++) { const w = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, k).getDay(); diasSemana.push(w === 0 || w === 6); }

        const conferidos = itens.filter(i => i.pago).length + devem.filter(i => i.pago).length;
        return { ym, nDias, diaHoje, entradas, pago, aPagar, disponivel, diasRestantes, porDia, acumulado, projecao: r2(pago + aPagar), diasSemana,
            fixos, fixosCartao, cartoes, pontuais, devem, conferidos, total: itens.length + devem.length };
    }

    // texto de situação da linha: "Pago", "Vence em 3 dias · 12/12", "Venceu há 2 dias · 05/12"
    function situacao(item, hoje) {
        if (item.pago) return { texto: 'Pago', nivel: 'ok' };
        if (!item.venc) return { texto: 'Em aberto', nivel: 'mu' };
        const n = diasEntre(hoje, item.venc);
        if (n < 0) return { texto: 'Venceu há ' + (-n) + (n === -1 ? ' dia' : ' dias') + ' · ' + ddmm(item.venc), nivel: 'warn' };
        if (n === 0) return { texto: 'Vence hoje · ' + ddmm(item.venc), nivel: 'warn' };
        return { texto: 'Vence em ' + n + (n === 1 ? ' dia' : ' dias') + ' · ' + ddmm(item.venc), nivel: n <= 7 ? 'warn' : 'mu' };
    }

    // geometria do gráfico (viewBox 480x184): x de 14 a 466, y de 172 (zero) a 12 (topo)
    function grafico(c, teto) {
        const X0 = 14, X1 = 466, Y0 = 172, ALT = 160;
        const topo = Math.max(c.projecao, teto || 0, 1) * 1.1;
        const x = (dia) => c.nDias > 1 ? X0 + (dia - 1) / (c.nDias - 1) * (X1 - X0) : X0;
        const y = (v) => Y0 - (v / topo) * ALT;
        const f = (n) => n.toFixed(1);
        const linha = c.acumulado.map((v, i) => f(x(i + 1)) + ',' + f(y(v)));
        const hoje = c.acumulado.length;
        return {
            real: linha.join(' '),
            ponto: hoje ? [f(x(hoje)), f(y(c.acumulado[hoje - 1]))] : null,
            projecao: hoje && hoje < c.nDias ? f(x(hoje)) + ',' + f(y(c.acumulado[hoje - 1])) + ' ' + f(X1) + ',' + f(y(c.projecao)) : '',
            referencia: teto ? f(X0) + ',' + f(Y0) + ' ' + f(X1) + ',' + f(y(teto)) : '',
        };
    }

    // pontos de atenção: orçamento estourado, fatura vencendo, gastos sem categoria
    function atencoes(c, orcamentos, semCategoria, hoje) {
        const l = [];
        (orcamentos || []).filter(o => o.pct >= 100).forEach(o => l.push({ nivel: 'bad', titulo: o.nome + ' passou do orçamento', sub: 'R$ ' + Math.round(o.gasto) + ' de R$ ' + Math.round(o.orcado) + ' · ' + Math.round(o.pct) + '%', destino: 'orcamento' }));
        c.cartoes.filter(f => !f.pago).forEach(f => {
            const n = diasEntre(hoje, f.venc);
            if (n <= 7 && c.diaHoje) l.push({ nivel: 'warn', titulo: f.nome + (n < 0 ? ' venceu' : n === 0 ? ' vence hoje' : ' vence em ' + n + (n === 1 ? ' dia' : ' dias')), sub: ddmm(f.venc), valor: f.valor, destino: 'faturas' });
        });
        if (semCategoria > 0) l.push({ nivel: 'mu', titulo: semCategoria + (semCategoria === 1 ? ' lançamento' : ' lançamentos') + ' para classificar', sub: 'Sem categoria neste mês', destino: 'pontuais' });
        return l;
    }

    global.DashboardPuro = { calcular, situacao, grafico, atencoes, diasDoMes, ddmm, MESES };

    // ================= tela =================
    if (typeof document === 'undefined') return;
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const moeda = (v) => global.formatarMoeda(v);
    const ESTADO = { filtro: null, filtrosAbertos: false, ocultar: false };   // filtro null = o meu resumo
    // Ícones em dois tons (como no desenho): o que vem antes do "§" é o preenchimento suave; depois dele, o traço.
    const IC = {
        home: '<path d="M4 11l8-7 8 7v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8z"/>§<path d="M4 11l8-7 8 7v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8z"/><path d="M10 20v-5h4v5"/>',
        predio: '<rect x="5" y="3" width="10" height="18" rx="2"/>§<rect x="5" y="3" width="10" height="18" rx="2"/><path d="M15 9h3a1 1 0 011 1v11"/><path d="M9 7h2M9 11h2M9 15h2"/>',
        raio: '<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H13L13 2z"/>§<path d="M13 2L4.5 13.5H11L10 22l8.5-11.5H13L13 2z"/>',
        wifi: '<circle cx="12" cy="19" r="2"/>§<path d="M3 9.5a13 13 0 0118 0"/><path d="M6 13a8.5 8.5 0 0112 0"/><path d="M9 16.2a4 4 0 016 0"/>',
        haltere: '<rect x="6" y="8" width="3" height="8" rx="1"/><rect x="15" y="8" width="3" height="8" rx="1"/>§<rect x="6" y="8" width="3" height="8" rx="1"/><rect x="15" y="8" width="3" height="8" rx="1"/><path d="M9 12h6M3.5 10v4M20.5 10v4"/>',
        card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/>§<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6.5 15h4"/>',
        sacola: '<path d="M5 8h14l-1 12H6L5 8z"/>§<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 016 0v2"/>',
        pessoa: '<circle cx="9" cy="8" r="3.5"/>§<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-1a5 5 0 015-5h3a5 5 0 015 5v1"/>',
        fixo: '<circle cx="12" cy="12" r="3.2"/>§<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 013-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 01-3 3H4"/>',
    };
    // Escolhe o ícone da conta fixa pelo nome (aluguel/casa, condomínio, energia, internet, academia).
    function iconeFixo(nome) {
        const n = String(nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (/condomin|predio/.test(n)) return IC.predio;
        if (/energia|luz|eletric|agua|gas\b/.test(n)) return IC.raio;
        if (/internet|wifi|wi-fi|fibra|telefone|celular|plano/.test(n)) return IC.wifi;
        if (/academia|gym|treino|esporte|pilates/.test(n)) return IC.haltere;
        if (/cartao|fatura/.test(n)) return IC.card;
        return IC.home;
    }
    const svg = (p, w) => {
        const partes = String(p).split('§');
        const tons = partes.length > 1 ? '<g fill="currentColor" fill-opacity=".24" stroke="none">' + partes[0] + '</g>' + partes[1] : p;
        return '<svg width="' + (w || 17) + '" height="' + (w || 17) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + tons + '</svg>';
    };

    function hojeIso() { const h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); }
    function mesAtual() { return dataAtual.getFullYear() + '-' + String(dataAtual.getMonth() + 1).padStart(2, '0'); }
    function dados() {
        const p = db_pessoas.find(x => x.tipo === 'principal');
        return { idPrincipal: p ? p.id : 'p_principal', pessoas: db_pessoas, gastos: db_gastos_pontuais, faturas: db_faturas, cartoes: db_cartoes, transacoes: db.transacoes,
            pagFatura: db_pagamentos_fatura, pagPessoas: db_pagamentos_pessoas };
    }
    function orcamentosDoMes(ym) {
        const out = [];
        (db_categorias || []).forEach(cat => {
            const orcado = getOrcamento(cat.id, ym); if (!(orcado > 0)) return;
            const gasto = gastoCategoriaMes(cat.id, ym);
            out.push({ id: cat.id, nome: cat.nome, orcado, gasto, pct: orcado ? gasto / orcado * 100 : 0 });
        });
        return out.sort((a, b) => b.pct - a.pct);
    }

    function linha(item, icone, ativo, onclick, textoSit) {
        const s = textoSit || global.DashboardPuro.situacao(item, hojeIso());
        return '<label class="ri"><input class="ck" type="checkbox"' + (item.pago ? ' checked' : '') + ' aria-label="Marcar ' + esc(item.nome) + ' como ' + (item.devedor ? 'recebido' : 'pago') + '" onchange="' + onclick + '">' +
            '<span class="it">' + svg(icone) + '</span><span class="ri-txt"><span class="ri-nome">' + esc(item.nome) + '</span><span class="ri-sit s-' + s.nivel + '">' + esc(s.texto) + '</span></span>' +
            '<span class="n2">' + moeda(item.valor) + '</span></label>';
    }
    function secao(titulo, itens, feitos) {
        return '<div class="row sec"><span class="mono">' + titulo + '</span><span class="mono">' + feitos + ' de ' + itens + '</span></div>';
    }

    function idPrincipal() { const p = db_pessoas.find(x => x.tipo === 'principal'); return p ? p.id : 'p_principal'; }
    function filtroAtual() { return ESTADO.filtro || idPrincipal(); }

    function linhaFixoCartao(i) {
        return '<div class="ri" title="Pago junto com a fatura do cartão (não soma de novo)"><input class="ck" type="checkbox" disabled' + (i.pago ? ' checked' : '') + ' aria-label="' + esc(i.nome) + ': pago junto com a fatura">' +
            '<span class="it">' + svg(iconeFixo(i.nome)) + '</span><span class="ri-txt"><span class="ri-nome">' + esc(i.nome) + '</span><span class="ri-sit s-' + (i.pago ? 'ok' : 'mu') + '">Incluso na fatura ' + esc(i.cartao) + (i.pago ? ' · Pago' : '') + '</span></span>' +
            '<span class="n2">' + moeda(i.valor) + '</span></div>';
    }

    function resumoHtml(c, ym) {
        const hoje = hojeIso();
        const meu = idPrincipal(), atual = filtroAtual();
        const chip = (id, nome) => '<button class="chip' + (atual === id ? ' on' : '') + '" onclick="Dashboard.filtrar(\'' + esc(id) + '\')">' + esc(nome) + '</button>';
        const outro = atual === meu ? '' : atual === 'todos' ? 'Todos' : (db_pessoas.find(p => p.id === atual) || {}).nome || '';
        const botao = '<button class="chip' + (ESTADO.filtrosAbertos || outro ? ' on' : '') + '" aria-expanded="' + ESTADO.filtrosAbertos + '" onclick="Dashboard.alternarFiltros()">Filtros' + (outro ? ' · ' + esc(outro) : '') + '</button>';
        const opcoes = ESTADO.filtrosAbertos ? '<div class="r-chips">' + chip(meu, 'Meu resumo') +
            db_pessoas.filter(p => p.id !== meu).map(p => chip(p.id, p.nome)).join('') + chip('todos', 'Todos') + '</div>' : '';
        let l = '';
        const q = (a) => a.filter(i => i.pago).length;
        const todosFixos = c.fixos.concat(c.fixosCartao);
        if (todosFixos.length) {
            l += secao('Contas fixas', todosFixos.length, q(todosFixos));
            l += c.fixos.map(i => linha(i, iconeFixo(i.nome), 0, "togglePagoGasto('" + i.id + "')")).join('') + c.fixosCartao.map(linhaFixoCartao).join('');
        }
        if (c.cartoes.length) { l += secao('Cartões', c.cartoes.length, q(c.cartoes)); l += c.cartoes.map(i => linha(i, IC.card, 0, "togglePagoFatura('" + i.id + "','" + ym + "')")).join(''); }
        if (c.pontuais.length) {
            l += secao('Outros do mês', c.pontuais.length, q(c.pontuais));
            l += c.pontuais.map(i => linha(i, IC.sacola, 0, "togglePagoGasto('" + i.id + "')")).join('');
        }
        if (c.devem.length) {
            l += secao('Dívidas de outros', c.devem.length, c.devem.filter(i => i.pago).length);
            l += c.devem.map(i => linha(Object.assign({}, i, { nome: i.nome + ' · deve este mês', devedor: true }), IC.pessoa, 0, "toggleRecebidoPessoa('" + i.id + "','" + ym + "')", { texto: i.pago ? 'Recebido' : 'A receber', nivel: i.pago ? 'ok' : 'mu' })).join('');
            l += '<p class="mu nota">' + (atual === 'todos' ? 'Já estão incluídas nos totais acima' : 'Não entram nos seus totais') + '; aparecem aqui para você conferir o que cada pessoa deve.</p>';
        }
        if (!l) l = '<p class="mu nota">Nada lançado neste mês.</p>';
        const pct = c.entradas > 0 ? Math.min(100, c.pago / c.entradas * 100) : 0;
        const fechado = (db_meses_fechados || []).some(x => x.mes === ym);
        return '<aside class="g resumo" aria-label="Resumo do mês">' +
            '<div class="row"><span class="r-tit">Resumo do mês</span><span class="r-chips">' + botao + '</span></div>' + opcoes +
            '<div class="r-tres"><div><div class="mono">Entradas</div><div class="serif n r-num">' + moeda(c.entradas) + '</div></div>' +
            '<div><div class="mono">Já pago</div><div class="serif n r-num">' + moeda(c.pago) + '</div></div>' +
            '<div><div class="mono">A pagar</div><div class="serif n r-num warn">' + moeda(c.aPagar) + '</div></div></div>' +
            '<div class="bar fina"><i style="width:' + pct.toFixed(0) + '%;background:var(--ok)"></i></div>' +
            '<div class="sc">' + l + '</div>' +
            '<div class="row sep r-rodape"><span class="mu">' + c.conferidos + ' de ' + c.total + ' conferidos</span>' +
            '<button class="btn2 peq" onclick="abrirPainel(\'relatorios\');Relatorios.aba(\'fechar\')">' + (fechado ? 'Mês fechado' : 'Fechar mês') + '</button></div></aside>';
    }

    function heroHtml(c) {
        const nome = MESES[Number(c.ym.slice(5)) - 1];
        let barras = '';
        for (let k = 1; k <= c.nDias; k++) {
            const hoje = c.ym === hojeIso().slice(0, 7) && k === c.diaHoje;
            const h = hoje ? 28 : (c.diasSemana[k - 1] ? 10 : 16);
            const op = hoje ? 1 : (k <= c.diaHoje ? .85 : .22);
            barras += '<span class="dia"><i style="height:' + h + 'px;opacity:' + op + (hoje ? ';box-shadow:0 0 14px rgba(255,255,255,.55)' : '') + '"></i></span>';
        }
        const mesCorrente = c.ym === hojeIso().slice(0, 7);
        const marca = mesCorrente ? '<span style="left:' + ((c.diaHoje - .5) / c.nDias * 100).toFixed(2) + '%">HOJE ' + String(c.diaHoje).padStart(2, '0') + '</span>' : '';
        let sub;
        if (c.porDia === null) sub = 'Mês encerrado';
        else if (c.disponivel <= 0) sub = 'Nada sobrando por dia · ' + c.diasRestantes + (c.diasRestantes === 1 ? ' dia restante' : ' dias restantes');
        else sub = 'Cerca de ' + moeda(c.porDia) + ' por dia · ' + c.diasRestantes + (c.diasRestantes === 1 ? ' dia restante' : ' dias restantes');
        return '<section class="g hero"><div><div class="mono">Disponível para gastar · ' + nome + '</div>' +
            '<div class="serif n hero-num">' + moeda(c.disponivel) + '</div><p class="mu">' + sub + '</p></div>' +
            '<div><div class="dias">' + barras + '</div><div class="mono dias-leg"><span style="left:' + (.5 / c.nDias * 100).toFixed(2) + '%">01</span>' + marca +
            '<span style="left:' + ((c.nDias - .5) / c.nDias * 100).toFixed(2) + '%">' + c.nDias + '</span></div></div></section>';
    }

    function acumuladoHtml(c, teto) {
        const g = global.DashboardPuro.grafico(c, teto);
        let linhas = '';
        for (let k = 0; k < 6; k++) { const y = 172 - k * 32; linhas += '<line x1="0" x2="480" y1="' + y + '" y2="' + y + '" style="stroke:var(--ln)" stroke-width="1"/>'; }
        const nome = MESES[Number(c.ym.slice(5)) - 1];
        return '<section class="g"><div class="ph"><span>Gasto acumulado</span><span class="chip">' + nome.charAt(0).toUpperCase() + nome.slice(1) + '</span></div>' +
            '<svg viewBox="0 0 480 184" width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label="Gasto acumulado do mês: ' + moeda(c.pago) + ' pago, projeção de ' + moeda(c.projecao) + ' no fim do mês" class="grafico">' + linhas +
            (g.referencia ? '<polyline points="' + g.referencia + '" fill="none" style="stroke:var(--mu)" stroke-width="1" stroke-dasharray="3 4"/>' : '') +
            (g.projecao ? '<polyline points="' + g.projecao + '" fill="none" style="stroke:var(--fg)" stroke-width="1.5" stroke-dasharray="2 5" stroke-linecap="round"/>' : '') +
            (g.real ? '<polyline points="' + g.real + '" fill="none" style="stroke:var(--fg)" stroke-width="2" stroke-linejoin="round"/>' : '') +
            (g.ponto ? '<circle cx="' + g.ponto[0] + '" cy="' + g.ponto[1] + '" r="5" style="fill:var(--ac)"/>' : '') + '</svg>' +
            '<div class="row mu peq"><span>Hoje · ' + moeda(c.pago) + '</span><span>Fim do mês · ' + moeda(c.projecao) + '</span></div></section>';
    }

    function orcamentoHtml(orcs) {
        const corpo = orcs.slice(0, 4).map(o => {
            const cor = o.pct >= 100 ? 'bad' : o.pct >= 70 ? 'warn' : '';
            return '<div class="orc"><div class="row"><span class="orc-n">' + esc(o.nome) + '</span><span class="' + cor + ' orc-v">' + Math.round(o.pct) + '% · ' + moeda(o.gasto) + '</span></div>' +
                '<div class="bar"><i style="width:' + Math.min(100, o.pct).toFixed(0) + '%;' + (cor ? 'background:var(--' + cor + ')' : '') + '"></i></div></div>';
        }).join('') || '<p class="mu">Defina o orçamento das categorias para acompanhar aqui.</p>';
        return '<section class="g" style="gap:11px"><div class="ph"><span>Orçamento</span><a href="#" onclick="abrirPainel(\'orcamento\');return false">Ver tudo</a></div>' + corpo + '</section>';
    }

    function atencaoHtml(lista) {
        const corpo = lista.slice(0, 3).map(a => '<a class="row aten" href="#" onclick="abrirPainel(\'' + a.destino + '\');return false"><span class="aten-l"><i class="dot" style="background:var(--' + (a.nivel === 'mu' ? 'mu' : a.nivel) + ')"></i><span><b>' + esc(a.titulo) + '</b><span class="mu peq">' +
            esc(a.sub + (typeof a.valor === 'number' ? ' · ' + moeda(a.valor) : '')) + '</span></span></span>' + svg('<path d="M9 5l7 7-7 7"/>', 16) + '</a>').join('')
            || '<p class="mu">Nada pedindo atenção agora.</p>';
        return '<section class="g" style="gap:10px"><div class="ph"><span>' + (lista.length ? lista.length + (lista.length === 1 ? ' ponto de atenção' : ' pontos de atenção') : 'Pontos de atenção') + '</span></div>' + corpo + '</section>';
    }

    function assistenteHtml() {
        return '<section class="g"><div class="ph"><span class="ph-ia">' + svg('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>', 16) + 'Assistente</span></div>' +
            '<p class="ia-sug">Antes de olhar os números: quanto você quer guardar este mês?</p><div style="flex:1"></div>' +
            '<form class="ia-caixa" onsubmit="Dashboard.perguntar(this);return false"><input name="q" placeholder="Posso parcelar um notebook em 10x?" autocomplete="off" aria-label="Pergunte ao assistente">' +
            '<div class="row">' + svg('<path d="M20 11l-8.5 8.5a5 5 0 01-7-7L13 4a3.5 3.5 0 015 5l-8.5 8.5a2 2 0 01-3-3L14 7.5"/>', 16) +
            '<span class="ia-bot"><button type="submit" class="ib redondo cheio" aria-label="Enviar">' + svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 13) + '</button></span></div></form></section>';
    }

    function semCategoria(ym) {
        return db_gastos_pontuais.filter(g => g.mes_ref === ym && !g.origem_regra && !g.cat_id).length + db_faturas.filter(f => f.mes_fatura === ym && !f.cat_id).length;
    }

    const Dashboard = {
        dados: dados,
        calcular() { return global.DashboardPuro.calcular(dados(), mesAtual(), hojeIso(), filtroAtual()); },
        renderizar(area) {
            const ym = mesAtual(), c = this.calcular(), orcs = orcamentosDoMes(ym);
            const teto = orcs.reduce((s, o) => s + o.orcado, 0);
            const aten = global.DashboardPuro.atencoes(c, orcs, semCategoria(ym), hojeIso());
            const rolagem = (area.querySelector('.sc') || {}).scrollTop || 0;
            area.innerHTML = '<div class="dash dc">' + heroHtml(c) + acumuladoHtml(c, teto) + orcamentoHtml(orcs) + atencaoHtml(aten) + assistenteHtml() + resumoHtml(c, ym) + '</div>';
            const sc = area.querySelector('.sc'); if (sc) sc.scrollTop = rolagem;
            this.pilula(aten.length);
        },
        pilula(n) {
            const b = document.getElementById('topoAtencao'); if (!b) return;
            b.hidden = !n; b.querySelector('span').textContent = n + (n === 1 ? ' ponto de atenção' : ' pontos de atenção');
        },
        atualizarTopo() {
            const ym = mesAtual(), c = this.calcular();
            this.pilula(global.DashboardPuro.atencoes(c, orcamentosDoMes(ym), semCategoria(ym), hojeIso()).length);
        },
        filtrar(id) { ESTADO.filtro = id; ESTADO.filtrosAbertos = false; global.renderizarDashboard(); },
        alternarFiltros() { ESTADO.filtrosAbertos = !ESTADO.filtrosAbertos; global.renderizarDashboard(); },
        meuFiltro() { ESTADO.filtro = null; ESTADO.filtrosAbertos = false; },
        marcarPontuais(valor) {
            const ym = mesAtual();
            db_gastos_pontuais.forEach(g => { if (g.mes_ref === ym && !g.origem_regra) g.pago = valor; });
            sincronizarGastosPontuais();
        },
        perguntar(form) {
            const q = (form.q.value || '').trim();
            global._iaPendente = q;
            abrirPainel('relatorios'); if (global.Relatorios) Relatorios.aba('ia');
        },
        alternarValores() {
            ESTADO.ocultar = !ESTADO.ocultar;
            document.documentElement.dataset.ocultar = ESTADO.ocultar ? '1' : '0';
        },
    };
    global.Dashboard = Dashboard;
    global.alternarValores = () => Dashboard.alternarValores();
})(typeof globalThis !== 'undefined' ? globalThis : this);
