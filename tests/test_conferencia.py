from importacao.conferencia import comparar


def linha(desc, valor, data="2026-03-05", atual=None, total=None):
    return {"descricao": desc, "valor": valor, "data": data, "parcela_atual": atual, "total_parcelas": total, "tipo": "compra"}


def lanc(desc, valor, data="2026-03-05", atual=1, total=1):
    return {"desc": desc, "valor_parcela": valor, "data_compra": data, "parcela_atual": atual, "total_parcelas": total}


def test_tudo_igual_confere():
    r = comparar([linha("MERCADO X", 100), linha("UBER", 20), linha("UBER", 20)],
                 [lanc("Mercado", 100), lanc("Uber", 20), lanc("Uber", 20)])
    assert r["confere"] and len(r["iguais"]) == 3


def test_aponta_diferente_faltando_e_sobrando():
    r = comparar([linha("FARMACIA SAO JOAO", 55), linha("LIVRARIA", 40)],
                 [lanc("Farmacia Sao Joao", 50), lanc("Cinema", 30, "2026-03-20")])
    assert not r["confere"]
    assert [p["gofre"]["valor"] for p in r["diferentes"]] == [50]
    assert [p["descricao"] for p in r["faltando"]] == ["LIVRARIA"]
    assert [p["descricao"] for p in r["sobrando"]] == ["Cinema"]


def test_um_lancamento_nao_explica_duas_linhas():
    r = comparar([linha("UBER", 20), linha("UBER", 20)], [lanc("Uber", 20)])
    assert len(r["faltando"]) == 1 and not r["confere"]


def test_rota_grava_o_resultado_sem_mexer_nos_lancamentos(appmod):
    cliente = appmod.app.test_client()
    fatura = {"conferencia": {"ok": True}, "secoes": [{"linhas": [linha("MERCADO", 10)]}]}
    r = cliente.post("/api/importacao/conferir", json={"fatura": fatura, "cartao_id": "c", "mes_fatura": "2026-03",
                                                      "secoes": [0]}).get_json()
    assert r["ok"] and not r["confere"] and len(r["faltando"]) == 1
    salvas = cliente.get("/api/importacao/conferencias").get_json()
    assert (salvas[0]["mes"], salvas[0]["confere"]) == ("2026-03", 0)
    assert cliente.get("/api/faturas").get_json() == []
