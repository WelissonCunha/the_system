// ============================================================
//  THE SYSTEM — script.js (v4)
//  O servidor guarda e valida o jogo (regras.py).
//  Aqui só mostramos a tela e pedimos ações ao servidor.
// ============================================================

const XP_BASE = 100;   // só para desenhar a barra; quem manda é o servidor
const RANKS = [
  { nivel: 50, rank: "S" }, { nivel: 35, rank: "A" }, { nivel: 20, rank: "B" },
  { nivel: 10, rank: "C" }, { nivel: 5,  rank: "D" }, { nivel: 1,  rank: "E" },
];

let jogador    = null;
let token      = localStorage.getItem("system_token");
let modoConta  = "entrar";   // "entrar" | "criar"
let modoEdicao = false;
let editandoId = null;

const rankDoNivel   = (nivel) => RANKS.find((r) => nivel >= r.nivel).rank;
const nomeAtributo  = (chave) => ({ forca: "Força", intel: "Inteligência", agi: "Agilidade" }[chave] || chave);
const missoesDeHoje = () => jogador.missoes.filter((m) => jogador.hoje.includes(m.id));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));


// ─── COMUNICAÇÃO COM O SERVIDOR ─────────────────────────────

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

// Pede uma ação ao servidor e redesenha com o estado que ele devolver
async function acao(caminho, corpo = {}) {
  try {
    const r = await api("POST", caminho, corpo);
    jogador = r.estado;
    renderizar();
    if (r.aviso) mostrarMensagem(r.aviso, "penalidade", 6000);
    avisarTitulos(r);
    return r;
  } catch (e) {
    if (e.status === 401) return location.reload();
    mostrarMensagem("⚠ " + e.message, "penalidade", 4500);
    return null;
  }
}


// ─── AÇÕES DO JOGO ──────────────────────────────────────────

async function completarMissao(id) {
  const r = await acao("/api/completar", { id });
  if (!r) return;
  const ev = r.evento;
  if (ev.tipo === "dungeon") {
    mostrarMensagem(`🏰 DUNGEON CONQUISTADA: ${ev.dungeon.nome}! +${ev.dungeon.xp} XP`, "levelup", 4500);
  } else if (ev.tipo === "levelup") {
    mostrarMensagem(`🔥 LEVEL UP! Nível ${jogador.nivel} — Rank ${rankDoNivel(jogador.nivel)}`, "levelup");
  } else if (ev.tipo === "streak") {
    mostrarMensagem(`🏆 Todas as missões! Sequência ${jogador.streak} · +${ev.bonus} XP de bônus`, "levelup");
  } else {
    mostrarMensagem(`⚔ ${ev.icone} +${ev.xp} XP — ${ev.texto}`, "xp");
  }
}

async function resetarJogador() {
  if (!confirm("Resetar o progresso? Isso apaga nível, XP e atributos!")) return;
  if (await acao("/api/resetar")) mostrarMensagem("💀 Progresso resetado. Hora de recomeçar!", "reset");
}

async function pedirNome() {
  if (!jogador) return;
  const nome = prompt("Qual o nome do Jogador?", jogador.nome);
  if (nome && nome.trim()) await acao("/api/nome", { nome });
}


// ─── RENDERIZAÇÃO ───────────────────────────────────────────

