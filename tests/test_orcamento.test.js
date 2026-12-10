// Testa as contas do organizador do Orçamento (sem navegador).  Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'js', 'orcamento.js'), 'utf-8'), ctx);
const O = ctx.OrcamentoPuro;

test('limite sugerido é a média arredondada para 10; o limite já definido é respeitado', () => {
    const o = O.organizar(8000, 2790, [{ id: 'a', nome: 'Mercado' }, { id: 'b', nome: 'Lazer' }], { a: 1133, b: 694 }, { a: 0, b: 560 });
    const a = o.linhas.find(l => l.id === 'a'), b = o.linhas.find(l => l.id === 'b');
    assert.equal(a.limite, 1130); assert.equal(a.definido, false);
    assert.equal(b.limite, 560); assert.equal(b.definido, true);
});

test('flexíveis somam os limites e a sobra é renda − certas − flexíveis', () => {
    const o = O.organizar(8000, 2790, [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }], { a: 1000, b: 500 }, {});
    assert.equal(o.flex, 1500);
    assert.equal(o.sobra, 3710);
    assert.equal(o.linhas[0].id, 'a');                       // ordenadas do maior limite para o menor
});

test('categoria sem histórico nem limite não aparece', () => {
    const o = O.organizar(1000, 0, [{ id: 'a', nome: 'A' }], { a: 0 }, {});
    assert.equal(o.linhas.length, 0);
});

test('nível da barra: neutra até 70%, atenção de 70%, estourou em 100%', () => {
    assert.equal(O.nivel(45), ''); assert.equal(O.nivel(70), 'warn'); assert.equal(O.nivel(99), 'warn'); assert.equal(O.nivel(107), 'bad');
});
