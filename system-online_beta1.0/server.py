import hashlib, hmac, json, os, re, secrets, sqlite3, time
from contextlib import closing
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

import regras
from regras import ErroRegra

PORTA = int(os.environ.get("PORT", os.environ.get("PORTA", 8000)))
HOST  = "0.0.0.0"   # use "localhost" para liberar só no próprio PC
PASTA = os.path.dirname(os.path.abspath(__file__))
PASTA_DADOS = os.environ.get("DATA_DIR") or PASTA
os.makedirs(PASTA_DADOS, exist_ok=True)
BANCO = os.path.join(PASTA_DADOS, "system.db")

# Só estes arquivos são públicos (banco, server.py e regras.py nunca são servidos)
ARQUIVOS = {"/": "index.html", "/index.html": "index.html",
            "/script.js": "script.js", "/style.css": "style.css",
            "/manifest.webmanifest": "manifest.webmanifest", "/sw.js": "sw.js",
            "/icons/icon-192.png": "icons/icon-192.png", "/icons/icon-512.png": "icons/icon-512.png",
            "/icons/maskable-512.png": "icons/maskable-512.png",
            "/icons/apple-touch-icon.png": "icons/apple-touch-icon.png"}

FALHAS = {}  # chave -> (tentativas, bloqueado_até)


def conectar():
    c = sqlite3.connect(BANCO)
    c.row_factory = sqlite3.Row
    return c

with closing(conectar()) as c, c:
    c.executescript("""
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT UNIQUE COLLATE NOCASE NOT NULL,
            sal BLOB NOT NULL, hash BLOB NOT NULL,
            estado TEXT, criado REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS sessoes (
            token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL, criado REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS convites (
            codigo TEXT PRIMARY KEY, usos_max INTEGER NOT NULL DEFAULT 1,
            usos INTEGER NOT NULL DEFAULT 0, criado REAL NOT NULL);
    """)


def gerar_hash(senha, sal):
    return hashlib.pbkdf2_hmac("sha256", senha.encode(), sal, 200_000)

def hash_token(token):
    return hashlib.sha256(token.encode()).hexdigest()

def bloqueado(chave):
    return time.time() < FALHAS.get(chave, (0, 0))[1]

def falhou(chave):
    n = FALHAS.get(chave, (0, 0))[0] + 1
    FALHAS[chave] = (n, time.time() + 60 if n >= 5 else 0)

def carregar_estado(u):
    """Estado do jogador já com a virada do dia aplicada."""
    e = regras.normalizar(json.loads(u["estado"]) if u["estado"] else {}, u["nome"])
    aviso = regras.virada(e)
    return e, aviso, regras.avaliar_titulos(e)

