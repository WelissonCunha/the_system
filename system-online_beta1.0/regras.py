"""Regras do jogo. Rodam só no servidor: o navegador nunca decide XP, nível ou sequência."""
import copy, random, uuid
from datetime import date, timedelta

CONFIG = {
    "xp_base": 100,              # nível N exige xp_base * N
    "atributo_inicial": 10,
    "bonus_atributo": 2,         # por nível, em cada atributo
    "penalidade_por_missao": 10,
    "bonus_streak_por_dia": 5,
    "bonus_streak_max": 7,
    "sorteio": {"forca": 1, "intel": 2, "agi": 1, "neutro": 1},
    # limites anti-abuso
    "xp_max_missao": 50,
    "max_missoes": 40,
    "max_fixas": 3,
    "chance_surpresa": 0.4,         # chance de missão surpresa a cada dia
    "bonus_surpresa_atributo": 2,
    "bonus_dungeon_atributo": 3,
}
ATRIBUTOS = ("forca", "intel", "agi")

_POOL = [  # (id, ícone, texto, xp, atributo[, fixa])
    ("flexoes", "💪", "Fazer 20 flexões", 20, "forca"),
    ("agachamentos", "🦵", "Fazer 30 agachamentos", 20, "forca"),
    ("abdominais", "🔥", "Fazer 30 abdominais", 20, "forca"),
    ("prancha", "🧱", "Segurar 1 minuto de prancha", 20, "forca"),
    ("treino", "🏋️", "Treinar 30 minutos", 35, "forca"),
    ("estudar", "📚", "Estudar 1 hora", 25, "intel"),
    ("programar", "💻", "Praticar programação", 40, "intel"),
    ("ler", "📖", "Ler 20 páginas de um livro", 25, "intel"),
    ("aula", "🎓", "Assistir 30 min de aula", 25, "intel"),
    ("logica", "🧩", "Resolver 3 problemas de lógica", 30, "intel"),
    ("ingles", "🌎", "Aprender 10 palavras em inglês", 20, "intel"),
    ("correr", "🏃", "Correr 3 quilômetros", 30, "agi"),
    ("corda", "🪢", "Pular corda por 5 minutos", 25, "agi"),
    ("alongar", "🤸", "Alongar por 15 minutos", 15, "agi"),
    ("caminhar", "🚶", "Caminhar 30 minutos", 20, "agi"),
    ("sprints", "⚡", "Fazer 6 sprints de 30 segundos", 25, "agi"),
    ("meditar", "🧘", "Meditar 15 minutos", 15, None),
    ("diario", "📝", "Escrever o diário do dia", 15, None),
    ("organizar", "🧹", "Organizar o quarto ou a mesa", 10, None),
    ("dormir", "🌙", "Dormir antes das 23h", 15, None),
    ("offline", "📵", "1 hora longe das redes sociais", 15, None),
    ("agua", "💧", "Beber 2L de água", 10, None, True),
]
MISSOES_PADRAO = [dict(id=i, icone=ic, texto=t, xp=x, atributo=a, fixa=bool(f))
                  for i, ic, t, x, a, *f in _POOL]


# ── extras: missão surpresa, títulos e dungeon semanal ──

_SURPRESAS = [  # (ícone, texto, xp, atributo)
    ("⚔️", "Quest de Emergência: 50 flexões", 60, "forca"),
    ("🛡️", "Resistência: 3 minutos de prancha", 55, "forca"),
    ("🔥", "Desafio do Monarca: 100 agachamentos", 70, "forca"),
    ("🌋", "Corrida de Sobrevivência: 5 km", 70, "agi"),
    ("⚡", "Treino Relâmpago: 10 min de HIIT", 60, "agi"),
    ("🧠", "Prova Surpresa: 2 horas de estudo focado", 70, "intel"),
    ("📜", "Enigma do Sistema: 5 problemas de lógica", 60, "intel"),
    ("🌙", "Meditação Profunda: 30 minutos", 50, None),
]

_DUNGEONS = [  # (id, nome, descrição, tipo, meta, xp, atributo)
    ("disciplina", "Calabouço da Disciplina", "Complete todas as missões em 5 dias desta semana.", "dias", 5, 150, None),
    ("ferro", "Torre dos Titãs", "Cumpra 5 missões de Força nesta semana.", "forca", 5, 120, "forca"),
    ("saber", "Biblioteca Proibida", "Cumpra 9 missões de Inteligência nesta semana.", "intel", 9, 120, "intel"),
    ("vento", "Corredor do Vento", "Cumpra 5 missões de Agilidade nesta semana.", "agi", 5, 120, "agi"),
]

