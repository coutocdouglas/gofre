// Testa os textos das telas do redesign (sem navegador).  Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'js', 'telas.js'), 'utf-8'), ctx);
const T = ctx.TelasPuro;

test('nota das entradas: já recebido e sem previsão', () => {
    assert.equal(T.notaEntradas([{ data: '2026-12-05' }], '2026-12', '2026-12-09'), 'Recebido em 05/12. Nenhuma entrada prevista nos próximos dias.');
});
test('nota das entradas: próxima entrada prevista', () => {
    assert.equal(T.notaEntradas([{ data: '2026-12-05' }, { data: '2026-12-20' }], '2026-12', '2026-12-09'), 'Recebido em 05/12. Próxima entrada em 20/12.');
});
test('nota das entradas: mês vazio e mês futuro', () => {
    assert.equal(T.notaEntradas([], '2026-12', '2026-12-09'), 'Nenhuma entrada neste mês.');
    assert.equal(T.notaEntradas([{ data: '2027-01-05' }], '2027-01', '2026-12-09'), '1 entrada prevista neste mês.');
});
