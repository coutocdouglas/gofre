"""Fila de compras do banco: agrupamento de parcelas, 'já existe', ignorar e vínculo com cartões. Dados fictícios."""
import json
from datetime import date

import pytest

from bancos_pluggy import fila

HOJE = date(2026, 3, 20)
CONTA = "conta-cartao-1"


def tx(i, valor, data, desc="LOJA TESTE", tipo="DEBIT", parcela=None, total=None, compra=None, status="POSTED"):
    t = {"id": i, "amount": valor, "date": data + "T12:00:00.000Z", "description": desc, "type": tipo, "status": status}
    if total:
        t["creditCardMetadata"] = {"installmentNumber": parcela, "totalInstallments": total,
                                   "purchaseDate": (compra or data) + "T00:00:00.000Z"}
    return t


class ClienteFalso:
    def __init__(self, transacoes, contas=None, erro=None, faturas=None, item=None, tx_conta=None):
        self._tx, self.erro = transacoes, erro
        self._faturas, self._item, self._tx_conta = faturas or [], item or {}, tx_conta or []
        self._contas = contas if contas is not None else [{"id": CONTA, "name": "CARTAO FICTICIO", "type": "CREDIT", "balance": 500,
                                   "creditData": {"creditLimit": 3000, "availableCreditLimit": 2500,
                                                  "balanceDueDate": "2026-04-10T00:00:00.000Z"}},
                                  {"id": "conta-corrente", "name": "CONTA FICTICIA", "type": "BANK", "balance": 80}]
        self.desde = None

    def contas(self, item_id):
        if self.erro:
            raise self.erro
        return self._contas

    def item(self, item_id):
        return self._item

    def faturas(self, conta_id):
        return self._faturas

    def transacoes(self, conta_id, desde):
        self.desde = desde
        return self._tx if conta_id == CONTA else self._tx_conta


@pytest.fixture()
def con(appmod):
    c = appmod.conectar()
    c.execute("INSERT INTO cartoes (id, nome, vencimento, cor, fechamento) VALUES ('car_1', 'Banco Ficticio', '10', '#000', '3')")
    c.execute("INSERT INTO cartoes (id, nome, vencimento, cor, fechamento) VALUES ('car_2', 'Outro', '15', '#000', '8')")
    c.commit()
    yield c
    c.close()


ITENS = [{"id": "11111111-2222-3333-4444-555555555555", "rotulo": "Banco Ficticio"}]


def sinc(con, transacoes, **kw):
    r = fila.sincronizar(con, ClienteFalso(transacoes, **kw), ITENS, hoje=HOJE, agora="2026-03-20T10:00:00")
    con.commit()
    return r


def lancar(con, id_, valor, data, cartao="car_1", parcela=1, total=1, pai=None):
    con.execute("INSERT INTO faturas (id, id_compra_pai, cartao_id, desc, data_compra, mes_fatura, valor_parcela, "
                "parcela_atual, total_parcelas) VALUES (?,?,?,?,?,?,?,?,?)",
                (id_, pai or "cp_" + id_, cartao, "Lançada", data, "2026-03", valor, parcela, total))
    con.commit()


# ---------- leitura ----------
def test_vinculo_automatico_pelo_nome_do_banco(con):
    sinc(con, [])
    contas = {c["conta_id"]: c for c in fila.vinculos(con)}
    assert contas[CONTA]["cartao_id"] == "car_1"
    assert contas["conta-corrente"]["cartao_id"] is None          # conta corrente nunca vira cartão
    assert contas[CONTA]["disponivel"] == 2500 and contas[CONTA]["vencimento"] == "2026-04-10"


def test_sem_vinculo_automatico_quando_ha_duvida(con):
    con.execute("INSERT INTO cartoes (id, nome, vencimento, cor) VALUES ('car_3', 'Ficticio Black', '1', '#000')")
    con.commit()
    sinc(con, [tx("t1", 50, "2026-03-15")])
    assert fila.vinculos(con)[0]["cartao_id"] is None
    assert fila.listar(con, HOJE) == []                           # sem cartão vinculado não aparece


