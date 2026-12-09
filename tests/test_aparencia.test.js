// Testa as contas da Aparência: contraste das cores de status e tema automático.  Rodar: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// o arquivo também liga o aviso de atualização; aqui basta um "navegador" mínimo
const ctx = {
    console, setInterval: () => 0,
    fetch: () => Promise.reject(new Error('sem rede no teste')),
    document: { getElementById: () => null, documentElement: { dataset: {}, style: { getPropertyValue: () => '', setProperty() {} } } },
    window: { addEventListener() {} },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'static', 'js', 'aparencia.js'), 'utf-8') + '\nglobalThis.AparenciaPuro = AparenciaPuro;', ctx);
const P = ctx.AparenciaPuro;

test('contraste segue a fórmula do WCAG', () => {
    assert.strictEqual(Math.round(P.contraste('#000000', '#ffffff') * 10) / 10, 21);
    assert.strictEqual(P.contraste('#777777', '#777777'), 1);
});

test('todos os presets passam de 4,5:1 nos dois temas', () => {
    for (const [nome, , , claro, escuro] of P.PRESETS) {
        claro.forEach(c => assert.ok(P.contraste(c, P.FUNDO_TEXTO.light) >= 4.5, `${nome} claro ${c}`));
        escuro.forEach(c => assert.ok(P.contraste(c, P.FUNDO_TEXTO.dark) >= 4.5, `${nome} escuro ${c}`));
    }
});

test('Sóbria é a primeira (padrão) e usa as cores do desenho', () => {
    const [chave, , , claro, escuro] = P.PRESETS[0];
    assert.strictEqual(chave, 'sobria');
    assert.deepStrictEqual(Array.from(claro), ['#3f6b5e', '#7f5f40', '#7a2c37', '#7a2c37']);
    assert.deepStrictEqual(Array.from(escuro), ['#9cc5b3', '#d3b590', '#e39aa8', '#e39aa8']);
});

test('cor personalizada fica mais clara no tema escuro (igual ao CSS)', () => {
    // as cores dos presets, usadas como personalizadas, continuam legíveis no escuro
    for (const p of P.PRESETS) p[3].forEach(c => assert.ok(P.contraste(P.clarear(c), P.FUNDO_TEXTO.dark) >= 4.5, c));
    assert.strictEqual(P.clarear('#000000'), '#8c8c8c');
    assert.strictEqual(P.corNoTema('#7A2C37', 'light'), '#7a2c37');
    assert.ok(P.contraste(P.corNoTema('#7a2c37', 'dark'), P.FUNDO_TEXTO.dark) > P.contraste('#7a2c37', P.FUNDO_TEXTO.dark));
});

test('nota de contraste avisa quando a cor fica difícil de ler', () => {
    const boa = P.nota('#3f6b5e', 'light');
    assert.ok(boa.ok && /AA$/.test(boa.texto) && boa.texto.includes(','));
    const ruim = P.nota('#d0d0d0', 'light');
    assert.ok(!ruim.ok && /baixo$/.test(ruim.texto));
});

test('cores efetivas: preset ou personalizadas', () => {
    const pers = { s_ok: '#112233', s_atencao: '#445566', s_ruim: '#778899', s_destaque: '#aabbcc' };
    assert.deepStrictEqual(Array.from(P.cores('mineral', 'light', pers)), ['#3e6a7c', '#6b5c33', '#80384f', '#80384f']);
    assert.deepStrictEqual(Array.from(P.cores('custom', 'light', pers)), ['#112233', '#445566', '#778899', '#aabbcc']);
    assert.strictEqual(P.cores('custom', 'dark', pers)[0], P.clarear('#112233'));
});

test('tema do modo: claro, escuro e automático', () => {
    assert.strictEqual(P.temaDoModo('claro', false), 'light');
    assert.strictEqual(P.temaDoModo('escuro', true), 'dark');
    assert.strictEqual(P.temaDoModo('auto', true), 'light');
    assert.strictEqual(P.temaDoModo('auto', false), 'dark');
});

test('aceita só código de cor completo', () => {
    assert.ok(P.hexValido('#A1b2C3'));
    ['#abc', 'red', '#12345g', '', null, '#1234567'].forEach(v => assert.ok(!P.hexValido(v), String(v)));
});
