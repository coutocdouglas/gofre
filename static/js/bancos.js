/* Configurações > Bancos (Meu Pluggy). As chaves ficam só no computador (arquivo pluggy.json);
   a tela nunca recebe o Client Secret de volta inteiro. Somente leitura: o Gofre nunca mexe no banco. */
(function (global) {
    const PURO = {
        esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
        moeda(v) {
            if (v == null || v === '' || isNaN(Number(v))) return '—';
            return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        },
        data(iso) {                                   // '2026-12-12T00:00:00.000Z' -> '12/12/2026'
            const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
            return m ? m[3] + '/' + m[2] + '/' + m[1] : '—';
        },
        tipoConta(t) { return t === 'CREDIT' ? 'Cartão de crédito' : t === 'BANK' ? 'Conta' : (t || 'Conta'); },
    };
    global.BancosPuro = PURO;
    if (typeof document === 'undefined') return;

    const esc = PURO.esc;
    let estado = null, mensagem = '', resultado = null;

    async function carregar() {
        try { estado = await (await fetch('/api/pluggy/status')).json(); } catch (e) { estado = null; }
        desenhar();
    }
    function contaHtml(c) {
        const cartao = c.tipo === 'CREDIT';
        return '<div class="tg-nota"><b style="color:var(--text-main)">' + esc(c.nome) + '</b> · ' + PURO.tipoConta(c.tipo) +
            '<br>' + (cartao ? 'Em aberto: ' : 'Saldo: ') + PURO.moeda(c.saldo) +
            (cartao ? ' · Disponível: ' + PURO.moeda(c.disponivel) + ' · Vence: ' + PURO.data(c.vencimento) : '') + '</div>';
    }
    function resultadoHtml() {
        if (!resultado || !resultado.itens) return '';
        return resultado.itens.map(i =>
            '<div class="tg-caixa"><div class="tg-estado"><span class="tg-ponto ' + (i.erro ? 'erro' : 'ok') + '"></span>' + esc(i.rotulo) +
            (i.conector ? ' · ' + esc(i.conector) : '') + '</div>' +
            (i.erro ? '<div class="tg-nota" style="color:var(--danger)">' + esc(i.erro) + '</div>'
                : '<div class="tg-nota">Atualizado pelo banco em ' + PURO.data(i.atualizado_em) + '.</div>' + i.contas.map(contaHtml).join('')) + '</div>').join('');
    }
    function desenhar() {
        const c = document.getElementById('conteudoBancos');
        if (!c) return;
        if (!estado) { c.innerHTML = '<div class="tg-nota">Não consegui consultar o programa agora.</div>'; return; }
        const e = estado;
        c.innerHTML =
            '<div class="tg-caixa"><b style="font-size:13px">Como configurar</b><ol class="tg-passos">' +
            '<li>Em <b>meu.pluggy.ai</b>, conecte seus bancos.</li>' +
            '<li>Em <b>dashboard.pluggy.ai</b> › Aplicações, abra sua aplicação, clique em <b>Demo</b> › <b>Conectar Conta</b> e escolha <b>MeuPluggy</b>.</li>' +
            '<li>Ainda na Demo, clique em cada item de <b>Itens Conectados</b> e copie o <b>id</b>.</li>' +
            '<li>Copie o <b>Client ID</b> e o <b>Client Secret</b> da <b>mesma aplicação</b> e cole abaixo.</li></ol>' +
            '<div class="tg-nota">Os dados dos bancos só são lidos, nunca alterados. As chaves ficam apenas neste computador. ' +
            'O Meu Pluggy atualiza a cada 24 horas e a autorização vale 1 ano.</div></div>' +

            '<div class="form-group"><label>Client ID</label>' +
            '<input type="text" id="bp-id" class="form-control" autocomplete="off" value="' + esc(e.client_id) + '" placeholder="Código da aplicação"></div>' +
            '<div class="form-group"><label>Client Secret' + (e.segredo_definido ? ' (já salvo: ' + esc(e.segredo_mascarado) + ')' : '') + '</label>' +
            '<input type="password" id="bp-segredo" class="form-control" autocomplete="off" placeholder="' + (e.segredo_definido ? 'Deixe vazio para manter o atual' : 'pluggy_sk_…') + '"></div>' +
            '<div class="tg-linha"><button class="btn-blue" onclick="Bancos.salvar()">Salvar</button>' +
            '<button class="btn-blue tg-sec" onclick="Bancos.testar()">Testar</button></div>' +
            (mensagem ? '<div class="tg-aviso">' + esc(mensagem) + '</div>' : '') +

            '<div class="tg-caixa" style="margin-top:16px"><b style="font-size:13px">Itens (um por banco)</b>' +
            (e.itens.length ? e.itens.map((i, n) =>
                '<div class="tg-linha" style="align-items:center"><div class="tg-nota" style="flex:1;margin:0"><b style="color:var(--text-main)">' + esc(i.rotulo) +
                '</b><br>' + esc(i.id) + '</div><button class="btn-blue tg-sec" style="flex:none;padding:6px 10px" onclick="Bancos.remover(' + n + ')">Remover</button></div>').join('')
                : '<div class="tg-nota">Nenhum item ainda.</div>') +
            '<div class="tg-linha"><input type="text" id="bp-rotulo" class="form-control" style="flex:1" placeholder="Nome (ex.: Inter)">' +
            '<input type="text" id="bp-item" class="form-control" style="flex:2" placeholder="Id do item"></div>' +
            '<div class="tg-linha"><button class="btn-blue tg-sec" onclick="Bancos.adicionar()">Adicionar item</button></div></div>' +
            resultadoHtml() +
            (e.segredo_definido ? '<div class="tg-linha"><button class="btn-blue tg-sec" onclick="Bancos.limpar()">Apagar o Client Secret</button></div>' : '');
    }
    async function enviar(url, corpo) {
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
        return r.json();
    }
    async function gravar(corpo, ok) {
        const r = await enviar('/api/pluggy/config', corpo);
        if (r.ok) { estado = r; mensagem = ok || 'Salvo.'; } else { mensagem = r.mensagem || 'Não foi possível salvar.'; }
        desenhar();
        return r.ok;
    }
    function lerCampos() {
        const corpo = { client_id: document.getElementById('bp-id').value.trim() };
        const s = document.getElementById('bp-segredo').value.trim();
        if (s) corpo.client_secret = s;
        return corpo;
    }
    async function salvar() { await gravar(lerCampos()); }
    async function testar() {
        if (!(await gravar(lerCampos(), 'Testando…'))) return;
        resultado = null; mensagem = 'Testando…'; desenhar();
        const r = await enviar('/api/pluggy/testar');
        mensagem = r.mensagem || (r.ok ? 'Funcionou.' : 'Não funcionou.');
        resultado = r.itens ? r : null;
        desenhar();
    }
    async function adicionar() {
        const rotulo = document.getElementById('bp-rotulo').value.trim(), id = document.getElementById('bp-item').value.trim();
        if (!id) { mensagem = 'Cole o id do item.'; desenhar(); return; }
        await gravar({ itens: estado.itens.concat([{ id, rotulo: rotulo || 'Banco' }]) }, 'Item adicionado.');
    }
    async function remover(n) {
        const i = estado.itens[n];
        if (!i || !confirm('Remover o item "' + i.rotulo + '" do Gofre? Isso não apaga nada no banco nem na Pluggy.')) return;
        await gravar({ itens: estado.itens.filter((_, k) => k !== n) }, 'Item removido.');
    }
    async function limpar() {
        if (!confirm('Apagar o Client Secret salvo neste computador?')) return;
        await gravar({ limpar_segredo: true }, 'Client Secret apagado.');
    }
    function abrir() {
        document.getElementById('view-configs').classList.add('hidden');
        document.getElementById('view-config-bancos').classList.remove('hidden');
        mensagem = ''; resultado = null;
        carregar();
    }
    function voltar() {
        document.getElementById('view-config-bancos').classList.add('hidden');
        Configs.voltar();
    }
    global.Bancos = { abrir, voltar, salvar, testar, adicionar, remover, limpar };
    global.abrirBancos = abrir;
})(typeof globalThis !== 'undefined' ? globalThis : this);
