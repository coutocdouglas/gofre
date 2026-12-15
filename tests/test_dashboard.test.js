// Testa as contas do Dashboard (sem navegador).  Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'js', 'dashboard.js'), 'utf-8'), ctx);
const D = ctx.DashboardPuro;

const P = 'p1', ANA = 'p2';
const g = (id, v, dia, fixo, pago, div) => ({ id, desc: id, mes_ref: '2026-12', data: '2026-12-' + String(dia).padStart(2, '0'), origem_regra: fixo ? 'r' : null, pago, divisao: div || [{ pessoa_id: P, valor: v }] });
const dados = () => ({
    idPrincipal: P, pessoas: [{ id: P, nome: 'Douglas' }, { id: ANA, nome: 'Ana' }],
    gastos: [g('Aluguel', 1350, 5, true, true), g('Energia', 186.4, 9, true, true), g('Internet', 119.9, 12, true, false), g('Mercado', 430.5, 3, false, true),
        g('Jantar', 250, 8, false, true, [{ pessoa_id: P, valor: 100 }, { pessoa_id: ANA, valor: 150 }])],
    faturas: [{ cartao_id: 'k1', mes_fatura: '2026-12', divisao: [{ pessoa_id: P, valor: 1000 }, { pessoa_id: ANA, valor: 482.3 }] }],
    cartoes: [{ id: 'k1', nome: 'Inter', vencimento: '15' }],
    transacoes: [{ data: '2026-12-05', valor: 8000 }, { data: '2026-11-05', valor: 999 }],
    pagFatura: [], pagPessoas: [{ pessoa_id: ANA, mes: '2026-12', recebido: true }],
});

test('totais do mês: entradas, pago, a pagar e disponível', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    assert.equal(c.entradas, 8000);
    assert.equal(c.pago, 2216.9);
    assert.equal(c.aPagar, 1602.2);
    assert.equal(c.disponivel, 4180.9);
});

test('dias restantes e valor por dia', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    assert.equal(c.diasRestantes, 22);
    assert.equal(c.porDia, Math.round(c.disponivel / 22 * 100) / 100);
    assert.equal(D.calcular(dados(), '2026-12', '2026-12-31', 'todos').diasRestantes, 0);
    assert.equal(D.calcular(dados(), '2026-12', '2027-01-05', 'todos').porDia, null);       // mês encerrado
    assert.equal(D.calcular(dados(), '2026-12', '2026-11-20', 'todos').diasRestantes, 31);  // mês futuro
});

test('filtro por pessoa mostra só a parte dela; dívidas de outros não entram nos totais', () => {
    const d = dados();
    const dou = D.calcular(d, '2026-12', '2026-12-09', P);
    assert.equal(dou.pago, 2066.9);
    assert.equal(dou.devem.length, 1);
    assert.equal(dou.devem[0].valor, 632.3);
    assert.equal(dou.devem[0].pago, true);
    const ana = D.calcular(d, '2026-12', '2026-12-09', ANA);
    assert.equal(ana.devem.length, 0);
    assert.equal(ana.pago, 150);
});

test('conferidos contam itens pagos e dívidas recebidas', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    assert.equal(c.total, c.fixos.length + c.cartoes.length + c.pontuais.length + c.devem.length);
    assert.equal(c.conferidos, c.fixos.filter(i => i.pago).length + c.pontuais.filter(i => i.pago).length + 1);
});

test('gasto acumulado termina no total já pago e a projeção em pago + a pagar', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    assert.equal(c.acumulado.length, 9);
    assert.equal(c.acumulado[8], c.pago);
    assert.ok(c.acumulado.every((v, i, a) => i === 0 || v >= a[i - 1]));
    assert.equal(c.projecao, Math.round((c.pago + c.aPagar) * 100) / 100);
});

test('situação da linha: pago, vence em N dias, venceu', () => {
    assert.deepEqual(JSON.parse(JSON.stringify(D.situacao({ pago: true }, '2026-12-09'))), { texto: 'Pago', nivel: 'ok' });
    assert.equal(D.situacao({ pago: false, venc: '2026-12-12' }, '2026-12-09').texto, 'Vence em 3 dias · 12/12');
    assert.equal(D.situacao({ pago: false, venc: '2026-12-22' }, '2026-12-09').nivel, 'mu');
    assert.equal(D.situacao({ pago: false, venc: '2026-12-15' }, '2026-12-09').nivel, 'warn');
    assert.equal(D.situacao({ pago: false, venc: '2026-12-07' }, '2026-12-09').texto, 'Venceu há 2 dias · 07/12');
});

test('gráfico: geometria do desenho (14 a 466, dia 9 de 31 em x=134,5)', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    const gr = D.grafico(c, 0);
    assert.equal(gr.ponto[0], '134.5');
    assert.ok(gr.projecao.endsWith('466.0,' + gr.projecao.split(' ')[1].split(',')[1]));
});

test('pontos de atenção: orçamento estourado, fatura perto do vencimento, sem categoria', () => {
    const c = D.calcular(dados(), '2026-12', '2026-12-09', 'todos');
    const l = D.atencoes(c, [{ nome: 'Lazer', gasto: 640, orcado: 600, pct: 106.7 }, { nome: 'Mercado', gasto: 100, orcado: 600, pct: 16 }], 3, '2026-12-09');
    assert.equal(l.length, 3);
    assert.equal(l[0].nivel, 'bad');
    assert.match(l[1].titulo, /Fatura Inter vence em 6 dias/);
    assert.match(l[2].titulo, /3 lançamentos para classificar/);
});

test('fixo no cartão aparece à parte, com o cartão, sem somar de novo', () => {
    const d = dados(), antes = D.calcular(d, '2026-12', '2026-12-09', P);
    d.faturas.push({ id: 'f2', desc: 'Academia', fixo: true, cartao_id: 'k1', mes_fatura: '2026-12', divisao: [{ pessoa_id: P, valor: 99 }] });
    const c = D.calcular(d, '2026-12', '2026-12-09', P);
    assert.equal(c.fixosCartao.length, 1);
    assert.equal(c.fixosCartao[0].cartao, 'Inter');
    assert.equal(c.aPagar, Math.round((antes.aPagar + 99) * 100) / 100);      // só uma vez, dentro da fatura
    assert.equal(c.total, antes.total);
    assert.equal(D.calcular(d, '2026-12', '2026-12-09', ANA).fixosCartao.length, 0);
});
