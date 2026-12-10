# Gofre — guia para o Claude Code

Controle financeiro pessoal do Douglas. Programa de Windows instalável, uso pessoal, 100% gratuito.
Repositório público: `coutocdouglas/gofre`. Versão atual: ver `APP_VERSAO` em `app.py` (e `Versao` em `instalador.iss`).

## Como trabalhar com o Douglas
- Responda sempre em português do Brasil, de forma curta e direta.
- No início de cada tarefa, diga a **complexidade** (baixa, média, alta) e **qual modelo é melhor** (Sonnet 5.5 para tarefas simples/médias, Opus 5.5 para as complexas).
- Ele quer receber o resultado pronto; faça o trabalho em vez de pedir que ele execute passos.
- O plano de evolução está em `docs/plano-de-atualizacao.md`. Marque os itens feitos (`[x]`) ao concluir.
- O desenho do novo visual está em `docs/redesign.md`; as telas exatas (HTML, prints, fundos) em `docs/design/LEIAME.md`.

## Divisão de trabalho (visual x funcional)
- **Visual** (CSS, `templates/index.html`, trechos de `static/js/` que só desenham tela): feito no chat do projeto no claude.ai, em branch `visual/...`, comparando prints do app com `docs/design/prints/`. Não mexe em `APP_VERSAO`.
- **Funcional** (`app.py`, banco, bancos/Pluggy, sincronização, Telegram, importação, testes e versão): feito no Claude Code.
- Cada lado começa do `main` atualizado (`git pull`) e evita mexer ao mesmo tempo no mesmo arquivo (`script.js`, `index.html`). Quem terminar primeiro avisa o Douglas para o outro atualizar.

## Stack
- Backend: Python 3.12 + Flask + SQLite (`app.py`, ~1600 linhas; blueprints em `importacao/`, `assistente_ia/`, `telegram_bot/`).
- Frontend: HTML/JS/CSS puro, sem framework nem build (`templates/index.html`, `static/js/*.js`, `static/css/*.css`).
- Programa de Windows: `main.py` + `desktop/` (pywebview, bandeja, instância única). Empacotado com PyInstaller (`financeiro.spec`) e Inno Setup (`instalador.iss`).
- Testes: `tests/` (pytest + testes JS com `node --test`).

## Comandos
```
py -m pip install -r requirements-dev.txt
py -m pytest -q                      # testes Python (258 passam (+ 11 arquivos JS))
for f in tests/*.test.js; do node "$f"; done   # testes JS
py app.py                            # abre no navegador (porta 5000)
py main.py                           # janela própria
```
No Windows: `Iniciar_Sistema.bat`, `Abrir_Como_Programa.bat`, `rodar_testes.bat`.
Em Linux/macOS (desenvolvimento) os dados ficam em `./memoria`; no Windows, em `%APPDATA%\Financeiro\memoria`. Use `FINANCEIRO_DATA_DIR` para apontar outra pasta (os testes já fazem isso).

## Regras do projeto
- Rode os testes antes de commitar. O GitHub Actions roda de novo (`.github/workflows/testes.yml`).
- Lançar versão nova: aumentar `APP_VERSAO` (`app.py`) **e** `Versao` (`instalador.iss`) juntos; o push no `main` publica o instalador em Releases sozinho.
- Fluxo do Douglas: faça tudo sozinho (editar, testar, commitar, enviar para o `main` sem PR), sem pedir autorização a cada passo. **Exceção: antes de publicar uma versão nova (mudar `APP_VERSAO`/`Versao` e enviar ao `main`), pergunte e espere o OK do Douglas.** Mudanças sem subir a versão podem ir direto para o `main`.
- Toda gravação do frontend substitui a tabela inteira; há trava de redução, versão dos dados (`X-Versao`) e histórico (desfazer/refazer). Não contorne esses mecanismos.
- Mudanças de banco: só adicionar colunas em `migrar_colunas_novas()`; nunca apagar dados.
- Ao mexer em tela, preservar a barra lateral direita de resumo do mês (inegociável) e todas as telas atuais.

## Cuidados (repositório público)
- Nunca commitar: `memoria/`, `*.db`, PDFs de fatura, `senhas_pdf.json`, `config.json`, `aparencia.json`, tokens (Telegram, IA, Pluggy, Supabase). Já estão no `.gitignore`.
- Nenhuma senha ou chave no código. Credenciais ficam só no computador (`%APPDATA%\Financeiro`).
- Fontes pessoais do Douglas (Random Grotesque, Sk-Modernist) são só para uso pessoal: **nunca** colocar no repositório. A ZT Nature já está em `static/fonts/`. Newsreader e JetBrains Mono são livres.
- Valores e nomes de exemplo em docs e testes devem ser fictícios.
