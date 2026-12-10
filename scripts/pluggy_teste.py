"""Gofre — teste SOMENTE LEITURA do Meu Pluggy (Etapa 3A). Não altera o Gofre nem o banco de dados.

Mostra o que a Pluggy entrega de cada banco, para você comparar com o app do banco.
Só usa GET (e o POST /auth, que apenas troca suas credenciais por uma chave de 2 horas).

Credenciais (nunca no repositório): variáveis de ambiente PLUGGY_CLIENT_ID, PLUGGY_CLIENT_SECRET e
PLUGGY_ITEM_IDS (ids separados por vírgula) OU o arquivo %APPDATA%\\Financeiro\\pluggy_teste.json:
  {"client_id": "...", "client_secret": "...", "item_ids": ["...", "..."]}

Uso:
  py scripts\\pluggy_teste.py              # resumo na tela
  py scripts\\pluggy_teste.py --dias 90    # janela de movimentações (padrão 60 dias)
  py scripts\\pluggy_teste.py --salvar     # também grava o JSON bruto em %APPDATA%\\Financeiro\\pluggy_teste_saida\\
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

API = "https://api.pluggy.ai"


def pasta_config():
    base = os.environ.get("APPDATA")
    return os.path.join(base, "Financeiro") if base else os.path.join(os.path.expanduser("~"), ".financeiro")


def ler_credenciais(env=None, pasta=None):
    env = os.environ if env is None else env
    cid, sec = env.get("PLUGGY_CLIENT_ID"), env.get("PLUGGY_CLIENT_SECRET")
    itens = [i.strip() for i in (env.get("PLUGGY_ITEM_IDS") or "").split(",") if i.strip()]
    caminho = os.path.join(pasta or pasta_config(), "pluggy_teste.json")
    if (not cid or not sec or not itens) and os.path.exists(caminho):
        with open(caminho, encoding="utf-8") as f:
            j = json.load(f)
        cid, sec = cid or j.get("client_id"), sec or j.get("client_secret")
        itens = itens or list(j.get("item_ids") or [])
    return cid, sec, itens, caminho


class ErroPluggy(Exception):
    pass


class ClientePluggy:
    def __init__(self, client_id, client_secret):
        self.client_id, self.client_secret, self.chave = client_id, client_secret, None

    def _requisitar(self, metodo, caminho, params=None, corpo=None):
        url = API + caminho + ("?" + urllib.parse.urlencode(params) if params else "")
        cab = {"accept": "application/json", "content-type": "application/json"}
        if self.chave:
            cab["X-API-KEY"] = self.chave
        req = urllib.request.Request(url, data=json.dumps(corpo).encode() if corpo is not None else None, headers=cab, method=metodo)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8") or "null")
        except urllib.error.HTTPError as e:
            texto = e.read().decode("utf-8", "replace")[:300]
            raise ErroPluggy(f"{metodo} {caminho} -> HTTP {e.code}: {texto}")
        except urllib.error.URLError as e:
            raise ErroPluggy(f"{metodo} {caminho} -> sem conexão: {e.reason}")

    def autenticar(self):
        self.chave = None
        self.chave = self._requisitar("POST", "/auth", corpo={"clientId": self.client_id, "clientSecret": self.client_secret})["apiKey"]

    def get(self, caminho, params=None):
        return self._requisitar("GET", caminho, params)

    def paginas(self, caminho, params):
        """Junta todas as páginas de uma listagem ({results, totalPages})."""
        p, tudo = 1, []
        while True:
            r = self.get(caminho, dict(params, page=p, pageSize=500))
            tudo += r.get("results", [])
            if p >= (r.get("totalPages") or 1):
                return tudo
            p += 1


def brl(v):
    if v is None:
        return "—"
    s = f"{abs(float(v)):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("-" if float(v) < 0 else "") + "R$ " + s


def dia(txt):
    return (txt or "")[:10] or "—"


def coletar(cliente, item_id, dias, hoje=None):
    """Tudo o que a Pluggy entrega de um item, sem interpretar: {item, contas: [{conta, transacoes, faturas}]}."""
    hoje = hoje or date.today()
    saida = {"item": cliente.get(f"/items/{item_id}"), "contas": []}
    contas = cliente.paginas("/accounts", {"itemId": item_id})
    for c in contas:
        reg = {"conta": c, "transacoes": [], "faturas": None, "avisos": []}
        try:
            reg["transacoes"] = cliente.paginas("/transactions", {"accountId": c["id"], "from": (hoje - timedelta(days=dias)).isoformat(), "to": hoje.isoformat()})
        except ErroPluggy as e:
            reg["avisos"].append(str(e))
        if c.get("type") == "CREDIT":
            try:
                reg["faturas"] = cliente.paginas("/bills", {"accountId": c["id"]})
            except ErroPluggy as e:
                reg["avisos"].append(f"faturas indisponíveis neste caminho: {e}")
        saida["contas"].append(reg)
    return saida


def imprimir(saida):
    it = saida["item"]
    conn = (it.get("connector") or {}).get("name", "?")
    print("=" * 72)
    print(f"BANCO: {conn} | status: {it.get('status')} | última atualização: {it.get('lastUpdatedAt')}")
    print(f"Autorização vale até: {it.get('consentExpiresAt') or 'não informado'}")
    for reg in saida["contas"]:
        c, tr = reg["conta"], reg["transacoes"]
        print("-" * 72)
        print(f"CONTA: {c.get('name')} | tipo: {c.get('type')}/{c.get('subtype')} | número: {c.get('number')}")
        print(f"  Saldo (balance): {brl(c.get('balance'))} {c.get('currencyCode') or ''}")
        if c.get("creditData"):
            print("  Dados do cartão (creditData), exatamente como vieram:")
            for k, v in c["creditData"].items():
                print(f"    {k}: {v}")
        for a in reg["avisos"]:
            print("  AVISO:", a)
        if reg["faturas"] is not None:
            print(f"  Faturas ({len(reg['faturas'])}):")
            for f in reg["faturas"][:6]:
                print("    " + ", ".join(f"{k}={v}" for k, v in f.items() if not isinstance(v, (dict, list))))
        print(f"  Movimentações: {len(tr)}")
        tr = sorted(tr, key=lambda t: t.get("date") or "", reverse=True)
        for t in tr[:20]:
            meta = t.get("creditCardMetadata") or {}
            parc = f" | parcela {meta.get('installmentNumber')}/{meta.get('totalInstallments')}" if meta.get("totalInstallments") else ""
            print(f"    {dia(t.get('date'))} | {brl(t.get('amount')):>14} | {t.get('type')} | {t.get('status') or ''} | {(t.get('description') or '')[:38]}{parc}")
        if tr:
            print(f"  Movimentação mais recente: {dia(tr[0].get('date'))} (compare com o app do banco: quanto atrasou?)")
    print()


def main(argv=None):
    ap = argparse.ArgumentParser(description="Teste somente leitura do Meu Pluggy")
    ap.add_argument("--dias", type=int, default=60)
    ap.add_argument("--salvar", action="store_true", help="grava o JSON bruto fora do repositório")
    a = ap.parse_args(argv)
    cid, sec, itens, caminho = ler_credenciais()
    if not (cid and sec and itens):
        print("Faltam credenciais. Crie o arquivo:\n  " + caminho + "\ncom: " + '{"client_id": "...", "client_secret": "...", "item_ids": ["..."]}')
        return 2
    cli = ClientePluggy(cid, sec)
    try:
        cli.autenticar()
    except ErroPluggy as e:
        print("Não foi possível entrar na Pluggy:", e)
        return 1
    tudo = []
    for item_id in itens:
        try:
            s = coletar(cli, item_id, a.dias)
        except ErroPluggy as e:
            print(f"Item {item_id[:8]}…: {e}")
            continue
        imprimir(s)
        tudo.append(s)
    if a.salvar and tudo:
        pasta = os.path.join(pasta_config(), "pluggy_teste_saida")
        os.makedirs(pasta, exist_ok=True)
        arq = os.path.join(pasta, datetime.now().strftime("%Y%m%d_%H%M%S") + ".json")
        with open(arq, "w", encoding="utf-8") as f:
            json.dump(tudo, f, ensure_ascii=False, indent=2)
        print("JSON bruto salvo (fora do repositório):", arq)
    return 0


if __name__ == "__main__":
    sys.exit(main())
