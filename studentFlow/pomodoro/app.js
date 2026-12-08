const URLS = {
  usuario: "../BD_datos/config/usuario.json",
  sesiones: "../BD_datos/estudio/pomodoro-sesiones.json",
  tareas: "../BD_datos/tareas/tareas.json",
  materias: "../BD_datos/materias/materias.json",
};
const KEYS = {
  config: "studentflow.pomodoro.config",
  sesiones: "studentflow.pomodoro.sesiones",
  timer: "studentflow.pomodoro.timer",
  tareas: "studentflow.tareas",
  materias: "studentflow.materias",
};
const MODES = {
  enfoque: { label: "Enfoque", tipo: "enfoque", chip: ["chip--purple", "Enfoque"] },
  corto: { label: "Descanso corto", tipo: "descanso_corto", chip: ["chip--green", "Descanso corto"] },
  largo: { label: "Descanso largo", tipo: "descanso_largo", chip: ["chip--teal", "Descanso largo"] },
};
const LIMITS = { enfoque: [1, 120], corto: [1, 60], largo: [1, 90], ciclos: [1, 12] };

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const fmtTime = (s) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const todayStr = () => stamp(new Date()).slice(0, 10);

const state = {
  config: { enfoque: 25, corto: 5, largo: 15, ciclos: 4, metaHoras: 2, sonido: true },
  sesiones: [], tareas: [], materias: [],
  mode: "enfoque", cycle: 1, running: false, remaining: 25 * 60, endTs: 0, tickId: null, showAll: false,
};
let audioCtx = null;

init();

async function init() {
  try {
    const [usuario, sesionesJson, tareas, materias] = await Promise.all([
      fetchJson(URLS.usuario), fetchJson(URLS.sesiones), loadStored(KEYS.tareas, URLS.tareas), loadStored(KEYS.materias, URLS.materias),
    ]);
    state.tareas = tareas;
    state.materias = materias;
    state.config = { ...state.config, ...configFromUser(usuario), ...readStored(KEYS.config, {}) };
    state.sesiones = readStored(KEYS.sesiones, null) ?? seedSesiones(sesionesJson);
    saveSesiones();
    fillControls();
    bindEvents();
    restoreTimer();
    renderAll();
  } catch (error) {
    console.error(error);
    $("timer-msg").textContent = "No se pudieron cargar los datos. Ejecuta el proyecto desde un servidor local (Live Server).";
  }
}

/* ---------- Datos ---------- */
async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudo cargar " + url);
  return res.json();
}
function readStored(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
}
async function loadStored(key, url) {
  const stored = readStored(key, null);
  if (stored) return stored;
  const data = await fetchJson(url);
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}
function configFromUser(u) {
  const c = u?.configuracion || {};
  return { enfoque: c.duracionPomodoro, corto: c.descansoCorto, largo: c.descansoLargo, ciclos: c.ciclosParaDescansoLargo };
}
function seedSesiones(json) { // convierte las sesiones del JSON al formato por fase que usa la pantalla
  return json.map((s) => ({
    id: s.id, tipo: "enfoque", fechaInicio: s.fechaInicio, minutos: s.minutosEnfoque,
    ciclo: s.ciclosCompletados, ciclos: state.config.ciclos, tareaId: s.tareaId ?? null, materiaId: s.materiaId ?? null,
  }));
}
const saveConfig = () => localStorage.setItem(KEYS.config, JSON.stringify(state.config));
const saveSesiones = () => localStorage.setItem(KEYS.sesiones, JSON.stringify(state.sesiones));
const materiaDe = (id) => state.materias.find((m) => m.id === id);
const tareaDe = (id) => state.tareas.find((t) => t.id === id);
const totalSeconds = (mode = state.mode) => state.config[mode] * 60;

