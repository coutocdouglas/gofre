"""Configuração da Pluggy: fica em pluggy.json, ao lado da pasta 'memoria' (nunca no banco nem no código)."""
import json
import os
import re

PADRAO = {"client_id": "", "client_secret": "", "itens": []}   # itens: [{"id": "<uuid>", "rotulo": "Inter"}]
UUID = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")


def _caminho(pasta_config):
    return os.path.join(pasta_config, "pluggy.json")


def _itens_validos(bruto):
    itens, vistos = [], set()
    for i in bruto if isinstance(bruto, list) else []:
        if not isinstance(i, dict):
            continue
        item_id = str(i.get("id") or "").strip().lower()
        if not UUID.match(item_id) or item_id in vistos:
            continue
        vistos.add(item_id)
        itens.append({"id": item_id, "rotulo": str(i.get("rotulo") or "").strip()[:40] or "Banco"})
    return itens


def carregar(pasta_config):
    cfg = {"client_id": "", "client_secret": "", "itens": []}
    try:
        with open(_caminho(pasta_config), encoding="utf-8") as f:
            salvo = json.load(f)
    except (OSError, ValueError):
        return cfg
    if isinstance(salvo, dict):
        # aceita também os nomes do arquivo de teste (clientId, clientSecret, items {"Inter": "<id>"})
        cfg["client_id"] = str(salvo.get("client_id") or salvo.get("clientId") or "").strip()
        cfg["client_secret"] = str(salvo.get("client_secret") or salvo.get("clientSecret") or "").strip()
        itens = salvo.get("itens")
        if itens is None and isinstance(salvo.get("items"), dict):
            itens = [{"id": v, "rotulo": k} for k, v in salvo["items"].items()]
        cfg["itens"] = _itens_validos(itens)
    return cfg


def salvar(pasta_config, cfg):
    os.makedirs(pasta_config, exist_ok=True)
    caminho = _caminho(pasta_config)
    tmp = caminho + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"client_id": cfg.get("client_id", ""), "client_secret": cfg.get("client_secret", ""),
                   "itens": _itens_validos(cfg.get("itens"))}, f, ensure_ascii=False, indent=2)
    os.replace(tmp, caminho)


def mascarar(segredo):
    return ("••••••" + segredo[-4:]) if len(segredo) > 8 else ("••••" if segredo else "")