def test_so_compras_entram(con):
    sinc(con, [tx("t1", 50, "2026-03-15"), tx("t2", -900, "2026-03-10", "PAGAMENTO FATURA", tipo="CREDIT"),
               tx("t3", -20, "2026-03-11", "ESTORNO", tipo="CREDIT")])
    itens = fila.listar(con, HOJE)
    assert [i["descricao"] for i in itens] == ["LOJA TESTE"]
    assert itens[0]["situacao"] == "nova" and itens[0]["valor"] == 50


def test_parcelas_viram_uma_compra_so(con):
    sinc(con, [tx("p1", 100, "2026-03-05", "TV", parcela=1, total=3, compra="2026-03-05"),
               tx("p2", 100, "2026-04-05", "TV", parcela=2, total=3, compra="2026-03-05"),
               tx("p3", 100, "2026-05-05", "TV", parcela=3, total=3, compra="2026-03-05")])
    itens = fila.listar(con, HOJE)
    assert len(itens) == 1
    i = itens[0]
    assert (i["parcela_atual"], i["total_parcelas"], i["valor"]) == (1, 3, 100)
    assert i["mes_fatura"] == "2026-04"                           # dia 5 >= fechamento 3 -> mês seguinte


def test_parcela_antiga_entra_pela_parcela_mais_baixa_vista(con):
    sinc(con, [tx("q4", 40, "2026-03-03", "CURSO", parcela=4, total=6, compra="2025-12-01"),
               tx("q5", 40, "2026-04-03", "CURSO", parcela=5, total=6, compra="2025-12-01")])
    i = fila.listar(con, HOJE)[0]
    assert (i["parcela_atual"], i["data"]) == (4, "2025-12-01")
    assert i["mes_fatura"] == "2026-03"                           # 2025-12 + 3 parcelas


def test_compra_futura_avulsa_fica_fora(con):
    sinc(con, [tx("f1", 30, "2026-04-02")])
    assert fila.listar(con, HOJE) == []


def test_buscar_de_novo_nao_duplica(con):
    sinc(con, [tx("t1", 50, "2026-03-15")])
    sinc(con, [tx("t1", 50, "2026-03-15")])
    assert len(fila.listar(con, HOJE)) == 1


def test_pendente_que_vira_lancada_nao_duplica(con):
    sinc(con, [tx("pend", 50, "2026-03-15", status="PENDING")])
    sinc(con, [tx("final", 50, "2026-03-15")])
    itens = fila.listar(con, HOJE)
    assert len(itens) == 1 and itens[0]["pendente"] == 0


def test_segunda_busca_relê_alguns_dias_para_tras(con):
    cli = ClienteFalso([])
    fila.sincronizar(con, cli, ITENS, hoje=HOJE)
    assert cli.desde == "2026-01-19"
    fila.sincronizar(con, cli, ITENS, hoje=HOJE)
    assert cli.desde == "2026-03-10"


def test_erro_num_banco_nao_marca_como_atualizado(con):
    r = sinc(con, [], erro=RuntimeError("Falha fictícia"))
    assert r["itens"][0]["erro"] == "Falha fictícia"
    assert fila.ler_estado(con, "ultima_sincronizacao") is None


# ---------- já existe ----------
def test_ja_existe_com_margem_de_dias(con):
    lancar(con, "f1", 50, "2026-03-13")
    sinc(con, [tx("t1", 50, "2026-03-15")])
    i = fila.listar(con, HOJE)[0]
    assert i["situacao"] == "ja_existe" and i["existente"]["data_compra"] == "2026-03-13"


