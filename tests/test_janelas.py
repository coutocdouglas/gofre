"""Janela do canto da tela (resumo do mês): posição, quando mostrar e as rotas que o programa de Windows usa."""
from desktop import caminhos, janelas

TELA = (0, 0, 1920, 1080)


# ---------------- posição e tamanho ----------------

def test_canto_superior_direito_com_margem():
    assert janelas.posicao_canto_superior_direito(TELA, 340, 16) == (1920 - 340 - 16, 16)


def test_respeita_area_util_que_nao_comeca_em_zero():
    # monitor com barra de tarefas no topo (área útil começa em y=48) e deslocado em x
    assert janelas.posicao_canto_superior_direito((1920, 48, 3840, 1080), 340, 16) == (3840 - 340 - 16, 48 + 16)


def test_tela_estreita_nunca_joga_a_janela_para_fora_pela_esquerda():
    assert janelas.posicao_canto_superior_direito((0, 0, 300, 600), 340, 16)[0] == 0


def test_altura_entre_o_minimo_e_a_tela():
    assert janelas.altura_permitida(500, TELA, 16) == 500
    assert janelas.altura_permitida(10, TELA, 16) == janelas.ALTURA_MINIMA
    assert janelas.altura_permitida(5000, TELA, 16) == 1080 - 32
    assert janelas.altura_permitida(None, TELA, 16) == janelas.ALTURA_MINIMA


def test_area_util_logica_a_partir_das_telas():
    class T:
        x, y, width, height = 0, 0, 1536, 864
    assert janelas.area_util_logica([T()]) == (0, 0, 1536, 864)
    assert janelas.area_util_logica([]) is None


# ---------------- não incomodar ----------------

def test_nao_mostra_em_tela_cheia_apresentacao_ou_nao_incomodar():
    assert janelas.usuario_pode_ser_interrompido(5)        # livre
    assert janelas.usuario_pode_ser_interrompido(7)        # app em uso normal
    assert not janelas.usuario_pode_ser_interrompido(2)    # ocupado
    assert not janelas.usuario_pode_ser_interrompido(3)    # jogo/vídeo em tela cheia
    assert not janelas.usuario_pode_ser_interrompido(4)    # apresentação
    assert not janelas.usuario_pode_ser_interrompido(6)    # horário silencioso


def test_fora_do_windows_pode_mostrar():
    assert janelas.usuario_pode_ser_interrompido()


def test_fora_do_windows_nao_mexe_na_janela():
    assert janelas.ancorar_no_canto(janelas.TITULO_RESUMO) is False


def test_titulo_da_janela_nao_confunde_com_a_janela_principal():
    assert janelas.TITULO_RESUMO != "Gofre"


# ---------------- preferências ----------------

def test_resumo_ao_abrir_vem_ligado_por_padrao(tmp_path):
    assert caminhos.carregar_config(str(tmp_path))["resumo_ao_abrir"] is True


def test_resumo_ao_abrir_desligado_fica_salvo(tmp_path):
    config = caminhos.carregar_config(str(tmp_path))
    config["resumo_ao_abrir"] = False
    caminhos.salvar_config(str(tmp_path), config)
    assert caminhos.carregar_config(str(tmp_path))["resumo_ao_abrir"] is False


# ---------------- páginas e rotas ----------------

def test_pagina_da_janela_abre_e_nao_traz_valores(client):
    r = client.get("/janela/resumo")
    assert r.status_code == 200
    html = r.get_data(as_text=True)
    assert 'id="janela"' in html and "janela.js" in html and "dashboard.js" in html
    assert "R$" not in html          # os valores vêm só pelas rotas de dados, nunca embutidos na página


def test_sem_programa_de_windows_as_rotas_avisam(client):
    assert client.get("/desktop/estado").get_json() == {"disponivel": False}
    assert client.post("/desktop/config", json={"resumo_ao_abrir": False}).status_code == 503
    assert client.post("/desktop/janela/fechar_resumo").status_code == 503


def test_acao_desconhecida_da_404(client):
    assert client.post("/desktop/janela/formatar_disco").status_code == 404


def _programa(appmod, chamadas, inicio_ok=True):
    estado = {"inicio": False, "resumo": True}

    def definir_inicio(ativar):
        if not inicio_ok:
            return False, "Disponível apenas no programa instalado (.exe) no Windows."
        estado["inicio"] = ativar
        return True, None

    appmod.DESKTOP.clear()
    appmod.DESKTOP.update({
        "mostrar_resumo": lambda: chamadas.append("mostrar_resumo"),
        "fechar_resumo": lambda: chamadas.append("fechar_resumo"),
        "abrir_gofre": lambda: chamadas.append("abrir_gofre"),
        "ajustar_resumo": lambda altura: chamadas.append(("ajustar_resumo", altura)),
        "inicio_disponivel": lambda: inicio_ok,
        "inicio_ativo": lambda: estado["inicio"],
        "definir_inicio": definir_inicio,
        "resumo_ao_abrir": lambda: estado["resumo"],
        "definir_resumo_ao_abrir": lambda v: estado.update(resumo=v),
    })
    return estado


def test_rotas_chamam_o_programa(appmod, client):
    chamadas = []
    _programa(appmod, chamadas)
    try:
        assert client.post("/desktop/janela/mostrar_resumo").get_json() == {"ok": True}
        client.post("/desktop/janela/fechar_resumo")
        client.post("/desktop/janela/abrir_gofre")
        client.post("/desktop/janela/ajustar_resumo", json={"altura": 523})
        assert chamadas == ["mostrar_resumo", "fechar_resumo", "abrir_gofre", ("ajustar_resumo", 523)]
    finally:
        appmod.DESKTOP.clear()


def test_estado_e_config(appmod, client):
    _programa(appmod, [])
    try:
        assert client.get("/desktop/estado").get_json() == {
            "disponivel": True, "inicio_disponivel": True, "inicio_com_windows": False, "resumo_ao_abrir": True}
        d = client.post("/desktop/config", json={"inicio_com_windows": True, "resumo_ao_abrir": False}).get_json()
        assert d["inicio_com_windows"] is True and d["resumo_ao_abrir"] is False
    finally:
        appmod.DESKTOP.clear()


def test_inicio_com_windows_fora_do_exe_explica_o_motivo(appmod, client):
    _programa(appmod, [], inicio_ok=False)
    try:
        r = client.post("/desktop/config", json={"inicio_com_windows": True})
        assert r.status_code == 400 and ".exe" in r.get_json()["erro"]
    finally:
        appmod.DESKTOP.clear()


def test_rotas_do_programa_nao_criam_backup_nem_mudam_a_versao_dos_dados(appmod, client):
    antes = client.get("/api/versao").get_json()["versao"]
    _programa(appmod, [])
    try:
        client.post("/desktop/config", json={"resumo_ao_abrir": False})
        client.post("/desktop/janela/ajustar_resumo", json={"altura": 400})
    finally:
        appmod.DESKTOP.clear()
    assert client.get("/api/versao").get_json()["versao"] == antes
