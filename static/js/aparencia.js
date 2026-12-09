/* Aparência (Configs › Aparência): tema claro/escuro/automático, fundo, cores de status, efeito de vidro e tamanho.
   Salvo no servidor (aparencia.json). As cores dos presets ficam no visual.css; aqui só para a prévia e o contraste. */

// Contas puras (testadas em tests/test_aparencia.test.js)
const AparenciaPuro = (() => {
    // [chave, nome, descrição, [pago, atenção, estourou, destaque] no claro, [...] no escuro]
    const PRESETS = [
        ['sobria', 'Sóbria', 'padrão', ['#3f6b5e', '#7f5f40', '#7a2c37', '#7a2c37'], ['#9cc5b3', '#d3b590', '#e39aa8', '#e39aa8']],
        ['mineral', 'Mineral', 'azul e ameixa', ['#3e6a7c', '#6b5c33', '#80384f', '#80384f'], ['#9cc3d3', '#d2c08f', '#e2a0b5', '#e2a0b5']],
        ['terrosa', 'Terrosa', 'oliva e tijolo', ['#5a6b3a', '#84532c', '#8e3b2f', '#8e3b2f'], ['#bccb98', '#e0b58f', '#e6a296', '#e6a296']],
        ['classica', 'Clássica', 'semáforo suave', ['#2a6e47', '#7e5609', '#b03a3a', '#b03a3a'], ['#8fd3a9', '#e8c374', '#f0a0a0', '#f0a0a0']],
    ];
    const CHAVES = ['s_ok', 's_atencao', 's_ruim', 's_destaque'];
    // fundo aproximado atrás do texto (vidro sobre o fundo), usado para medir o contraste
    const FUNDO_TEXTO = { light: '#e9e8e6', dark: '#3a3937' };

    function hexValido(h) { return typeof h === 'string' && /^#[0-9a-fA-F]{6}$/.test(h); }
    function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    function hex(c) { return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }
    function luminancia(h) {
        const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function contraste(a, b) {
        const la = luminancia(a), lb = luminancia(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    }
    // igual ao color-mix(in srgb, cor 45%, #fff) do visual.css: cor personalizada no tema escuro
    function clarear(h) { return hex(rgb(h).map(v => v * 0.45 + 255 * 0.55)); }
    function corNoTema(h, tema) { return tema === 'dark' ? clarear(h) : h.toLowerCase(); }
    function cores(status, tema, personalizadas) {
        const p = PRESETS.find(x => x[0] === status);
        if (p) return tema === 'dark' ? p[4] : p[3];
        return CHAVES.map(k => corNoTema(personalizadas[k], tema));
    }
    function nota(h, tema) {
        const c = contraste(corNoTema(h, tema), FUNDO_TEXTO[tema] || FUNDO_TEXTO.light);
        return { razao: c, texto: c.toFixed(1).replace('.', ',') + ':1 · ' + (c >= 4.5 ? 'AA' : 'baixo'), ok: c >= 4.5 };
    }
    function temaDoModo(modo, prefereClaro) { return modo === 'claro' ? 'light' : modo === 'escuro' ? 'dark' : (prefereClaro ? 'light' : 'dark'); }
    return { PRESETS, CHAVES, FUNDO_TEXTO, hexValido, contraste, clarear, corNoTema, cores, nota, temaDoModo };
})();

const Aparencia = (() => {
    const P = AparenciaPuro;
    const MODOS = [['claro', 'Claro'], ['escuro', 'Escuro'], ['auto', 'Automático']];
    const FUNDOS = [['nevoa', 'Névoa'], ['montanha', 'Montanha'], ['ondas', 'Ondas'], ['petalas', 'Pétalas']];
    const TAMANHOS = [['compacta', 'Compacto'], ['normal', 'Normal'], ['confortavel', 'Amplo']];
    const ROTULOS = [['s_ok', 'Pago', 'Confirmações, marcações e progresso'], ['s_atencao', 'Atenção', 'Vencimentos próximos e orçamento acima de 70%'],
                     ['s_ruim', 'Estourou', 'Orçamento acima do limite'], ['s_destaque', 'Destaque da marca', 'Item ativo do menu e ponto de hoje']];
    const PADRAO = { modo: 'auto', fundo: 'nevoa', status: 'sobria', densidade: 'normal', vidro: 'on',
                     s_ok: '#3f6b5e', s_atencao: '#7f5f40', s_ruim: '#7a2c37', s_destaque: '#7a2c37' };
    let rascunho = null;            // cores personalizadas sendo editadas (ainda não aplicadas)
    let salvo = null;               // último estado gravado (o rascunho nunca entra aqui)
    const raiz = () => document.documentElement;
    const midiaClara = () => window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

    function lerVar(nome, padrao) { const v = raiz().style.getPropertyValue(nome).trim(); return P.hexValido(v) ? v.toLowerCase() : padrao; }
    function atual() {
        const d = raiz().dataset;
        return { modo: d.modo || 'auto', fundo: d.fundo || 'nevoa', status: d.status || 'sobria', densidade: d.densidade || 'normal', vidro: d.vidro || 'on',
                 s_ok: lerVar('--s-ok', PADRAO.s_ok), s_atencao: lerVar('--s-atencao', PADRAO.s_atencao),
                 s_ruim: lerVar('--s-ruim', PADRAO.s_ruim), s_destaque: lerVar('--s-destaque', PADRAO.s_destaque) };
    }
    function tema(modo) { const m = midiaClara(); return P.temaDoModo(modo, !!(m && m.matches)); }
    function aplicar(a) {
        const r = raiz();
        r.dataset.modo = a.modo; r.dataset.theme = tema(a.modo); r.dataset.fundo = a.fundo;
        r.dataset.status = a.status; r.dataset.densidade = a.densidade; r.dataset.vidro = a.vidro;
        P.CHAVES.forEach(k => { if (P.hexValido(a[k])) r.style.setProperty('--' + k.replace('_', '-'), a[k].toLowerCase()); });
    }
    function base() { return Object.assign({}, salvo || atual()); }
    function mostrar(a) { aplicar(rascunho ? Object.assign({}, a, rascunho, { status: 'custom' }) : a); }
    function salvar(a) {
        salvo = Object.assign({}, a);
        fetch('/api/aparencia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) }).catch(() => {});
    }
    function escolher(chave, valor) {
        const a = Object.assign(base(), { [chave]: valor });
        if (chave === 'status') rascunho = null;
        mostrar(a); salvar(a); desenhar();
    }
    // Cores personalizadas: prévia ao vivo enquanto edita; só grava em "Aplicar cores"
    function editarCor(chave, valor) {
        if (!P.hexValido(valor)) return;
        if (!rascunho) { const a = base(); rascunho = {}; P.CHAVES.forEach(k => rascunho[k] = a[k]); if (a.status !== 'custom') Object.assign(rascunho, presetComoCustom(a.status)); }
        rascunho[chave] = valor.toLowerCase();
        mostrar(base());
        desenhar();
    }
    function presetComoCustom(status) {
        const p = P.PRESETS.find(x => x[0] === status) || P.PRESETS[0];
        const o = {}; P.CHAVES.forEach((k, i) => o[k] = p[3][i]); return o;
    }
    function aplicarCores() {
        if (!rascunho) return;
        const a = Object.assign(base(), rascunho, { status: 'custom' });
        rascunho = null; aplicar(a); salvar(a); desenhar();
    }
    function restaurar() {
        rascunho = null;
        const a = Object.assign(base(), { status: 'sobria', s_ok: PADRAO.s_ok, s_atencao: PADRAO.s_atencao, s_ruim: PADRAO.s_ruim, s_destaque: PADRAO.s_destaque });
        aplicar(a); salvar(a); desenhar();
    }
    function desenhar() {
        const c = document.getElementById('conteudoAparencia');
        if (!c) return;
        const a = base(), t = raiz().dataset.theme === 'light' ? 'light' : 'dark';
        // cores mostradas nos campos: o rascunho, as personalizadas salvas ou as do preset (no tom do claro)
        const campos = rascunho || (a.status === 'custom' ? a : presetComoCustom(a.status));
        const seg = (lista, atualV, chave) => '<div class="ap2-seg" role="group">' + lista.map(([v, nome]) =>
            `<button type="button" class="${v === atualV ? 'on' : ''}" aria-pressed="${v === atualV}" onclick="Aparencia.escolher('${chave}','${v}')">${nome}</button>`).join('') + '</div>';
        const ef = rascunho ? P.cores('custom', t, rascunho) : P.cores(a.status, t, a);   // cores efetivas no tema atual (prévia)
        c.innerHTML = '<div class="ap2">' +
            '<div class="ap2-sec"><div class="ap2-tit">Tema</div>' + seg(MODOS, a.modo, 'modo') +
            (a.modo === 'auto' ? '<div class="ap2-nota">Segue o tema do Windows (claro ou escuro).</div>' : '') + '</div>' +
            '<div class="ap2-sec"><div class="ap2-tit">Fundo</div><div class="ap2-fundos">' + FUNDOS.map(([v, nome]) =>
                `<button type="button" class="ap2-fundo ${v === a.fundo ? 'on' : ''}" data-f="${v}" aria-pressed="${v === a.fundo}" onclick="Aparencia.escolher('fundo','${v}')"><i></i>${nome}</button>`).join('') + '</div></div>' +
            '<div class="ap2-sec"><div class="ap2-tit">Cores de status</div><div class="ap2-presets">' + P.PRESETS.map(([k, nome, desc, claro]) =>
                `<button type="button" class="ap2-preset ${k === a.status && !rascunho ? 'on' : ''}" aria-pressed="${k === a.status}" onclick="Aparencia.escolher('status','${k}')">` +
                `<span>${nome}</span><span class="ap2-bolas">${claro.slice(0, 3).map(x => `<i style="background:${x}"></i>`).join('')}</span><small>${desc}</small></button>`).join('') + '</div></div>' +
            '<div class="ap2-sec"><div class="ap2-tit">Personalizar' + (a.status === 'custom' && !rascunho ? ' · em uso' : '') + '</div><div>' + ROTULOS.map(([k, nome, desc]) => {
                const n = P.nota(campos[k], t);
                return `<div class="ap2-cor"><label class="amostra" style="background:${P.corNoTema(campos[k], t)}"><input type="color" value="${campos[k]}" aria-label="Cor de ${nome}" oninput="Aparencia.editarCor('${k}',this.value)"></label>` +
                    `<span class="txt"><b>${nome}</b><span>${desc}</span>` +
                    `<span class="ctr ${n.ok ? '' : 'baixo'}" title="Contraste com o fundo (mínimo 4,5:1)">Contraste ${n.texto}</span></span>` +
                    `<input class="hex" value="${campos[k]}" maxlength="7" aria-label="Código de ${nome}" onchange="Aparencia.editarCor('${k}',this.value.trim())"></div>`;
            }).join('') + '</div>' +
            '<div class="ap2-nota">No tema escuro, as cores personalizadas ficam mais claras para manter a leitura.</div>' +
            `<div class="ap2-linha"><button type="button" class="ap2-btn2" onclick="Aparencia.restaurar()">Restaurar padrão</button><button type="button" class="ap2-btn" ${rascunho ? '' : 'disabled'} onclick="Aparencia.aplicarCores()">Aplicar cores</button></div></div>` +
            '<div class="ap2-sec"><div class="ap2-tit">Prévia ao vivo</div><div class="ap2-previa">' +
                `<div class="lin"><span>Lazer</span><span style="color:${ef[2]};font-weight:500">107% · estourou</span></div><div class="ap2-barra"><i style="width:100%;background:${ef[2]}"></i></div>` +
                `<div class="lin"><span>Mercado</span><span style="color:${ef[1]};font-weight:500">82% · atenção</span></div><div class="ap2-barra"><i style="width:82%;background:${ef[1]}"></i></div>` +
                `<div class="lin"><span>Internet</span><span style="color:${ef[0]};font-weight:500">pago</span></div><div class="ap2-barra"><i style="width:100%;background:${ef[0]}"></i></div>` +
                `<div class="lin"><span>Item ativo do menu</span><span style="display:inline-block;width:42px;height:16px;border-radius:4px;box-shadow:inset 3px 0 0 ${ef[3]};background:var(--campo)"></span></div>` +
            '</div></div>' +
            '<div class="ap2-sec"><div class="ap2-tit">Efeito de vidro</div><div class="ap2-chave"><span>Painéis translúcidos<small>Desligue se o Gofre ficar lento neste computador.</small></span>' +
                seg([['on', 'Ligado'], ['off', 'Desligado']], a.vidro, 'vidro') + '</div></div>' +
            '<div class="ap2-sec"><div class="ap2-tit">Tamanho da tela</div>' + seg(TAMANHOS, a.densidade, 'densidade') + '</div>' +
            '</div>';
    }
    function abrir() {
        rascunho = null; salvo = atual();
        document.getElementById('view-configs').classList.add('hidden');
        document.getElementById('view-config-aparencia').classList.remove('hidden');
        desenhar();
    }
    function voltar() {
        if (rascunho) { rascunho = null; aplicar(base()); }     // saiu sem aplicar: volta às cores gravadas
        document.getElementById('view-config-aparencia').classList.add('hidden');
        document.getElementById('view-configs').classList.remove('hidden');
    }
    // modo automático: acompanha a troca de tema do Windows sem reabrir o programa
    const m = typeof window !== 'undefined' ? midiaClara() : null;
    if (m && m.addEventListener) m.addEventListener('change', () => { if (raiz().dataset.modo === 'auto') { raiz().dataset.theme = tema('auto'); desenhar(); } });
    return { abrir, voltar, escolher, atual, editarCor, aplicarCores, restaurar };
})();
function abrirAparencia() { Aparencia.abrir(); }

// Aviso de versão nova (só aparece se o projeto estiver ligado a um repositório do GitHub)
(function () {
    const post = (u, c) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c || {}) });
    function acompanhar(el) {
        const t = setInterval(() => fetch('/api/atualizar_estado').then(r => r.json()).then(e => {
            if (e.fase === 'baixando') el.textContent = 'Baixando a atualização… ' + e.pct + '%';
            else if (e.fase === 'instalando') { el.textContent = 'Instalando… o Gofre vai fechar e abrir de novo sozinho.'; clearInterval(t); }
            else if (e.fase === 'erro') { el.textContent = e.erro; clearInterval(t); }
        }).catch(() => { clearInterval(t); }), 800);
    }
    function montar(el, d, compacto) {
        el.innerHTML = '<button type="button" class="ap-restaurar" id="btnNovaVersao' + (compacto ? 'T' : '') + '"></button>';
        const b = el.firstChild;
        if (d.pode_instalar) {
            b.textContent = 'Nova versão ' + d.nova + ' — Atualizar agora';
            b.onclick = () => { b.disabled = true; post('/api/atualizar_agora').then(() => acompanhar(el)); el.textContent = 'Preparando…'; };
        } else {
            b.textContent = 'Nova versão ' + d.nova + ' disponível — ver';
            b.onclick = () => post('/api/abrir_pagina_projeto', { url: d.url });
        }
    }
    let toast = null;
    function verificar(forcar, el, manual) {
        if (manual && el) el.textContent = 'Verificando…';
        return fetch('/api/atualizacao' + (forcar ? '?forcar=1' : '')).then(r => r.json()).then(d => {
            if (d && d.disponivel) {
                if (el) { el.classList.remove('hidden'); montar(el, d, false); }
                if (!toast || !document.body.contains(toast)) {
                    toast = document.createElement('div');
                    toast.className = 'toast-atualizacao';
                    toast.innerHTML = '<span class="ta-msg"></span><button type="button" class="ta-fechar" title="Depois" aria-label="Fechar">×</button>';
                    document.body.appendChild(toast);
                    montar(toast.querySelector('.ta-msg'), d, true);
                    toast.querySelector('.ta-fechar').onclick = () => toast.remove();
                }
            } else if (manual && el) {
                el.textContent = d && d.erro ? 'Não consegui verificar agora (' + (d.erro_msg || 'sem internet') + '). Tente de novo.'
                    : 'Você está na versão mais recente (' + (d.atual || '') + ').';
            }
        }).catch(() => { if (manual && el) el.textContent = 'Não consegui verificar agora.'; });
    }
    window.verificarAtualizacao = function () {
        const el = document.getElementById('avisoAtualizacao');
        if (el) el.classList.remove('hidden');
        verificar(true, el, true);
    };
    verificar(false, document.getElementById('avisoAtualizacao'), false);
    setInterval(() => verificar(true, document.getElementById('avisoAtualizacao'), false), 30 * 60 * 1000);
    window.addEventListener('focus', () => verificar(false, document.getElementById('avisoAtualizacao'), false));
})();