def test_nao_confunde_outro_cartao_valor_ou_data(con):
    lancar(con, "a", 50, "2026-03-15", cartao="car_2")
    lancar(con, "b", 51, "2026-03-15")
    lancar(con, "c", 50, "2026-03-01")
    sinc(con, [tx("t1", 50, "2026-03-15")])
    assert fila.listar(con, HOJE)[0]["situacao"] == "nova"


def test_duas_compras_iguais_e_uma_lancada(con):
    lancar(con, "f1", 8.5, "2026-03-15")
    sinc(con, [tx("c1", 8.5, "2026-03-15", "CAFE"), tx("c2", 8.5, "2026-03-15", "CAFE")])
    assert sorted(i["situacao"] for i in fila.listar(con, HOJE)) == ["ja_existe", "nova"]


def test_parcelada_ja_lancada_no_gofre(con):
    for p in (1, 2, 3):
        lancar(con, "tv%d" % p, 100, "2026-03-05", parcela=p, total=3, pai="cp_tv")
    sinc(con, [tx("p1", 100, "2026-03-05", "TV", parcela=1, total=3), tx("p2", 100, "2026-04-05", "TV", parcela=2, total=3, compra="2026-03-05")])
    assert [i["situacao"] for i in fila.listar(con, HOJE)] == ["ja_existe"]


def test_desfazer_a_importacao_devolve_para_a_fila(con):
    sinc(con, [tx("t1", 50, "2026-03-15")])
    item = fila.listar(con, HOJE)[0]
    lancar(con, "nova1", 50, "2026-03-15")
    fila.ligar_compra(con, item["id"], "cp_nova1")
    assert fila.listar(con, HOJE)[0]["situacao"] == "importada"
    con.execute("DELETE FROM faturas WHERE id = 'nova1'")         # Ctrl+Z
    assert fila.listar(con, HOJE)[0]["situacao"] == "nova"


# ---------- decisões e vínculos ----------
def test_ignorar_e_voltar(con):
    sinc(con, [tx("t1", 50, "2026-03-15")])
    i = fila.listar(con, HOJE)[0]["id"]
    fila.decidir(con, [i], "ignorada")
    assert fila.contar(fila.listar(con, HOJE))["ignorada"] == 1
    fila.decidir(con, [i], None)
    assert fila.contar(fila.listar(con, HOJE))["nova"] == 1


def test_vincular_troca_e_nao_repete_cartao(con):
    sinc(con, [])
    fila.vincular(con, CONTA, "car_2")
    assert fila.vinculos(con)[0]["cartao_id"] == "car_2"
    with pytest.raises(ValueError):
        fila.vincular(con, CONTA, "nao-existe")
    with pytest.raises(ValueError):
        fila.vincular(con, "conta-inexistente", "car_1")


# ---------- rotas ----------
def _http(appmod, cliente):
    from flask import Flask
    from bancos_pluggy.rotas import criar_blueprint
    mini = Flask("mini")
    mini.register_blueprint(criar_blueprint(appmod.pasta_config, appmod.conectar, lambda i, s: cliente))
    return mini.test_client()


def test_rota_sincronizar_sem_configuracao(appmod, con):
    r = _http(appmod, ClienteFalso([])).post("/api/pluggy/sincronizar", json={}).get_json()
    assert r["ok"] is False and r["erro"] == "nao_configurado"


