"""Rotas da tela Configurações > Bancos (/api/pluggy/...). O Client Secret nunca volta inteiro para a tela."""
from flask import Blueprint, jsonify, request

from datetime import datetime

from . import config as cfg_mod
from . import fila
from .cliente import Cliente, ErroPluggy

INTERVALO_AUTOMATICO = 60 * 60      # ao abrir o programa, no máximo uma busca por hora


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
                if c.get("type") != "CREDIT":
                    continue
                cd = c.get("creditData") or {}
                info["contas"].append({
                    "id": c.get("id"), "nome": c.get("name"), "tipo": c.get("type"), "saldo": c.get("balance"),
                    "limite": cd.get("creditLimit"), "disponivel": cd.get("availableCreditLimit"),
                    "vencimento": cd.get("balanceDueDate"),
                })
            if not info["contas"]:
                info["erro"] = fila.SEM_CONTAS
        except ErroPluggy as e:
            info["erro"] = str(e)
        saida.append(info)
    return saida


def criar_blueprint(pasta_config, conectar=None, fabrica_cliente=Cliente):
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

    # ---------- sincronização e fila ----------
    def _estado_fila(con):
        itens = fila.listar(con)
        return {"contagem": fila.contar(itens),
                "ultima_sincronizacao": fila.ler_estado(con, "ultima_sincronizacao")}

    @bp.route("/sincronizar", methods=["POST"])
    def sincronizar():
        corpo = request.get_json(silent=True) or {}
        cfg = cfg_mod.carregar(pasta_config())
        if not (cfg["client_id"] and cfg["client_secret"] and cfg["itens"]):
            return jsonify({"ok": False, "erro": "nao_configurado", "mensagem": "Configure os bancos em Configurações › Bancos."})
        with conectar() as con:
            tentativa = fila.ler_estado(con, "ultima_tentativa")
            if not corpo.get("forcar") and tentativa:
                try:
                    if (datetime.now() - datetime.fromisoformat(tentativa)).total_seconds() < INTERVALO_AUTOMATICO:
                        return jsonify({"ok": True, "pulou": True, **_estado_fila(con)})
                except ValueError:
                    pass
            try:
                cliente = fabrica_cliente(cfg["client_id"], cfg["client_secret"])
            except ErroPluggy as e:
                return jsonify({"ok": False, "mensagem": str(e)})
            resumo = fila.sincronizar(con, cliente, cfg["itens"])
            con.commit()
            erros = [i for i in resumo["itens"] if i["erro"]]
            estado = _estado_fila(con)
        c = estado["contagem"]
        if erros:
            msg = "; ".join("%s: %s" % (i["rotulo"], i["erro"]) for i in erros)
        elif c["nova"]:
            msg = "%d compra(s) nova(s) do banco para classificar." % c["nova"]
        else:
            msg = "Tudo em dia: nenhuma compra nova do banco."
        return jsonify({"ok": not erros, "mensagem": msg, "resumo": resumo, **estado})

    @bp.route("/fila", methods=["GET"])
    def listar_fila():
        with conectar() as con:
            itens = fila.listar(con)
            return jsonify({"itens": itens, "contagem": fila.contar(itens),
                            "ultima_sincronizacao": fila.ler_estado(con, "ultima_sincronizacao")})

    @bp.route("/fila/decidir", methods=["POST"])
    def decidir():
        corpo = request.get_json(silent=True) or {}
        ids = [str(i) for i in corpo.get("ids") or []]
        with conectar() as con:
            fila.decidir(con, ids, "ignorada" if corpo.get("ignorar") else None)
            con.commit()
            return jsonify({"ok": True, **_estado_fila(con)})

    @bp.route("/fila/revisao", methods=["GET"])
    def revisao():
        with conectar() as con:
            dados = fila.montar_revisao(con)
        if not dados["sugestoes"]:
            return jsonify({"ok": False, "mensagem": "Não há compras novas do banco para lançar."})
        return jsonify({"ok": True, **dados})

    @bp.route("/fila/ligar", methods=["POST"])
    def ligar():
        """Depois de lançar pela revisão: liga cada compra do banco à compra criada no Gofre."""
        corpo = request.get_json(silent=True) or {}
        with conectar() as con:
            for par in corpo.get("pares") or []:
                if par.get("fila_id"):            # compra_id vazio desfaz a ligação
                    fila.ligar_compra(con, str(par["fila_id"]), str(par.get("compra_id") or "") or None)
            con.commit()
            return jsonify({"ok": True, **_estado_fila(con)})

    @bp.route("/faturas", methods=["GET"])
    def faturas():
        """Faturas do banco x Gofre, e vencimento da autorização de cada banco."""
        cfg = cfg_mod.carregar(pasta_config())
        with conectar() as con:
            return jsonify({"faturas": fila.faturas_do_banco(con), "autorizacoes": fila.autorizacoes(con, cfg["itens"])})

    @bp.route("/autorizacao/renovada", methods=["POST"])
    def autorizacao_renovada():
        item_id = str((request.get_json(silent=True) or {}).get("item_id") or "")
        with conectar() as con:
            fila.renovar_autorizacao(con, item_id)
            con.commit()
        return jsonify({"ok": True})

    @bp.route("/vinculos", methods=["GET"])
    def listar_vinculos():
        with conectar() as con:
            cartoes = [dict(r) for r in con.execute("SELECT id, nome FROM cartoes ORDER BY nome")]
            return jsonify({"contas": fila.vinculos(con), "cartoes": cartoes})

    @bp.route("/vinculos", methods=["POST"])
    def salvar_vinculo():
        corpo = request.get_json(silent=True) or {}
        with conectar() as con:
            try:
                fila.vincular(con, str(corpo.get("conta_id") or ""), corpo.get("cartao_id") or None)
            except ValueError as e:
                return jsonify({"ok": False, "mensagem": str(e)})
            con.commit()
            return jsonify({"ok": True, "contas": fila.vinculos(con)})

    return bp
