# Gofre: plano de atualização

Versão atual no `app.py`: 2.9.2. Marque `[x]` ao concluir cada item.

## Objetivo
Manter o programa instalável, de uso pessoal, com login e dados sincronizados entre computadores, 100% gratuito.

## Decisões
- O Gofre continua como programa de PC, sem virar site (uso diário no computador).
- Avisos por janelas próprias do Gofre no canto superior direito da tela, no visual do programa (não pela notificação padrão do Windows, cujo visual e posição o sistema define).
- Privacidade: valores em reais ocultos por padrão, com botão de olho para mostrar e ocultar.

## Etapa 1: login e sincronização com Supabase
Complexidade média-alta (Claude Opus 5.5 no Claude Code).

- [ ] Criar conta e projeto gratuitos no Supabase (Douglas)
- [ ] Login no programa, com cada usuário acessando só os próprios dados
- [ ] Enviar o `financeiro.db` para a nuvem após mudanças e ao fechar
- [ ] Baixar a versão mais recente ao entrar
- [ ] Guardar várias versões na nuvem e manter os backups locais
- [ ] Avisar em caso de conflito entre computadores, sem sobrescrever
- [ ] Funcionar sem internet e sincronizar depois

## Etapa 2: evitar a pausa do Supabase
Complexidade baixa (Claude Sonnet 5.5). Depende da etapa 1.

- [ ] Rotina em segundo plano: atualizar sempre a mesma linha com data e hora, ao abrir e algumas vezes por dia
- [ ] Tarefa diária no GitHub Actions, para quando o PC estiver desligado, com acesso apenas a essa linha

## Etapa 3: bancos via Meu Pluggy (aprovada)
Gratuito só para uso pessoal, até 5 conexões. Atualiza a cada 24 h (não é tempo real). Autorização vale 1 ano.

### 3A: teste com cada banco
**Status (2026-12-10): concluída.** Os valores conferidos com o app de cada banco bateram (saldo, fatura e última compra). Complexidade baixa a média (Claude Sonnet 5.5). Não altera o Gofre nem o banco de dados, e não depende das etapas 1 e 2.

- [x] Criar conta em meu.pluggy.ai e conectar Inter e XP (Douglas)
- [x] Criar a aplicação em dashboard.pluggy.ai e vincular as contas pelo conector MeuPluggy (Douglas). Os itens ficaram na aplicação "Pluggy Demo App" (a aplicação "Gofre" não tem itens: use sempre o Client ID da aplicação que tem os itens)
- [x] Script de teste, somente leitura, que mostra o que chega de cada banco (`teste_pluggy.py`; lê `%APPDATA%\Financeiro\pluggy.json`; usa o endpoint `/v2/transactions`, com paginação por cursor)
- [x] Comparar com o app de cada banco (Douglas): saldo, última fatura e uma compra recente (tudo certo em 2026-12-10)

Resultado do teste de 2026-12-10 (dados reais, só leitura):

| Item | Inter | XP |
|---|---|---|
| Saldo da conta | Sim (conta corrente) | Sim, mas são 2 contas correntes, com saldos quase zerados |
| Movimentações (Pix, TED, pagamentos) | Sim: 33 em 60 dias, até o dia anterior (Pix, pagamento de fatura, débito, cashback) | Poucas e antigas (4 e 7 em 60 dias; a mais recente com cerca de 1 mês) |
| Total da última fatura | Sim | Sim |
| Vencimento da fatura | Sim | Sim |
| Faturas anteriores | Sim (12 retornadas) | Sim (13 retornadas) |
| Compras da fatura aberta | Sim (50 em 60 dias) | Sim (102 em 60 dias, inclusive do próprio dia) |
| Parcelas (ex.: 3/10) | Sim, com número; as parcelas futuras já vêm projetadas, datadas em cada mês (até 09/2027) | Sim, com número (ex.: 1/2, 1/10) |
| Limite e disponível do cartão | Sim | Sim |
| Dia de fechamento da fatura | **Não vem** | **Não vem** |
| Atraso até uma compra aparecer | A conferir no app (atualização a cada 24 h) | Compras do próprio dia já apareciam |

Conferência: o pagamento de fatura na conta bate com o total da fatura anterior nos dois bancos (Inter R$ 1.780,94; XP R$ 3.128,03). Isso mostra que o pagamento de fatura pode apenas marcar a fatura como paga, sem contar o gasto duas vezes.