def test_rota_sincronizar_e_listar(appmod, con):
    from bancos_pluggy import config as cfg_mod
    cfg_mod.salvar(appmod.pasta_config(), {"client_id": "a", "client_secret": "b", "itens": ITENS})
    http = _http(appmod, ClienteFalso([tx("t1", 50, date.today().isoformat())]))
    r = http.post("/api/pluggy/sincronizar", json={"forcar": True}).get_json()
    assert r["ok"] and r["contagem"]["nova"] == 1
    again = http.post("/api/pluggy/sincronizar", json={}).get_json()
    assert again.get("pulou") is True                             # ao abrir de novo logo em seguida, não busca
    lista = http.get("/api/pluggy/fila").get_json()
    assert lista["itens"][0]["cartao_nome"] == "Banco Ficticio"
    r = http.post("/api/pluggy/fila/decidir", json={"ids": [lista["itens"][0]["id"]], "ignorar": True}).get_json()
    assert r["contagem"]["ignorada"] == 1
    v = http.get("/api/pluggy/vinculos").get_json()
    assert {c["nome"] for c in v["cartoes"]} == {"Banco Ficticio", "Outro"}
    r = http.post("/api/pluggy/vinculos", json={"conta_id": CONTA, "cartao_id": ""}).get_json()
    assert r["ok"] and http.get("/api/pluggy/fila").get_json()["itens"] == []


# ---------- revisão e lançamento (parte 3) ----------
from importacao import regras as repo_regras  # noqa: E402


@pytest.fixture()
def base(con):
    con.execute("INSERT OR IGNORE INTO pessoas (id, nome, tipo) VALUES ('p_eu', 'Pessoa A', 'principal')")
    con.execute("INSERT OR IGNORE INTO pessoas (id, nome, tipo) VALUES ('p_2', 'Pessoa B', 'secundaria')")
    con.execute("INSERT INTO categorias (id, nome) VALUES ('cat_casa', 'Casa')")
    con.commit()
    return con


def test_revisao_sugere_esta_e_as_seguintes_para_parcelada(base):
    sinc(base, [tx("p1", 100, "2026-03-05", "TV FICTICIA", parcela=1, total=3), tx("a1", 20, "2026-03-10", "PADARIA")])
    r = fila.montar_revisao(base, HOJE)
    por_seq = {s["seq"]: s for s in r["sugestoes"]}
    linhas = [l for sec in r["fatura"]["secoes"] for l in sec["linhas"]]
    tv = next(l for l in linhas if l["descricao"].startswith("TV"))
    assert (tv["parcela_atual"], tv["total_parcelas"]) == (1, 3)
    assert por_seq[tv["seq"]]["modo"] == "esta_e_seguintes" and por_seq[tv["seq"]]["acao"] == "lancar"
    assert r["extras"][tv["seq"]]["mes_fatura"] == "2026-04"
    assert set(r["mapeamento"].values()) == {"car_1"}


def test_revisao_usa_regra_aprendida(base):
    repo_regras.salvar(base, {"padrao": "PADARIA", "nome": "Padaria do bairro", "cat_id": "cat_casa",
                              "divisao": [{"pessoa_id": "p_eu", "pct": 100}]})
    base.commit()
    sinc(base, [tx("a1", 20, "2026-03-10", "PADARIA")])
    s = fila.montar_revisao(base, HOJE)["sugestoes"][0]
    assert (s["nome"], s["cat_id"]) == ("Padaria do bairro", "cat_casa")


