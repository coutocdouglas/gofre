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

test('nomes de quem: um, dois ou mais', () => {
    assert.equal(T.listaNomes(['Douglas']), 'Douglas');
    assert.equal(T.listaNomes(['Douglas', 'Ana']), 'Douglas e Ana');
    assert.equal(T.listaNomes(['A', 'B', 'C']), 'A, B e C');
});
test('sugestão de categoria: a da mesma descrição primeiro, depois as mais usadas', () => {
    const f = [{ desc: 'Uber', cat_id: 't' }, { desc: 'Uber', cat_id: 't' }, { desc: 'Mesa', cat_id: 'r' }, { desc: 'X', cat_id: 'l' }, { desc: 'Y', cat_id: 'l' }, { desc: 'Z', cat_id: 'l' }];
    const s = T.sugerirCategorias({ desc: 'Mesa' }, f, 3);
    assert.equal(s.sugerida, 'r'); assert.equal(s.ids[0], 'r'); assert.equal(s.ids.length, 3);
    assert.equal(T.sugerirCategorias({ desc: 'Novo' }, f, 3).sugerida, null);
});
test('dias até o vencimento', () => { assert.equal(T.diasAte('2026-12-09', '2026-12-15'), 6); });