Observações para a 3B:
- Sem o dia de fechamento, usar o dia cadastrado no cartão do Gofre quando a fatura não vier pronta do banco.
- As parcelas futuras projetadas não devem entrar como gasto do mês atual: importar só pela data real da compra ou pela fatura em que caem.
- A XP tem 2 contas correntes e 1 cartão; o valor principal da XP está no cartão.
- As atualizações do Meu Pluggy são a cada 24 h e não podem ser forçadas.
- Cada cartão e cada conta são identificados pelo `id` da conta na Pluggy; guardar esse `id` para evitar lançamentos duplicados.

**Decidido em 2026-12-10: o que será importado**
- [x] Cartão do Inter (Platinum) e cartão da XP (Visa Infinite): compras, parcelas, faturas e vencimentos
- [x] Conta do Inter: só Pix e pagamentos (para o fluxo de caixa), sem cashbacks nem créditos internos, para revisar antes
- [x] Contas da XP: não importar movimentações por enquanto (saldo quase zerado e poucas movimentações); revisar depois
- [x] Tudo passa pela tela de revisão antes de gravar (3B)
- [x] Compras do banco que já estão no Gofre ficam marcadas como "já lançada" e ocultas, com filtro para vê-las
- [x] Busca ao abrir o programa e pelo botão "Atualizar agora"

**Regras do Meu Pluggy (guia oficial, conferido em 2026-12-10)**
- Uso gratuito e só pessoal (sem uso comercial); não depende do período de teste da conta no painel.
- Até 5 conexões; atualização a cada 24 h; autorização vale 1 ano (depois lê vazio e o item mostra `USER_AUTHORIZATION_EXPIRED`; renovar repetindo Connect Account com MeuPluggy, e o itemId pode mudar).
- Não existe listagem de itens para contas do Meu Pluggy: guardar os itemId.

### 3B: implementação no programa
Complexidade alta (Claude Opus 5.5). Começa só depois de aprovado o resultado do teste.

**Andamento (2026-12-10): partes 1, 2 e 3 publicadas na versão 2.8.6; parte 4 publicada na 2.8.7. Falta a parte 5.**
- Parte 1, conexão: módulo `bancos_pluggy/` (só leitura). Tela Configurações › Bancos para colar Client ID, Client Secret e os itens, com botão Testar. As chaves ficam em `pluggy.json`, só no computador e fora do repositório.
- Parte 2, fila: cada cartão do banco é vinculado a um cartão do Gofre (automático quando o nome não deixa dúvida). As compras ficam na fila "para classificar" (tabela `bancos_fila`). O Gofre busca ao abrir (no máximo uma vez por hora) e pelo botão "Atualizar agora", e avisa se houver compra nova. Compras já lançadas (à mão, Telegram ou PDF) ficam ocultas como "já lançada": mesmo cartão, mesmo valor e até 3 dias de diferença. Há um filtro para vê-las. Parcelas da mesma compra aparecem uma vez só; as parcelas futuras projetadas e os lançamentos futuros ficam de fora; uma compra "pendente" que vira lançada não duplica. Ao desfazer uma importação, a compra volta para a fila.
- Parte 3, revisão: botão "Revisar e lançar" (e o aviso ao abrir) leva à mesma janela da importação de PDF, com nome e categoria sugeridos pelas regras aprendidas, divisão por pessoa e validação. Cada compra cai na fatura do seu mês. **Compra parcelada lança a parcela atual e todas as seguintes, com a mesma categoria, subcategoria e divisão** ("Esta e as seguintes", que pode ser trocado para "Só esta"); quando o banco mandar as próximas parcelas, elas já aparecem como importadas. Grava pelo mesmo caminho do PDF: Ctrl+Z desfaz e a compra volta para a fila.
- Parte 4, faturas e autorização: o Gofre guarda as faturas fechadas de cada cartão (total e vencimento) e os pagamentos vistos no banco (crédito no cartão ou débito na conta com "pagamento/fatura/boleto"). Fatura paga no banco (mesmo valor, de 25 dias antes até 5 dias depois do vencimento) é marcada como paga no Gofre ao abrir o programa, pelo mesmo caminho do clique (Ctrl+Z desfaz), com aviso; só as dos últimos 60 dias. O pagamento nunca entra como gasto. Configurações › Bancos mostra cada fatura fechada com o total do banco ao lado do total do Gofre ("confere" ou a diferença). A autorização conta 1 ano desde a conexão (data da Pluggy ou da primeira busca); avisa 30 dias antes, ao abrir e na tela, com o passo a passo e o botão "Já renovei". Autorização vencida (ou banco sem contas) aparece como erro claro, sem marcar como atualizado.
- Ajustes de 2026-12-11: as compras do banco a classificar aparecem também na lateral da tela de Cartões (bloco "Do banco", com as compras do cartão aberto, "Revisar e lançar" e "Atualizar"); na janela de revisão, cada lançamento virou um cartão separado (fundo próprio, borda, sombra e faixa de status).
- Parte 5, próxima: Pix e pagamentos da conta do Inter (revisão para Gastos Pontuais) e saldo da conta com data da atualização no Dashboard.