/* ---------- Controles ---------- */
function fillControls() {
  $("cfg-enfoque").value = state.config.enfoque;
  $("cfg-corto").value = state.config.corto;
  $("cfg-largo").value = state.config.largo;
  $("cfg-ciclos").value = state.config.ciclos;
  $("sound-toggle").checked = state.config.sonido;
  const pendientes = state.tareas.filter((t) => t.estado !== "entregada");
  $("pomo-tarea").innerHTML = '<option value="">Sin tarea (enfoque libre)</option>' +
    pendientes.map((t) => `<option value="${t.id}">${esc(t.titulo)}</option>`).join("");
  const saved = readStored(KEYS.timer, {}).tareaId;
  if (saved && pendientes.some((t) => t.id === saved)) $("pomo-tarea").value = String(saved);
  renderChip();
}

function bindEvents() {
  $("btn-start").addEventListener("click", start);
  $("btn-pause").addEventListener("click", pause);
  $("btn-reset").addEventListener("click", reset);
  document.querySelector(".timer-card .tabs").addEventListener("click", (e) => {
    const tab = e.target.closest("[data-mode]");
    if (!tab || tab.dataset.mode === state.mode) return;
    if (state.running && !window.confirm("El temporizador está en marcha. ¿Cambiar de modo y reiniciarlo?")) return;
    setMode(tab.dataset.mode);
  });
  [["cfg-enfoque", "enfoque"], ["cfg-corto", "corto"], ["cfg-largo", "largo"], ["cfg-ciclos", "ciclos"]].forEach(([id, key]) =>
    $(id).addEventListener("change", () => onConfigChange(id, key)));
  $("sound-toggle").addEventListener("change", (e) => { state.config.sonido = e.target.checked; saveConfig(); });
  $("pomo-tarea").addEventListener("change", () => { renderChip(); persistTimer(); });
  $("ses-toggle").addEventListener("click", (e) => {
    e.preventDefault();
    state.showAll = !state.showAll;
    renderSesiones();
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.running) tick(); });
}

function onConfigChange(id, key) {
  const [min, max] = LIMITS[key];
  const value = Math.min(max, Math.max(min, Math.round(Number($(id).value) || state.config[key])));
  $(id).value = value;
  const prevTotal = state.lastTotal;
  state.config[key] = value;
  saveConfig();
  if (!state.running && (state.remaining === prevTotal || state.remaining > totalSeconds())) state.remaining = totalSeconds();
  state.lastTotal = totalSeconds();
  if (state.cycle > state.config.ciclos) state.cycle = state.config.ciclos;
  renderTimer();
  renderSummary();
  persistTimer();
}

/* ---------- Temporizador ---------- */
function setMode(mode, { keepCycle = true } = {}) {
  stopTick();
  state.running = false;
  state.mode = mode;
  state.remaining = totalSeconds(mode);
  state.lastTotal = state.remaining;
  $("timer-msg").textContent = "";
  $("timer-msg").classList.remove("is-done");
  renderTimer();
  persistTimer();
}

function start() {
  if (state.running) return;
  if (state.config.sonido) ensureAudio();
  state.running = true;
  state.endTs = Date.now() + state.remaining * 1000;
  $("timer-msg").textContent = state.mode === "enfoque" ? "Concéntrate. ¡Tú puedes!" : "Tómate un respiro.";
  $("timer-msg").classList.remove("is-done");
  startTick();
  renderTimer();
  persistTimer();
}

function pause() {
  if (!state.running) return;
  state.remaining = Math.max(0, Math.ceil((state.endTs - Date.now()) / 1000));
  state.running = false;
  stopTick();
  $("timer-msg").textContent = "En pausa.";
  renderTimer();
  persistTimer();
}

function reset() {
  stopTick();
  state.running = false;
  state.remaining = totalSeconds();
  $("timer-msg").textContent = "";
  renderTimer();
  persistTimer();
}

const startTick = () => { stopTick(); state.tickId = setInterval(tick, 250); };
const stopTick = () => { if (state.tickId) clearInterval(state.tickId); state.tickId = null; };

