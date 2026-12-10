"""Cliente mínimo da API da Pluggy. Só leitura. As chamadas de rede passam por 'requisitar' (trocável nos testes)."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.pluggy.ai"
VALIDADE_CHAVE = 100 * 60          # a chave de acesso dura 2 h; renovamos antes
MAX_PAGINAS = 40


class ErroPluggy(Exception):
    """Mensagem já pensada para o usuário."""


def requisitar(metodo, url, chave=None, corpo=None, timeout=30):
    cab = {"Accept": "application/json", "Content-Type": "application/json", "User-Agent": "Gofre"}
    if chave:
        cab["X-API-KEY"] = chave
    dados = json.dumps(corpo).encode("utf-8") if corpo is not None else None
    req = urllib.request.Request(url, data=dados, headers=cab, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode("utf-8") or "{}")
        except ValueError:
            return e.code, {}
    except (urllib.error.URLError, TimeoutError, OSError):
        raise ErroPluggy("Não consegui falar com a Pluggy. Confira a internet e tente de novo.")


class Cliente:
    def __init__(self, client_id, client_secret, _requisitar=requisitar, _agora=time.time):
        if not client_id or not client_secret:
            raise ErroPluggy("Cole o Client ID e o Client Secret da Pluggy primeiro.")
        self._id, self._segredo = client_id, client_secret
        self._req, self._agora = _requisitar, _agora
        self._chave, self._chave_em = None, 0

    def _autenticar(self):
        status, d = self._req("POST", API + "/auth", None, {"clientId": self._id, "clientSecret": self._segredo})
        if status in (400, 401, 403) or not d.get("apiKey"):
            raise ErroPluggy("A Pluggy não aceitou o Client ID e o Client Secret. Confira se são da mesma aplicação.")
        self._chave, self._chave_em = d["apiKey"], self._agora()

    def _chamar(self, caminho, params=None):
        if not self._chave or self._agora() - self._chave_em > VALIDADE_CHAVE:
            self._autenticar()
        url = API + caminho + (("?" + urllib.parse.urlencode(params)) if params else "")
        status, d = self._req("GET", url, self._chave)
        if status in (401, 403):                       # chave de acesso vencida: renova uma vez
            self._autenticar()
            status, d = self._req("GET", url, self._chave)
        if status == 404:
            raise ErroPluggy("A Pluggy não encontrou esse item. Ele pode ser de outra aplicação (outro Client ID).")
        if status == 429:
            raise ErroPluggy("A Pluggy pediu para aguardar um pouco. Tente de novo em alguns minutos.")
        if status >= 400:
            raise ErroPluggy("A Pluggy respondeu com erro %s." % status)
        return d

    def testar_chaves(self):
        self._autenticar()

    def item(self, item_id):
        try:
            return self._chamar("/items/" + item_id)
        except ErroPluggy:
            return {}                                  # itens do MeuPluggy às vezes não respondem aqui; as contas bastam

    def contas(self, item_id):
        return self._chamar("/accounts", {"itemId": item_id}).get("results", [])

    def faturas(self, conta_id):
        return self._chamar("/bills", {"accountId": conta_id}).get("results", [])

    def transacoes(self, conta_id, desde):
        """Movimentações desde 'AAAA-MM-DD' (endpoint /v2, paginado por cursor)."""
        resposta = self._chamar("/v2/transactions", {"accountId": conta_id, "dateFrom": desde + "T00:00:00.000Z"})
        todas = list(resposta.get("results", []))
        for _ in range(MAX_PAGINAS):
            proxima = resposta.get("next")
            if not proxima:
                break
            resposta = self._chamar("/v2/transactions" + proxima)
            todas.extend(resposta.get("results", []))
        return todas
