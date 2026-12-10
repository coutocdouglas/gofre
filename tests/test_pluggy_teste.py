"""Script de teste do Meu Pluggy: sem rede, com um cliente falso. Garante que só lê e lida com falhas."""
import json
import os
import sys
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "scripts"))
import pluggy_teste as pt


class Falso(pt.ClientePluggy):
    def __init__(self, bills_falha=False):
        super().__init__("id", "segredo")
        self.chamadas, self.bills_falha = [], bills_falha

    def _requisitar(self, metodo, caminho, params=None, corpo=None):
        self.chamadas.append((metodo, caminho))
        if caminho.startswith("/items/"):
            return {"status": "UPDATED", "connector": {"name": "Banco Teste"}, "consentExpiresAt": "2027-12-10T00:00:00Z"}
        if caminho == "/accounts":
            return {"results": [{"id": "a1", "type": "BANK", "balance": 100.5}, {"id": "a2", "type": "CREDIT", "balance": -50, "creditData": {"balanceDueDate": "2026-12-15"}}], "totalPages": 1}
        if caminho == "/transactions":
            if params["page"] == 1:
                return {"results": [{"date": "2026-12-01T00:00:00Z", "amount": -10, "description": "A"}], "totalPages": 2}
            return {"results": [{"date": "2026-12-05T00:00:00Z", "amount": -20, "description": "B", "creditCardMetadata": {"installmentNumber": 3, "totalInstallments": 10}}], "totalPages": 2}
        if caminho == "/bills":
            if self.bills_falha:
                raise pt.ErroPluggy("GET /bills -> HTTP 404")
            return {"results": [{"dueDate": "2026-12-15", "totalAmount": 50}], "totalPages": 1}
        raise AssertionError(caminho)


def test_so_le_dados_nunca_escreve():
    c = Falso()
    pt.coletar(c, "item1", 30, hoje=date(2026, 12, 10))
    assert all(m == "GET" for m, _ in c.chamadas)


def test_junta_todas_as_paginas_e_pede_faturas_so_do_cartao():
    c = Falso()
    s = pt.coletar(c, "item1", 30, hoje=date(2026, 12, 10))
    assert len(s["contas"][0]["transacoes"]) == 2
    assert s["contas"][0]["faturas"] is None and s["contas"][1]["faturas"] is not None


def test_faturas_indisponiveis_viram_aviso_e_nao_derrubam(capsys):
    s = pt.coletar(Falso(bills_falha=True), "item1", 30, hoje=date(2026, 12, 10))
    assert "faturas indisponíveis" in s["contas"][1]["avisos"][0]
    pt.imprimir(s)
    out = capsys.readouterr().out
    assert "Banco Teste" in out and "parcela 3/10" in out and "AVISO" in out and "R$ 100,50" in out


def test_credenciais_do_arquivo_e_do_ambiente(tmp_path):
    (tmp_path / "pluggy_teste.json").write_text(json.dumps({"client_id": "i", "client_secret": "s", "item_ids": ["x", "y"]}), encoding="utf-8")
    assert pt.ler_credenciais({}, str(tmp_path))[:3] == ("i", "s", ["x", "y"])
    assert pt.ler_credenciais({"PLUGGY_CLIENT_ID": "e", "PLUGGY_CLIENT_SECRET": "t", "PLUGGY_ITEM_IDS": "a, b"}, str(tmp_path))[:3] == ("e", "t", ["a", "b"])


def test_formato_de_dinheiro():
    assert pt.brl(1234.5) == "R$ 1.234,50" and pt.brl(-20) == "-R$ 20,00" and pt.brl(None) == "—"
