const URLS = {
  eventos: "../BD_datos/agenda/eventos.json",
  bloques: "../BD_datos/agenda/bloques-estudio.json",
  tareas: "../BD_datos/tareas/tareas.json",
  materias: "../BD_datos/materias/materias.json",
  recordatorios: "../BD_datos/tareas/recordatorios.json",
};
const KEYS = {
  eventos: "studentflow.eventos",
  bloques: "studentflow.bloques",
  tareas: "studentflow.tareas",
  materias: "studentflow.materias",
};
const TIPOS = { clase: "Clase", entrega: "Entrega", evento: "Evento", examen: "Examen", estudio: "Bloque de estudio", recordatorio: "Recordatorio" };
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const H0 = 6, H1 = 24, HH = 48; // rango horario y alto por hora (px) de las vistas semana/día

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- Fechas ---------- */
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekStart = (d) => addDays(d, -((d.getDay() + 6) % 7));
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const hhmm = (t) => (t || "").slice(0, 5);

const state = {
  view: "month", cursor: new Date(), selected: iso(new Date()),
  eventos: [], bloques: [], tareas: [], materias: [], recordatorios: [],
  hidden: new Set(), materia: "", texto: "",
};
const today = () => iso(new Date());

init();

async function init() {
  try {
    const [eventos, bloques, tareas, materias, recordatorios] = await Promise.all([
      loadStored(KEYS.eventos, URLS.eventos), loadStored(KEYS.bloques, URLS.bloques),
      loadStored(KEYS.tareas, URLS.tareas), loadStored(KEYS.materias, URLS.materias),
      fetch(URLS.recordatorios).then((r) => (r.ok ? r.json() : [])),
    ]);
    Object.assign(state, { eventos, bloques, tareas, materias, recordatorios });
    fillSelects();
    bindEvents();
    render();
  } catch (error) {
    console.error(error);
    $("cal-view").innerHTML = '<p class="muted">No se pudieron cargar los datos. Ejecuta el proyecto desde un servidor local (Live Server).</p>';
  }
}

async function loadStored(key, url) {
  try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch (e) { /* recarga del JSON */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudo cargar " + url);
  const data = await res.json();
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}
const persist = () => {
  localStorage.setItem(KEYS.eventos, JSON.stringify(state.eventos));
  localStorage.setItem(KEYS.bloques, JSON.stringify(state.bloques));
};

/* ---------- Datos unificados ---------- */
const materiaDe = (id) => state.materias.find((m) => m.id === id);

function buildItems() {
  const items = [];
  state.eventos.forEach((e) => items.push({
    key: "e" + e.id, source: "evento", id: e.id, raw: e,
    tipo: e.tipo === "clase" ? "clase" : e.tipo === "examen" ? "examen" : "evento",
    titulo: e.titulo, descripcion: e.descripcion, fecha: e.fecha, inicio: hhmm(e.horaInicio), fin: hhmm(e.horaFin), materiaId: e.materiaId,
  }));
  state.bloques.forEach((b) => items.push({
    key: "b" + b.id, source: "bloque", id: b.id, raw: b, tipo: "estudio",
    titulo: b.titulo, descripcion: b.descripcion, fecha: b.fecha, inicio: hhmm(b.horaInicio), fin: hhmm(b.horaFin), materiaId: b.materiaId,
  }));
  state.tareas.forEach((t) => items.push({
    key: "t" + t.id, source: "tarea", id: t.id, raw: t, tipo: "entrega", done: t.estado === "entregada",
    titulo: t.titulo, descripcion: t.descripcion, fecha: t.fechaEntrega, inicio: hhmm(t.horaEntrega || "23:59"), fin: null, materiaId: t.materiaId,
  }));
  state.recordatorios.forEach((r) => {
    const [fecha, hora] = r.fechaHora.split(" ");
    items.push({
      key: "r" + r.id, source: "recordatorio", id: r.id, raw: r, tipo: "recordatorio",
      titulo: r.mensaje, descripcion: "", fecha, inicio: hhmm(hora), fin: null,
      materiaId: state.tareas.find((t) => t.id === r.tareaId)?.materiaId ?? null,
    });
  });
  return items.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio.localeCompare(b.inicio));
}

