"""Administração do The System. Uso: python admin.py <comando>

  convite [usos]       cria um código de convite (padrão: 1 uso)
  convites             lista os convites
  usuarios             lista as contas
  apagar NOME          apaga uma conta
  senha NOME NOVA      define uma senha nova
  recuar NOME [dias]   volta o relógio da conta (teste da virada do dia; padrão: 1)
"""
import json, os, secrets, sys, time
from datetime import date, timedelta
from contextlib import closing
from server import conectar, gerar_hash

ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"   # sem 0/O, 1/I/L

def main(args):
    if not args:
        return print(__doc__)
    cmd, resto = args[0], args[1:]
    with closing(conectar()) as c, c:
        if cmd == "convite":
            usos = int(resto[0]) if resto else 1
            codigo = "SYS-" + "".join(secrets.choice(ALFABETO) for _ in range(8))
            c.execute("INSERT INTO convites VALUES (?,?,0,?)", (codigo, usos, time.time()))
            print(f"Convite criado: {codigo}  ({usos} uso(s))")
        elif cmd == "convites":
            for r in c.execute("SELECT * FROM convites ORDER BY criado"):
                print(f"{r['codigo']}  usos {r['usos']}/{r['usos_max']}")
        elif cmd == "usuarios":
            for r in c.execute("SELECT nome, criado FROM usuarios ORDER BY criado"):
                print(f"{r['nome']}  (criado em {time.strftime('%d/%m/%Y', time.localtime(r['criado']))})")
        elif cmd == "apagar" and resto:
            c.execute("DELETE FROM sessoes WHERE usuario_id IN (SELECT id FROM usuarios WHERE nome=?)", (resto[0],))
            n = c.execute("DELETE FROM usuarios WHERE nome=?", (resto[0],)).rowcount
            print("Apagado." if n else "Usuário não encontrado.")
        elif cmd == "recuar" and resto:
            r = c.execute("SELECT id, estado FROM usuarios WHERE nome=?", (resto[0],)).fetchone()
            if not r or not r["estado"]:
                return print("Usuário não encontrado.")
            e = json.loads(r["estado"])
            e["dia"] = (date.fromisoformat(e["dia"]) - timedelta(days=int(resto[1]) if len(resto) > 1 else 1)).isoformat()
            c.execute("UPDATE usuarios SET estado=? WHERE id=?", (json.dumps(e), r["id"]))
            print(f"Dia da conta voltou para {e['dia']}. Recarregue a página para ver a virada.")
        elif cmd == "senha" and len(resto) == 2:
            sal = os.urandom(16)
            n = c.execute("UPDATE usuarios SET sal=?, hash=? WHERE nome=?",
                          (sal, gerar_hash(resto[1], sal), resto[0])).rowcount
            print("Senha alterada." if n else "Usuário não encontrado.")
        else:
            print(__doc__)

main(sys.argv[1:])
