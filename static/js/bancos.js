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
        dataHora(iso) {                               // '2026-12-10T18:05:00' -> '10/12 às 18:05'
            const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
            return m ? m[3] + '/' + m[2] + ' às ' + m[4] + ':' + m[5] : 'nunca';
        },
        situacao(s) { return { nova: 'Nova', ja_existe: 'Já lançada', importada: 'Importada', ignorada: 'Ignorada' }[s] || s; },
        parcela(i) { return i.total_parcelas > 1 ? ' · ' + i.parcela_atual + '/' + i.total_parcelas : ''; },
        avisoAbertura(r) {                            // texto do aviso ao abrir o programa (ou nada)
            const n = r && r.contagem ? r.contagem.nova : 0;
            return n ? (n === 1 ? '1 compra nova do banco para classificar.' : n + ' compras novas do banco para classificar.') : '';
        },
    };
    global.BancosPuro = PURO;
    if (typeof document === 'undefined') return;

    const esc = PURO.esc;
    let estado = null, mensagem = '', resultado = null, contas = null, cartoes = [], filaDados = null, verTodas = false, buscando = false;

    async function carregar() {
        try { estado = await (await fetch('/api/pluggy/status')).json(); } catch (e) { estado = null; }
        desenhar();
        carregarFila();
    }
    async function carregarFila() {
        try {
            const [v, f] = await Promise.all([fetch('/api/pluggy/vinculos').then(r => r.json()), fetch('/api/pluggy/fila').then(r => r.json())]);
            contas = v.contas; cartoes = v.cartoes; filaDados = f;
        } catch (e) { contas = null; filaDados = null; }
        desenhar();
    }
    function contasHtml() {
        if (!contas || !contas.length) return '';
        const opcoes = sel => '<option value="">Não importar</option>' + cartoes.map(c =>
            '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('');
        return '<div class="tg-caixa"><b style="font-size:13px">Contas e cartões do banco</b>' + contas.map(c => c.tipo === 'CREDIT'
            ? '<div class="tg-linha" style="align-items:center"><div class="tg-nota" style="flex:1;margin:0"><b style="color:var(--text-main)">' + esc(c.nome) + '</b><br>' +
              'Disponível ' + PURO.moeda(c.disponivel) + ' · vence ' + PURO.data(c.vencimento) + '</div>' +
              '<select class="form-control" style="flex:1" aria-label="Cartão do Gofre" onchange="Bancos.vincular(\'' + esc(c.conta_id) + '\', this.value)">' + opcoes(c.cartao_id) + '</select></div>'
            : '<div class="tg-nota"><b style="color:var(--text-main)">' + esc(c.nome) + '</b> · Saldo ' + PURO.moeda(c.saldo) + '</div>').join('') +
            '<div class="tg-nota">Escolha em qual cartão do Gofre entram as compras de cada cartão do banco.</div></div>';
    }
    function filaHtml() {
        if (!filaDados) return '';
        const c = filaDados.contagem || {}, itens = filaDados.itens || [];
        const visiveis = itens.filter(i => verTodas ? i.situacao !== 'nova' : i.situacao === 'nova').reverse();
        const ocultas = (c.ja_existe || 0) + (c.importada || 0) + (c.ignorada || 0);
        const linha = i => '<div class="tg-linha" style="align-items:center"><div class="tg-nota" style="flex:1;margin:0">' +
            '<b style="color:var(--text-main)">' + esc(i.descricao) + '</b> · ' + PURO.moeda(i.valor) + PURO.parcela(i) +
            '<br>' + PURO.data(i.data) + ' · ' + esc(i.cartao_nome) + ' · fatura ' + esc(i.mes_fatura.slice(5) + '/' + i.mes_fatura.slice(0, 4)) +
            (i.pendente ? ' · ainda pendente no banco' : '') +
            (i.situacao !== 'nova' ? ' · <b>' + PURO.situacao(i.situacao) + '</b>' : '') +
            (i.existente ? '<br>No Gofre: ' + esc(i.existente.desc) + ' em ' + PURO.data(i.existente.data_compra) : '') + '</div>' +
            (i.situacao === 'nova' ? '<button class="btn-blue tg-sec" style="flex:none;padding:6px 10px" onclick="Bancos.ignorar(\'' + esc(i.id) + '\', true)">Ignorar</button>'
                : i.situacao === 'ignorada' ? '<button class="btn-blue tg-sec" style="flex:none;padding:6px 10px" onclick="Bancos.ignorar(\'' + esc(i.id) + '\', false)">Voltar</button>' : '') + '</div>';
        return '<div class="tg-caixa"><div class="tg-estado"><span class="tg-ponto ' + (c.nova ? '' : 'ok') + '"></span>' +
            (c.nova ? c.nova + ' compra(s) nova(s) para classificar' : 'Nenhuma compra nova do banco') + '</div>' +
            '<div class="tg-nota">Última atualização: ' + PURO.dataHora(filaDados.ultima_sincronizacao) +
            '. O Meu Pluggy traz dados novos uma vez por dia.</div>' +
            '<div class="tg-linha"><button class="btn-blue" onclick="Bancos.atualizar()"' + (buscando ? ' disabled' : '') + '>' + (buscando ? 'Buscando…' : 'Atualizar agora') + '</button>' +
            (ocultas ? '<button class="btn-blue tg-sec" onclick="Bancos.alternar()">' + (verTodas ? 'Ver novas' : 'Ver já lançadas e ignoradas (' + ocultas + ')') + '</button>' : '') + '</div>' +
            (visiveis.length ? visiveis.map(linha).join('') : '') +
            (c.nova && !verTodas ? '<div class="tg-linha"><button class="btn-blue" onclick="abrirImportacaoBanco()">Revisar e lançar (' + c.nova + ')</button></div>' : '') + '</div>';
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
        const pronto = e.segredo_definido && e.itens.length;
        c.innerHTML = (pronto ? filaHtml() + contasHtml() + '<div class="mono" style="margin:18px 0 8px">Chaves e itens</div>' : '') +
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
            resultadoHtml() + (pronto ? '' : contasHtml() + filaHtml()) +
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
    async function atualizar() {
        buscando = true; desenhar();
        let r = null;
        try { r = await enviar('/api/pluggy/sincronizar', { forcar: true }); } catch (e) { r = { mensagem: 'Não consegui falar com o programa.' }; }
        buscando = false; mensagem = r.mensagem || '';
        await carregarFila();
    }
    async function vincular(conta_id, cartao_id) {
        const r = await enviar('/api/pluggy/vinculos', { conta_id, cartao_id });
        mensagem = r.ok ? 'Vínculo salvo. Clique em Atualizar agora para buscar as compras.' : (r.mensagem || 'Não foi possível salvar.');
        await carregarFila();
    }
    async function ignorar(id, sim) {
        await enviar('/api/pluggy/fila/decidir', { ids: [id], ignorar: sim });
        await carregarFila();
    }
    function alternar() { verTodas = !verTodas; desenhar(); }
    function abrir() {
        document.getElementById('view-configs').classList.add('hidden');
        document.getElementById('view-config-bancos').classList.remove('hidden');
        mensagem = ''; resultado = null; verTodas = false;
        carregar();
    }
    function voltar() {
        document.getElementById('view-config-bancos').classList.add('hidden');
        Configs.voltar();
    }
    function recarregar() { const v = document.getElementById('view-config-bancos'); if (v && !v.classList.contains('hidden')) carregarFila(); }
    global.Bancos = { abrir, voltar, salvar, testar, adicionar, remover, limpar, atualizar, vincular, ignorar, alternar, recarregar };
    global.abrirBancos = abrir;

    // Ao abrir o programa: busca compras novas (no máximo uma vez por hora) e avisa se houver algo para classificar.
    function aoAbrir() {
        setTimeout(() => {
            fetch('/api/pluggy/sincronizar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
                .then(r => r.json()).then(r => {
                    const texto = PURO.avisoAbertura(r);
                    if (!texto) return;
                    const t = document.createElement('div');
                    t.className = 'toast-atualizacao';
                    t.style.bottom = '84px';
                    t.innerHTML = '<span class="ta-msg">' + esc(texto) + ' <a href="#">Ver</a></span><button type="button" class="ta-fechar" title="Depois" aria-label="Fechar">×</button>';
                    t.querySelector('a').onclick = ev => { ev.preventDefault(); t.remove(); global.abrirImportacaoBanco(); };
                    t.querySelector('.ta-fechar').onclick = () => t.remove();
                    document.body.appendChild(t);
                }).catch(() => { });
        }, 4000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aoAbrir); else aoAbrir();
})(typeof globalThis !== 'undefined' ? globalThis : this);