- [x] Importar para uma tela de revisão antes de gravar, com categoria sugerida
- [x] Compra parcelada: lançar também as parcelas seguintes com a mesma classificação
- [x] Guardar no banco de dados os lançamentos pendentes de classificação
- [x] Fatura: calcular pelo dia de fechamento do cartão e conferir o total com a fatura fechada do banco
- [x] Pagamento de fatura apenas marca como paga (não conta o gasto duas vezes)
- [x] Evitar duplicar lançamentos manuais, do Telegram e de PDF
- [ ] Mostrar saldo da conta e data da última atualização (já aparecem em Configurações › Bancos; falta levar ao Dashboard, parte 5)
- [x] Avisar antes de a autorização vencer
- [ ] Conta do Inter: importar Pix e pagamentos (parte 5)

**Versão 2.9.0 (2026-12-15)**
- [x] Ler somente os cartões; conta corrente e saldo fora (parte 5 cancelada)
- [x] Classificação separada por cartão
- [x] Fatura paga ou não paga só manual
- [x] Conferir a fatura fechada pelo PDF
- [x] Sugerir abertura e fechamento da fatura ao conferir ou importar PDF (com confirmação)
- [x] Sugestão e botão de correção para cada diferença da conferência (2.9.1)
- [x] Compra internacional do banco entra em reais, não em moeda estrangeira (2.9.1)
- [x] Compra do banco vinculada a um lançamento existente sai de "para lançar" (2.9.2)
- [x] Resumo do mês: fixos do cartão em "Contas fixas", meu resumo por padrão e botão "Filtros" (2.9.2)
- [ ] Douglas: testar com uma fatura real do Inter e uma da XP

### 3C: janelas do Windows (pendências e resumo do mês)
Complexidade média (Claude Sonnet 5.5). Prévia aprovada. O resumo funciona com os dados atuais e pode vir antes da 3B; as pendências dependem da 3B.

Duas janelas empilhadas no canto superior direito da tela principal, sem tirar o foco do que você está fazendo:

**Janela de cima: pendências**
- [ ] "N lançamentos para classificar", origem (Inter e XP), os primeiros itens e "e mais N lançamentos"
- [ ] Botões "Classificar agora" (abre o Gofre na lista de pendentes) e "Lembrar mais tarde" (volta no mesmo dia)
- [ ] Contador de pendências também dentro do programa

**Janela de baixo: resumo do mês até hoje**
- [ ] Dinheiro disponível para gastar no mês e média por dia até o fim do mês
- [ ] Entradas, já pago e a pagar
- [ ] Orçamento: as categorias mais perto do limite, com barra e porcentagem
- [ ] Contas a pagar este mês, com data e destaque para as que vencem no dia seguinte

**Privacidade**
- [ ] Botão de olho nas duas janelas, controlando o mesmo estado: valores em reais ocultos por padrão, mostrados e ocultados a cada clique
- [ ] Ficam visíveis mesmo ocultos: nomes, datas, porcentagens e barras (podemos ocultar também os nomes, se preferir)
- [ ] A confirmar: voltar a ocultar sozinho após cerca de 30 segundos e sempre começar oculto
- [ ] A confirmar: aplicar a mesma proteção à tela principal do Gofre

**Outros itens**
- [ ] Abrir o Gofre junto com o Windows
- [ ] Mostrar o resumo uma vez ao abrir e repetir só o lembrete de pendências
- [ ] Testar no Windows: escala da tela, mais de um monitor, jogos ou apresentações em tela cheia e o programa instalado (`.exe`)

**Regra do "disponível": a decidir**
- Atual (B): entradas do mês, menos o que já foi pago, menos o que falta pagar (contas e faturas)
- Alternativa (A): B, descontando também o que ainda resta do orçamento de cada categoria
- O cálculo usa só os lançamentos do Gofre, não o saldo real do banco, e deve ser testado com os seus números

## Etapa 4 (proposta): assistente financeiro
Cálculos feitos pelo próprio Gofre; IA só para conversar e explicar.

### 4A: avisos
Complexidade média (Claude Sonnet 5.5). Funciona com os dados atuais.