def test_lancar_parcelada_cria_as_seguintes_com_a_mesma_classificacao(appmod, client, base):
    hoje = date.today()
    compra = hoje.replace(day=1).isoformat()
    sinc(base, [tx("p1", 100, compra, "TV FICTICIA", parcela=1, total=3, compra=compra)])
    r = client.get("/api/pluggy/fila/revisao").get_json()
    assert r["ok"]
    seq = r["sugestoes"][0]["seq"]
    extra = r["extras"][str(seq)]
    divisao = [{"pessoa_id": "p_eu", "valor": 60}, {"pessoa_id": "p_2", "valor": 40}]
    item = {"desc": "TV da sala", "cartao_id": "car_1", "data": compra, "valor": 100, "parcela_atual": 1,
            "total_parcelas": 3, "modo": "esta_e_seguintes", "cat_id": "cat_casa", "divisao": divisao,
            "mes_fatura": extra["mes_fatura"]}
    res = client.post("/api/importacao/confirmar", json={"mes_fatura": "2000-01", "itens": [item]}).get_json()
    assert res["ok"] and res["linhas"] == 3 and len(res["compras"]) == 1
    client.post("/api/pluggy/fila/ligar", json={"pares": [{"fila_id": extra["fila_id"], "compra_id": res["compras"][0]}]})

    linhas = [dict(x) for x in base.execute("SELECT * FROM faturas ORDER BY parcela_atual")]
    assert [l["parcela_atual"] for l in linhas] == [1, 2, 3]
    m0 = extra["mes_fatura"]
    from importacao.servico import somar_meses
    assert [l["mes_fatura"] for l in linhas] == [m0, somar_meses(m0, 1), somar_meses(m0, 2)]   # mês da compra, não o do payload
    assert {l["cat_id"] for l in linhas} == {"cat_casa"}
    assert all(json.loads(l["divisao"]) == divisao for l in linhas)            # mesma divisão em todas as parcelas
    assert len({l["id_compra_pai"] for l in linhas}) == 1

    # mês seguinte: o banco manda a parcela 2; ela não volta para a fila
    proxima = (hoje.replace(day=1) + __import__("datetime").timedelta(days=32)).replace(day=1).isoformat()
    sinc(base, [tx("p1", 100, compra, "TV FICTICIA", parcela=1, total=3, compra=compra),
                tx("p2", 100, proxima, "TV FICTICIA", parcela=2, total=3, compra=compra)])
    itens = fila.listar(base)
    assert [i["situacao"] for i in itens] == ["importada"]
    assert client.get("/api/pluggy/fila/revisao").get_json()["ok"] is False   # nada novo para revisar

    # Ctrl+Z: a compra volta para a fila
    assert client.post("/api/historico/desfazer").status_code == 200
    assert [i["situacao"] for i in fila.listar(base)] == ["nova"]


def test_confirmar_recusa_mes_invalido_por_item(appmod, client, base):
    item = {"desc": "X", "cartao_id": "car_1", "data": "2026-03-10", "valor": 10,
            "divisao": [{"pessoa_id": "p_eu", "valor": 10}], "mes_fatura": "março"}
    r = client.post("/api/importacao/confirmar", json={"mes_fatura": "2026-03", "itens": [item]}).get_json()
    assert r["ok"] is False and "mês" in r["mensagem"]


# ---------- parte 4: faturas, pagamento e autorização ----------
def fat(venc, total):
    return {"dueDate": venc + "T00:00:00.000Z", "totalAmount": total, "minimumPaymentAmount": round(total * 0.15, 2)}


def test_fatura_paga_pelo_credito_no_cartao(con):
    lancar(con, "x1", 300, "2026-02-20")                              # mes_fatura 2026-03 (ver lancar)
    sinc(con, [tx("pg", -300, "2026-03-09", "PAGAMENTO RECEBIDO", tipo="CREDIT")], faturas=[fat("2026-03-10", 300)])
    f = fila.faturas_do_banco(con, HOJE)[0]
    assert (f["mes"], f["cartao_id"], f["pago_em"]) == ("2026-03", "car_1", "2026-03-09")
    assert f["confere"] and f["total_gofre"] == 300


def test_fatura_paga_pela_conta_corrente(con):
    sinc(con, [], faturas=[fat("2026-03-10", 1234.56)],
         tx_conta=[tx("pix", -50, "2026-03-08", "PIX ENVIADO"), tx("pf", -1234.56, "2026-03-10", "PAGAMENTO FATURA CARTAO")])
    f = fila.faturas_do_banco(con, HOJE)[0]
    assert f["pago_em"] == "2026-03-10"
    assert not f["confere"] and f["diferenca"] == 1234.56              # nada lançado no Gofre nesse mês


def test_pagamento_de_outro_valor_nao_marca_como_paga(con):
    sinc(con, [tx("pg", -100, "2026-03-09", "PAGAMENTO PARCIAL", tipo="CREDIT")], faturas=[fat("2026-03-10", 300)])
    assert fila.faturas_do_banco(con, HOJE)[0]["pago_em"] is None