function renderizar() {
  const xpMax = XP_BASE * jogador.nivel;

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
  renderizarEvolucao();
  renderizarExtras();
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
      return `
        <div class="missao">
          ${info}
          <div class="acoes">
            <button onclick="moverMissao('${missao.id}', -1)" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
            <button onclick="moverMissao('${missao.id}', 1)" ${i === lista.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button>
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


// ─── EDITOR DE MISSÕES ──────────────────────────────────────

function alternarEdicao() {
  modoEdicao = !modoEdicao;
  fecharFormulario();
  document.getElementById("btnEditar").textContent = modoEdicao ? "✓ Concluir" : "✎ Editar";
  document.getElementById("btnNova").hidden = !modoEdicao;
  renderizarMissoes();
}

function abrirFormulario(id = null) {
  editandoId = id;
  const m = id ? jogador.missoes.find((x) => x.id === id)
               : { icone: "", texto: "", xp: 20, atributo: "", fixa: false };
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

async function salvarMissao(evento) {
  evento.preventDefault();
  const r = await acao("/api/missoes", {
    id:       editandoId,
    icone:    document.getElementById("fIcone").value,
    texto:    document.getElementById("fTexto").value,
    xp:       document.getElementById("fXp").value,
    atributo: document.getElementById("fAtributo").value,
    fixa:     document.getElementById("fFixa").checked,
  });
  if (r) { fecharFormulario(); mostrarMensagem("✓ Missão salva.", "xp"); }
}

async function removerMissao(id) {
  if (confirm("Apagar esta missão?")) await acao("/api/missoes/apagar", { id });
}

const moverMissao = (id, direcao) => acao("/api/missoes/mover", { id, direcao });


// ─── EVOLUÇÃO (histórico e gráfico) ─────────────────────────

const SERIES = [
  { chave: "forca", nome: "Força",        cor: "#fb923c", tracejado: "" },
  { chave: "intel", nome: "Inteligência", cor: "#a855f7", tracejado: "6 4" },
  { chave: "agi",   nome: "Agilidade",    cor: "#00eaff", tracejado: "2 4" },
];

const isoData  = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const paraData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
const dataBR   = (iso) => iso.split("-").reverse().join("/");

function graficoAtributos(dias) {
  const pts = dias.slice(-30);
  if (pts.length < 2) return '<p class="vazio">O gráfico aparece a partir do segundo dia de jogo.</p>';

  const L = 320, A = 150, ml = 30, mr = 10, mt = 10, mb = 20;
  const valores = pts.flatMap((d) => SERIES.map((s) => d[s.chave]));
  const lo = Math.max(0, Math.min(...valores) - 2);
  const hi = Math.max(...valores) + 2;
  const x = (i) => ml + (i / (pts.length - 1)) * (L - ml - mr);
  const y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (A - mt - mb);

  const grade = [lo, (lo + hi) / 2, hi].map((v) => `
    <line x1="${ml}" x2="${L - mr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--cor-borda)" stroke-width="1"/>
    <text x="${ml - 5}" y="${y(v) + 3}" text-anchor="end" font-size="9" fill="var(--cor-texto-dim)">${Math.round(v)}</text>`).join("");

  const linhas = SERIES.map((s) => {
    const p = pts.map((d, i) => `${x(i).toFixed(1)},${y(d[s.chave]).toFixed(1)}`).join(" ");
    const ult = pts.length - 1;
    return `<polyline points="${p}" fill="none" stroke="${s.cor}" stroke-width="2" stroke-dasharray="${s.tracejado}" stroke-linejoin="round"/>
            <circle cx="${x(ult)}" cy="${y(pts[ult][s.chave])}" r="3" fill="${s.cor}"/>`;
  }).join("");

  const resumo = SERIES.map((s) => `${s.nome} ${pts[0][s.chave]} para ${pts[pts.length - 1][s.chave]}`).join(", ");
  const legenda = SERIES.map((s) =>
    `<span class="leg"><i style="background:${s.cor}"></i>${s.nome} <b>${pts[pts.length - 1][s.chave]}</b></span>`).join("");

  return `
    <svg class="grafico" viewBox="0 0 ${L} ${A}" role="img" aria-label="Evolução dos atributos: ${resumo}">
      ${grade}${linhas}
      <text x="${ml}" y="${A - 4}" font-size="9" fill="var(--cor-texto-dim)">${dataBR(pts[0].dia).slice(0, 5)}</text>
      <text x="${L - mr}" y="${A - 4}" text-anchor="end" font-size="9" fill="var(--cor-texto-dim)">${dataBR(pts[pts.length - 1].dia).slice(0, 5)}</text>
    </svg>
    <div class="legenda">${legenda}</div>`;
}

function calendarioDias(dias, hoje) {
  const porDia = Object.fromEntries(dias.map((d) => [d.dia, d]));
  const fim = paraData(hoje);
  let celulas = "";
  for (let i = 27; i >= 0; i--) {
    const dt = new Date(fim);
    dt.setDate(dt.getDate() - i);
    const iso = isoData(dt), d = porDia[iso];
    let estado = "vazio", dica = "sem registro";
    if (d && d.total > 0) {
      const p = d.feitas / d.total;
      estado = p >= 1 ? "cheio" : p > 0 ? "parcial" : "falhou";
      dica = `${d.feitas}/${d.total} missões`;
    }
    const rotulo = `${dataBR(iso)}: ${dica}`;
    celulas += `<div class="dia ${estado}${iso === hoje ? " hoje" : ""}" title="${rotulo}" aria-label="${rotulo}"></div>`;
  }
  return `<div class="calendario">${celulas}</div>
    <div class="legenda">
      <span class="leg"><i class="dia cheio"></i>completo</span>
      <span class="leg"><i class="dia parcial"></i>parcial</span>
      <span class="leg"><i class="dia falhou"></i>nada feito</span>
    </div>`;
}

function renderizarEvolucao() {
  const doDia  = missoesDeHoje();
  const feitas = doDia.filter((m) => jogador.concluidas[m.id]).length;
  const hoje   = { dia: jogador.dia, feitas, total: doDia.length,
                   forca: jogador.forca, intel: jogador.intel, agi: jogador.agi, nivel: jogador.nivel };
  const dias   = [...jogador.historico, hoje];

  const completos = jogador.historico.filter((d) => d.total > 0 && d.feitas >= d.total).length
                  + (doDia.length > 0 && feitas >= doDia.length ? 1 : 0);
  const recentes  = jogador.historico.slice(-30);
  const totalRec  = recentes.reduce((s, d) => s + d.total, 0);
  const taxa      = totalRec ? Math.round(recentes.reduce((s, d) => s + d.feitas, 0) / totalRec * 100) + "%" : "—";

  const stat = (valor, nome) => `<div class="stat"><span class="stat-valor">${valor}</span><span class="stat-nome">${nome}</span></div>`;

  document.getElementById("evolucao").innerHTML = `
    <div class="stats">
      ${stat(completos, "Dias completos")}
      ${stat(jogador.melhorStreak + " 🔥", "Melhor sequência")}
      ${stat(taxa, "Taxa em 30 dias")}
    </div>
    <p class="evo-sub">Atributos</p>
    ${graficoAtributos(dias)}
    <p class="evo-sub">Últimos 28 dias</p>
    ${calendarioDias(dias, jogador.dia)}`;
}


// ─── SURPRESA, DUNGEON E TÍTULOS ────────────────────────────

let catalogo = [];   // lista de títulos (id, nome, desc), enviada pelo servidor

function renderizarExtras() {
  // título equipado
  const equipado = catalogo.find((t) => t.id === jogador.titulo);
  document.getElementById("tituloAtual").textContent = equipado ? `« ${equipado.nome} »` : "";

  // missão surpresa
  const s = jogador.surpresa;
  document.getElementById("cardSurpresa").hidden = !s;
  if (s) {
    document.getElementById("surpresa").innerHTML = `
      <div class="missao ${s.feita ? "concluida" : ""}">
        <div class="missao-info">
          <span class="missao-icone">${esc(s.icone)}</span>
          <div>
            <p class="missao-texto">${esc(s.texto)}</p>
            <p class="missao-xp">+${s.xp} XP${s.atributo ? " · bônus em " + nomeAtributo(s.atributo) : ""} · some à meia-noite, sem penalidade</p>
          </div>
        </div>
        <button onclick="completarSurpresa()" ${s.feita ? "disabled" : ""}>${s.feita ? "✓ Feito" : "Aceitar"}</button>
      </div>`;
  }

  // dungeon da semana
  const d     = jogador.dungeon;
  const resta = 6 - ((paraData(jogador.dia).getDay() + 6) % 7);   // dias até domingo
  const pct   = d.concluida ? 100 : Math.min(100, d.progresso / d.meta * 100);
  const fim   = d.concluida ? "nova dungeon na segunda" : resta === 0 ? "fecha hoje" : `fecha em ${resta} dia(s)`;
  document.getElementById("dungeon").innerHTML = `
    <p class="dungeon-nome">${esc(d.nome)} <span class="rank-dungeon">Rank ${rankDoNivel(jogador.nivel)}</span></p>
    <p class="dungeon-desc">${esc(d.desc)}</p>
    <div class="xp-wrap">
      <div class="xp-label"><span>${d.concluida ? "✓ Dungeon conquistada" : "Progresso"}</span><span>${d.progresso} / ${d.meta}</span></div>
      <div class="xp-trilha"><div class="xp-preenchimento" style="width: ${pct}%"></div></div>
    </div>
    <p class="dungeon-rec">Recompensa: +${d.xp} XP e bônus ${d.atributo ? "em " + nomeAtributo(d.atributo) : "em todos os atributos"} · ${fim}</p>`;

  // títulos
  document.getElementById("titulos").innerHTML =
    `<p class="evo-sub">${jogador.titulos.length} de ${catalogo.length} desbloqueados</p>` +
    catalogo.map((t) => {
      const tem = jogador.titulos.includes(t.id), atual = jogador.titulo === t.id;
      return `
        <div class="titulo-item ${tem ? "" : "bloqueado"}">
          <div>
            <p class="titulo-nome">${tem ? "" : "🔒 "}${esc(t.nome)}</p>
            <p class="missao-xp">${esc(t.desc)}</p>
          </div>
          ${tem ? `<button onclick="equiparTitulo('${t.id}')" ${atual ? "disabled" : ""}>${atual ? "Equipado" : "Equipar"}</button>` : ""}
        </div>`;
    }).join("");
}

async function completarSurpresa() {
  const r = await acao("/api/surpresa");
  if (!r) return;
  const ev = r.evento;
  mostrarMensagem(ev.subiu ? `🔥 LEVEL UP! Nível ${jogador.nivel} — Rank ${rankDoNivel(jogador.nivel)}`
                           : `⚠ ${ev.icone} Missão surpresa cumprida! +${ev.xp} XP`, "levelup");
}

const equiparTitulo = (id) => acao("/api/titulo", { id });

function avisarTitulos(r) {
  const nomes = (r.titulosNovos || []).map((id) => (catalogo.find((t) => t.id === id) || {}).nome).filter(Boolean);
  if (nomes.length) setTimeout(() => mostrarMensagem(`🎖 Novo título: ${nomes.join(", ")}`, "levelup", 4000), 3200);
}


// ─── MENSAGEM DE FEEDBACK ────────────────────────────────────

let timerMensagem = null;

function mostrarMensagem(texto, tipo = "xp", duracao = 3000) {
  const el = document.getElementById("mensagem");
  el.textContent = texto;
  el.className   = "mensagem " + tipo + " visivel";
  clearTimeout(timerMensagem);
  timerMensagem = setTimeout(() => el.classList.remove("visivel"), duracao);
}


// ─── LOGIN ──────────────────────────────────────────────────

const erroLogin = (texto) => { document.getElementById("erroLogin").textContent = texto; };

function trocarModo(modo) {
  modoConta = modo;
  const criar = modo === "criar";
  document.getElementById("abaEntrar").classList.toggle("ativa", !criar);
  document.getElementById("abaCriar").classList.toggle("ativa", criar);
  document.getElementById("campoSenha2").hidden  = !criar;
  document.getElementById("campoConvite").hidden = !criar;
  document.getElementById("btnLogin").textContent = criar ? "Criar conta" : "Entrar no sistema";
  document.getElementById("lSenha").autocomplete  = criar ? "new-password" : "current-password";
  erroLogin("");
}

async function enviarLogin(evento) {
  evento.preventDefault();
  const criar  = modoConta === "criar";
  const nome   = document.getElementById("lNome").value.trim();
  const senha  = document.getElementById("lSenha").value;

  if (!/^[A-Za-z0-9_]{3,20}$/.test(nome)) return erroLogin("Nome: 3 a 20 letras, números ou _.");
  if (senha.length < 6)                    return erroLogin("A senha precisa de pelo menos 6 caracteres.");
  if (criar && senha !== document.getElementById("lSenha2").value) return erroLogin("As senhas não são iguais.");

  const corpo = { nome, senha };
  if (criar) corpo.convite = document.getElementById("lConvite").value;

  const btn = document.getElementById("btnLogin");
  btn.disabled = true;
  erroLogin("");
  try {
    const r = await api("POST", criar ? "/api/registrar" : "/api/entrar", corpo);
    token = r.token;
    localStorage.setItem("system_token", token);
    iniciar(r);
    if (!r.aviso) mostrarMensagem(criar ? `⚔ Jogador ${r.nome} registrado. Bem-vindo!` : `⚔ Bem-vindo de volta, ${r.nome}.`, "levelup");
  } catch (e) {
    erroLogin(e.message);
  } finally {
    btn.disabled = false;
  }
}

function iniciar(r) {
  jogador = r.estado;
  if (r.catalogo) catalogo = r.catalogo;
  document.body.classList.add("logado");
  renderizar();
  if (r.aviso) mostrarMensagem(r.aviso, "penalidade", 6000);
  avisarTitulos(r);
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


// ─── INICIALIZAÇÃO ───────────────────────────────────────────

async function iniciarApp() {
  document.getElementById("nomeJogador").addEventListener("click", pedirNome);
  trocarModo("entrar");
  digitarSubtitulo();
  if (!token) return;
  try {
    iniciar(await api("GET", "/api/estado"));
  } catch (e) {
    if (e.status === 401) { token = null; localStorage.removeItem("system_token"); }
    else erroLogin(e.message);
  }
}

// ─── PWA: instalar na tela inicial ───────────────────────────
// Service worker e instalação só funcionam em HTTPS ou em localhost.

let pedidoInstalar = null;

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("/sw.js").catch(() => { /* sem service worker, o app segue normal */ });
}

window.addEventListener("beforeinstallprompt", (evento) => {
  evento.preventDefault();
  pedidoInstalar = evento;
  document.getElementById("btnInstalar").hidden = false;
});

window.addEventListener("appinstalled", () => {
  pedidoInstalar = null;
  document.getElementById("btnInstalar").hidden = true;
});

async function instalarApp() {
  if (!pedidoInstalar) return;
  pedidoInstalar.prompt();
  await pedidoInstalar.userChoice;
  pedidoInstalar = null;
  document.getElementById("btnInstalar").hidden = true;
}

iniciarApp();
