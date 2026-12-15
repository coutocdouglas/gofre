const test = require('node:test');
const assert = require('node:assert');
require('../static/js/conferencia.js');
const P = globalThis.ConferenciaPuras;
const cartao = { id: 'c', fechamento: '3', vencimento: '10' };
const lanc = (mes, data, extra) => Object.assign({ cartao_id: 'c', mes_fatura: mes, data_compra: data, total_parcelas: 1 }, extra);

test('abre no fechamento salvo da fatura anterior e fecha na data do PDF', () => {
    const r = P.sugerirPeriodo([lanc('2026-11', '2026-10-20', { fechamento_dia: '2026-11-04' })], cartao, '2026-12', '2026-12-03');
    assert.deepStrictEqual([r.inicio, r.fim, r.origemFim], ['2026-11-04', '2026-12-03', 'PDF']);
});

test('sem nada salvo usa o dia do cartão', () => {
    const r = P.sugerirPeriodo([], cartao, '2027-01', null);
    assert.deepStrictEqual([r.inicio, r.fim], ['2026-12-03', '2027-01-03']);
});

test('sem dia no cartão estima pela última compra da fatura anterior', () => {
    const r = P.sugerirPeriodo([lanc('2026-11', '2026-10-28'), lanc('2026-11', '2026-11-02')],
        { id: 'c', fechamento: '', vencimento: '10' }, '2026-12', null);
    assert.deepStrictEqual([r.inicio, r.fim], ['2026-11-02', '2026-12-02']);
});

test('avisa as compras à vista que ficariam de fora', () => {
    const fs = [lanc('2026-12', '2026-10-01'), lanc('2026-12', '2026-11-10'), lanc('2026-12', '2026-01-01', { total_parcelas: 10 })];
    assert.strictEqual(P.foraDoPeriodo(fs, 'c', '2026-12', '2026-11-03', '2026-12-03').length, 1);
});
