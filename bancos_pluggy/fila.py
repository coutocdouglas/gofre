"""Fila de compras vindas do banco (Meu Pluggy) esperando classificação.

Regras:
- Cada conta da Pluggy pode ser vinculada a um cartão do Gofre (tabela bancos_vinculos).
- Só entram compras de cartões vinculados. Pagamentos e estornos ficam de fora (tratados à parte).
- Uma compra parcelada aparece uma vez só na fila (a Pluggy manda uma linha por parcela, inclusive futuras).
- A situação ("nova", "ja_existe", "importada", "ignorada") é calculada na hora, comparando com as faturas
  do Gofre. Assim, se a pessoa desfizer uma importação (Ctrl+Z), a compra volta a aparecer como nova.
- Nada aqui grava em 'faturas': o lançamento passa pela importação (/api/importacao/confirmar), com histórico.
"""
import hashlib
import json
import re
import unicodedata
from datetime import date, datetime, timedelta

from importacao.servico import somar_meses

TOLERANCIA = 0.01
SEM_CONTAS = ("A Pluggy não devolveu nenhuma conta para este item. Quase sempre o Client ID e o Client Secret são de outra "
              "aplicação (use os da aplicação que tem os itens, a \"Pluggy Demo App\"); se estiverem certos, a autorização "
              "pode ter vencido.")
DIAS_MARGEM = 3            # diferença de dias aceita entre a data do banco e a lançada no Gofre
DIAS_PRIMEIRA_BUSCA = 60
DIAS_RELEITURA = 10        # ao atualizar, relê um pouco para trás (compras que mudam de "pendente" para "lançada")


def criar_tabelas(con):
    con.execute("""
        CREATE TABLE IF NOT EXISTS bancos_vinculos (
            conta_id     TEXT PRIMARY KEY,
            item_id      TEXT NOT NULL,
            nome         TEXT NOT NULL DEFAULT '',
            tipo         TEXT NOT NULL DEFAULT '',
            cartao_id    TEXT,
            saldo        REAL,
            limite       REAL,
            disponivel   REAL,
            vencimento   TEXT,
            atualizado_em TEXT
        )""")
    con.execute("""
        CREATE TABLE IF NOT EXISTS bancos_fila (
            id              TEXT PRIMARY KEY,
            pluggy_ids      TEXT NOT NULL DEFAULT '[]',
            conta_id        TEXT NOT NULL,
            data            TEXT NOT NULL,
            descricao       TEXT NOT NULL,
            valor           REAL NOT NULL,
            parcela_atual   INTEGER NOT NULL DEFAULT 1,
            total_parcelas  INTEGER NOT NULL DEFAULT 1,
            data_parcela    TEXT NOT NULL DEFAULT '',
            categoria_banco TEXT NOT NULL DEFAULT '',
            pendente        INTEGER NOT NULL DEFAULT 0,
            decisao         TEXT,
            compra_id       TEXT,
            criado_em       TEXT NOT NULL
        )""")
    con.execute("""
        CREATE TABLE IF NOT EXISTS bancos_faturas (
            conta_id    TEXT NOT NULL,
            vencimento  TEXT NOT NULL,
            total       REAL NOT NULL,
            minimo      REAL,
            PRIMARY KEY (conta_id, vencimento)
        )""")
    con.execute("""
        CREATE TABLE IF NOT EXISTS bancos_pagamentos (
            id        TEXT PRIMARY KEY,
            conta_id  TEXT NOT NULL,
            data      TEXT NOT NULL,
            valor     REAL NOT NULL,
            descricao TEXT NOT NULL DEFAULT ''
        )""")
    con.execute("""
        CREATE TABLE IF NOT EXISTS bancos_estado (
            chave TEXT PRIMARY KEY,
            valor TEXT NOT NULL
        )""")