function visibleItems() {
  const q = state.texto;
  return buildItems().filter((i) =>
    !state.hidden.has(i.tipo) &&
    (!state.materia || String(i.materiaId) === state.materia) &&
    (!q || i.titulo.toLowerCase().includes(q) || (materiaDe(i.materiaId)?.nombre || "").toLowerCase().includes(q)));
}

const byDate = (items) => items.reduce((acc, i) => ((acc[i.fecha] ||= []).push(i), acc), {});
const chipTitle = (i) => (i.tipo === "entrega" ? i.titulo + " (Entrega)" : i.titulo);

/* ---------- Eventos de interfaz ---------- */
function fillSelects() {
  const opts = state.materias.filter((m) => m.activa !== false).map((m) => `<option value="${m.id}">${esc(m.nombre)}</option>`).join("");
  $("filtro-materia").innerHTML = '<option value="">Todas</option>' + opts;
  $("ev-materia").innerHTML = '<option value="">Sin materia</option>' + opts;
  $("filtro-tipos").innerHTML = Object.entries(TIPOS).map(([k, label]) =>
    `<label><input type="checkbox" value="${k}" checked /> <i class="dot-t" data-t="${k}"></i>${label.replace("Bloque de estudio", "Estudio")}</label>`).join("");
}

function bindEvents() {
  $("btn-hoy").addEventListener("click", () => { state.cursor = new Date(); state.selected = today(); render(); });
  $("btn-prev").addEventListener("click", () => navigate(-1));
  $("btn-next").addEventListener("click", () => navigate(1));
  $("cal-views").addEventListener("click", (e) => {
    const b = e.target.closest("[data-view]"); if (!b) return;
    state.view = b.dataset.view;
    if (state.view !== "month") state.cursor = parseIso(state.selected);
    render();
  });
  $("mini-prev").addEventListener("click", () => miniNavigate(-1));
  $("mini-next").addEventListener("click", () => miniNavigate(1));
  $("mini-calendar").addEventListener("click", (e) => { const d = e.target.closest("[data-date]"); if (d) selectDate(d.dataset.date); });

  $("cal-view").addEventListener("click", onViewClick);
  $("cal-view").addEventListener("dblclick", onViewDblClick);
  $("agenda-dia").addEventListener("click", (e) => { const li = e.target.closest("[data-key]"); if (li) openDetail(li.dataset.key); });

  $("btn-nuevo").addEventListener("click", () => openForm(null, state.selected));
  $("btn-filtrar").addEventListener("click", () => {
    const open = $("filter-panel").classList.toggle("is-hidden") === false;
    $("btn-filtrar").setAttribute("aria-expanded", String(open));
  });
  $("filtro-tipos").addEventListener("change", (e) => toggleType(e.target.value, e.target.checked));
  $("cal-legend").addEventListener("click", (e) => { const s = e.target.closest("[data-t]"); if (s) toggleType(s.dataset.t, state.hidden.has(s.dataset.t)); });
  $("filtro-materia").addEventListener("change", (e) => { state.materia = e.target.value; render(); });
  $("btn-limpiar-filtros").addEventListener("click", () => {
    state.hidden.clear(); state.materia = ""; $("filtro-materia").value = ""; render();
  });
  $("global-search-input").addEventListener("input", (e) => { state.texto = e.target.value.trim().toLowerCase(); render(); });

  $("evento-form").addEventListener("submit", onSubmitForm);
  $("ev-cancelar").addEventListener("click", () => $("dlg-form").close());
  ["dlg-detalle", "dlg-form"].forEach((id) => $(id).addEventListener("click", (e) => { if (e.target === $(id)) $(id).close(); }));
  $("agenda-dia").addEventListener("keydown", () => {});
}

