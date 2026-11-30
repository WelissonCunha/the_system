from http.server import HTTPServer, SimpleHTTPRequestHandler

PORTA = 8000

# "0.0.0.0" deixa o celular acessar pelo IP do PC (mesmo Wi-Fi).
# Para acessar só no PC, troque por "localhost".
servidor = HTTPServer(("0.0.0.0", PORTA), SimpleHTTPRequestHandler)

print(f"Servidor rodando em http://localhost:{PORTA}")
servidor.serve_forever()
