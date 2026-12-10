const test = require('node:test'), assert = require('node:assert'), vm = require('node:vm'), fs = require('node:fs');
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../static/js/bancos.js', 'utf8'), ctx);
const P = ctx.BancosPuro;
test('moeda em reais', () => {
    assert.strictEqual(P.moeda(1234.5).replace(/ /g, ' '), 'R$ 1.234,50');
    assert.strictEqual(P.moeda(null), '—');
    assert.strictEqual(P.moeda('abc'), '—');
});
test('data da Pluggy em dia/mês/ano', () => {
    assert.strictEqual(P.data('2026-12-12T00:00:00.000Z'), '12/12/2026');
    assert.strictEqual(P.data(null), '—');
});
test('tipo de conta em português', () => {
    assert.strictEqual(P.tipoConta('CREDIT'), 'Cartão de crédito');
    assert.strictEqual(P.tipoConta('BANK'), 'Conta');
});
test('texto vindo da Pluggy é escapado na tela', () => {
    assert.strictEqual(P.esc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});
test('data e hora da última atualização', () => {
    assert.strictEqual(P.dataHora('2026-12-10T18:05:00'), '10/12 às 18:05');
    assert.strictEqual(P.dataHora(null), 'nunca');
});
test('situação e parcela em português', () => {
    assert.strictEqual(P.situacao('ja_existe'), 'Já lançada');
    assert.strictEqual(P.parcela({ total_parcelas: 3, parcela_atual: 2 }), ' · 2/3');
    assert.strictEqual(P.parcela({ total_parcelas: 1, parcela_atual: 1 }), '');
});
test('aviso ao abrir só quando há compra nova', () => {
    assert.strictEqual(P.avisoAbertura({ contagem: { nova: 0 } }), '');
    assert.strictEqual(P.avisoAbertura({ ok: false, erro: 'nao_configurado' }), '');
    assert.strictEqual(P.avisoAbertura({ contagem: { nova: 1 } }), '1 compra nova do banco para classificar.');
    assert.strictEqual(P.avisoAbertura({ contagem: { nova: 4 } }), '4 compras novas do banco para classificar.');
});
test('mês da fatura por extenso', () => {
    assert.strictEqual(P.mes('2026-12'), 'dez/2026');
});
test('marca como paga só fatura recente paga no banco e ainda não marcada', () => {
    const fs = [
        { cartao_id: 'a', mes: '2026-12', vencimento: '2026-12-10', pago_em: '2026-12-09' },
        { cartao_id: 'b', mes: '2026-12', vencimento: '2026-12-12', pago_em: null },
        { cartao_id: 'a', mes: '2026-11', vencimento: '2026-11-10', pago_em: '2026-11-10' },
        { cartao_id: 'a', mes: '2026-08', vencimento: '2026-08-10', pago_em: '2026-08-10' },
    ];
    const pagos = [{ cartao_id: 'a', mes: '2026-11', pago: true }];
    const r = P.faturasParaMarcar(fs, pagos, '2026-12-15');
    assert.deepStrictEqual(Array.from(r, f => f.mes), ['2026-12']);
});
test('texto da autorização', () => {
    assert.match(P.textoAutorizacao({ rotulo: 'Banco X', faltam_dias: 12 }), /vence em 12 dias/);
    assert.match(P.textoAutorizacao({ rotulo: 'Banco X', faltam_dias: -1 }), /venceu/);
});
