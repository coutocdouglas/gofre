/* Página Configs (Configs.dc.html): lista de ajustes, Aparência resumida, estado do sistema e backups.
   As telas de edição (cartões, pessoas, categorias, Telegram, extrato, diagnóstico) continuam no painel lateral. */
(function (global) {
    const PURO = {
        // "há 3 min", "há 2 h", "há 4 dias"
        idade(seg) {
            if (seg == null) return 'ainda não há backup';
            if (seg < 90) return 'agora há pouco';
            if (seg < 5400) return 'há ' + Math.round(seg / 60) + ' min';
            if (seg < 129600) return 'há ' + Math.round(seg / 3600) + ' h';
            return 'há ' + Math.round(seg / 86400) + ' dias';
        },
    };
    global.ConfigsPuro = PURO;
    if (typeof document === 'undefined') return;

    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const SVG = p => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
    const USO = id => '<svg class="ic"><use href="#' + id + '"/></svg>';
    const ITENS = [
        ['cartoes', USO('i-cartao'), 'Cartões', 'Fechamento, vencimento e cor', 'abrirConfigCartoes'],
        ['pessoas', USO('i-users'), 'Pessoas', 'Quem divide gastos com você', 'abrirConfigPessoas'],
        ['categorias', USO('i-folder'), 'Categorias', 'Categorias e subcategorias', 'abrirConfigCategorias'],
        ['bancos', SVG('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'), 'Bancos', 'Inter e XP pelo Meu Pluggy', null],
        ['conta', SVG('<path d="M7 18a4 4 0 01-.5-8 5.5 5.5 0 0110.7-1A4.5 4.5 0 0117 18z"/>'), 'Conta e sincronização', 'Login e dados iguais em qualquer computador', null],
        ['telegram', USO('i-bot'), 'Telegram', 'Lançar gastos pelo celular', 'abrirTelegram'],
        ['extrato', USO('i-file'), 'Gerar extrato', 'Imagem por pessoa e mês', 'abrirExtrato'],
        ['diagnostico', USO('i-pulse'), 'Diagnóstico do sistema', 'Funcionamento e erros', 'abrirDiagnostico'],
    ];
    const MODOS = [['claro', 'Claro'], ['escuro', 'Escuro'], ['auto', 'Automático']];
    const FUNDOS = [['nevoa', 'Névoa'], ['ondas', 'Ondas'], ['montanha', 'Montanha'], ['petalas', 'Pétalas']];
    const lsGet = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
    const lsSet = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) { } };
    const estado = { backup: null, servidor: null, desktop: null };
    let area = null;

    function lista() {
        return ITENS.map(([id, ico, tit, sub, fn]) =>
            '<div class="cfg-item' + (fn ? '' : ' off') + '"' + (fn ? ' role="button" tabindex="0" onclick="Configs.abrir(\'' + id + '\')" onkeydown="if(event.key===\'Enter\')Configs.abrir(\'' + id + '\')"' : '') + '>' +
            '<span class="cfg-ico">' + ico + '</span><span class="cfg-txt"><b>' + tit + '</b><span>' + sub + '</span></span>' +
            (fn ? '' : '<span class="chip peq-chip">Em breve</span>') + '<span class="cfg-seta">' + USO('i-chevr') + '</span></div>').join('');
    }
    function cartaoAparencia() {
        const a = typeof Aparencia !== 'undefined' ? Aparencia.atual() : { modo: 'auto', fundo: 'nevoa', status: 'sobria', vidro: 'on', densidade: 'normal' };
        const P = AparenciaPuro;
        const preset = P.PRESETS.find(p => p[0] === a.status);
        const bolas = (preset ? preset[3].slice(0, 3) : [a.s_ok, a.s_atencao, a.s_ruim]).map(c => '<i style="background:' + c + '"></i>').join('');
        const seg = (l, v, k) => l.map(([x, n]) => '<button type="button" class="cfg-pill' + (x === v ? ' on' : '') + '" aria-pressed="' + (x === v) + '" onclick="Aparencia.escolher(\'' + k + '\',\'' + x + '\')">' + n + '</button>').join('');
        return '<div class="ph"><span>Aparência</span></div>' +
            '<button type="button" class="cfg-status" onclick="Aparencia.abrir()"><span class="ap2-bolas">' + bolas + '</span><b>Cores de status</b><span class="mu">Personalizar</span>' + USO('i-chevr') + '</button>' +
            '<div class="mono">Tema</div><div class="cfg-trio">' + seg(MODOS, a.modo, 'modo') + '</div>' +
            '<div class="mono">Plano de fundo</div><div class="cfg-fundos">' + FUNDOS.map(([v, n]) =>
                '<button type="button" class="ap2-fundo cfg-fundo' + (v === a.fundo ? ' on' : '') + '" data-f="' + v + '" aria-pressed="' + (v === a.fundo) + '" aria-label="' + n + '" title="' + n + '" onclick="Aparencia.escolher(\'fundo\',\'' + v + '\')"><i></i></button>').join('') + '</div>' +
            '<div class="mono">Privacidade</div>' +
            '<label class="cfg-chk"><input type="checkbox" ' + (lsGet('gofre_ocultar_inicio') ? 'checked' : '') + ' onchange="Configs.opcao(\'gofre_ocultar_inicio\',this.checked)"> Começar com os valores ocultos</label>' +
            '<label class="cfg-chk"><input type="checkbox" ' + (lsGet('gofre_ocultar_30s') ? 'checked' : '') + ' onchange="Configs.opcao(\'gofre_ocultar_30s\',this.checked)"> Ocultar de novo após 30 segundos</label>' +
            janelasWindows() +
            '<div class="mono">Efeito de vidro e tamanho</div><div class="cfg-trio">' + seg([['on', 'Vidro ligado'], ['off', 'Vidro desligado']], a.vidro, 'vidro') + '</div>' +
            '<div class="cfg-trio">' + seg([['compacta', 'Compacto'], ['normal', 'Normal'], ['confortavel', 'Amplo']], a.densidade, 'densidade') + '</div>';
    }
    // Só aparece no programa de Windows (rodando pelo navegador não há janela de resumo nem início com o Windows)
    function janelasWindows() {
        const d = estado.desktop;
        if (!d || !d.disponivel) return '';
        return '<div class="mono">Janelas do Windows</div>' +
            '<label class="cfg-chk"><input type="checkbox" ' + (d.resumo_ao_abrir ? 'checked' : '') + ' onchange="Configs.desktop(\'resumo_ao_abrir\',this.checked)"> Mostrar o resumo do mês ao abrir</label>' +
            '<label class="cfg-chk"' + (d.inicio_disponivel ? '' : ' title="Disponível só no programa instalado (.exe)"') + '><input type="checkbox" ' + (d.inicio_com_windows ? 'checked' : '') + (d.inicio_disponivel ? '' : ' disabled') +
            ' onchange="Configs.desktop(\'inicio_com_windows\',this.checked)"> Abrir o Gofre junto com o Windows</label>';
    }
    function desenhar() {
        if (!area) return;
        const b = estado.backup, ok = estado.servidor !== false;
        area.innerHTML = '<div class="cfg dc">' +
            '<section class="g cfg-lista"><div class="ph"><span>Configurações</span><span class="mono">Gofre ' + esc(document.body.dataset.versao || '') + '</span></div><div class="sc">' + lista() + '</div>' +
                '</section>' +
            '<section class="g cfg-apar">' + cartaoAparencia() + '</section>' +
            '<section class="g cfg-sis" role="button" tabindex="0" onclick="Configs.abrir(\'diagnostico\')"><div class="cfg-ok' + (ok ? '' : ' mal') + '">' + (ok ? SVG('<path d="M5 12l5 5 9-10"/>') : SVG('<path d="M6 6l12 12M18 6L6 18"/>')) + '</div>' +
                '<div><b>' + (ok ? 'Sistema funcionando normalmente' : 'Sem resposta do programa') + '</b><div class="mu" style="font-size:12px">' + (ok ? 'Nenhum erro detectado' : 'Abra o diagnóstico para ver detalhes') + '</div><div class="mu" style="font-size:12px"><a href="#" onclick="event.stopPropagation();verificarAtualizacao();return false" style="color:inherit">Verificar atualizações</a></div><div id="avisoAtualizacao" class="hidden"></div></div></section>' +
            '<section class="g cfg-bkp"><div class="ph"><span>Backups</span><span class="chip peq-chip">Automático</span></div><div style="flex:1"></div>' +
                '<div class="mu" style="font-size:12px;line-height:1.7">Último: ' + (b ? ConfigsPuro.idade(b.idade_segundos) : '…') + '<br>Pasta externa: ' + (b ? (b.externo ? (b.externo_ok === false ? 'com erro na última cópia' : 'configurada') : 'não configurada') : '…') + '</div></section>' +
            '<section class="g cfg-banco"><div class="ph"><span>Conecte seu banco</span><span class="chip peq-chip">Em breve</span></div><p class="mu" style="margin:0;font-size:12px">Inter e XP pelo Meu Pluggy, com atualização automática.</p></section></div>';
    }
    function carregar() {
        fetch('/desktop/estado').then(r => r.json()).then(d => { estado.desktop = d; desenhar(); }).catch(() => { });
        fetch('/api/backup/estado').then(r => r.json()).then(d => { estado.backup = d; estado.servidor = true; desenhar(); }).catch(() => { estado.servidor = false; desenhar(); });
    }
    const Configs = {
        renderizar(el) { area = el || document.getElementById('area-exibicao-configs'); desenhar(); carregar(); },
        atualizar() { if (typeof painelAberto !== 'undefined' && painelAberto === 'configs') desenhar(); },
        abrir(id) {
            const item = ITENS.find(x => x[0] === id); if (!item || !item[4]) return;
            document.getElementById('rightSidebar').classList.add('active');
            global[item[4]]();
        },
        voltar() { document.getElementById('rightSidebar').classList.remove('active'); },
        opcao(chave, v) { lsSet(chave, v); },
        desktop(chave, valor) {
            fetch('/desktop/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [chave]: valor }) })
                .then(r => r.json().then(d => ({ ok: r.ok, d })))
                .then(({ ok, d }) => {
                    if (ok) estado.desktop = d;
                    else if (global.mostrarAviso) global.mostrarAviso(d.erro || 'Não foi possível alterar.', 'erro');
                    desenhar();
                }).catch(() => desenhar());
        },
    };
    global.Configs = Configs;

    // privacidade: começar oculto e voltar a ocultar depois de 30 s
    function iniciar() {
        if (lsGet('gofre_ocultar_inicio') && global.Dashboard && document.documentElement.dataset.ocultar !== '1') Dashboard.alternarValores();
        const olho = document.getElementById('btnOlho');
        if (olho) olho.addEventListener('click', () => {
            if (document.documentElement.dataset.ocultar === '1' || !lsGet('gofre_ocultar_30s')) return;
            setTimeout(() => { if (document.documentElement.dataset.ocultar !== '1') Dashboard.alternarValores(); }, 30000);
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(typeof globalThis !== 'undefined' ? globalThis : this);