# ---------- utilidades ----------
def normalizar(texto):
    t = unicodedata.normalize("NFKD", str(texto or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", t)).strip()


def _dia(iso):
    return (iso or "")[:10]


def _data(iso):
    try:
        return date.fromisoformat(_dia(iso))
    except ValueError:
        return None


def mes_da_fatura(data_iso, fechamento):
    """Mesma regra da tela: compra no dia de fechamento ou depois cai na fatura do mês seguinte."""
    base = data_iso[:7]
    try:
        dia_fech = int(fechamento or 0)
    except (TypeError, ValueError):
        dia_fech = 0
    if dia_fech and int(data_iso[8:10]) < dia_fech:
        return base
    return somar_meses(base, 1)


def ler_estado(con, chave, padrao=None):
    r = con.execute("SELECT valor FROM bancos_estado WHERE chave = ?", (chave,)).fetchone()
    return r[0] if r else padrao


def gravar_estado(con, chave, valor):
    con.execute("INSERT INTO bancos_estado (chave, valor) VALUES (?, ?) "
                "ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", (chave, str(valor)))


# ---------- leitura das transações da Pluggy ----------
def e_compra(t):
    """Num cartão, compra é débito. Pagamento de fatura e estorno são crédito (ficam fora da fila)."""
    tipo = (t.get("type") or "").upper()
    if tipo:
        return tipo == "DEBIT"
    return float(t.get("amount") or 0) > 0


PALAVRAS_PAGAMENTO = ("pagamento", "pagto", "pgto", "fatura", "boleto")


def e_pagamento_de_fatura(t, tipo_conta):
    """Pagamento visto no cartão (entra como crédito) ou na conta (sai como débito). Quem confirma é o valor."""
    desc = normalizar(t.get("description") or t.get("descriptionRaw"))
    if not any(p in desc.split() or p in desc for p in PALAVRAS_PAGAMENTO):
        return False
    if tipo_conta == "CREDIT":
        return not e_compra(t)
    tipo = (t.get("type") or "").upper()
    return tipo == "DEBIT" if tipo else float(t.get("amount") or 0) < 0


def guardar_pagamentos(con, transacoes, conta_id, tipo_conta):
    for t in transacoes:
        if e_pagamento_de_fatura(t, tipo_conta) and t.get("id"):
            con.execute("INSERT OR REPLACE INTO bancos_pagamentos (id, conta_id, data, valor, descricao) VALUES (?,?,?,?,?)",
                        (str(t["id"]), conta_id, _dia(t.get("date")), round(abs(float(t.get("amount") or 0)), 2),
                         (t.get("description") or "")[:120]))


def guardar_faturas(con, faturas, conta_id):
    for f in faturas:
        venc = _dia(f.get("dueDate"))
        if venc and f.get("totalAmount") is not None:
            con.execute("INSERT OR REPLACE INTO bancos_faturas (conta_id, vencimento, total, minimo) VALUES (?,?,?,?)",
                        (conta_id, venc, round(float(f["totalAmount"]), 2), f.get("minimumPaymentAmount")))


def converter(t, conta_id):
    """Transação da Pluggy -> linha da fila (ainda sem juntar parcelas)."""
    meta = t.get("creditCardMetadata") or {}
    total = int(meta.get("totalInstallments") or 1) or 1
    atual = int(meta.get("installmentNumber") or 1) or 1
    data_lanc = _dia(t.get("date"))
    compra = _dia(meta.get("purchaseDate")) or (data_lanc if atual == 1 else "")
    desc = (t.get("description") or t.get("descriptionRaw") or "Compra").strip()
    valor = round(abs(float(t.get("amount") or 0)), 2)
    if total > 1:
        bruto = "|".join([conta_id, compra or "?", normalizar(desc), str(total), "%.2f" % valor])
        chave = "pc_" + hashlib.sha1(bruto.encode()).hexdigest()[:20]
    else:
        chave = "tx_" + str(t.get("id"))
    return {
        "id": chave, "pluggy_id": str(t.get("id")), "conta_id": conta_id,
        "data": compra or data_lanc, "data_parcela": data_lanc, "descricao": desc[:120], "valor": valor,
        "parcela_atual": min(atual, total), "total_parcelas": total,
        "categoria_banco": (t.get("category") or "")[:60],
        "pendente": 1 if (t.get("status") or "").upper() == "PENDING" else 0,
    }


def agrupar(transacoes, conta_id, hoje):
    """Junta as parcelas de uma mesma compra. Fica a menor parcela vista (as futuras são só projeção)."""
    grupos = {}
    for t in transacoes:
        if not e_compra(t):
            continue
        linha = converter(t, conta_id)
        if linha["valor"] <= 0:
            continue
        if linha["total_parcelas"] == 1 and linha["data"] > hoje.isoformat():
            continue                                   # lançamento futuro avulso: ainda não aconteceu
        atual = grupos.get(linha["id"])
        if not atual:
            linha["pluggy_ids"] = [linha.pop("pluggy_id")]
            grupos[linha["id"]] = linha
            continue
        atual["pluggy_ids"].append(linha["pluggy_id"])
        if linha["parcela_atual"] < atual["parcela_atual"]:
            for k in ("parcela_atual", "data_parcela", "pendente", "categoria_banco"):
                atual[k] = linha[k]
    # compra parcelada em que todas as parcelas vistas são futuras: ainda não entrou em fatura nenhuma
    return [g for g in grupos.values()
            if g["total_parcelas"] == 1 or (g["data_parcela"] or g["data"]) <= hoje.isoformat()
            or g["parcela_atual"] == 1]


def guardar(con, linhas, conta_id, desde, agora):
    """Grava/atualiza a fila. Compras 'pendentes' que sumiram da Pluggy (viraram outra transação) saem da fila."""
    vistos = set()
    for l in linhas:
        vistos.add(l["id"])
        antigo = con.execute("SELECT pluggy_ids, parcela_atual FROM bancos_fila WHERE id = ?", (l["id"],)).fetchone()
        if antigo:
            ids = sorted(set(json.loads(antigo[0] or "[]")) | set(l["pluggy_ids"]))
            con.execute("UPDATE bancos_fila SET pluggy_ids = ?, pendente = ?, descricao = ?, categoria_banco = ?, "
                        "parcela_atual = MIN(parcela_atual, ?), data_parcela = CASE WHEN ? < parcela_atual THEN ? ELSE data_parcela END "
                        "WHERE id = ?",
                        (json.dumps(ids), l["pendente"], l["descricao"], l["categoria_banco"],
                         l["parcela_atual"], l["parcela_atual"], l["data_parcela"], l["id"]))
        else:
            con.execute("INSERT INTO bancos_fila (id, pluggy_ids, conta_id, data, descricao, valor, parcela_atual, "
                        "total_parcelas, data_parcela, categoria_banco, pendente, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        (l["id"], json.dumps(sorted(l["pluggy_ids"])), conta_id, l["data"], l["descricao"], l["valor"],
                         l["parcela_atual"], l["total_parcelas"], l["data_parcela"], l["categoria_banco"],
                         l["pendente"], agora))
    sumidas = [r[0] for r in con.execute(
        "SELECT id FROM bancos_fila WHERE conta_id = ? AND pendente = 1 AND data >= ?", (conta_id, desde)) if r[0] not in vistos]
    for i in sumidas:
        con.execute("DELETE FROM bancos_fila WHERE id = ?", (i,))
    return len(linhas)


# ---------- sincronização ----------
def _sugerir_cartao(cartoes, rotulo, nome_conta):
    """Vínculo automático só quando não há dúvida: exatamente um cartão do Gofre com nome parecido."""
    alvo = normalizar(rotulo + " " + nome_conta)
    achados = [c["id"] for c in cartoes
               if normalizar(c["nome"]) and any(p in alvo.split() for p in normalizar(c["nome"]).split() if len(p) >= 2)]
    return achados[0] if len(achados) == 1 else None


def sincronizar(con, cliente, itens, hoje=None, agora=None):
    """Busca contas e compras de cada item. Retorna um resumo para a tela. Erros de um banco não param os outros."""
    hoje = hoje or date.today()
    agora = agora or datetime.now().isoformat(timespec="seconds")
    cartoes = [dict(r) for r in con.execute("SELECT id, nome, fechamento FROM cartoes")]
    def desde_da_conta(conta_id):
        """Cada conta tem a sua leitura: a primeira vez volta 60 dias; depois, só alguns dias antes da última."""
        lido = ler_estado(con, "lido_ate:" + conta_id)
        if lido:
            return (date.fromisoformat(lido[:10]) - timedelta(days=DIAS_RELEITURA)).isoformat()
        return (hoje - timedelta(days=DIAS_PRIMEIRA_BUSCA)).isoformat()
    resumo = {"itens": [], "compras_lidas": 0}
    falhou = False
    for it in itens:
        info = {"rotulo": it["rotulo"], "erro": None, "contas": 0, "expirada": False}
        try:
            item = cliente.item(it["id"]) or {}
            codigo = ((item.get("error") or {}).get("code") or item.get("executionStatus") or item.get("status") or "")
            contas_item = cliente.contas(it["id"])
            if "AUTHORIZATION_EXPIRED" in str(codigo).upper():
                info["expirada"] = True
                raise RuntimeError("A autorização deste banco no Meu Pluggy venceu. Renove pelo painel da Pluggy "
                                   "(Aplicações › Demo › Conectar Conta › MeuPluggy) e cole o novo id do item.")
            if not contas_item:
                raise RuntimeError(SEM_CONTAS)
            chave_aut = "autorizado_em:" + it["id"]
            if not ler_estado(con, chave_aut):
                gravar_estado(con, chave_aut, _dia(item.get("createdAt")) or hoje.isoformat())
            for c in contas_item:
                cd = c.get("creditData") or {}
                existente = con.execute("SELECT cartao_id FROM bancos_vinculos WHERE conta_id = ?", (c["id"],)).fetchone()
                cartao_id = existente[0] if existente else (
                    _sugerir_cartao(cartoes, it["rotulo"], c.get("name") or "") if c.get("type") == "CREDIT" else None)
                con.execute(
                    "INSERT INTO bancos_vinculos (conta_id, item_id, nome, tipo, cartao_id, saldo, limite, disponivel, vencimento, atualizado_em) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(conta_id) DO UPDATE SET item_id=excluded.item_id, nome=excluded.nome, "
                    "tipo=excluded.tipo, saldo=excluded.saldo, limite=excluded.limite, disponivel=excluded.disponivel, "
                    "vencimento=excluded.vencimento, atualizado_em=excluded.atualizado_em",
                    (c["id"], it["id"], c.get("name") or "", c.get("type") or "", cartao_id, c.get("balance"),
                     cd.get("creditLimit"), cd.get("availableCreditLimit"), _dia(cd.get("balanceDueDate")) or None, agora))
                info["contas"] += 1
                desde = desde_da_conta(c["id"])
                if c.get("type") == "CREDIT" and cartao_id:
                    transacoes = cliente.transacoes(c["id"], desde)
                    linhas = agrupar(transacoes, c["id"], hoje)
                    resumo["compras_lidas"] += guardar(con, linhas, c["id"], desde, agora)
                    guardar_pagamentos(con, transacoes, c["id"], "CREDIT")
                    guardar_faturas(con, cliente.faturas(c["id"]), c["id"])
                    gravar_estado(con, "lido_ate:" + c["id"], hoje.isoformat())
                elif c.get("type") == "BANK":
                    guardar_pagamentos(con, cliente.transacoes(c["id"], desde), c["id"], "BANK")
                    gravar_estado(con, "lido_ate:" + c["id"], hoje.isoformat())
        except Exception as e:                    # noqa: BLE001 — a mensagem do cliente já é amigável
            info["erro"] = str(e) or "Falha ao ler este banco."
            falhou = True
        resumo["itens"].append(info)
    if not falhou:
        gravar_estado(con, "ultima_sincronizacao", agora)
    gravar_estado(con, "ultima_tentativa", agora)
    return resumo


# ---------- situação de cada compra ----------
def _compra_existe(con, compra_id):
    return bool(compra_id) and con.execute(
        "SELECT 1 FROM faturas WHERE id_compra_pai = ? LIMIT 1", (compra_id,)).fetchone() is not None


def listar(con, hoje=None):
    """Fila com a situação calculada agora. Cada compra do Gofre só 'explica' uma compra do banco."""
    vinc = {r["conta_id"]: dict(r) for r in con.execute("SELECT * FROM bancos_vinculos")}
    cartoes = {r["id"]: dict(r) for r in con.execute("SELECT id, nome, fechamento FROM cartoes")}
    linhas = [dict(r) for r in con.execute("SELECT * FROM bancos_fila ORDER BY data, id")]
    faturas = [dict(r) for r in con.execute(
        "SELECT id, id_compra_pai, cartao_id, desc, data_compra, mes_fatura, valor_parcela, parcela_atual, total_parcelas FROM faturas")]
    usadas = set()                                 # id_compra_pai já ligados a alguma compra do banco
    for l in linhas:
        if _compra_existe(con, l["compra_id"]):
            usadas.add(l["compra_id"])

    saida = []
    for l in linhas:
        v = vinc.get(l["conta_id"]) or {}
        cartao_id = v.get("cartao_id")
        if not cartao_id or cartao_id not in cartoes:
            continue                                # conta sem cartão vinculado: não mostra
        item = {k: l[k] for k in ("id", "data", "descricao", "valor", "parcela_atual", "total_parcelas",
                                  "categoria_banco", "pendente", "data_parcela")}
        item["cartao_id"] = cartao_id
        item["cartao_nome"] = cartoes[cartao_id]["nome"]
        base = mes_da_fatura(l["data"], cartoes[cartao_id].get("fechamento"))
        item["mes_fatura"] = somar_meses(base, l["parcela_atual"] - 1)
        item["existente"] = None
        if l["decisao"] == "ignorada":
            item["situacao"] = "ignorada"
        elif _compra_existe(con, l["compra_id"]):
            item["situacao"] = "importada"
        else:
            achada = _procurar(l, cartao_id, faturas, usadas)
            if achada:
                usadas.add(achada["id_compra_pai"])
                item["situacao"] = "ja_existe"
                item["existente"] = {k: achada[k] for k in ("desc", "data_compra", "mes_fatura", "valor_parcela",
                                                            "parcela_atual", "total_parcelas")}
            else:
                item["situacao"] = "nova"
        saida.append(item)
    return saida


def _procurar(l, cartao_id, faturas, usadas):
    alvo = _data(l["data"])
    if not alvo:
        return None
    melhor = None
    for f in faturas:
        if f["cartao_id"] != cartao_id or f["id_compra_pai"] in usadas:
            continue
        if abs(float(f["valor_parcela"]) - l["valor"]) > TOLERANCIA:
            continue
        if l["total_parcelas"] > 1 and int(f["total_parcelas"] or 1) != l["total_parcelas"]:
            continue
        d = _data(f["data_compra"])
        if not d or abs((d - alvo).days) > DIAS_MARGEM:
            continue
        distancia = abs((d - alvo).days) + (0 if int(f["parcela_atual"] or 1) == l["parcela_atual"] else 0.5)
        if melhor is None or distancia < melhor[0]:
            melhor = (distancia, f)
    return melhor[1] if melhor else None


def contar(itens):
    c = {"nova": 0, "ja_existe": 0, "importada": 0, "ignorada": 0}
    for i in itens:
        c[i["situacao"]] = c.get(i["situacao"], 0) + 1
    return c


def decidir(con, ids, decisao):
    """decisao: 'ignorada' ou None (volta para a fila)."""
    con.executemany("UPDATE bancos_fila SET decisao = ? WHERE id = ?", [(decisao, i) for i in ids])


def ligar_compra(con, fila_id, compra_id):
    """Depois de importar pela revisão: lembra qual compra do Gofre veio desta linha do banco."""
    con.execute("UPDATE bancos_fila SET compra_id = ?, decisao = NULL WHERE id = ?", (compra_id, fila_id))


def vinculos(con):
    return [dict(r) for r in con.execute(
        "SELECT conta_id, item_id, nome, tipo, cartao_id, saldo, limite, disponivel, vencimento, atualizado_em "
        "FROM bancos_vinculos ORDER BY tipo DESC, nome")]


def vincular(con, conta_id, cartao_id):
    if cartao_id and not con.execute("SELECT 1 FROM cartoes WHERE id = ?", (cartao_id,)).fetchone():
        raise ValueError("Esse cartão não existe mais no Gofre.")
    if cartao_id:                                  # um cartão do Gofre recebe só uma conta do banco
        con.execute("UPDATE bancos_vinculos SET cartao_id = NULL WHERE cartao_id = ? AND conta_id <> ?", (cartao_id, conta_id))
    n = con.execute("UPDATE bancos_vinculos SET cartao_id = ? WHERE conta_id = ?", (cartao_id or None, conta_id)).rowcount
    if not n:
        raise ValueError("Conta do banco não encontrada. Clique em Atualizar agora.")


# ---------- revisão (mesma tela e mesmas sugestões da importação de PDF) ----------
def montar_revisao(con, hoje=None):
    """Compras novas no formato da importação de PDF. As sugestões são feitas por mês da fatura,
    para a detecção de 'já lançada' e o modo 'esta e as seguintes' funcionarem como no PDF."""
    from importacao import regras as repo_regras
    from importacao.emissores.base import montar_linha
    from importacao.sugestoes import montar_sugestoes

    novas = [i for i in listar(con, hoje) if i["situacao"] == "nova"]
    existentes = [dict(r) for r in con.execute("SELECT * FROM faturas")]
    regras = repo_regras.listar(con)
    pessoas = [dict(r) for r in con.execute("SELECT * FROM pessoas")]

    secoes, mapeamento, sugestoes, extras = [], {}, [], {}
    grupos = {}
    for i in novas:
        grupos.setdefault((i["mes_fatura"], i["cartao_id"]), []).append(i)
    seq = 0
    for (mes, cartao_id), itens in sorted(grupos.items()):
        linhas = []
        for i in itens:
            seq += 1
            l = montar_linha(seq, len(secoes), i["data"], i["descricao"], i["valor"])
            if i["total_parcelas"] > 1:                 # o banco informa a parcela; vale mais que o texto
                l["parcela_atual"], l["total_parcelas"] = i["parcela_atual"], i["total_parcelas"]
            l["tipo"] = "encargo" if l["tipo"] == "encargo" else "compra"
            linhas.append(l)
            extras[seq] = {"fila_id": i["id"], "mes_fatura": mes}
        local = {"secoes": [{"rotulo": "", "linhas": linhas}]}
        sugestoes.extend(montar_sugestoes(local, {"0": cartao_id}, mes, existentes, regras, pessoas))
        mapeamento[len(secoes)] = cartao_id
        meses = "%s/%s" % (mes[5:], mes[:4])
        secoes.append({"rotulo": "%s · fatura de %s" % (itens[0]["cartao_nome"], meses), "linhas": linhas})
    total = round(sum(i["valor"] for i in novas), 2)
    return {"fatura": {"emissor": "banco", "secoes": secoes, "total_fatura": total, "conferencia": {},
                       "mes_fatura": min((k[0] for k in grupos), default="")},
            "mapeamento": mapeamento, "sugestoes": sugestoes, "extras": extras}


# ---------- parte 4: faturas do banco x Gofre, fatura paga e autorização ----------
DIAS_ANTES_VENC = 25       # pagamento aceito de até 25 dias antes do vencimento
DIAS_DEPOIS_VENC = 5       # ... até 5 dias depois
VALIDADE_AUTORIZACAO = 365
AVISAR_ANTES = 30


def faturas_do_banco(con, hoje=None, meses_atras=3):
    """Faturas fechadas de cada cartão vinculado, com o total do Gofre ao lado e se já foram pagas no banco.
    No Gofre, a fatura do mês M vence no dia de vencimento do cartão em M: mês da fatura = mês do vencimento."""
    hoje = hoje or date.today()
    limite = somar_meses(hoje.isoformat()[:7], -meses_atras)
    pagamentos = [dict(r) for r in con.execute("SELECT * FROM bancos_pagamentos ORDER BY data")]
    usados = set()
    saida = []
    for r in con.execute(
            "SELECT f.conta_id, f.vencimento, f.total, f.minimo, v.cartao_id, c.nome AS cartao_nome "
            "FROM bancos_faturas f JOIN bancos_vinculos v ON v.conta_id = f.conta_id "
            "JOIN cartoes c ON c.id = v.cartao_id ORDER BY f.vencimento"):
        f = dict(r)
        mes = f["vencimento"][:7]
        if mes < limite:
            continue
        gofre = con.execute("SELECT COALESCE(SUM(valor_parcela), 0) FROM faturas WHERE cartao_id = ? AND mes_fatura = ?",
                            (f["cartao_id"], mes)).fetchone()[0]
        f["mes"] = mes
        f["total_gofre"] = round(float(gofre or 0), 2)
        f["diferenca"] = round(f["total"] - f["total_gofre"], 2)
        f["confere"] = abs(f["diferenca"]) <= TOLERANCIA
        f["pago_em"] = None
        venc = _data(f["vencimento"])
        if f["total"] <= TOLERANCIA:
            f["pago_em"] = f["vencimento"]           # fatura zerada: nada a pagar
        else:
            for p in pagamentos:
                d = _data(p["data"])
                if p["id"] in usados or not d or abs(p["valor"] - f["total"]) > TOLERANCIA:
                    continue
                if venc - timedelta(days=DIAS_ANTES_VENC) <= d <= venc + timedelta(days=DIAS_DEPOIS_VENC):
                    usados.add(p["id"])
                    f["pago_em"] = p["data"]
                    break
        saida.append(f)
    return saida


def autorizacoes(con, itens, hoje=None):
    """Quando vence a autorização de cada banco (1 ano a partir da conexão) e se já é hora de avisar."""
    hoje = hoje or date.today()
    saida = []
    for it in itens:
        inicio = _data(ler_estado(con, "autorizado_em:" + it["id"]) or "")
        if not inicio:
            continue
        vence = inicio + timedelta(days=VALIDADE_AUTORIZACAO)
        faltam = (vence - hoje).days
        saida.append({"rotulo": it["rotulo"], "item_id": it["id"], "vence_em": vence.isoformat(), "faltam_dias": faltam,
                      "avisar": faltam <= AVISAR_ANTES})
    return saida


def renovar_autorizacao(con, item_id, data_iso=None):
    """Depois de renovar no painel da Pluggy: recomeça a contagem de 1 ano."""
    gravar_estado(con, "autorizado_em:" + item_id, data_iso or date.today().isoformat())
