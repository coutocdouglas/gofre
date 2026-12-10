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
