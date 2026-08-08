// ============================================================
//  SYSTEM ONLINE — script.js
//  Fique à vontade para editar qualquer valor aqui!
// ============================================================


// ─── CONFIGURAÇÕES ──────────────────────────────────────────
// Mexa aqui para ajustar o balanceamento do jogo

const CONFIG = {
  xpPorNivel:   100,   // XP necessário para subir de nível
  forcaInicial: 10,    // atributo inicial
  intelInicial: 10,
  agiInicial:   10,
  bonusAtributo: 2,    // pontos ganhos por nível em cada atributo
};


// ─── MISSÕES ────────────────────────────────────────────────
// Adicione, remova ou edite missões aqui
// Cada missão: { icone, texto, xp, atributo }
// atributo: "forca" | "intel" | "agi" | null (sem bônus de atributo)

const MISSOES = [
  { icone: "💪", texto: "Fazer 20 flexões",      xp: 20, atributo: "forca" },
  { icone: "🏃", texto: "Correr 3 quilômetros",  xp: 30, atributo: "agi"   },
  { icone: "📚", texto: "Estudar 1 hora",         xp: 25, atributo: "intel" },
  { icone: "💻", texto: "Praticar programação",   xp: 40, atributo: "intel" },
  { icone: "🧘", texto: "Meditar 15 minutos",     xp: 15, atributo: null    },
  { icone: "💧", texto: "Beber 2L de água",       xp: 10, atributo: null    },
];


// ─── ESTADO DO JOGADOR ─────────────────────────────────────
// Aqui fica o estado atual, salvo no localStorage

let jogador = carregarJogador();

function estadoInicial() {
  return {
    nome:  "Welisson",
    nivel: 1,
    xp:    0,
    forca: CONFIG.forcaInicial,
    intel: CONFIG.intelInicial,
    agi:   CONFIG.agiInicial,
    missoesConcluidas: new Array(MISSOES.length).fill(false),
  };
}

function carregarJogador() {
  const salvo = localStorage.getItem("system_online_jogador");
  if (!salvo) return estadoInicial();

  const dados = JSON.parse(salvo);
  // garante que missoesConcluidas tem o tamanho correto se missões foram adicionadas
  if (!dados.missoesConcluidas || dados.missoesConcluidas.length !== MISSOES.length) {
    dados.missoesConcluidas = new Array(MISSOES.length).fill(false);
  }
  return dados;
}

function salvarJogador() {
  localStorage.setItem("system_online_jogador", JSON.stringify(jogador));
}

function resetarJogador() {
  if (!confirm("Resetar o progresso? Isso apaga tudo!")) return;
  jogador = estadoInicial();
  salvarJogador();
  renderizar();
  mostrarMensagem("💀 Progresso resetado. Hora de recomeçar!", "reset");
}


// ─── LÓGICA DAS MISSÕES ─────────────────────────────────────

function completarMissao(index) {
  if (jogador.missoesConcluidas[index]) return; // já concluída hoje

  const missao = MISSOES[index];
  jogador.xp += missao.xp;
  jogador.missoesConcluidas[index] = true;

  // bônus de atributo específico da missão
  if (missao.atributo) {
    jogador[missao.atributo] += 1;
  }

  // verifica level up (pode subir vários níveis de uma vez)
  let levelUp = false;
  while (jogador.xp >= CONFIG.xpPorNivel) {
    jogador.xp    -= CONFIG.xpPorNivel;
    jogador.nivel += 1;
    jogador.forca += CONFIG.bonusAtributo;
    jogador.intel += CONFIG.bonusAtributo;
    jogador.agi   += CONFIG.bonusAtributo;
    levelUp = true;
  }

  salvarJogador();
  renderizar();

  if (levelUp) {
    mostrarMensagem(`🔥 LEVEL UP! Nível ${jogador.nivel} alcançado!`, "levelup");
  } else {
    mostrarMensagem(`⚔ ${missao.icone} +${missao.xp} XP — ${missao.texto}`, "xp");
  }
}

// Reset diário das missões (checa se é um novo dia)
function checarResetDiario() {
  const hoje       = new Date().toDateString();
  const ultimoDia  = localStorage.getItem("system_online_dia");

  if (ultimoDia !== hoje) {
    jogador.missoesConcluidas = new Array(MISSOES.length).fill(false);
    localStorage.setItem("system_online_dia", hoje);
    salvarJogador();
  }
}


// ─── RENDERIZAÇÃO ───────────────────────────────────────────
// Atualiza a tela inteira com os dados do jogador

function renderizar() {
  // Header
  document.getElementById("nomeJogador").textContent = jogador.nome;
  document.getElementById("nivel").textContent       = jogador.nivel;
  document.getElementById("xpTexto").textContent     = jogador.xp;
  document.getElementById("xpMax").textContent       = CONFIG.xpPorNivel;
  document.getElementById("xpBarra").style.width     = (jogador.xp / CONFIG.xpPorNivel * 100) + "%";

  // Atributos
  document.getElementById("forca").textContent = jogador.forca;
  document.getElementById("intel").textContent = jogador.intel;
  document.getElementById("agi").textContent   = jogador.agi;

  // Missões
  renderizarMissoes();
}

function renderizarMissoes() {
  const container = document.getElementById("listaMissoes");

  container.innerHTML = MISSOES.map((missao, i) => {
    const concluida = jogador.missoesConcluidas[i];

    return `
      <div class="missao ${concluida ? "concluida" : ""}">
        <div class="missao-info">
          <span class="missao-icone">${missao.icone}</span>
          <div>
            <p class="missao-texto">${missao.texto}</p>
            <p class="missao-xp">+${missao.xp} XP${missao.atributo ? " · +" + nomeAtributo(missao.atributo) : ""}</p>
          </div>
        </div>
        <button
          onclick="completarMissao(${i})"
          ${concluida ? "disabled" : ""}
        >
          ${concluida ? "✓ Feito" : "Completar"}
        </button>
      </div>
    `;
  }).join("");
}

// converte chave interna → nome amigável para exibição
function nomeAtributo(chave) {
  return { forca: "Força", intel: "Inteligência", agi: "Agilidade" }[chave] || chave;
}


// ─── MENSAGEM DE FEEDBACK ────────────────────────────────────

let timerMensagem = null;

function mostrarMensagem(texto, tipo = "xp") {
  const el = document.getElementById("mensagem");
  el.textContent = texto;
  el.className   = "mensagem " + tipo;
  el.classList.add("visivel");

  clearTimeout(timerMensagem);
  timerMensagem = setTimeout(() => el.classList.remove("visivel"), 3000);
}


// ─── INICIALIZAÇÃO ───────────────────────────────────────────

checarResetDiario();
renderizar();