function tick() {
  const left = Math.ceil((state.endTs - Date.now()) / 1000);
  if (left <= 0) { complete(); return; }
  if (left !== state.remaining) { state.remaining = left; renderTimer(); }
}

function complete() {
  stopTick();
  const finishedMode = state.mode;
  state.running = false;
  const minutos = state.config[finishedMode];
  const tareaId = finishedMode === "enfoque" ? Number($("pomo-tarea").value) || null : null;
  state.sesiones.push({
    id: state.sesiones.length ? Math.max(...state.sesiones.map((s) => s.id)) + 1 : 1,
    tipo: MODES[finishedMode].tipo,
    fechaInicio: stamp(new Date(Date.now() - minutos * 60000)),
    minutos, ciclo: state.cycle, ciclos: state.config.ciclos,
    tareaId, materiaId: tareaId ? tareaDe(tareaId)?.materiaId ?? null : null,
  });
  saveSesiones();
  if (state.config.sonido) beep();

  let next, msg;
  if (finishedMode === "enfoque") {
    next = state.cycle % state.config.ciclos === 0 ? "largo" : "corto";
    msg = `¡Pomodoro completado! Toca un ${next === "largo" ? "descanso largo" : "descanso corto"}.`;
  } else {
    next = "enfoque";
    state.cycle = finishedMode === "largo" ? 1 : state.cycle + 1;
    msg = "Descanso terminado. ¡A enfocarse de nuevo!";
  }
  setMode(next);
  $("timer-msg").textContent = msg;
  $("timer-msg").classList.add("is-done");
  renderSummary();
  renderSesiones();
}

/* ---------- Persistencia del temporizador (sobrevive a recargar o cambiar de pantalla) ---------- */
function persistTimer() {
  localStorage.setItem(KEYS.timer, JSON.stringify({
    mode: state.mode, cycle: state.cycle, running: state.running, remaining: state.remaining, endTs: state.endTs,
    tareaId: Number($("pomo-tarea").value) || null, savedAt: Date.now(),
  }));
}

function restoreTimer() {
  const t = readStored(KEYS.timer, null);
  state.lastTotal = totalSeconds();
  if (!t || !MODES[t.mode]) { state.remaining = totalSeconds(); return; }
  state.mode = t.mode;
  state.cycle = Math.min(t.cycle || 1, state.config.ciclos);
  state.remaining = Math.min(Math.max(1, t.remaining || totalSeconds()), totalSeconds());
  if (t.running) {
    const left = Math.ceil((t.endTs - Date.now()) / 1000);
    if (left > 0) { state.running = true; state.endTs = t.endTs; state.remaining = left; startTick(); }
    else complete(); // terminó mientras la pantalla estaba cerrada
  }
}

/* ---------- Sonido ---------- */
function ensureAudio() {
  try { audioCtx ||= new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) { audioCtx = null; }
}
function beep() {
  ensureAudio();
  if (!audioCtx) return;
  [0, 0.35, 0.7].forEach((delay) => {
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.frequency.value = 880; osc.type = "sine";
    gain.gain.setValueAtTime(0.0001, audioCtx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + 0.25);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + delay); osc.stop(audioCtx.currentTime + delay + 0.3);
  });
}

/* ---------- Render ---------- */
function renderAll() { renderTimer(); renderSummary(); renderSesiones(); }

