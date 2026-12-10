"""Janela do canto da tela (resumo do mês): tamanho, posição e quando é educado mostrá-la.

As contas de posição são puras (testadas em qualquer sistema). O que fala com o Windows fica em funções
pequenas que nunca derrubam o programa: se algo falhar, a janela só aparece onde o pywebview a colocou.
"""
import sys

TITULO_RESUMO = "Gofre · Resumo do mês"
LARGURA_RESUMO = 340          # px lógicos (a escala do Windows é aplicada pelo sistema)
ALTURA_INICIAL = 440
ALTURA_MINIMA = 160
MARGEM = 16                   # distância da borda da tela, em px lógicos
COR_FUNDO = {"claro": "#F4F3F1", "escuro": "#2F2E2C"}   # --surface-solid do visual.css nos dois temas

# SHQueryUserNotificationState: 5 = livre, 7 = app de loja em uso normal; 1 = ausente (tela bloqueada/protetor)
_ESTADOS_LIVRES = (5, 7)


def posicao_canto_superior_direito(area, largura, margem):
    """area = (esquerda, topo, direita, base) da área útil; devolve (x, y) do canto superior esquerdo da janela."""
    esquerda, topo, direita, _base = area
    return max(esquerda, direita - largura - margem), topo + margem


def altura_permitida(pedida, area, margem, minimo=ALTURA_MINIMA):
    """Mantém a janela dentro da tela: nem menor que o mínimo, nem maior que a área útil."""
    _e, topo, _d, base = area
    maximo = max(minimo, base - topo - 2 * margem)
    return int(min(max(int(pedida or 0), minimo), maximo))


def e_windows():
    return sys.platform.startswith("win")


def usuario_pode_ser_interrompido(estado_atual=None):
    """False em jogo/vídeo em tela cheia, apresentação ou modo 'não incomodar'. 'estado_atual' é injetável nos testes."""
    estado = estado_atual if estado_atual is not None else _estado_de_notificacao()
    return estado is None or estado in _ESTADOS_LIVRES


def _estado_de_notificacao():
    if not e_windows():
        return None
    try:
        import ctypes
        estado = ctypes.c_int(0)
        if ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(estado)) != 0:
            return None
        return estado.value
    except Exception:
        return None


def _encontrar(titulo):
    import ctypes
    from ctypes import wintypes
    user32 = ctypes.windll.user32
    user32.FindWindowW.restype = wintypes.HWND
    return user32.FindWindowW(None, titulo)


def ancorar_no_canto(titulo, margem=MARGEM):
    """Encosta a janela (já criada) no canto superior direito da área útil do monitor principal, sempre por cima
    e sem roubar o foco. Usa pixels reais da tela, então vale para qualquer escala do Windows. True se conseguiu."""
    if not e_windows():
        return False
    try:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        hwnd = _encontrar(titulo)
        if not hwnd:
            return False
        area = wintypes.RECT()
        user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(area), 0)       # SPI_GETWORKAREA
        rect = wintypes.RECT()
        user32.GetWindowRect(hwnd, ctypes.byref(rect))
        try:
            escala = user32.GetDpiForWindow(hwnd) / 96.0
        except Exception:
            escala = 1.0
        x, y = posicao_canto_superior_direito((area.left, area.top, area.right, area.bottom),
                                              rect.right - rect.left, int(round(margem * escala)))
        # HWND_TOPMOST = -1; SWP_NOSIZE 0x1 | SWP_NOACTIVATE 0x10 | SWP_SHOWWINDOW 0x40
        user32.SetWindowPos(hwnd, wintypes.HWND(-1), x, y, 0, 0, 0x0001 | 0x0010 | 0x0040)
        return True
    except Exception:
        return False


def area_util_logica(telas):
    """(esquerda, topo, direita, base) do monitor principal a partir de webview.screens (px lógicos), ou None."""
    try:
        t = telas[0]
        return t.x, t.y, t.x + t.width, t.y + t.height
    except Exception:
        return None
