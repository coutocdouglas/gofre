# Gofre: plano de atualização

Versão atual no `app.py`: 2.8.2. Marque `[x]` ao concluir cada item.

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
Complexidade baixa a média (Claude Sonnet 5.5). Não altera o Gofre nem o banco de dados, e não depende das etapas 1 e 2.

- [ ] Criar conta em meu.pluggy.ai e conectar Inter e XP (Douglas)
- [ ] Criar a aplicação em dashboard.pluggy.ai e vincular as contas pelo conector MeuPluggy (Douglas)
- [x] Script de teste, somente leitura, que mostra o que chega de cada banco (`scripts/pluggy_teste.py`; os nomes dos campos de faturas ainda não foram conferidos na documentação, o script mostra o que vier)
- [ ] Comparar com o app de cada banco (Douglas)

| Item | Inter | XP |
|---|---|---|
| Saldo da conta | | |
| Movimentações (Pix, TED, pagamentos) | | |
| Total da última fatura | | |
| Vencimento da fatura | | |
| Compras da fatura aberta | | |
| Parcelas (ex.: 3/10) | | |
| Atraso até uma compra aparecer | | |

- [ ] Decidir, banco por banco, o que será importado

### 3B: implementação no programa
Complexidade alta (Claude Opus 5.5). Começa só depois de aprovado o resultado do teste.

- [ ] Importar para uma tela de revisão antes de gravar, com categoria sugerida
- [ ] Guardar no banco de dados os lançamentos pendentes de classificação
- [ ] Fatura: usar a do banco quando vier; senão, calcular pelo dia de fechamento do cartão
- [ ] Pagamento de fatura apenas marca como paga (não conta o gasto duas vezes)
- [ ] Evitar duplicar lançamentos manuais, do Telegram e de PDF
- [ ] Mostrar saldo da conta e data da última atualização
- [ ] Avisar antes de a autorização vencer

### 3C: janelas do Windows (pendências e resumo do mês)
Complexidade média (Claude Sonnet 5.5). Prévia aprovada. O resumo funciona com os dados atuais e pode vir antes da 3B; as pendências dependem da 3B.
**Status (2026-12-10): janela de resumo pronta no código (`desktop/janelas.py`, `static/js/janela.js`, `/janela/resumo`); falta testar no Windows e publicar versão. A janela de pendências segue para depois da 3B.**

Duas janelas empilhadas no canto superior direito da tela principal, sem tirar o foco do que você está fazendo:

**Janela de cima: pendências**
- [ ] "N lançamentos para classificar", origem (Inter e XP), os primeiros itens e "e mais N lançamentos"
- [ ] Botões "Classificar agora" (abre o Gofre na lista de pendentes) e "Lembrar mais tarde" (volta no mesmo dia)
- [ ] Contador de pendências também dentro do programa

**Janela de baixo: resumo do mês até hoje**
- [x] Dinheiro disponível para gastar no mês e média por dia até o fim do mês
- [x] Entradas, já pago e a pagar
- [x] Orçamento: as categorias mais perto do limite, com barra e porcentagem
- [x] Contas a pagar este mês, com data e destaque para as que vencem no dia seguinte

**Privacidade**
- [ ] Botão de olho nas duas janelas, controlando o mesmo estado: valores em reais ocultos por padrão, mostrados e ocultados a cada clique (feito na janela de resumo; a de pendências vem com a 3B)
- [x] Ficam visíveis mesmo ocultos: nomes, datas, porcentagens e barras (podemos ocultar também os nomes, se preferir)
- [x] Decidido (2026-12-10): não volta a ocultar sozinho; os valores só mudam no clique do olho, e a janela sempre abre oculta
- [x] Decidido (2026-12-10): a proteção vale só para as janelas do Windows; a tela principal segue como está

**Outros itens**
- [x] Abrir o Gofre junto com o Windows (opcional: Configs › Aparência › Janelas do Windows, ou pelo ícone da bandeja; só no programa instalado)
- [x] Mostrar o resumo uma vez ao abrir o programa (opcional em Configs; espera se houver jogo, vídeo em tela cheia ou apresentação; também no ícone da bandeja: "Mostrar resumo do mês")
- [ ] Repetir só o lembrete de pendências (depende da 3B)
- [ ] Testar no Windows: escala da tela, mais de um monitor, jogos ou apresentações em tela cheia e o programa instalado (`.exe`)

**Regra do "disponível": decidida em 2026-12-10, regra B**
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
- [x] Janelas do Windows (3C) no mesmo estilo (resumo do mês; a de pendências virá com a 3B)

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
