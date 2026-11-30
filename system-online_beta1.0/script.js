// ============================================================
//  SYSTEM ONLINE — script.js (v2)
//  Missões com id, streak, penalidade, ranks e XP escalável
// ============================================================


// ─── CONFIGURAÇÕES ──────────────────────────────────────────

const CONFIG = {
  xpBase:        100,  // XP para o nível 1 → 2. Nível N exige xpBase * N
  atributoInicial: 10,
  bonusAtributo:   2,  // pontos por nível em cada atributo

  penalidadePorMissao: 10, // XP perdido por missão não feita no dia anterior
  bonusStreakPorDia:   5,  // XP extra ao completar tudo = streak * isto
  bonusStreakMax:      7,  // teto do multiplicador (7 dias)

  // Quantas missões sortear por dia em cada grupo (além das "fixas")
  sorteio: { forca: 1, intel: 2, agi: 1, neutro: 1 },
};

// Rank por nível mínimo (do maior para o menor)
const RANKS = [
  { nivel: 50, rank: "S" },
  { nivel: 35, rank: "A" },
  { nivel: 20, rank: "B" },
  { nivel: 10, rank: "C" },
  { nivel: 5,  rank: "D" },
  { nivel: 1,  rank: "E" },
];


// ─── MISSÕES ────────────────────────────────────────────────
// Banco de missões. Todo dia o sistema sorteia daqui (veja CONFIG.sorteio).
// Missões iniciais. Depois da primeira abertura elas ficam salvas no
// progresso do jogador e são editadas pelo botão "Editar" na tela.

const MISSOES_PADRAO = [
  // Força
  { id: "flexoes",      icone: "💪", texto: "Fazer 20 flexões",            xp: 20, atributo: "forca" },
  { id: "agachamentos", icone: "🦵", texto: "Fazer 30 agachamentos",       xp: 20, atributo: "forca" },
  { id: "abdominais",   icone: "🔥", texto: "Fazer 30 abdominais",         xp: 20, atributo: "forca" },
  { id: "prancha",      icone: "🧱", texto: "Segurar 1 minuto de prancha", xp: 20, atributo: "forca" },
  { id: "treino",       icone: "🏋️", texto: "Treinar 30 minutos",          xp: 35, atributo: "forca" },

  // Inteligência
  { id: "estudar",      icone: "📚", texto: "Estudar 1 hora",              xp: 25, atributo: "intel" },
  { id: "programar",    icone: "💻", texto: "Praticar programação",        xp: 40, atributo: "intel" },
  { id: "ler",          icone: "📖", texto: "Ler 20 páginas de um livro",  xp: 25, atributo: "intel" },
  { id: "aula",         icone: "🎓", texto: "Assistir 30 min de aula",     xp: 25, atributo: "intel" },
  { id: "logica",       icone: "🧩", texto: "Resolver 3 problemas de lógica", xp: 30, atributo: "intel" },
  { id: "ingles",       icone: "🌎", texto: "Aprender 10 palavras em inglês", xp: 20, atributo: "intel" },

  // Agilidade
  { id: "correr",       icone: "🏃", texto: "Correr 3 quilômetros",        xp: 30, atributo: "agi" },
  { id: "corda",        icone: "🪢", texto: "Pular corda por 5 minutos",   xp: 25, atributo: "agi" },
  { id: "alongar",      icone: "🤸", texto: "Alongar por 15 minutos",      xp: 15, atributo: "agi" },
  { id: "caminhar",     icone: "🚶", texto: "Caminhar 30 minutos",         xp: 20, atributo: "agi" },
  { id: "sprints",      icone: "⚡", texto: "Fazer 6 sprints de 30 segundos", xp: 25, atributo: "agi" },

  // Sem atributo (bem-estar)
  { id: "meditar",      icone: "🧘", texto: "Meditar 15 minutos",          xp: 15, atributo: null },
  { id: "diario",       icone: "📝", texto: "Escrever o diário do dia",    xp: 15, atributo: null },
  { id: "organizar",    icone: "🧹", texto: "Organizar o quarto ou a mesa", xp: 10, atributo: null },
  { id: "dormir",       icone: "🌙", texto: "Dormir antes das 23h",        xp: 15, atributo: null },
  { id: "offline",      icone: "📵", texto: "1 hora longe das redes sociais", xp: 15, atributo: null },

  // Fixa: aparece todo dia, fora do sorteio
  { id: "agua",         icone: "💧", texto: "Beber 2L de água",            xp: 10, atributo: null, fixa: true },
];