def salvar_estado(c, usuario_id, e):
    c.execute("UPDATE usuarios SET estado = ? WHERE id = ?", (json.dumps(e), usuario_id))


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".webmanifest": "application/manifest+json", ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PASTA, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *args):
        pass

    def enviar(self, status, dados):
        corpo = json.dumps(dados).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def ler_json(self):
        tamanho = int(self.headers.get("Content-Length") or 0)
        if tamanho > 20_000:
            raise ValueError("grande demais")
        dados = json.loads(self.rfile.read(tamanho) if tamanho else b"{}")
        if not isinstance(dados, dict):
            raise ValueError("formato inválido")
        return dados

    def token_atual(self):
        auth = self.headers.get("Authorization", "")
        return auth[7:] if auth.startswith("Bearer ") else None

    def usuario_logado(self, c):
        token = self.token_atual()
        if not token:
            return None
        return c.execute(
            "SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id "
            "WHERE s.token = ? AND s.criado > ?",
            (hash_token(token), time.time() - 30 * 86400)).fetchone()

    def nova_sessao(self, c, usuario_id):
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessoes VALUES (?, ?, ?)", (hash_token(token), usuario_id, time.time()))
        return token

    def do_GET(self):
        caminho = self.path.split("?")[0]
        if caminho == "/api/estado":
            with closing(conectar()) as c, c:
                u = self.usuario_logado(c)
                if not u:
                    return self.enviar(401, {"erro": "Sessão expirada."})
                e, aviso, novos = carregar_estado(u)
                salvar_estado(c, u["id"], e)
            return self.enviar(200, {"nome": u["nome"], "estado": e, "aviso": aviso,
                                     "catalogo": regras.CATALOGO, "titulosNovos": novos})
        if caminho in ARQUIVOS:
            self.path = "/" + ARQUIVOS[caminho]
            return super().do_GET()
        self.enviar(404, {"erro": "Não encontrado."})

    def do_POST(self):
        caminho = self.path.split("?")[0]
        try:
            corpo = self.ler_json()
        except ValueError:
            return self.enviar(400, {"erro": "Requisição inválida."})

        if caminho == "/api/sair":
            token = self.token_atual()
            if token:
                with closing(conectar()) as c, c:
                    c.execute("DELETE FROM sessoes WHERE token = ?", (hash_token(token),))
            return self.enviar(200, {"ok": True})

        if caminho in regras.ACOES:           # ações do jogo: o servidor aplica as regras
            with closing(conectar()) as c, c:
                u = self.usuario_logado(c)
                if not u:
                    return self.enviar(401, {"erro": "Sessão expirada."})
                e, aviso, novos = carregar_estado(u)
                try:
                    evento = regras.ACOES[caminho](e, corpo)
                except ErroRegra as erro:
                    return self.enviar(400, {"erro": str(erro)})
                novos += regras.avaliar_titulos(e)
                salvar_estado(c, u["id"], e)
            return self.enviar(200, {"estado": e, "aviso": aviso, "evento": evento, "titulosNovos": novos})

        if caminho not in ("/api/registrar", "/api/entrar"):
            return self.enviar(404, {"erro": "Não encontrado."})

        nome  = str(corpo.get("nome", "")).strip()
        senha = str(corpo.get("senha", ""))
        if not re.fullmatch(r"[A-Za-z0-9_]{3,20}", nome):
            return self.enviar(400, {"erro": "Nome: 3 a 20 letras, números ou _."})
        if not 6 <= len(senha) <= 200:
            return self.enviar(400, {"erro": "A senha precisa de pelo menos 6 caracteres."})
        ip = self.client_address[0]

        with closing(conectar()) as c, c:
            if caminho == "/api/registrar":
                chave = (ip, "convite")
                if bloqueado(chave):
                    return self.enviar(429, {"erro": "Muitas tentativas. Espere 1 minuto."})
                codigo = str(corpo.get("convite", "")).strip().upper()
                usou = c.execute("UPDATE convites SET usos = usos + 1 WHERE codigo = ? AND usos < usos_max",
                                 (codigo,)).rowcount
                if not usou:
                    falhou(chave)
                    return self.enviar(403, {"erro": "Código de convite inválido ou já usado."})
                e = regras.estado_inicial(nome)
                sal = os.urandom(16)
                try:
                    cur = c.execute(
                        "INSERT INTO usuarios (nome, sal, hash, estado, criado) VALUES (?,?,?,?,?)",
                        (nome, sal, gerar_hash(senha, sal), json.dumps(e), time.time()))
                except sqlite3.IntegrityError:
                    c.rollback()      # devolve o uso do convite
                    return self.enviar(409, {"erro": "Esse nome de jogador já existe."})
                token = self.nova_sessao(c, cur.lastrowid)
                return self.enviar(200, {"token": token, "nome": nome, "estado": e, "aviso": None,
                                         "catalogo": regras.CATALOGO, "titulosNovos": []})

            chave = (ip, nome.lower())
            if bloqueado(chave):
                return self.enviar(429, {"erro": "Muitas tentativas. Espere 1 minuto."})
            u = c.execute("SELECT * FROM usuarios WHERE nome = ?", (nome,)).fetchone()
            if not u or not hmac.compare_digest(gerar_hash(senha, u["sal"]), u["hash"]):
                falhou(chave)
                return self.enviar(401, {"erro": "Nome ou senha incorretos."})
            FALHAS.pop(chave, None)
            e, aviso, novos = carregar_estado(u)
            salvar_estado(c, u["id"], e)
            token = self.nova_sessao(c, u["id"])
            self.enviar(200, {"token": token, "nome": u["nome"], "estado": e, "aviso": aviso,
                              "catalogo": regras.CATALOGO, "titulosNovos": novos})


if __name__ == "__main__":
    print(f"Servidor escutando em {HOST}:{PORTA}")
    ThreadingHTTPServer((HOST, PORTA), Handler).serve_forever()