- [ ] Alerta de orçamento por categoria (ex.: 70%, 90% e 100%)
- [ ] Aviso de vencimentos
- [ ] Resumo diário também pelo Telegram, se você quiser (o resumo na tela está na 3C)

### 4B: simulador de impacto
Complexidade média (Claude Sonnet 5.5).

- [ ] Simular compra à vista ou parcelada, sem gravar, mostrando efeito por mês em saldo, fatura e orçamento

### 4C: conversa com IA
Complexidade alta (Claude Opus 5.5).

- [ ] Ver o que o `assistente_ia` atual já faz
- [ ] Escolher o provedor (no nível gratuito do Gemini os dados podem ser usados pelo Google e lidos por revisores)
- [ ] Enviar à IA só totais por categoria, sem nomes nem descrições
- [ ] IA sugere; nada é alterado sem confirmação

### 4D: organizador automático de orçamento
Complexidade média (Claude Sonnet 5.5). Funciona com os dados atuais, sem depender dos bancos; vem logo depois da 4A. Precisa de 2 a 3 meses de histórico bem classificado.

Quando entra a renda do mês (ex.: R$ 8.000), o Gofre monta uma proposta de divisão:

- [ ] Reservar primeiro o que já é certo: contas fixas, faturas abertas e parcelas
- [ ] Meta de poupança: Douglas define (% ou valor); o Gofre sugere um número com base no histórico e mostra o impacto
- [ ] Limite por categoria: média dos últimos 3 a 6 meses, separando essenciais de flexíveis, com um teto sugerido para cada
- [ ] Tela de prévia com ajuste dos valores; os orçamentos do mês só são criados depois da confirmação
- [ ] Ritmo de gasto: quanto sobra por semana e por dia, e aviso quando uma categoria estiver acelerada (junto com a 4A)
- [ ] Explicação em texto pela IA (opcional, ligada à 4C), recebendo só totais por categoria

A decidir:
- Base do cálculo: renda realmente recebida no mês ou renda mínima esperada (Douglas é PJ e a renda pode variar)
- Meta de poupança: valor fixo, percentual ou ambos
- São sugestões baseadas nos hábitos, não recomendação financeira profissional

## Etapa 5: redesign visual
**Status (2026-12-10): visual concluído e publicado (v2.8.5).** Faltam apenas: janelas do Windows no mesmo estilo (vêm com a 3C), grade de 12 colunas nas demais telas, números ainda em negrito escritos direto no JavaScript, limpar do `style.css` as paletas antigas e dois testes seus no Windows (vidro em máquina fraca e escala 100/125/150%).
Complexidade média-alta. Opus 5.5 para a base (cores, vidro, fontes, tema claro/escuro e escala), Sonnet 5.5 para migrar as telas uma a uma. Não muda cálculos nem banco de dados. Pode ser feita a qualquer momento; sugestão: antes da 3C, para as janelas do Windows já nascerem no visual novo.

Desenho aprovado em 2026-12-09 (telas nos temas claro e escuro, paleta, tipografia e aparência): https://claude.ai/artifact/JqqmMZWnGVzpsMxYgL7x6A
Especificação resumida: `docs/redesign.md`.

**Regras que não mudam**
- A barra lateral direita de resumo do mês continua no Dashboard, com lista de itens marcáveis como pagos (contas fixas, cartões, outros do mês, dívidas de outros) e rolagem própria. Inegociável.
- Todas as telas atuais continuam existindo (Dashboard, Relatórios, Orçamento, Entradas, Cartão, Pontuais, Fixos, Configs e modal de Novo lançamento).

**Visual**
- [x] Painéis de vidro translúcido sobre fundos em tons de cinza, espaçamento de 20 px (`static/css/visual.css`)
- [ ] Grade de 12 colunas dentro de cada tela (feito: Dashboard; falta o resto, na migração das telas)
- [x] Tema claro, escuro e automático (o automático segue o Windows e troca sozinho)
- [x] Fundos escolhidos em Configs › Aparência: as 4 imagens do desenho (Névoa, Montanha, Ondas e Pétalas, claro e escuro, em `static/bg/`)
- [x] Base da tipografia: números em serifa de peso médio (cartões e mês), rótulos em caixa alta pequena em mono
- [ ] Números escritos direto no JavaScript das telas (ex.: Dashboard) ainda em negrito sem serifa: ajustar na migração de cada tela
- [x] Barra de dias do mês no painel "Disponível para gastar", com o dia de hoje em destaque (Dashboard)
- [x] Ícones próprios em dois tons na barra de resumo (casa, prédio, raio, wifi, haltere, cartão, sacola e pessoa, escolhidos pelo nome da conta; v2.8.3)
- [x] Moldura do desenho (menu esquerdo com "Gofre" em serifa, topo com mês, busca, pontos de atenção, olho e "Novo lançamento", painel direito de 4 colunas) em todas as telas
- [x] Menu lateral esquerdo com filete de destaque no item ativo, com ícones em dois tons; em telas estreitas fica só com os ícones
- [ ] Janelas do Windows (3C) no mesmo estilo