// ─── ESTADO ─────────────────────────────────────────────────

const CHAVE = "system_online_v2";

let jogador = estadoInicial();   // o estado real vem do servidor após o login

function hojeISO(data = new Date()) {
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${m}-${d}`;
}

function estadoInicial() {
  return {
    nome:   "",
    nivel:  1,
    xp:     0,
    forca:  CONFIG.atributoInicial,
    intel:  CONFIG.atributoInicial,
    agi:    CONFIG.atributoInicial,
    streak: 0,
    versaoBanco: 2,
    hoje: [],                // ids das missões sorteadas para o dia
    missoes: structuredClone(MISSOES_PADRAO),
    dia:    hojeISO(),
    concluidas: {},          // { idDaMissao: true } — só do dia atual
  };
}

function hidratar(dados) {
  const j = { ...estadoInicial(), ...dados };
  if ((dados.versaoBanco || 1) < 2) {
    // junta o banco novo ao progresso antigo; o dia de hoje continua igual
    j.hoje = dados.missoes
      ? dados.missoes.map((m) => m.id)
      : ["flexoes", "correr", "estudar", "programar", "meditar", "agua"];
    for (const padrao of MISSOES_PADRAO) {
      if (!j.missoes.some((m) => m.id === padrao.id)) j.missoes.push(structuredClone(padrao));
    }
    const agua = j.missoes.find((m) => m.id === "agua");
    if (agua) agua.fixa = true;
    j.versaoBanco = 2;
  }
  return j;
}

// Salva a conta no servidor (o localStorage guarda só o token de login)
function salvarJogador() {
  if (!token) return;
  api("PUT", "/api/estado", jogador).catch((e) => {
    if (e.status === 401) return location.reload();
    mostrarMensagem("⚠ Sem conexão com o servidor. Progresso não salvo!", "penalidade", 5000);
  });
}

function resetarJogador() {
  if (!confirm("Resetar o progresso? Isso apaga tudo!")) return;
  const nome = jogador.nome;
  const missoes = jogador.missoes;
  jogador = estadoInicial();
  jogador.nome = nome;
  jogador.missoes = missoes;
  jogador.hoje = sortearHoje();
  salvarJogador();
  renderizar();
  mostrarMensagem("💀 Progresso resetado. Hora de recomeçar!", "reset");
}


// ─── REGRAS ─────────────────────────────────────────────────

function missoesDeHoje() {
  return jogador.missoes.filter((m) => jogador.hoje.includes(m.id));
}

// Sorteia as missões do dia: todas as fixas + N de cada grupo.
// Missões que saíram ontem ficam por último na fila, então repetem menos.
function sortearHoje() {
  const ontem = new Set(jogador.hoje);
  const escolhidas = jogador.missoes.filter((m) => m.fixa).map((m) => m.id);

  for (const [chave, qtd] of Object.entries(CONFIG.sorteio)) {
    const atributo = chave === "neutro" ? null : chave;
    jogador.missoes
      .filter((m) => !m.fixa && (m.atributo || null) === atributo)
      .map((m) => ({ id: m.id, r: Math.random() + (ontem.has(m.id) ? 1 : 0) }))
      .sort((a, b) => a.r - b.r)
      .slice(0, qtd)
      .forEach((c) => escolhidas.push(c.id));
  }
  return escolhidas;
}

const xpParaNivel = (nivel) => CONFIG.xpBase * nivel;

function rankDoNivel(nivel) {
  return RANKS.find((r) => nivel >= r.nivel).rank;
}

// Sobe de nível enquanto houver XP suficiente. Retorna true se subiu.
function aplicarLevelUp() {
  let subiu = false;
  while (jogador.xp >= xpParaNivel(jogador.nivel)) {
    jogador.xp    -= xpParaNivel(jogador.nivel);
    jogador.nivel += 1;
    jogador.forca += CONFIG.bonusAtributo;
    jogador.intel += CONFIG.bonusAtributo;
    jogador.agi   += CONFIG.bonusAtributo;
    subiu = true;
  }
  return subiu;
}

function completarMissao(id) {
  if (jogador.concluidas[id]) return;

  const missao = jogador.missoes.find((m) => m.id === id);
  if (!missao) return;

  jogador.concluidas[id] = true;
  jogador.xp += missao.xp;
  if (missao.atributo) jogador[missao.atributo] += 1;

  // Completou todas? Ganha +1 de streak e bônus de XP
  let bonus = 0;
  const tudoFeito = missoesDeHoje().every((m) => jogador.concluidas[m.id]);
  if (tudoFeito) {
    jogador.streak += 1;
    bonus = Math.min(jogador.streak, CONFIG.bonusStreakMax) * CONFIG.bonusStreakPorDia;
    jogador.xp += bonus;
  }

  const subiu = aplicarLevelUp();
  salvarJogador();
  renderizar();

  if (subiu) {
    mostrarMensagem(`🔥 LEVEL UP! Nível ${jogador.nivel} — Rank ${rankDoNivel(jogador.nivel)}`, "levelup");
  } else if (tudoFeito) {
    mostrarMensagem(`🏆 Todas as missões! Sequência ${jogador.streak} · +${bonus} XP de bônus`, "levelup");
  } else {
    mostrarMensagem(`⚔ ${missao.icone} +${missao.xp} XP — ${missao.texto}`, "xp");
  }
}

// Roda ao abrir o app: se virou o dia, aplica penalidade e zera as missões
function checarVirada() {
  const hoje = hojeISO();
  if (jogador.dia === hoje) return;

  // Dias completos que passaram sem abrir o app (além do último dia registrado)
  const diasPassados = Math.round(
    (new Date(hoje + "T00:00") - new Date(jogador.dia + "T00:00")) / 86400000
  );

  const ontem       = missoesDeHoje();
  const feitasOntem = ontem.filter((m) => jogador.concluidas[m.id]).length;
  const faltouOntem = ontem.length - feitasOntem;
  const faltaTotal  = faltouOntem + (diasPassados - 1) * ontem.length;

  let aviso = null;
  if (faltaTotal > 0) {
    const perda = Math.min(jogador.xp, faltaTotal * CONFIG.penalidadePorMissao);
    jogador.xp -= perda;          // XP nunca fica negativo, nível nunca cai
    jogador.streak = 0;
    aviso = `⚠ PENALIDADE: ${faltaTotal} missão(ões) não cumprida(s). −${perda} XP e sequência perdida.`;
  }

  jogador.concluidas = {};
  jogador.hoje = sortearHoje();
  jogador.dia = hoje;
  salvarJogador();

  if (aviso) setTimeout(() => mostrarMensagem(aviso, "penalidade", 6000), 400);
}


// ─── RENDERIZAÇÃO ───────────────────────────────────────────

function renderizar() {
  const xpMax = xpParaNivel(jogador.nivel);

  document.getElementById("nomeJogador").textContent = jogador.nome;
  document.getElementById("rank").textContent        = rankDoNivel(jogador.nivel);
  document.getElementById("nivel").textContent       = jogador.nivel;
  document.getElementById("streak").textContent      = jogador.streak;
  document.getElementById("xpTexto").textContent     = jogador.xp;
  document.getElementById("xpMax").textContent       = xpMax;
  document.getElementById("xpBarra").style.width     = (jogador.xp / xpMax * 100) + "%";

  document.getElementById("forca").textContent = jogador.forca;
  document.getElementById("intel").textContent = jogador.intel;
  document.getElementById("agi").textContent   = jogador.agi;

  renderizarMissoes();
}

const DICA_EDICAO = '<p class="dica">Este é o seu banco de missões. Todo dia o sistema sorteia daqui; as marcadas com "todo dia" sempre aparecem.</p>';

function renderizarMissoes() {
  const container = document.getElementById("listaMissoes");
  const lista = modoEdicao ? jogador.missoes : missoesDeHoje();

  if (lista.length === 0) {
    container.innerHTML = '<p class="vazio">Nenhuma missão. Toque em Editar e crie a primeira.</p>';
    return;
  }

  container.innerHTML = (modoEdicao ? DICA_EDICAO : "") + lista.map((missao, i) => {
    const info = `
      <div class="missao-info">
        <span class="missao-icone">${esc(missao.icone)}</span>
        <div>
          <p class="missao-texto">${esc(missao.texto)}</p>
          <p class="missao-xp">+${missao.xp} XP${missao.atributo ? " · +" + nomeAtributo(missao.atributo) : ""}${missao.fixa ? " · todo dia" : ""}</p>
        </div>
      </div>`;

    if (modoEdicao) {
      const ultimo = i === jogador.missoes.length - 1;
      return `
        <div class="missao">
          ${info}
          <div class="acoes">
            <button onclick="moverMissao('${missao.id}', -1)" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
            <button onclick="moverMissao('${missao.id}', 1)" ${ultimo ? "disabled" : ""} aria-label="Descer">↓</button>
            <button onclick="abrirFormulario('${missao.id}')" aria-label="Editar">✎</button>
            <button class="perigo" onclick="removerMissao('${missao.id}')" aria-label="Apagar">🗑</button>
          </div>
        </div>`;
    }

    const concluida = !!jogador.concluidas[missao.id];
    return `
      <div class="missao ${concluida ? "concluida" : ""}">
        ${info}
        <button onclick="completarMissao('${missao.id}')" ${concluida ? "disabled" : ""}>
          ${concluida ? "✓ Feito" : "Completar"}
        </button>
      </div>`;
  }).join("");
}

function nomeAtributo(chave) {
  return { forca: "Força", intel: "Inteligência", agi: "Agilidade" }[chave] || chave;
}


// ─── EDITOR DE MISSÕES ──────────────────────────────────────

let modoEdicao = false;
let editandoId = null;

// escapa texto digitado antes de colocar no HTML
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function alternarEdicao() {
  modoEdicao = !modoEdicao;
  fecharFormulario();
  document.getElementById("btnEditar").textContent = modoEdicao ? "✓ Concluir" : "✎ Editar";
  document.getElementById("btnNova").hidden = !modoEdicao;
  renderizarMissoes();
}

function abrirFormulario(id = null) {
  editandoId = id;
  const m = id
    ? jogador.missoes.find((x) => x.id === id)
    : { icone: "", texto: "", xp: 20, atributo: "" };

  document.getElementById("fIcone").value    = m.icone;
  document.getElementById("fTexto").value    = m.texto;
  document.getElementById("fXp").value       = m.xp;
  document.getElementById("fAtributo").value = m.atributo || "";
  document.getElementById("fFixa").checked   = !!m.fixa;
  document.getElementById("formMissao").hidden = false;
  document.getElementById("fTexto").focus();
}

function fecharFormulario() {
  editandoId = null;
  document.getElementById("formMissao").hidden = true;
}

function salvarMissao(evento) {
  evento.preventDefault();

  const texto = document.getElementById("fTexto").value.trim();
  const xp    = parseInt(document.getElementById("fXp").value, 10);
  if (!texto)                    return mostrarMensagem("⚠ Escreva o nome da missão.", "reset");
  if (!(xp >= 1 && xp <= 500))   return mostrarMensagem("⚠ O XP deve ficar entre 1 e 500.", "reset");

  const dados = {
    icone:    document.getElementById("fIcone").value.trim() || "⭐",
    texto:    texto.slice(0, 60),
    xp,
    atributo: document.getElementById("fAtributo").value || null,
    fixa:     document.getElementById("fFixa").checked,
  };

  if (editandoId) {
    Object.assign(jogador.missoes.find((m) => m.id === editandoId), dados);
  } else {
    const id = "m" + Date.now().toString(36);
    jogador.missoes.push({ id, ...dados });
    jogador.hoje.push(id);   // a nova missão já vale para hoje
  }

  salvarJogador();
  fecharFormulario();
  renderizarMissoes();
  mostrarMensagem("✓ Missão salva.", "xp");
}

function removerMissao(id) {
  if (jogador.missoes.length <= 1) {
    return mostrarMensagem("⚠ Mantenha pelo menos uma missão.", "reset");
  }
  if (!confirm("Apagar esta missão?")) return;

  jogador.missoes = jogador.missoes.filter((m) => m.id !== id);
  delete jogador.concluidas[id];
  salvarJogador();
  renderizarMissoes();
}

function moverMissao(id, direcao) {
  const i = jogador.missoes.findIndex((m) => m.id === id);
  const j = i + direcao;
  if (j < 0 || j >= jogador.missoes.length) return;
  [jogador.missoes[i], jogador.missoes[j]] = [jogador.missoes[j], jogador.missoes[i]];
  salvarJogador();
  renderizarMissoes();
}


// ─── NOME DO JOGADOR ────────────────────────────────────────

function pedirNome() {
  const nome = prompt("Qual o nome do Jogador?", jogador.nome || "");
  if (nome && nome.trim()) {
    jogador.nome = nome.trim().slice(0, 20);
    salvarJogador();
    renderizar();
  }
}

document.getElementById("nomeJogador").addEventListener("click", pedirNome);


// ─── MENSAGEM DE FEEDBACK ────────────────────────────────────

let timerMensagem = null;

function mostrarMensagem(texto, tipo = "xp", duracao = 3000) {
  const el = document.getElementById("mensagem");
  el.textContent = texto;
  el.className   = "mensagem " + tipo;
  el.classList.add("visivel");

  clearTimeout(timerMensagem);
  timerMensagem = setTimeout(() => el.classList.remove("visivel"), duracao);
}


// ─── CONTA E LOGIN ──────────────────────────────────────────

let token     = localStorage.getItem("system_token");
let modoConta = "entrar";   // "entrar" | "criar"

async function api(metodo, caminho, corpo) {
  let r;
  try {
    r = await fetch(caminho, {
      method: metodo,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch (e) {
    throw new Error("Não consegui falar com o servidor. O server.py está rodando?");
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    const erro = new Error(dados.erro || "Algo deu errado.");
    erro.status = r.status;
    throw erro;
  }
  return dados;
}

const erroLogin = (texto) => { document.getElementById("erroLogin").textContent = texto; };

function trocarModo(modo) {
  modoConta = modo;
  const criar = modo === "criar";
  document.getElementById("abaEntrar").classList.toggle("ativa", !criar);
  document.getElementById("abaCriar").classList.toggle("ativa", criar);
  document.getElementById("campoSenha2").hidden = !criar;
  document.getElementById("avisoLocal").hidden  = !(criar && localStorage.getItem(CHAVE));
  document.getElementById("btnLogin").textContent = criar ? "Criar conta" : "Entrar no sistema";
  document.getElementById("lSenha").autocomplete  = criar ? "new-password" : "current-password";
  erroLogin("");
}

async function enviarLogin(evento) {
  evento.preventDefault();
  const criar = modoConta === "criar";
  const nome  = document.getElementById("lNome").value.trim();
  const senha = document.getElementById("lSenha").value;

  if (!/^[A-Za-z0-9_]{3,20}$/.test(nome)) return erroLogin("Nome: 3 a 20 letras, números ou _.");
  if (senha.length < 6)                    return erroLogin("A senha precisa de pelo menos 6 caracteres.");
  if (criar && senha !== document.getElementById("lSenha2").value) return erroLogin("As senhas não são iguais.");

  const corpo = { nome, senha };
  let importou = false;
  if (criar && document.getElementById("chkImportar").checked) {
    // leva o progresso antigo deste navegador para a conta nova (só se o jogador marcou)
    try {
      corpo.estado = JSON.parse(localStorage.getItem(CHAVE));
      importou = !!corpo.estado;
    } catch (e) { /* sem save local */ }
  }

  const btn = document.getElementById("btnLogin");
  btn.disabled = true;
  erroLogin("");
  try {
    const r = await api("POST", criar ? "/api/registrar" : "/api/entrar", corpo);
    token = r.token;
    localStorage.setItem("system_token", token);
    if (importou) localStorage.removeItem(CHAVE);   // importa uma vez só
    iniciar(r.estado, r.nome);
    mostrarMensagem(criar ? `⚔ Jogador ${r.nome} registrado. Bem-vindo!` : `⚔ Bem-vindo de volta, ${r.nome}.`, "levelup");
  } catch (e) {
    erroLogin(e.message);
  } finally {
    btn.disabled = false;
  }
}

// Entra no jogo com o estado vindo do servidor (null = conta nova)
function iniciar(estado, nomeConta) {
  jogador = estado ? hidratar(estado) : { ...estadoInicial(), nome: nomeConta };
  if (!jogador.nome) jogador.nome = nomeConta;

  checarVirada();
  if (jogador.hoje.length === 0) jogador.hoje = sortearHoje();
  salvarJogador();

  document.body.classList.add("logado");
  renderizar();
}

async function sair() {
  try { await api("POST", "/api/sair"); } catch (e) { /* sai mesmo assim */ }
  localStorage.removeItem("system_token");
  location.reload();
}

function digitarSubtitulo() {
  const el    = document.getElementById("loginSubtitulo");
  const texto = "Um Jogador foi detectado. Identifique-se.";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = texto; return; }
  let i = 0;
  const t = setInterval(() => {
    el.textContent = texto.slice(0, ++i);
    if (i >= texto.length) clearInterval(t);
  }, 45);
}

async function iniciarApp() {
  trocarModo("entrar");
  digitarSubtitulo();
  if (!token) return;
  try {
    const r = await api("GET", "/api/estado");
    iniciar(r.estado, r.nome);
  } catch (e) {
    if (e.status === 401) { token = null; localStorage.removeItem("system_token"); }
    else erroLogin(e.message);
  }
}


// ─── INICIALIZAÇÃO ───────────────────────────────────────────

iniciarApp();