def _rank(n, r):
    return (f"rank_{r.lower()}", f"Caçador de Rank {r}", f"Alcance o nível {n}.", lambda e: e["nivel"] >= n)

_TITULOS = [  # (id, nome, como conseguir, condição)
    ("novato", "Recém-Despertado", "Entrou no Sistema.", lambda e: True),
    ("disciplinado", "Disciplinado", "Complete todas as missões de um dia.", lambda e: e["melhorStreak"] >= 1),
    ("persistente", "Persistente", "Chegue a 3 dias seguidos.", lambda e: e["melhorStreak"] >= 3),
    ("imparavel", "Imparável", "Chegue a 7 dias seguidos.", lambda e: e["melhorStreak"] >= 7),
    ("monarca", "Monarca da Disciplina", "Chegue a 30 dias seguidos.", lambda e: e["melhorStreak"] >= 30),
    *[_rank(n, r) for n, r in ((5, "D"), (10, "C"), (20, "B"), (35, "A"), (50, "S"))],
    ("punho", "Punho de Ferro", "Chegue a 30 de Força.", lambda e: e["forca"] >= 30),
    ("mente", "Mente Brilhante", "Chegue a 30 de Inteligência.", lambda e: e["intel"] >= 30),
    ("sombra", "Sombra Veloz", "Chegue a 30 de Agilidade.", lambda e: e["agi"] >= 30),
    ("sobrevivente", "Sobrevivente", "Conclua 3 missões surpresa.", lambda e: e["stats"]["surpresas"] >= 3),
    ("dungeon1", "Conquistador de Dungeons", "Conquiste sua primeira dungeon.", lambda e: e["stats"]["dungeons"] >= 1),
    ("dungeon5", "Rei das Masmorras", "Conquiste 5 dungeons.", lambda e: e["stats"]["dungeons"] >= 5),
]
CATALOGO = [{"id": i, "nome": n, "desc": d} for i, n, d, _ in _TITULOS]


def sortear_surpresa():
    if random.random() >= CONFIG["chance_surpresa"]:
        return None
    ic, texto, xp, attr = random.choice(_SURPRESAS)
    return {"id": uuid.uuid4().hex[:8], "icone": ic, "texto": texto, "xp": xp, "atributo": attr, "feita": False}

def segunda_iso():
    h = date.today()
    return (h - timedelta(days=h.weekday())).isoformat()

def nova_dungeon(anterior=None):
    opcoes = [d for d in _DUNGEONS if d[0] != anterior]
    i, nome, desc, tipo, meta, xp, attr = random.choice(opcoes)
    return {"semana": segunda_iso(), "id": i, "nome": nome, "desc": desc, "tipo": tipo,
            "meta": meta, "progresso": 0, "xp": xp, "atributo": attr, "concluida": False}

def atualizar_semana(e):
    d = e.get("dungeon")
    if not d or d["semana"] != segunda_iso():
        e["dungeon"] = nova_dungeon(d["id"] if d else None)

def _dungeon_progresso(e, atributo, dia_completo):
    d = e["dungeon"]
    if d["concluida"]:
        return None
    if d["tipo"] == "dias":
        d["progresso"] += 1 if dia_completo else 0
    elif d["tipo"] == atributo:
        d["progresso"] += 1
    if d["progresso"] < d["meta"]:
        return None
    d["concluida"] = True
    e["xp"] += d["xp"]
    for a in ([d["atributo"]] if d["atributo"] else ATRIBUTOS):
        e[a] += CONFIG["bonus_dungeon_atributo"] if d["atributo"] else 1
    e["stats"]["dungeons"] += 1
    return {"nome": d["nome"], "xp": d["xp"]}

def avaliar_titulos(e):
    """Desbloqueia os títulos que o jogador já merece e devolve os ids novos."""
    novos = [i for i, _, _, ok in _TITULOS if i not in e["titulos"] and ok(e)]
    e["titulos"] += novos
    return novos

def completar_surpresa(e):
    s = e.get("surpresa")
    if not s or s["feita"]:
        raise ErroRegra("Não há missão surpresa disponível.")
    s["feita"] = True
    e["xp"] += s["xp"]
    if s["atributo"] in ATRIBUTOS:
        e[s["atributo"]] += CONFIG["bonus_surpresa_atributo"]
    e["stats"]["surpresas"] += 1
    return {"tipo": "surpresa", "xp": s["xp"], "subiu": _levelup(e), "icone": s["icone"], "texto": s["texto"]}

