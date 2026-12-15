"""Conferência da fatura fechada: compara o PDF com o que já está lançado no Gofre.

Não grava nem altera lançamentos. Só guarda o resultado da última conferência de cada cartão e mês.
"""
from datetime import datetime
from difflib import SequenceMatcher

from .sugestoes import TOLERANCIA_VALOR, _dias_entre, _pontuar, normalizar


def criar_tabela(con):
    con.execute("""CREATE TABLE IF NOT EXISTS conferencias (
        cartao_id TEXT NOT NULL, mes TEXT NOT NULL, total_pdf REAL NOT NULL, total_gofre REAL NOT NULL,
        confere INTEGER NOT NULL, conferido_em TEXT NOT NULL, PRIMARY KEY (cartao_id, mes))""")


def _parcela_igual(f, l):
    total = l.get("total_parcelas") or 1
    if total <= 1:
        return (f["total_parcelas"] or 1) <= 1
    return f["total_parcelas"] == total and f["parcela_atual"] == l.get("parcela_atual")


def _mesmo_valor(f, l):
    return abs(float(f["valor_parcela"]) - l["valor"]) <= TOLERANCIA_VALOR


def _parecida(f, l):
    """Mesma compra com outro valor: mesma parcela e data ou nome parecidos."""
    nome = SequenceMatcher(None, normalizar(f["desc"]), normalizar(l["descricao"])).ratio()
    return _parcela_igual(f, l) and (nome >= 0.6 or (nome >= 0.3 and _dias_entre(f["data_compra"], l["data"]) == 0))


def comparar(linhas, lancados):
    """linhas: compras do PDF (sem pagamentos). lancados: linhas de 'faturas' do cartão no mês."""
    livres = list(lancados)
    pares = {}
    # do critério mais seguro ao mais solto; cada lançamento explica uma linha só
    for criterio in (lambda f, l: _mesmo_valor(f, l) and _parcela_igual(f, l) and f["data_compra"] == l["data"],
                     lambda f, l: _mesmo_valor(f, l) and _parcela_igual(f, l),
                     lambda f, l: _mesmo_valor(f, l),
                     _parecida):
        for i, l in enumerate(linhas):
            if i in pares:
                continue
            candidatos = [f for f in livres if criterio(f, l)]
            if candidatos:
                pares[i] = max(candidatos, key=lambda f: _pontuar(f, l))
                livres.remove(pares[i])

    def do_pdf(l):
        return {"data": l["data"], "descricao": l["descricao"], "valor": l["valor"],
                "parcela_atual": l.get("parcela_atual") or 1, "total_parcelas": l.get("total_parcelas") or 1}

    def do_gofre(f):
        return {"data": f["data_compra"], "descricao": f["desc"], "valor": round(float(f["valor_parcela"]), 2),
                "parcela_atual": f["parcela_atual"], "total_parcelas": f["total_parcelas"]}

    iguais, diferentes, faltando = [], [], []
    for i, l in enumerate(linhas):
        if i not in pares:
            faltando.append(do_pdf(l))
            continue
        par = {"pdf": do_pdf(l), "gofre": do_gofre(pares[i])}
        (iguais if _mesmo_valor(pares[i], l) else diferentes).append(par)
    sobrando = [do_gofre(f) for f in livres]
    total_pdf = round(sum(l["valor"] for l in linhas), 2)
    total_gofre = round(sum(float(f["valor_parcela"]) for f in lancados), 2)
    return {"iguais": iguais, "diferentes": diferentes, "faltando": faltando, "sobrando": sobrando,
            "total_pdf": total_pdf, "total_gofre": total_gofre,
            "confere": not (diferentes or faltando or sobrando) and abs(total_pdf - total_gofre) <= TOLERANCIA_VALOR}


def conferir_fatura(con, fatura, cartao_id, mes, secoes):
    criar_tabela(con)
    linhas = [l for i, s in enumerate(fatura["secoes"]) if i in secoes for l in s["linhas"] if l["tipo"] != "pagamento"]
    lancados = [dict(r) for r in con.execute(
        "SELECT * FROM faturas WHERE cartao_id = ? AND mes_fatura = ?", (cartao_id, mes))]
    r = comparar(linhas, lancados)
    r["leitura_ok"] = bool((fatura.get("conferencia") or {}).get("ok", True))
    r["confere"] = r["confere"] and r["leitura_ok"]
    con.execute("INSERT OR REPLACE INTO conferencias VALUES (?,?,?,?,?,?)",
                (cartao_id, mes, r["total_pdf"], r["total_gofre"], int(r["confere"]),
                 datetime.now().isoformat(timespec="seconds")))
    return r


def listar(con):
    criar_tabela(con)
    return [dict(r) for r in con.execute("SELECT * FROM conferencias")]
