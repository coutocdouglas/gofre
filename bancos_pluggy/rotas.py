"""Rotas da tela Configurações > Bancos (/api/pluggy/...). O Client Secret nunca volta inteiro para a tela."""
from flask import Blueprint, jsonify, request

from . import config as cfg_mod
from .cliente import Cliente, ErroPluggy


def resumo_contas(cliente, itens):
    """Lista o que existe em cada item (sem movimentações): serve para testar e, depois, vincular cartões."""
    saida = []
    for it in itens:
        info = {"item_id": it["id"], "rotulo": it["rotulo"], "erro": None, "contas": []}
        try:
            item = cliente.item(it["id"])
            info["conector"] = (item.get("connector") or {}).get("name")
            info["situacao"] = item.get("status")
            info["atualizado_em"] = item.get("lastUpdatedAt")
            for c in cliente.contas(it["id"]):
                cd = c.get("creditData") or {}
                info["contas"].append({
                    "id": c.get("id"), "nome": c.get("name"), "tipo": c.get("type"), "saldo": c.get("balance"),
                    "limite": cd.get("creditLimit"), "disponivel": cd.get("availableCreditLimit"),
                    "vencimento": cd.get("balanceDueDate"),
                })
        except ErroPluggy as e:
            info["erro"] = str(e)
        saida.append(info)
    return saida


def criar_blueprint(pasta_config, fabrica_cliente=Cliente):
    bp = Blueprint("pluggy", __name__, url_prefix="/api/pluggy")

    def estado_publico():
        cfg = cfg_mod.carregar(pasta_config())
        return {"client_id": cfg["client_id"], "segredo_definido": bool(cfg["client_secret"]),
                "segredo_mascarado": cfg_mod.mascarar(cfg["client_secret"]), "itens": cfg["itens"]}

    @bp.route("/status", methods=["GET"])
    def status():
        return jsonify(estado_publico())

    @bp.route("/config", methods=["POST"])
    def salvar():
        corpo = request.get_json(silent=True) or {}
        cfg = cfg_mod.carregar(pasta_config())
        if "client_id" in corpo:
            cfg["client_id"] = str(corpo["client_id"] or "").strip()
        if str(corpo.get("client_secret") or "").strip():
            cfg["client_secret"] = str(corpo["client_secret"]).strip()
        if corpo.get("limpar_segredo"):
            cfg["client_secret"] = ""
        if "itens" in corpo:
            itens = corpo["itens"]
            validos = cfg_mod._itens_validos(itens)
            if len(validos) != len([i for i in itens if isinstance(i, dict) and str(i.get("id") or "").strip()]):
                return jsonify({"ok": False, "mensagem": "Um dos ids de item não é válido (é um código com letras, números e hífens)."})
            cfg["itens"] = validos
        cfg_mod.salvar(pasta_config(), cfg)
        return jsonify({"ok": True, **estado_publico()})

    @bp.route("/testar", methods=["POST"])
    def testar():
        cfg = cfg_mod.carregar(pasta_config())
        try:
            cliente = fabrica_cliente(cfg["client_id"], cfg["client_secret"])
            cliente.testar_chaves()
        except ErroPluggy as e:
            return jsonify({"ok": False, "mensagem": str(e)})
        if not cfg["itens"]:
            return jsonify({"ok": True, "mensagem": "As chaves funcionam. Agora adicione os itens dos seus bancos.", "itens": []})
        itens = resumo_contas(cliente, cfg["itens"])
        com_erro = [i for i in itens if i["erro"]]
        msg = "Tudo certo: as chaves e os itens funcionam." if not com_erro else \
            "As chaves funcionam, mas %d item(ns) deram problema." % len(com_erro)
        return jsonify({"ok": not com_erro, "mensagem": msg, "itens": itens})

    return bp
