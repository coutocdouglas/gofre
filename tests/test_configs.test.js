const test = require('node:test'), assert = require('node:assert'), vm = require('node:vm'), fs = require('node:fs');
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../static/js/configs.js', 'utf8'), ctx);
test('idade do backup em português', () => {
    const I = ctx.ConfigsPuro.idade;
    assert.strictEqual(I(null), 'ainda não há backup');
    assert.strictEqual(I(30), 'agora há pouco');
    assert.strictEqual(I(600), 'há 10 min');
    assert.strictEqual(I(7200), 'há 2 h');
    assert.strictEqual(I(259200), 'há 3 dias');
});