def equipar_titulo(e, tid):
    if tid not in e["titulos"]:
        raise ErroRegra("Você ainda não desbloqueou esse título.")
    e["titulo"] = tid
    return None


class ErroRegra(Exception):
    """Mensagem segura para mostrar ao jogador."""


def hoje_iso():
    return date.today().isoformat()

def missoes_de_hoje(e):
    return [m for m in e["missoes"] if m["id"] in e["hoje"]]

def sortear_hoje(e):
    ontem = set(e["hoje"])
    escolhidas = [m["id"] for m in e["missoes"] if m.get("fixa")]
    for chave, qtd in CONFIG["sorteio"].items():
        attr = None if chave == "neutro" else chave
        cand = [m for m in e["missoes"] if not m.get("fixa") and m.get("atributo") == attr]
        cand.sort(key=lambda m: random.random() + (m["id"] in ontem))  # repete menos
        escolhidas += [m["id"] for m in cand[:qtd]]
    return escolhidas

def estado_inicial(nome):
    a = CONFIG["atributo_inicial"]
    e = {"nome": nome, "nivel": 1, "xp": 0, "forca": a, "intel": a, "agi": a,
         "streak": 0, "melhorStreak": 0, "historico": [], "versaoBanco": 2,
         "surpresa": None, "dungeon": None, "titulos": ["novato"], "titulo": "novato",
         "stats": {"surpresas": 0, "dungeons": 0}, "hoje": [], "dia": hoje_iso(), "concluidas": {},
         "missoes": copy.deepcopy(MISSOES_PADRAO)}
    e["hoje"] = sortear_hoje(e)
    e["surpresa"] = sortear_surpresa()
    e["dungeon"] = nova_dungeon()
    return e

def normalizar(e, nome):
    e = {**estado_inicial(nome), **e}
    if not e["hoje"]:
        e["hoje"] = sortear_hoje(e)
    e["melhorStreak"] = max(e["melhorStreak"], e["streak"])
    atualizar_semana(e)
    return e

def _levelup(e):
    subiu = False
    while e["xp"] >= CONFIG["xp_base"] * e["nivel"]:
        e["xp"] -= CONFIG["xp_base"] * e["nivel"]
        e["nivel"] += 1
        for a in ATRIBUTOS:
            e[a] += CONFIG["bonus_atributo"]
        subiu = True
    return subiu

def virada(e):
    """Se virou o dia: aplica penalidade, zera as missões e sorteia as novas."""
    hoje = hoje_iso()
    if e["dia"] == hoje:
        return None
    dias = max(1, (date.fromisoformat(hoje) - date.fromisoformat(e["dia"])).days)
    ontem = missoes_de_hoje(e)
    feitas = sum(1 for m in ontem if e["concluidas"].get(m["id"]))
    falta = (len(ontem) - feitas) + (dias - 1) * len(ontem)
    # guarda no histórico o dia que passou (e os dias inteiros sem abrir o app)
    d0 = date.fromisoformat(e["dia"])
    for k in range(min(dias, 60)):
        e["historico"].append({"dia": (d0 + timedelta(days=k)).isoformat(),
                               "feitas": feitas if k == 0 else 0, "total": len(ontem),
                               "forca": e["forca"], "intel": e["intel"], "agi": e["agi"], "nivel": e["nivel"]})
    e["historico"] = e["historico"][-365:]
    aviso = None
    if falta > 0:
        perda = min(e["xp"], falta * CONFIG["penalidade_por_missao"])
        e["xp"] -= perda
        e["streak"] = 0
        aviso = f"⚠ PENALIDADE: {falta} missão(ões) não cumprida(s). −{perda} XP e sequência perdida."
    e["concluidas"], e["dia"] = {}, hoje
    e["hoje"] = sortear_hoje(e)
    e["surpresa"] = sortear_surpresa()
    return aviso


# ── ações do jogador ──

