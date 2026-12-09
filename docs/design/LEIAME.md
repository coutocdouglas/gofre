# Desenho completo do redesign (Etapa 5)

Fonte de verdade visual para o Claude Code reproduzir **exatamente igual**. Versão online: https://claude.ai/artifact/JqqmMZWnGVzpsMxYgL7x6A
Os valores, nomes e datas são fictícios; no programa vêm do banco.

## O que tem aqui
- `telas/*.html`: cada tela como HTML/CSS real (abra no navegador, 1440 × 900). Sem prefixo = tema **claro**; prefixo `D` = tema **escuro**. O CSS dentro delas é a especificação exata (tamanhos, espaçamentos, cores, blur, raios). Copie os valores de lá, não estime pelo print.
- `prints/*.jpg`: captura de cada tela para conferência visual (compare o resultado com elas).
- `bg/`: os 4 fundos (montanha, névoa, ondas, pétalas) em claro (`l_`) e escuro (`d_`).
- `canvas.json`: disposição das telas no canvas.
- Fontes pessoais ficam em `docs/design/fontes-pessoais/` (pasta no `.gitignore`, **nunca commitar**). Sem elas, as telas caem numa fonte padrão.

## Mapa das telas
| Tela | Claro | Escuro |
|---|---|---|
| Dashboard (com barra de resumo do mês) | Main | DMain |
| Relatórios | Relatorios | DRelatorios |
| Orçamento | Orcamento | DOrcamento |
| Entradas | Entradas | DEntradas |
| Cartão | Cartao | DCartao |
| Gastos pontuais | Pontuais | DPontuais |
| Gastos fixos | Fixos | DFixos |
| Configurações | Configs | DConfigs |
| Aparência (cores de status, fundos) | Aparencia | DAparencia |
| Novo lançamento (modal) | Lancamento | DLancamento |
| Janelas do Windows (3C) | Janelas | DJanelas |
| Tipografia | Tipografia | DTipografia |
| Paleta | Paleta | DPaleta |

## Como implementar (instruções ao Claude Code)
1. Abra cada tela e o print correspondente; extraia as variáveis (cores, raios, blur, espaçamentos) para `:root` no `static/css/style.css`, nos dois temas, reaproveitando `--success/--danger/--warning` e o `aparencia.js`.
2. Mantenha grade de 12 colunas e 20 px de espaço. Números grandes em serifa peso 500; rótulos em caixa alta mono pequena.
3. A barra lateral direita de resumo do mês é inegociável (itens marcáveis como pagos, rolagem própria, cabeçalho compacto).
4. Migre uma tela por vez, comparando com o print (mesmo tamanho de janela). Não mude cálculos nem banco.
5. Veja `docs/redesign.md` e `docs/plano-de-atualizacao.md` (Etapa 5) para regras, cores de status e pendências.
