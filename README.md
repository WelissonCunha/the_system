# ⚔️ The System

Um app que transforma a sua rotina em um jogo de evolução pessoal, inspirado no sistema do anime *Solo Leveling*.
Você cumpre missões na vida real, ganha XP, sobe de nível e evolui três atributos: **Força**, **Inteligência** e **Agilidade**.

> Projeto de estudo. Feito com HTML, CSS e JavaScript puros no navegador e Python (sem bibliotecas externas) com SQLite no servidor.

---

## O que o The System faz

| Recurso | Como funciona |
|---|---|
| **Contas e login** | Cada jogador tem nome, senha e progresso próprios. O cadastro exige um **código de convite**. |
| **Missões diárias** | Todo dia o sistema sorteia 6 missões do seu banco de 22: 1 de Força, 2 de Inteligência, 1 de Agilidade, 1 de bem-estar e a missão fixa (água). |
| **Editor de missões** | Crie, edite, reordene e apague missões pela tela. Marque uma como **"todo dia"** para ela ficar fora do sorteio. |
| **XP e níveis** | O nível N exige `100 × N` de XP. Cada nível dá +2 em todos os atributos. Cada missão dá +1 no atributo dela. |
| **Ranks** | **E** (nível 1), **D** (5), **C** (10), **B** (20), **A** (35) e **S** (50). |
| **Sequência (streak)** | Completar todas as missões do dia soma 1 à sequência e dá bônus de XP (`sequência × 5`, até 7 dias). |
| **Penalidade** | Missões deixadas para trás custam 10 XP cada e zeram a sequência. O XP nunca fica negativo e o nível nunca cai. |
| **Missão surpresa** | Com 40% de chance por dia aparece uma missão especial de 50 a 70 XP com bônus de atributo. Some à meia-noite, sem penalidade. |
| **Dungeon semanal** | Um objetivo grande de segunda a domingo (completar 5 dias inteiros, ou 5 missões de Força, 9 de Inteligência ou 5 de Agilidade). Dá 120 a 150 XP e bônus de atributo. |
| **Títulos** | 16 títulos por sequência, nível, atributos, missões surpresa e dungeons. Você equipa um e ele aparece sob o seu nome. |
| **Evolução** | Gráfico dos atributos (30 dias), calendário dos últimos 28 dias, dias completos, melhor sequência e taxa de conclusão. |
| **App instalável (PWA)** | Instala na tela inicial do celular, com ícone e tela cheia. |

## Como rodar

Requisito: Python 3.8 ou mais novo. Não precisa instalar nada.

```bash
python server.py
```

Abra `http://localhost:8000`. Para criar a primeira conta, gere um convite em outro terminal:

```bash
python admin.py convite
```

O banco de dados (`system.db`) é criado sozinho na primeira execução.

## Administração (`admin.py`)

| Comando | O que faz |
|---|---|
| `python admin.py convite [usos]` | Cria um código de convite (padrão: 1 uso) |
| `python admin.py convites` | Lista os códigos e quantos usos já tiveram |
| `python admin.py usuarios` | Lista as contas |
| `python admin.py apagar NOME` | Apaga uma conta |
| `python admin.py senha NOME NOVA` | Define uma senha nova |
| `python admin.py recuar NOME [dias]` | Volta o relógio da conta para testar a virada do dia |

## Usar no celular

1. **Mesma rede Wi-Fi:** rode `ipconfig`, pegue o IPv4 do PC e abra `http://SEU_IP:8000` no celular. Se não abrir, libere a porta 8000 no firewall do Windows.
2. **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*. Funciona mesmo em HTTP.
3. **Android (Chrome):** a instalação como app de verdade (botão **📲 Instalar o app** e service worker) só funciona em **HTTPS** ou em `localhost`. Em HTTP comum, o Chrome só cria um atalho. Para ter HTTPS sem hospedar, dá para usar um túnel como o Cloudflare Tunnel, lembrando que isso expõe o seu PC enquanto estiver ligado.

## Regras e proteções

O **servidor decide tudo** do jogo (XP, nível, sequência, penalidade, sorteios). O navegador só mostra a tela e pede ações, então editar dados pelo console não adianta.

- Cada missão só vale uma vez por dia e só se estiver no dia de hoje.
- Missões do dia de hoje não podem ser apagadas, e depois de completar uma missão não dá para criar novas até o dia seguinte.
- XP por missão: no máximo 50. Banco: até 40 missões. Fixas: até 3.
- Senhas guardadas com hash (PBKDF2) e sal. Após 5 erros seguidos, o login é bloqueado por 1 minuto.
- Só `index.html`, `script.js`, `style.css`, o manifest, o service worker e os ícones são públicos. O banco e o código do servidor nunca são servidos.

## Ajustar o balanceamento

Tudo fica no `CONFIG` do início do `regras.py`: XP por nível, bônus de atributo, penalidade, bônus de sequência, quantidade do sorteio diário (`sorteio`), chance da missão surpresa e os limites anti-abuso. As listas de missões, surpresas, dungeons e títulos estão no mesmo arquivo.

## Estrutura

```
the_system/
├── server.py              servidor HTTP, login, convites e API
├── regras.py              todas as regras do jogo
├── admin.py               comandos de administração
├── index.html             estrutura da tela
├── script.js              interface (mostra a tela e chama a API)
├── style.css              visual
├── sw.js                  service worker (PWA)
├── manifest.webmanifest   dados do app instalável
├── icons/                 ícones do app
└── system.db              banco SQLite (criado sozinho, não vai para o GitHub)
```

## API (resumo)

| Método e rota | Função |
|---|---|
| `POST /api/registrar` · `/api/entrar` · `/api/sair` | Conta e sessão |
| `GET /api/estado` | Estado do jogador (já com a virada do dia aplicada) |
| `POST /api/completar` | Completar uma missão do dia |
| `POST /api/surpresa` | Aceitar a missão surpresa |
| `POST /api/missoes` · `/apagar` · `/mover` | Criar, editar, apagar e reordenar missões |
| `POST /api/titulo` · `/api/nome` · `/api/resetar` | Equipar título, mudar o nome, resetar o progresso |

## Limites conhecidos

- O dia vira pelo relógio do servidor (sem fuso por usuário).
- O servidor usa HTTP simples. Para a internet, é preciso colocar HTTPS na frente.
- Não há recuperação de senha por e-mail (use `admin.py senha`).
- SQLite atende bem poucas centenas de jogadores.

## Ideias para o futuro

Notificações de lembrete, ranking entre amigos, missões em grupo, mais dungeons e chefes, recuperação de senha e hospedagem fixa.
