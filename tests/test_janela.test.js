// Testa as contas da janela "Resumo do mês" (sem navegador).  Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console, Intl };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['dashboard.js', 'janela.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'js', f), 'utf-8'), ctx);
const J = ctx.JanelaPuro;

const P = 'p1', ANA = 'p2';
const g = (id, v, dia, fixo, pago, extra) => Object.assign({ id, desc: id, mes_ref: '2026-12', data: '2026-12-' + String(dia).padStart(2, '0'), origem_regra: fixo ? 'r' : null, pago, divisao: [{ pessoa_id: P, valor: v }] }, extra || {});
const dados = () => ({
    idPrincipal: P, pessoas: [{ id: P, nome: 'Douglas' }, { id: ANA, nome: 'Ana' }],
    gastos: [g('Aluguel', 1350, 5, true, true), g('Energia', 186.4, 9, true, true), g('Internet', 119.9, 10, true, false),
        g('Academia', 90, 10, true, false), g('Condomínio', 300, 2, true, false), g('Plano', 55, 20, true, false), g('Seguro', 70, 28, true, false),
        g('Mercado', 430.5, 3, false, true, { cat_id: 'c_mercado' }),
        g('Cinema', 160, 8, false, true, { cat_id: 'c_lazer', divisao: [{ pessoa_id: P, valor: 80 }, { pessoa_id: ANA, valor: 80 }] })],
    faturas: [{ cartao_id: 'k1', mes_fatura: '2026-12', cat_id: 'c_lazer', divisao: [{ pessoa_id: P, valor: 100 }] }],
    cartoes: [{ id: 'k1', nome: 'Inter', vencimento: '15' }],
    transacoes: [{ data: '2026-12-05', valor: 8000 }, { data: '2026-11-05', valor: 999 }],
    pagFatura: [], pagPessoas: [],
    categorias: [{ id: 'c_lazer', nome: 'Lazer' }, { id: 'c_mercado', nome: 'Mercado' }, { id: 'c_sem', nome: 'Sem limite' }],
    orcamentos: [{ cat_id: 'c_lazer', subcat_id: '', mes: '2026-12', valor: 150 }, { cat_id: 'c_mercado', subcat_id: '', mes: '2026-12', valor: 500 },
        { cat_id: 'c_mercado', subcat_id: '', mes: '2026-11', valor: 9999 }],
});
const HOJE = '2026-12-09';

test('totais e regra B do disponível (entradas − pago − a pagar), igual ao Dashboard', () => {
    const r = J.resumo(dados(), HOJE);
    const c = ctx.DashboardPuro.calcular(dados(), '2026-12', HOJE, 'todos');
    assert.equal(r.entradas, 8000);
    assert.equal(r.pago, c.pago);
    assert.equal(r.aPagar, c.aPagar);
    assert.equal(r.disponivel, Math.round((r.entradas - r.pago - r.aPagar) * 100) / 100);
    assert.equal(r.diasRestantes, 22);
    assert.equal(r.porDia, c.porDia);
    assert.equal(r.mes, 'dezembro');
});

test('orçamento: só a parte do Douglas (despesas e faturas), ordenado pelo mais perto do limite', () => {
    const o = J.orcamentos(dados(), '2026-12');
    assert.deepEqual(o.map(x => x.nome), ['Lazer', 'Mercado']);          // sem orçamento no mês não entra
    assert.equal(o[0].gasto, 180);                                       // 80 (cinema dividido) + 100 (fatura)
    assert.equal(Math.round(o[0].pct), 120);
    assert.equal(Math.round(o[1].pct), 86);
    assert.equal(J.nivel(120), 'bad');
    assert.equal(J.nivel(86), 'warn');
    assert.equal(J.nivel(40), '');
});

test('contas a pagar: ordem por data, atrasadas primeiro, "Amanhã" em destaque e limite de linhas', () => {
    const r = J.resumo(dados(), HOJE);
    const nomes = r.contas.itens.map(i => i.nome);
    assert.equal(r.contas.itens[0].nome, 'Condomínio');                  // venceu dia 02
    assert.equal(r.contas.itens[0].destaque, 'atraso');
    assert.equal(r.contas.itens[0].rotulo, 'Venceu 02/12');
    // Internet e Academia vencem dia 10 = amanhã: aparecem mesmo que passem do limite normal
    const amanha = r.contas.itens.filter(i => i.destaque === 'amanha').map(i => i.nome).sort();
    assert.deepEqual(amanha, ['Academia', 'Internet']);
    assert.equal(r.contas.itens.find(i => i.nome === 'Internet').rotulo, 'Amanhã');
    assert.ok(!nomes.includes('Aluguel'));                               // pago não entra
    assert.equal(r.contas.itens.length, 4);
    assert.equal(r.contas.total, 6);                                     // 5 fixas + fatura Inter
    assert.equal(r.contas.mais, 2);
});

test('hoje e conta futura: rótulos', () => {
    const c = J.contasAPagar({ fixos: [{ nome: 'A', valor: 1, venc: '2026-12-09', pago: false }, { nome: 'B', valor: 2, venc: '2026-12-20', pago: false }, { nome: 'C', valor: 3, venc: null, pago: false }], cartoes: [], pontuais: [] }, HOJE);
    assert.deepEqual(c.itens.map(i => i.rotulo), ['Hoje', '20/12', 'Em aberto']);
    assert.equal(c.itens[0].destaque, 'hoje');
});

test('valores ocultos: nada do valor real vai para o texto', () => {
    assert.equal(J.dinheiro(1234.5, true), 'R$ ••••');
    assert.ok(!/\d/.test(J.dinheiro(1234.5, true)));
    assert.match(J.dinheiro(1234.5, false).replace(/\s/g, ' '), /^R\$ 1\.234,50$/);
});

test('mês sem nada lançado não quebra', () => {
    const r = J.resumo({ idPrincipal: P, pessoas: [], gastos: [], faturas: [], cartoes: [], transacoes: [], pagFatura: [], pagPessoas: [], categorias: [], orcamentos: [] }, HOJE);
    assert.equal(r.disponivel, 0);
    assert.equal(r.contas.total, 0);
    assert.deepEqual(r.categorias, []);
});
