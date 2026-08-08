from http.server import HTTPServer, SimpleHTTPRequestHandler

PORTA = 8000

servidor = HTTPServer(
    ("localhost", PORTA),
    SimpleHTTPRequestHandler
)

print(f"Servidor rodando em http://localhost:{PORTA}")

servidor.serve_forever()