function toggleType(tipo, visible) {
  visible ? state.hidden.delete(tipo) : state.hidden.add(tipo);
  render();
}

function navigate(dir) {
  const c = state.cursor;
  if (state.view === "month") state.cursor = new Date(c.getFullYear(), c.getMonth() + dir, 1);
  else state.cursor = addDays(c, dir * (state.view === "week" ? 7 : 1));
  state.selected = state.view === "month" && parseIso(state.selected).getMonth() === state.cursor.getMonth() ? state.selected : iso(state.cursor);
  render();
}

function miniNavigate(dir) {
  const c = state.cursor;
  state.cursor = new Date(c.getFullYear(), c.getMonth() + dir, 1);
  state.selected = iso(state.cursor);
  render();
}

function selectDate(dateIso, fromGrid) {
  state.selected = dateIso;
  const d = parseIso(dateIso);
  const sameMonth = d.getMonth() === state.cursor.getMonth() && d.getFullYear() === state.cursor.getFullYear();
  if (fromGrid && state.view === "month" && sameMonth) { // selección ligera: no reconstruye la cuadrícula (así funciona el doble clic)
    document.querySelectorAll(".m-cell.is-selected").forEach((n) => n.classList.remove("is-selected"));
    document.querySelector(`.m-cell[data-date="${dateIso}"]`)?.classList.add("is-selected");
    const grouped = byDate(visibleItems());
    renderMini(grouped);
    renderAgenda(grouped);
    return;
  }
  if (state.view !== "month" || !sameMonth) state.cursor = d;
  render();
}

function onViewClick(e) {
  const more = e.target.closest("[data-more]");
  if (more) { state.view = "day"; state.cursor = parseIso(more.dataset.more); state.selected = more.dataset.more; render(); return; }
  const ev = e.target.closest("[data-key]");
  if (ev) { openDetail(ev.dataset.key); return; }
  const cell = e.target.closest(".m-cell[data-date]");
  if (cell) selectDate(cell.dataset.date, true);
}

function onViewDblClick(e) {
  if (e.target.closest("[data-key]")) return;
  const cell = e.target.closest(".m-cell[data-date]");
  if (cell) { openForm(null, cell.dataset.date); return; }
  const col = e.target.closest(".tg-col[data-date]");
  if (col) {
    const y = e.clientY - col.getBoundingClientRect().top;
    const h = Math.min(22, Math.max(H0, Math.floor(y / HH) + H0));
    openForm(null, col.dataset.date, `${pad(h)}:00`, `${pad(h + 1)}:00`);
  }
}

/* ---------- Render ---------- */
function render() {
  const items = visibleItems();
  const grouped = byDate(items);
  document.querySelectorAll("#cal-views button").forEach((b) => b.classList.toggle("is-active", b.dataset.view === state.view));
  $("btn-filtrar").classList.toggle("is-on", state.hidden.size > 0 || Boolean(state.materia));
  document.querySelectorAll("#filtro-tipos input").forEach((i) => (i.checked = !state.hidden.has(i.value)));
  document.querySelectorAll("#cal-legend [data-t]").forEach((s) => s.classList.toggle("is-off", state.hidden.has(s.dataset.t)));
  if (state.view === "month") renderMonth(grouped);
  else renderTimeGrid(grouped);
  renderMini(grouped);
  renderAgenda(grouped);
}

