"""Testes da conexão com a Pluggy. Nenhuma chamada de rede de verdade: tudo passa por um 'servidor' falso."""
import json
import os

import pytest

from bancos_pluggy import config as cfg_mod
from bancos_pluggy.cliente import API, Cliente, ErroPluggy

ITEM_A = "11111111-2222-3333-4444-555555555555"
ITEM_B = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
CONTA_CARTAO = "99999999-0000-0000-0000-000000000001"


class ServidorFalso:
    """Imita a Pluggy com dados fictícios. Guarda o que foi chamado para os testes conferirem."""

    def __init__(self, itens_validos=(ITEM_A,), chave_ok=True, paginas=1):
        self.itens_validos, self.chave_ok, self.paginas = set(itens_validos), chave_ok, paginas
        self.chamadas, self.autenticacoes = [], 0

    def __call__(self, metodo, url, chave=None, corpo=None, timeout=30):
        self.chamadas.append((metodo, url))
        if url == API + "/auth":
            self.autenticacoes += 1
            if not self.chave_ok:
                return 403, {"message": "Invalid credentials"}
            return 200, {"apiKey": "chave-%d" % self.autenticacoes}
        if chave != "chave-%d" % self.autenticacoes:
            return 403, {}
        if "/items/" in url:
            item = url.rsplit("/", 1)[1]
            if item not in self.itens_validos:
                return 404, {"code": 404}
            return 200, {"id": item, "status": "UPDATED", "lastUpdatedAt": "2026-01-10T12:00:00.000Z",
                         "connector": {"name": "MeuPluggy"}}
        if "/accounts" in url:
            if ITEM_A not in url:
                return 404, {}
            return 200, {"results": [
                {"id": "c1", "name": "CONTA TESTE", "type": "BANK", "balance": 100.5},
                {"id": CONTA_CARTAO, "name": "CARTAO TESTE", "type": "CREDIT", "balance": 900,
                 "creditData": {"creditLimit": 5000, "availableCreditLimit": 4100, "balanceDueDate": "2026-01-15"}}]}
        if "/v2/transactions" in url:
            if "after=" in url:
                return 200, {"results": [{"id": "t2", "amount": 20}], "next": None}
            if self.paginas > 1:
                return 200, {"results": [{"id": "t1", "amount": 10}], "next": "?accountId=x&after=zzz"}
            return 200, {"results": [{"id": "t1", "amount": 10}], "next": None}
        if "/bills" in url:
            return 200, {"results": [{"dueDate": "2026-01-15T00:00:00.000Z", "totalAmount": 300.0}]}
        return 404, {}


def cliente_com(servidor):
    return Cliente("id-teste", "segredo-teste", _requisitar=servidor)


# ---------- cliente ----------
def test_cliente_exige_chaves():
    with pytest.raises(ErroPluggy):
        Cliente("", "x")


def test_chaves_recusadas_dao_mensagem_clara():
    c = cliente_com(ServidorFalso(chave_ok=False))
    with pytest.raises(ErroPluggy) as e:
        c.testar_chaves()
    assert "Client ID" in str(e.value)


def test_contas_e_faturas():
    c = cliente_com(ServidorFalso())
    contas = c.contas(ITEM_A)
    assert [x["type"] for x in contas] == ["BANK", "CREDIT"]
    assert c.faturas(CONTA_CARTAO)[0]["totalAmount"] == 300.0


def test_item_de_outra_aplicacao_explica_o_motivo():
    c = cliente_com(ServidorFalso(itens_validos=()))
    with pytest.raises(ErroPluggy) as e:
        c.contas(ITEM_B)
    assert "outra aplicação" in str(e.value)


def test_item_que_nao_responde_nao_derruba_o_resto():
    assert cliente_com(ServidorFalso(itens_validos=())).item(ITEM_B) == {}


def test_transacoes_seguem_o_cursor_ate_o_fim():
    s = ServidorFalso(paginas=2)
    todas = cliente_com(s).transacoes(CONTA_CARTAO, "2026-01-01")
    assert [t["id"] for t in todas] == ["t1", "t2"]
    assert "dateFrom=2026-01-01" in s.chamadas[-2][1]


def test_chave_vencida_e_renovada_uma_vez():
    s = ServidorFalso()
    c = cliente_com(s)
    c.contas(ITEM_A)
    c._chave = "velha"                  # simula chave que a Pluggy já não aceita
    c.contas(ITEM_A)
    assert s.autenticacoes == 2


def test_so_faz_leitura():
    s = ServidorFalso()
    c = cliente_com(s)
    c.contas(ITEM_A); c.faturas(CONTA_CARTAO); c.transacoes(CONTA_CARTAO, "2026-01-01")
    assert {m for m, u in s.chamadas if not u.endswith("/auth")} == {"GET"}