**Cores de status personalizáveis (Configs › Aparência › Cores de status)**
- [x] Padrão "Sóbria": verde-petróleo (pago), bronze (atenção), bordô (estourou e destaque da marca), com versões mais claras no tema escuro
- [x] Presets Mineral, Terrosa e Clássica, mais 4 campos de cor personalizados (Pago, Atenção, Estourou, Destaque)
- [x] Mostrar o contraste de cada cor com o fundo (alvo mínimo 4,5:1) e uma prévia ao vivo
- [x] "Restaurar padrão" e "Aplicar cores"; reaproveitar as variáveis de cor e o `aparencia.js` que o programa já tem

**Fontes**
- [x] Escolher a combinação (escolhida: A): A (Newsreader nos números, Random Grotesque na interface, JetBrains Mono nos rótulos), B (ZT Nature em tudo, como hoje) ou C (Sk-Modernist com Newsreader)
- [x] Embutir as fontes no programa (a Random Grotesque, a ZT Nature e a Sk-Modernist são da pasta pessoal do Douglas; uso apenas pessoal, nunca em repositório público). A Random Grotesque é lida de `%APPDATA%\Financeiro\fontes` (fora do repositório); sem ela, a interface usa a ZT Nature
- [ ] Copiar os arquivos da Random Grotesque para `%APPDATA%\Financeiro\fontes` (Douglas)
- [x] Newsreader e JetBrains Mono são gratuitas; baixar e embutir no instalador para funcionar sem internet (`static/fonts/`, licença OFL)

**Cuidados**
- [x] Opção de desligar o efeito de vidro (Configs › Aparência › Efeito de vidro)
- [ ] Desempenho: conferir o vidro em máquina fraca (Douglas)
- [x] Telas menores que 1440 × 900 (testado no navegador em 1280 × 720, 1366 × 768 e 1536 × 864, sem rolagem lateral)
- [ ] Testar a escala do Windows (100%, 125%, 150%) no programa instalado (Douglas)
- [x] Contraste mínimo 4,5:1 nos dois temas (textos, presets e fundos medidos; os fundos escuros ficaram um pouco mais escuros que no desenho por isso)
- [x] Os valores e exemplos do desenho são fictícios; no programa vêm do banco de dados

**Decidido em 2026-12-09**
- Fontes: combinação A (Newsreader nos números, Random Grotesque na interface, JetBrains Mono nos rótulos)
- Cores de status padrão: Sóbria
- Menu esquerdo: com ícones em dois tons

**Próximo: migrar as telas, uma por vez (Sonnet 5.5)**
- [x] Dashboard (fiel ao desenho: hero com barra de dias, gasto acumulado, orçamento, pontos de atenção, assistente e resumo do mês; falta só o botão de microfone do assistente e os ícones por tipo de conta)
- [x] Relatórios (visão geral do desenho; Comparar meses, Fechar mês e Análise com IA continuam como links)
- [x] Orçamento (organizador do mês com sugestões da média de 3 meses, orçamento deste mês e painel "Definir valores"; a "Meta de poupança" fica para a 4D)
- [x] Entradas (cartão de total, tabela de lançamentos com valor editável, regras recorrentes e painel "Nova entrada")
- [x] Cartão (cartões em abas, fatura em destaque, compras com ações por linha, próximas faturas e "Para classificar" com sugestões)
- [x] Pontuais
- [x] Fixos
- [x] Configs (incluindo a Aparência em página inteira, como no desenho)
- [x] Modal de Novo lançamento
- [ ] Limpar do `style.css` as combinações de cores antigas (Concreto, Grafite etc.), que não são mais usadas

## Cuidados
- Nenhuma senha ou chave secreta no código (repositório alimenta as atualizações).
- Credenciais da Pluggy, senhas de PDF e chaves de IA ficam só no computador.
- Bot do Telegram ligado em um único computador.
- No GitHub Actions, tarefas agendadas de repositório público são desativadas após 60 dias sem atividade.

## Próximas etapas
A definir.