function renderMonth(grouped) {
  const c = state.cursor;
  $("cal-title").textContent = `${MESES[c.getMonth()]} ${c.getFullYear()}`;
  const first = new Date(c.getFullYear(), c.getMonth(), 1);
  const start = weekStart(first);
  const last = new Date(c.getFullYear(), c.getMonth() + 1, 0);
  const weeks = Math.ceil((((weekStart(last) - start) / 86400000) + 7) / 7);
  let html = '<div class="month">' + DIAS_CORTOS.map((d) => `<div class="m-head">${d}</div>`).join("");
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i), k = iso(d), list = grouped[k] || [];
    const cls = ["m-cell", d.getMonth() !== c.getMonth() ? "is-out" : "", k === today() ? "is-today" : "", k === state.selected ? "is-selected" : ""].join(" ");
    html += `<div class="${cls}" data-date="${k}"><b>${d.getDate()}</b>` +
      list.slice(0, 2).map((it) => `<button type="button" class="ev${it.done ? " is-done" : ""}" data-t="${it.tipo}" data-key="${it.key}"><i>${it.inicio}</i>${esc(chipTitle(it))}</button>`).join("") +
      (list.length > 2 ? `<button type="button" class="m-more" data-more="${k}">+${list.length - 2} más</button>` : "") + "</div>";
  }
  $("cal-view").innerHTML = html + "</div>";
}

function layout(list) {
  const out = []; let cluster = [], end = 0;
  const flush = () => {
    const cols = [];
    cluster.forEach((it) => { let c = cols.findIndex((e) => e <= it.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = it.e; it.col = c; });
    cluster.forEach((it) => (it.cols = cols.length)); out.push(...cluster); cluster = [];
  };
  list.forEach((it) => {
    if (cluster.length && it.s >= end) flush();
    end = cluster.length ? Math.max(end, it.e) : it.e; cluster.push(it);
  });
  flush();
  return out;
}

function renderTimeGrid(grouped) {
  const c = state.cursor;
  const days = state.view === "week" ? Array.from({ length: 7 }, (_, i) => addDays(weekStart(c), i)) : [c];
  if (state.view === "week") {
    const a = days[0], b = days[6];
    $("cal-title").textContent = `${a.getDate()} ${MESES[a.getMonth()].slice(0, 3).toLowerCase()} – ${b.getDate()} ${MESES[b.getMonth()].slice(0, 3).toLowerCase()} ${b.getFullYear()}`;
  } else {
    $("cal-title").textContent = `${DIAS[c.getDay()]}, ${c.getDate()} de ${MESES[c.getMonth()].toLowerCase()} de ${c.getFullYear()}`;
  }
  let head = '<div></div>', cols = "";
  days.forEach((d) => {
    const k = iso(d);
    head += `<div class="${k === today() ? "is-today" : ""}">${DIAS_CORTOS[(d.getDay() + 6) % 7]}<b>${d.getDate()}</b></div>`;
    const evs = layout((grouped[k] || []).map((it) => {
      const s = Math.max(H0 * 60, toMin(it.inicio));
      return { ...it, s, e: Math.max(s + 30, it.fin ? toMin(it.fin) : s + 30) };
    }));
    cols += `<div class="tg-col${k === today() ? " is-today" : ""}" data-date="${k}" style="--hh:${HH}px;height:${(H1 - H0) * HH}px">` + evs.map((it) => {
      const top = ((it.s - H0 * 60) * HH) / 60, height = Math.max(24, ((it.e - it.s) * HH) / 60 - 2);
      return `<button type="button" class="tg-ev${it.done ? " is-done" : ""}" data-t="${it.tipo}" data-key="${it.key}" style="top:${top}px;height:${height}px;left:calc(${(it.col / it.cols) * 100}% + 2px);width:calc(${100 / it.cols}% - 4px)"><i>${it.inicio}${it.fin ? "–" + it.fin : ""}</i>${esc(chipTitle(it))}</button>`;
    }).join("") + "</div>";
  });
  const hours = Array.from({ length: H1 - H0 }, (_, i) => `<span style="top:${i * HH}px">${i ? pad(H0 + i) + ":00" : ""}</span>`).join("");
  $("cal-view").innerHTML = `<div class="tg" style="--n:${days.length}"><div class="tg-head">${head}</div>
    <div class="tg-scroll" id="tg-scroll"><div class="tg-body"><div class="tg-hours" style="height:${(H1 - H0) * HH}px">${hours}</div>${cols}</div></div></div>`;
  $("tg-scroll").scrollTop = (7 - H0) * HH;
}

function renderMini(grouped) {
  const c = state.cursor;
  $("mini-title").textContent = `${MESES[c.getMonth()]} ${c.getFullYear()}`;
  const start = weekStart(new Date(c.getFullYear(), c.getMonth(), 1));
  const last = new Date(c.getFullYear(), c.getMonth() + 1, 0);
  const weeks = Math.ceil((((weekStart(last) - start) / 86400000) + 7) / 7);
  let html = ["L", "M", "M", "J", "V", "S", "D"].map((d) => `<span>${d}</span>`).join("");
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i), k = iso(d);
    const cls = [d.getMonth() !== c.getMonth() ? "out" : "", k === today() ? "today" : "", k === state.selected ? "sel" : "", grouped[k] ? "has" : ""].join(" ").trim();
    html += `<i class="${cls}" data-date="${k}">${d.getDate()}</i>`;
  }
  $("mini-calendar").innerHTML = html;
}