# ---------- configuração ----------
def test_config_salva_e_le(tmp_path):
    cfg_mod.salvar(str(tmp_path), {"client_id": "a", "client_secret": "b", "itens": [{"id": ITEM_A.upper(), "rotulo": "Inter"}]})
    lido = cfg_mod.carregar(str(tmp_path))
    assert lido == {"client_id": "a", "client_secret": "b", "itens": [{"id": ITEM_A, "rotulo": "Inter"}]}


def test_config_aceita_o_arquivo_do_script_de_teste(tmp_path):
    (tmp_path / "pluggy.json").write_text(json.dumps(
        {"clientId": "a", "clientSecret": "b", "items": {"Inter": ITEM_A, "XP": ITEM_B}}), encoding="utf-8")
    lido = cfg_mod.carregar(str(tmp_path))
    assert (lido["client_id"], lido["client_secret"]) == ("a", "b")
    assert [i["rotulo"] for i in lido["itens"]] == ["Inter", "XP"]


def test_config_ignora_arquivo_quebrado(tmp_path):
    (tmp_path / "pluggy.json").write_text("{ nao e json", encoding="utf-8")
    assert cfg_mod.carregar(str(tmp_path))["client_id"] == ""


def test_config_descarta_ids_invalidos_e_repetidos(tmp_path):
    cfg_mod.salvar(str(tmp_path), {"itens": [{"id": "lixo"}, {"id": ITEM_A}, {"id": ITEM_A}]})
    assert len(cfg_mod.carregar(str(tmp_path))["itens"]) == 1


def test_mascara_nao_mostra_o_segredo():
    m = cfg_mod.mascarar("pluggy_sk_abcdefghijklmnop")
    assert m.endswith("mnop") and "abcdef" not in m


# ---------- rotas ----------
@pytest.fixture()
def api(appmod):
    appmod.app.config["TESTING"] = True
    return appmod, ServidorFalso()


def _cliente_http(appmod, servidor):
    """Blueprint próprio com o servidor falso, apontando para a mesma pasta de configuração."""
    from flask import Flask
    from bancos_pluggy.rotas import criar_blueprint
    mini = Flask("mini")
    mini.register_blueprint(criar_blueprint(appmod.pasta_config, appmod.conectar, lambda i, s: Cliente(i, s, _requisitar=servidor)))
    return mini.test_client()


def test_rota_nunca_devolve_o_segredo(api):
    appmod, servidor = api
    c = _cliente_http(appmod, servidor)
    r = c.post("/api/pluggy/config", json={"client_id": "abc", "client_secret": "segredo-muito-secreto-1234"}).get_json()
    assert r["ok"] and r["segredo_definido"]
    assert "segredo-muito-secreto" not in json.dumps(c.get("/api/pluggy/status").get_json())
    assert os.path.exists(os.path.join(appmod.pasta_config(), "pluggy.json"))


def test_rota_segredo_vazio_mantem_o_atual(api):
    appmod, servidor = api
    c = _cliente_http(appmod, servidor)
    c.post("/api/pluggy/config", json={"client_id": "a", "client_secret": "guardado-1234567"})
    c.post("/api/pluggy/config", json={"client_id": "b", "client_secret": ""})
    assert cfg_mod.carregar(appmod.pasta_config())["client_secret"] == "guardado-1234567"


def test_rota_recusa_id_de_item_invalido(api):
    appmod, servidor = api
    r = _cliente_http(appmod, servidor).post("/api/pluggy/config", json={"itens": [{"id": "isso-nao-e-uuid", "rotulo": "x"}]}).get_json()
    assert r["ok"] is False


def test_rota_testar_sem_chaves(api):
    appmod, servidor = api
    r = _cliente_http(appmod, servidor).post("/api/pluggy/testar").get_json()
    assert r["ok"] is False and "Client ID" in r["mensagem"]


def test_rota_testar_lista_as_contas(api):
    appmod, servidor = api
    c = _cliente_http(appmod, servidor)
    c.post("/api/pluggy/config", json={"client_id": "a", "client_secret": "b", "itens": [{"id": ITEM_A, "rotulo": "Inter"}]})
    r = c.post("/api/pluggy/testar").get_json()
    assert r["ok"] is True
    contas = r["itens"][0]["contas"]
    assert [x["tipo"] for x in contas] == ["CREDIT"]          # a conta corrente fica de fora
    assert contas[0]["disponivel"] == 4100 and r["itens"][0]["conector"] == "MeuPluggy"


def test_rota_testar_aponta_o_item_com_problema(api):
    appmod, servidor = api
    c = _cliente_http(appmod, servidor)
    c.post("/api/pluggy/config", json={"client_id": "a", "client_secret": "b",
                                        "itens": [{"id": ITEM_A, "rotulo": "Inter"}, {"id": ITEM_B, "rotulo": "XP"}]})
    r = c.post("/api/pluggy/testar").get_json()
    assert r["ok"] is False
    assert r["itens"][0]["erro"] is None and "outra aplicação" in r["itens"][1]["erro"]