def test_pagamento_fora_do_prazo_nao_conta(con):
    sinc(con, [tx("pg", -300, "2026-01-02", "PAGAMENTO", tipo="CREDIT")], faturas=[fat("2026-03-10", 300)])
    assert fila.faturas_do_banco(con, HOJE)[0]["pago_em"] is None


def test_um_pagamento_quita_uma_fatura_so(con):
    sinc(con, [tx("pg", -300, "2026-03-09", "PAGAMENTO", tipo="CREDIT")],
         faturas=[fat("2026-02-10", 300), fat("2026-03-10", 300)])
    pagas = [f["pago_em"] for f in fila.faturas_do_banco(con, HOJE)]
    assert pagas.count("2026-03-09") == 1


def test_pagamento_nao_entra_como_compra(con):
    sinc(con, [tx("pg", -300, "2026-03-09", "PAGAMENTO", tipo="CREDIT")], faturas=[fat("2026-03-10", 300)])
    assert fila.listar(con, HOJE) == []


def test_fatura_de_cartao_sem_vinculo_nao_aparece(con):
    sinc(con, [], faturas=[fat("2026-03-10", 300)])
    fila.vincular(con, CONTA, None)
    assert fila.faturas_do_banco(con, HOJE) == []


def test_autorizacao_conta_um_ano_e_avisa_30_dias_antes(con):
    sinc(con, [], item={"createdAt": "2025-04-15T10:00:00.000Z"})
    a = fila.autorizacoes(con, ITENS, HOJE)[0]
    assert a["vence_em"] == "2026-04-15" and a["faltam_dias"] == 26 and a["avisar"] is True
    fila.renovar_autorizacao(con, ITENS[0]["id"], "2026-03-20")
    a = fila.autorizacoes(con, ITENS, HOJE)[0]
    assert a["avisar"] is False and a["vence_em"] == "2027-03-20"


def test_sem_data_da_pluggy_conta_da_primeira_busca(con):
    sinc(con, [])
    assert fila.autorizacoes(con, ITENS, HOJE)[0]["vence_em"] == "2027-03-20"


def test_autorizacao_vencida_avisa_e_nao_marca_atualizado(con):
    r = sinc(con, [], item={"error": {"code": "USER_AUTHORIZATION_EXPIRED"}})
    assert r["itens"][0]["expirada"] is True and "Renove" in r["itens"][0]["erro"]
    assert fila.ler_estado(con, "ultima_sincronizacao") is None


def test_banco_sem_contas_explica_e_nao_marca_atualizado(con):
    r = sinc(con, [], contas=[])
    assert "outra aplicação" in r["itens"][0]["erro"]
    assert fila.ler_estado(con, "ultima_sincronizacao") is None


def test_conta_nova_le_60_dias_mesmo_depois_de_outras_buscas(con):
    fila.gravar_estado(con, "ultima_sincronizacao", "2026-03-19T10:00:00")     # busca anterior sem contas
    cli = ClienteFalso([])
    fila.sincronizar(con, cli, ITENS, hoje=HOJE)
    assert cli.desde == "2026-01-19"
    fila.sincronizar(con, cli, ITENS, hoje=HOJE)
    assert cli.desde == "2026-03-10"


def test_rota_faturas(appmod, con):
    from bancos_pluggy import config as cfg_mod
    cfg_mod.salvar(appmod.pasta_config(), {"client_id": "a", "client_secret": "b", "itens": ITENS})
    sinc(con, [], faturas=[fat(date.today().isoformat(), 0)])
    r = _http(appmod, ClienteFalso([])).get("/api/pluggy/faturas").get_json()
    assert r["faturas"][0]["pago_em"] == date.today().isoformat()     # fatura zerada já conta como paga
    assert r["autorizacoes"][0]["rotulo"] == "Banco Ficticio"