def completar(e, mid):
    m = next((x for x in missoes_de_hoje(e) if x["id"] == mid), None)
    if not m:
        raise ErroRegra("Essa missão não vale para hoje.")
    if e["concluidas"].get(mid):
        raise ErroRegra("Essa missão já foi concluída hoje.")
    e["concluidas"][mid] = True
    e["xp"] += m["xp"]
    if m.get("atributo") in ATRIBUTOS:
        e[m["atributo"]] += 1
    bonus = 0
    tudo = all(e["concluidas"].get(x["id"]) for x in missoes_de_hoje(e))
    if tudo:
        e["streak"] += 1
        e["melhorStreak"] = max(e["melhorStreak"], e["streak"])
        bonus = min(e["streak"], CONFIG["bonus_streak_max"]) * CONFIG["bonus_streak_por_dia"]
        e["xp"] += bonus
    dungeon = _dungeon_progresso(e, m.get("atributo"), tudo)
    subiu = _levelup(e)
    return {"tipo": "dungeon" if dungeon else "levelup" if subiu else "streak" if tudo else "xp",
            "xp": m["xp"], "bonus": bonus, "icone": m["icone"], "texto": m["texto"], "dungeon": dungeon}

def salvar_missao(e, d):
    texto = str(d.get("texto") or "").strip()[:60]
    if not texto:
        raise ErroRegra("Escreva o nome da missão.")
    try:
        xp = int(d.get("xp"))
    except (TypeError, ValueError):
        raise ErroRegra("XP inválido.")
    if not 1 <= xp <= CONFIG["xp_max_missao"]:
        raise ErroRegra(f"O XP deve ficar entre 1 e {CONFIG['xp_max_missao']}.")
    attr = d.get("atributo") or None
    if attr not in (None, *ATRIBUTOS):
        raise ErroRegra("Atributo inválido.")
    mid = d.get("id")
    dados = {"icone": (str(d.get("icone") or "").strip()[:4] or "⭐"), "texto": texto,
             "xp": xp, "atributo": attr, "fixa": bool(d.get("fixa"))}
    outras_fixas = sum(1 for m in e["missoes"] if m.get("fixa") and m["id"] != mid)
    if dados["fixa"] and outras_fixas >= CONFIG["max_fixas"]:
        raise ErroRegra(f"No máximo {CONFIG['max_fixas']} missões fixas.")

    if mid:
        m = next((x for x in e["missoes"] if x["id"] == mid), None)
        if not m:
            raise ErroRegra("Missão não encontrada.")
        m.update(dados)
        return None
    if e["concluidas"]:
        raise ErroRegra("Depois de completar uma missão no dia, só dá para criar novas amanhã.")
    if len(e["missoes"]) >= CONFIG["max_missoes"]:
        raise ErroRegra(f"Limite de {CONFIG['max_missoes']} missões no banco.")
    mid = "m" + uuid.uuid4().hex[:8]
    e["missoes"].append({"id": mid, **dados})
    e["hoje"].append(mid)        # a nova missão já vale para hoje
    return None

def apagar_missao(e, mid):
    if mid in e["hoje"]:
        raise ErroRegra("Essa missão está no dia de hoje. Apague amanhã, se ela não for sorteada.")
    if len(e["missoes"]) <= 1:
        raise ErroRegra("Mantenha pelo menos uma missão.")
    e["missoes"] = [m for m in e["missoes"] if m["id"] != mid]
    return None

def mover_missao(e, mid, direcao):
    ids = [m["id"] for m in e["missoes"]]
    if mid not in ids or direcao not in (-1, 1):
        raise ErroRegra("Movimento inválido.")
    i = ids.index(mid)
    j = i + direcao
    if 0 <= j < len(ids):
        e["missoes"][i], e["missoes"][j] = e["missoes"][j], e["missoes"][i]
    return None

def mudar_nome(e, nome):
    nome = str(nome or "").strip()[:20]
    if not nome:
        raise ErroRegra("Digite um nome.")
    e["nome"] = nome
    return None

def resetar(e):
    novo = estado_inicial(e["nome"])
    novo["missoes"] = e["missoes"]
    novo["hoje"] = sortear_hoje(novo)
    e.clear()
    e.update(novo)
    return None

ACOES = {
    "/api/completar":      lambda e, d: completar(e, d.get("id")),
    "/api/missoes":        salvar_missao,
    "/api/missoes/apagar": lambda e, d: apagar_missao(e, d.get("id")),
    "/api/missoes/mover":  lambda e, d: mover_missao(e, d.get("id"), d.get("direcao")),
    "/api/nome":           lambda e, d: mudar_nome(e, d.get("nome")),
    "/api/resetar":        lambda e, d: resetar(e),
}

ACOES["/api/surpresa"] = lambda e, d: completar_surpresa(e)
ACOES["/api/titulo"]   = lambda e, d: equipar_titulo(e, d.get("id"))
