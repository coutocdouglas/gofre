# Redesign visual — especificação (Etapa 5)

Desenho aprovado em 2026-12-09: https://claude.ai/artifact/JqqmMZWnGVzpsMxYgL7x6A
(canvas com todas as telas nos temas claro e escuro, Aparência, Paleta e Tipografia). Os valores do desenho são fictícios.

## Linguagem visual
- Vidro: painéis translúcidos com `backdrop-filter: blur` sobre fundos em tons de cinza (4 fundos, claro e escuro).
- Grade de 12 colunas, espaçamento de 20 px.
- Números principais: serifa (Newsreader), peso 500, tamanho moderado. Não usar negrito pesado.
- Interface: grotesca (Random Grotesque ou ZT Nature). Rótulos: caixa alta pequena, mono (JetBrains Mono).
- Ícones em dois tons (duotone) na barra de resumo: casa, prédio, raio, wifi, haltere, cartão, sacola, carteira, pessoas.
- Menu esquerdo: filete de destaque no item ativo.
- Barra de dias do mês no painel "Disponível para gastar" (marcas por dia, hoje em destaque). Painel simples, sem excesso de informação.

## Regras inegociáveis
- Barra lateral direita de resumo do mês no Dashboard, com itens marcáveis como pagos e rolagem própria (cabeçalho compacto para caber mais da tabela).
- Todas as telas atuais permanecem: Dashboard, Relatórios, Orçamento, Entradas, Cartão, Pontuais, Fixos, Configs, modal Novo lançamento.

## Paleta (tokens)
| Token | Claro | Escuro |
|---|---|---|
| fg (texto) | #15120F | #F3F0EB |
| mu (texto suave) | #625D57 | #C9C3BB |
| ok (pago) | #3F6B5E | #9CC5B3 |
| warn (atenção) | #7F5F40 | #D3B590 |
| bad / ac (estourou, destaque) | #7A2C37 | #E39AA8 |

Presets de status: **Sóbria** (padrão), Mineral, Terrosa, Clássica, mais cores personalizadas (Pago, Atenção, Estourou, Destaque).
Mostrar o contraste com o fundo (mínimo 4,5:1) e prévia ao vivo. Reaproveitar as variáveis existentes em `static/css/style.css` (`--success`, `--danger`, `--warning`, `data-status`) e `static/js/aparencia.js`.

## Implementação sugerida
1. Base (Opus 5.5): variáveis de cor, vidro, tema claro/escuro/automático, fontes, escala. Tudo em `style.css` e `aparencia.js`, sem mudar `app.py` além de novos valores de aparência.
2. Telas, uma por vez (Sonnet 5.5): Dashboard, depois as demais.
3. Opção para desligar o blur em máquinas fracas; testar escalas 100/125/150% e telas menores que 1440 × 900.

## Fontes e licenças
- ZT Nature (já em `static/fonts/`): gratuita para uso comercial.
- Random Grotesque e Sk-Modernist: da pasta pessoal do Douglas; uso só pessoal, **não entram no repositório público**.
- Newsreader e JetBrains Mono: livres; embutir no instalador para funcionar sem internet.

## Decidido (2026-12-09)
- Fontes: combinação A (Newsreader + Random Grotesque + JetBrains Mono).
- Cores de status padrão: Sóbria.
- Menu esquerdo com ícones em dois tons.

## Como a base foi feita
- `static/css/visual.css`: carregado depois do `style.css`; redefine as variáveis que as telas já usam (`--surface`, `--text-main`, `--success`, `--warning`, `--danger`, `--accent`…), então todas as telas mudam juntas sem mexer em cálculos.
- Atributos no `<html>`: `data-modo` (claro, escuro, auto), `data-theme` (light/dark, calculado), `data-fundo`, `data-status` (sobria, mineral, terrosa, classica, custom), `data-vidro` (on/off), `data-densidade`. Cores personalizadas em `--s-ok`, `--s-atencao`, `--s-ruim`, `--s-destaque`.
- No tema escuro, as cores personalizadas são clareadas (45% da cor, 55% de branco) para manter o contraste.
- Contraste: o vidro escuro foi suavizado (10% → 4% de branco) e os fundos escuros não passam de ~#2E2A26 atrás dos painéis; assim texto e status ficam acima de 4,5:1. Os tons de "atenção" da Mineral, Terrosa e Clássica ficaram um pouco mais escuros que no desenho pelo mesmo motivo.
- Tela de Aparência: `static/js/aparencia.js` (contas puras em `AparenciaPuro`, testadas em `tests/test_aparencia.test.js`). Editar uma cor só mostra a prévia; grava ao clicar em "Aplicar cores".
- Arquivo `aparencia.json` antigo é convertido sozinho (claro continua claro, escuro continua escuro, cores próprias são mantidas).
- Fontes pessoais: o Gofre lê `%APPDATA%\Financeiro\fontes` (rota `/fontes-pessoais.css`). Nomes reconhecidos: arquivos que começam com `RandomGrotesque` ou `Sk-Modernist` (`.woff2`, `.woff`, `.ttf`, `.otf`); o peso vem do nome (Regular, Medium, SemiBold, Bold…). Essas fontes nunca entram no repositório nem no instalador publicado.