function renderAgenda(grouped) {
  const d = parseIso(state.selected), list = grouped[state.selected] || [];
  $("agenda-fecha").textContent = `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()}`;
  $("agenda-empty").classList.toggle("is-hidden", list.length > 0);
  $("agenda-dia").innerHTML = list.map((i) => {
    const m = materiaDe(i.materiaId);
    const sub = [m?.nombre, i.tipo === "entrega" ? "Entrega" : i.descripcion].filter(Boolean).join(" · ");
    return `<li data-t="${i.tipo}" data-key="${i.key}"><i class="dot"></i><b>${i.inicio}</b><div><strong>${esc(chipTitle(i))}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</div></li>`;
  }).join("");
}

/* ---------- Detalle ---------- */
function openDetail(key) {
  const i = buildItems().find((x) => x.key === key); if (!i) return;
  const m = materiaDe(i.materiaId), d = parseIso(i.fecha);
  const hora = i.fin ? `${i.inicio} – ${i.fin}` : `A las ${i.inicio}`;
  const rows = [["Fecha", `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`], ["Hora", hora]];
  if (m) rows.push(["Materia", m.nombre]);
  if (i.descripcion) rows.push(["Detalle", i.descripcion]);
  if (i.source === "tarea") rows.push(["Estado", i.done ? "Completada" : "Pendiente"]);
  $("detalle-body").innerHTML = `<span class="det-tag" data-t="${i.tipo}">${TIPOS[i.tipo]}</span><h2>${esc(i.titulo)}</h2>
    <dl class="det-list">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
  const actions = $("detalle-actions");
  actions.innerHTML = "";
  const btn = (text, cls, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.textContent = text; b.addEventListener("click", fn); actions.appendChild(b); };
  if (i.source === "evento" || i.source === "bloque") {
    btn("Eliminar", "secondary-button danger-button", () => {
      if (!window.confirm(`Se eliminará "${i.titulo}".`)) return;
      if (i.source === "evento") state.eventos = state.eventos.filter((e) => e.id !== i.id);
      else state.bloques = state.bloques.filter((b) => b.id !== i.id);
      persist(); $("dlg-detalle").close(); render();
    });
    btn("Editar", "secondary-button", () => { $("dlg-detalle").close(); openForm(i); });
  }
  if (i.source === "tarea") btn("Ir a Tareas", "secondary-button", () => (window.location.href = "../tareas/index.html"));
  btn("Cerrar", "primary-button", () => $("dlg-detalle").close());
  $("dlg-detalle").showModal();
}

/* ---------- Formulario ---------- */
function showErrors(errors) {
  document.querySelectorAll("#evento-form .field-error").forEach((n) => (n.textContent = ""));
  document.querySelectorAll("#evento-form .has-error").forEach((n) => n.classList.remove("has-error"));
  Object.entries(errors).forEach(([k, msg]) => {
    document.querySelector(`[data-error-for="${k}"]`).textContent = msg;
    $({ titulo: "ev-titulo", fecha: "ev-fecha", inicio: "ev-inicio", fin: "ev-fin" }[k]).classList.add("has-error");
  });
}

function openForm(item, date, inicio = "08:00", fin = "09:00") {
  showErrors({});
  const editing = item && item.source;
  $("form-title").textContent = editing ? "Editar evento" : "Nuevo evento";
  $("ev-guardar").textContent = editing ? "Guardar cambios" : "Crear evento";
  $("ev-id").value = editing ? item.key : "";
  $("ev-titulo").value = editing ? item.titulo : "";
  $("ev-tipo").value = editing ? (item.source === "bloque" ? "estudio" : ["clase", "examen"].includes(item.raw.tipo) ? item.raw.tipo : "reunion") : "clase";
  $("ev-materia").value = editing && item.materiaId ? String(item.materiaId) : "";
  $("ev-fecha").value = editing ? item.fecha : date || state.selected;
  $("ev-inicio").value = editing ? item.inicio : inicio;
  $("ev-fin").value = editing ? item.fin : fin;
  $("ev-desc").value = editing ? item.descripcion || "" : "";
  $("dlg-form").showModal();
  $("ev-titulo").focus();
}

function onSubmitForm(event) {
  event.preventDefault();
  const data = {
    titulo: $("ev-titulo").value.trim(), tipo: $("ev-tipo").value, materiaId: Number($("ev-materia").value) || null,
    fecha: $("ev-fecha").value, inicio: $("ev-inicio").value, fin: $("ev-fin").value, descripcion: $("ev-desc").value.trim(),
  };
  const errors = {};
  if (!data.titulo) errors.titulo = "El título es obligatorio.";
  if (!data.fecha) errors.fecha = "La fecha es obligatoria.";
  if (!data.inicio) errors.inicio = "Requerida.";
  if (!data.fin) errors.fin = "Requerida.";
  else if (data.inicio && toMin(data.fin) <= toMin(data.inicio)) errors.fin = "Debe ser posterior al inicio.";
  showErrors(errors);
  if (Object.keys(errors).length) return;

  const oldKey = $("ev-id").value;
  const nextId = (arr) => (arr.length ? Math.max(...arr.map((x) => x.id)) + 1 : 1);
  const oldId = oldKey ? Number(oldKey.slice(1)) : null;
  const sameCollection = oldKey && (oldKey[0] === "b") === (data.tipo === "estudio");

  if (oldKey && !sameCollection) { // cambió de colección: se quita del origen y se crea en el destino
    if (oldKey[0] === "e") state.eventos = state.eventos.filter((e) => e.id !== oldId);
    else state.bloques = state.bloques.filter((b) => b.id !== oldId);
  }
  if (data.tipo === "estudio") {
    const base = { materiaId: data.materiaId, titulo: data.titulo, fecha: data.fecha, horaInicio: data.inicio + ":00", horaFin: data.fin + ":00", descripcion: data.descripcion };
    if (sameCollection) state.bloques = state.bloques.map((b) => (b.id === oldId ? { ...b, ...base } : b));
    else state.bloques.push({ id: nextId(state.bloques), tareaId: null, origen: "manual", ...base });
  } else {
    const base = { materiaId: data.materiaId, titulo: data.titulo, descripcion: data.descripcion, fecha: data.fecha, horaInicio: data.inicio + ":00", horaFin: data.fin + ":00", tipo: data.tipo };
    if (sameCollection) state.eventos = state.eventos.map((e) => (e.id === oldId ? { ...e, ...base } : e));
    else state.eventos.push({ id: nextId(state.eventos), ...base });
  }
  persist();
  $("dlg-form").close();
  state.selected = data.fecha;
  state.cursor = parseIso(data.fecha);
  render();
}
