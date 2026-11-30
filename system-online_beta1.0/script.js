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
// O "id" é a identidade da missão: pode reordenar à vontade,
// mas NÃO mude o id de uma missão que já tem progresso salvo.

const MISSOES = [
  { id: "flexoes",   icone: "💪", texto: "Fazer 20 flexões",     xp: 20, atributo: "forca" },
  { id: "correr",    icone: "🏃", texto: "Correr 3 quilômetros", xp: 30, atributo: "agi"   },
  { id: "estudar",   icone: "📚", texto: "Estudar 1 hora",       xp: 25, atributo: "intel" },
  { id: "programar", icone: "💻", texto: "Praticar programação", xp: 40, atributo: "intel" },
  { id: "meditar",   icone: "🧘", texto: "Meditar 15 minutos",   xp: 15, atributo: null    },
  { id: "agua",      icone: "💧", texto: "Beber 2L de água",     xp: 10, atributo: null    },
];


// ─── ESTADO ─────────────────────────────────────────────────

const CHAVE = "system_online_v2";

let jogador = carregarJogador();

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
    dia:    hojeISO(),
    concluidas: {},          // { idDaMissao: true } — só do dia atual
  };
}

function carregarJogador() {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo) return { ...estadoInicial(), ...JSON.parse(salvo) };
  } catch (e) { /* dados corrompidos: começa do zero */ }
  return estadoInicial();
}

function salvarJogador() {
  localStorage.setItem(CHAVE, JSON.stringify(jogador));
}

function resetarJogador() {
  if (!confirm("Resetar o progresso? Isso apaga tudo!")) return;
  const nome = jogador.nome;
  jogador = estadoInicial();
  jogador.nome = nome;
  salvarJogador();
  renderizar();
  mostrarMensagem("💀 Progresso resetado. Hora de recomeçar!", "reset");
}


// ─── REGRAS ─────────────────────────────────────────────────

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

  const missao = MISSOES.find((m) => m.id === id);
  if (!missao) return;

  jogador.concluidas[id] = true;
  jogador.xp += missao.xp;
  if (missao.atributo) jogador[missao.atributo] += 1;

  // Completou todas? Ganha +1 de streak e bônus de XP
  let bonus = 0;
  const tudoFeito = MISSOES.every((m) => jogador.concluidas[m.id]);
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

  const feitasOntem = MISSOES.filter((m) => jogador.concluidas[m.id]).length;
  const faltouOntem = MISSOES.length - feitasOntem;
  const faltaTotal  = faltouOntem + (diasPassados - 1) * MISSOES.length;

  let aviso = null;
  if (faltaTotal > 0) {
    const perda = Math.min(jogador.xp, faltaTotal * CONFIG.penalidadePorMissao);
    jogador.xp -= perda;          // XP nunca fica negativo, nível nunca cai
    jogador.streak = 0;
    aviso = `⚠ PENALIDADE: ${faltaTotal} missão(ões) não cumprida(s). −${perda} XP e sequência perdida.`;
  }

  jogador.concluidas = {};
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

function renderizarMissoes() {
  document.getElementById("listaMissoes").innerHTML = MISSOES.map((missao) => {
    const concluida = !!jogador.concluidas[missao.id];

    return `
      <div class="missao ${concluida ? "concluida" : ""}">
        <div class="missao-info">
          <span class="missao-icone">${missao.icone}</span>
          <div>
            <p class="missao-texto">${missao.texto}</p>
            <p class="missao-xp">+${missao.xp} XP${missao.atributo ? " · +" + nomeAtributo(missao.atributo) : ""}</p>
          </div>
        </div>
        <button onclick="completarMissao('${missao.id}')" ${concluida ? "disabled" : ""}>
          ${concluida ? "✓ Feito" : "Completar"}
        </button>
      </div>
    `;
  }).join("");
}

function nomeAtributo(chave) {
  return { forca: "Força", intel: "Inteligência", agi: "Agilidade" }[chave] || chave;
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


// ─── INICIALIZAÇÃO ───────────────────────────────────────────

checarVirada();
if (!jogador.nome) pedirNome();
renderizar();