function renderTimer() {
  const total = totalSeconds();
  const pct = Math.max(0, Math.min(100, (state.remaining / total) * 100));
  const ring = $("timer-ring");
  ring.style.setProperty("--p", pct + "%");
  ring.classList.toggle("is-break", state.mode !== "enfoque");
  $("timer-display").textContent = fmtTime(state.remaining);
  $("timer-mode").textContent = MODES[state.mode].label;
  $("timer-cycles").textContent = state.mode === "enfoque" ? `${state.cycle} de ${state.config.ciclos} ciclos` : `Tras el ciclo ${state.cycle} de ${state.config.ciclos}`;
  document.querySelectorAll(".timer-card .tab").forEach((t) => t.classList.toggle("is-active", t.dataset.mode === state.mode));
  const paused = !state.running && state.remaining < total;
  $("btn-start").textContent = paused ? "▶ Reanudar" : "▶ Iniciar";
  $("btn-start").disabled = state.running;
  $("btn-pause").disabled = !state.running;
  document.title = state.running ? `${fmtTime(state.remaining)} · ${MODES[state.mode].label} | StudentFlow` : "StudentFlow | Pomodoro";
}

function renderChip() {
  const tarea = tareaDe(Number($("pomo-tarea").value));
  const chip = $("tarea-chip");
  chip.classList.toggle("is-hidden", !tarea);
  if (!tarea) return;
  const m = materiaDe(tarea.materiaId);
  chip.className = "chip";
  chip.textContent = m ? m.nombre : "Sin materia";
  if (m) { chip.style.background = `color-mix(in srgb,${m.color} 20%,white)`; chip.style.color = `color-mix(in srgb,${m.color} 45%,black)`; }
}

function renderSummary() {
  const hoy = state.sesiones.filter((s) => s.fechaInicio.slice(0, 10) === todayStr());
  const enfoque = hoy.filter((s) => s.tipo === "enfoque");
  const minutos = enfoque.reduce((a, s) => a + s.minutos, 0);
  const metaMin = state.config.metaHoras * 60;
  const metaCiclos = Math.max(1, Math.ceil(metaMin / state.config.enfoque));
  const pct = Math.min(100, Math.round((minutos / metaMin) * 100));
  $("sum-focus").textContent = minutos >= 60 ? `${Math.floor(minutos / 60)}h ${pad(minutos % 60)}m` : `${minutos}m`;
  $("sum-cycles").textContent = `${enfoque.length} / ${metaCiclos}`;
  $("sum-long").textContent = hoy.filter((s) => s.tipo === "descanso_largo").length;
  $("sum-pct").textContent = pct + "%";
  $("sum-donut").style.background = `conic-gradient(var(--green) 0 ${pct}%,#e5e7eb 0)`;
  $("sum-goal").textContent = `Meta diaria: ${state.config.metaHoras}h`;
}

function renderSesiones() {
  const sorted = [...state.sesiones].sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio) || b.id - a.id);
  const list = state.showAll ? sorted.slice(0, 50) : sorted.slice(0, 5);
  $("ses-empty").classList.toggle("is-hidden", sorted.length > 0);
  $("ses-toggle").classList.toggle("is-hidden", sorted.length <= 5);
  $("ses-toggle").textContent = state.showAll ? "Ver menos ‹" : "Ver historial completo ›";
  $("sesiones-list").innerHTML = list.map((s) => {
    const [d, h] = s.fechaInicio.split(" ");
    const fecha = d.split("-").reverse().join("/") + " " + h.slice(0, 5);
    const mode = Object.values(MODES).find((m) => m.tipo === s.tipo) || MODES.enfoque;
    const tarea = tareaDe(s.tareaId), mat = materiaDe(s.materiaId);
    const nombre = s.tipo !== "enfoque" ? mode.label : tarea ? `${tarea.titulo}${mat ? ` (${mat.nombre})` : ""}` : mat ? `Enfoque libre (${mat.nombre})` : "Enfoque libre";
    return `<div class="ses-row"><span>${fecha}</span><span>${esc(nombre)}</span><span><i class="chip ${mode.chip[0]}">${mode.chip[1]}</i></span>
      <span>${fmtTime(s.minutos * 60)}</span><span>${s.ciclo} / ${s.ciclos}</span><span class="ok">✓</span></div>`;
  }).join("");
}
