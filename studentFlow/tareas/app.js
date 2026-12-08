const URLS = {
  tareas: "../BD_datos/tareas/tareas.json",
  materias: "../BD_datos/materias/materias.json",
};
const KEY_TAREAS = "studentflow.tareas";
const KEY_MATERIAS = "studentflow.materias";

const state = { tareas: [], materias: [], editingId: null, filtros: { materia: "", prioridad: "", estado: "", texto: "" } };
const $ = (id) => document.getElementById(id);
const el = {
  form: $("tarea-form"), id: $("tarea-id"), titulo: $("tarea-titulo"), materia: $("tarea-materia"), fecha: $("tarea-fecha"),
  prioridad: $("tarea-prioridad"), carga: $("tarea-carga"), estado: $("tarea-estado"),
  formTitle: $("form-title"), modeTag: $("form-mode-tag"), btnGuardar: $("btn-guardar"), btnLimpiar: $("btn-limpiar"),
  list: $("tareas-list"), empty: $("tareas-empty"), pendCount: $("pendientes-count"),
  due: $("entregas-list"), dueEmpty: $("entregas-empty"), dueCount: $("entregas-count"),
  btnFiltrar: $("btn-filtrar"), panel: $("filter-panel"), fMateria: $("filtro-materia"), fPrioridad: $("filtro-prioridad"),
  fEstado: $("filtro-estado"), fLimpiar: $("btn-limpiar-filtros"), search: $("global-search-input"),
};

const PRIORIDAD = { alta: ["Alta", "chip--red"], media: ["Media", "chip--orange"], baja: ["Baja", "chip--green"] };

init();

async function init() {
  try {
    const [tareas, materias] = await Promise.all([loadStored(KEY_TAREAS, URLS.tareas), loadStored(KEY_MATERIAS, URLS.materias)]);
    state.tareas = tareas;
    state.materias = materias;
    fillMateriaSelects();
    bindEvents();
    render();
  } catch (error) {
    console.error(error);
    el.empty.classList.remove("is-hidden");
    el.empty.innerHTML = "<strong>No se pudieron cargar las tareas.</strong><p>Ejecuta el proyecto desde un servidor local (Live Server).</p>";
  }
}

async function loadStored(key, url) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignora y recarga del JSON */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudo cargar " + url);
  const data = await res.json();
  localStorage.setItem(key, JSON.stringify(data));
  return data;
}

const save = () => localStorage.setItem(KEY_TAREAS, JSON.stringify(state.tareas));
const materiaDe = (id) => state.materias.find((m) => m.id === id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtFecha = (iso) => iso.split("-").reverse().join("/");

function diasRestantes(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - hoy) / 86400000);
}

function chipMateria(materia) {
  if (!materia) return '<span class="chip chip--gray">Sin materia</span>';
  const c = esc(materia.color);
  return `<span class="chip" style="background:color-mix(in srgb,${c} 20%,white);color:color-mix(in srgb,${c} 45%,black)">${esc(materia.nombre)}</span>`;
}

function fillMateriaSelects() {
  const options = state.materias.filter((m) => m.activa !== false).map((m) => `<option value="${m.id}">${esc(m.nombre)}</option>`).join("");
  el.materia.innerHTML = '<option value="">Selecciona materia</option>' + options;
  el.fMateria.innerHTML = '<option value="">Todas</option>' + options;
}

function bindEvents() {
  el.form.addEventListener("submit", onSubmit);
  el.btnLimpiar.addEventListener("click", resetForm);
  el.list.addEventListener("click", onListClick);
  el.list.addEventListener("change", onListChange);
  el.btnFiltrar.addEventListener("click", () => {
    const open = el.panel.classList.toggle("is-hidden") === false;
    el.btnFiltrar.setAttribute("aria-expanded", String(open));
  });
  [["materia", el.fMateria], ["prioridad", el.fPrioridad], ["estado", el.fEstado]].forEach(([k, node]) =>
    node.addEventListener("change", () => { state.filtros[k] = node.value; render(); }));
  el.fLimpiar.addEventListener("click", () => {
    state.filtros = { ...state.filtros, materia: "", prioridad: "", estado: "" };
    el.fMateria.value = el.fPrioridad.value = el.fEstado.value = "";
    render();
  });
  el.search.addEventListener("input", () => { state.filtros.texto = el.search.value.trim().toLowerCase(); render(); });
}

/* ---------- Formulario ---------- */
function validate(data) {
  const errors = {};
  if (!data.titulo) errors.titulo = "El título es obligatorio.";
  if (!data.materiaId) errors.materia = "Selecciona una materia.";
  if (!data.fechaEntrega) errors.fecha = "La fecha es obligatoria.";
  return errors;
}

function showErrors(errors) {
  document.querySelectorAll(".field-error").forEach((n) => (n.textContent = ""));
  document.querySelectorAll(".has-error").forEach((n) => n.classList.remove("has-error"));
  Object.entries(errors).forEach(([k, msg]) => {
    const small = document.querySelector(`[data-error-for="${k}"]`);
    if (small) small.textContent = msg;
    const input = { titulo: el.titulo, materia: el.materia, fecha: el.fecha }[k];
    if (input) input.classList.add("has-error");
  });
}

function onSubmit(event) {
  event.preventDefault();
  const horas = parseFloat(el.carga.value);
  const data = {
    titulo: el.titulo.value.trim(),
    materiaId: Number(el.materia.value) || null,
    fechaEntrega: el.fecha.value,
    prioridad: el.prioridad.value,
    estado: el.estado.value,
    cargaEstimadaMinutos: Number.isFinite(horas) ? Math.round(horas * 60) : null,
  };
  const errors = validate(data);
  showErrors(errors);
  if (Object.keys(errors).length) return;

  if (state.editingId) {
    state.tareas = state.tareas.map((t) => t.id === state.editingId
      ? { ...t, ...data, porcentajeAvance: data.estado === "entregada" ? 100 : t.porcentajeAvance } : t);
  } else {
    const nextId = state.tareas.length ? Math.max(...state.tareas.map((t) => t.id)) + 1 : 1;
    state.tareas.push({ id: nextId, descripcion: "", horaEntrega: "23:59:00", porcentajeAvance: data.estado === "entregada" ? 100 : 0, ...data });
  }
  save();
  resetForm();
  render();
}

function resetForm() {
  el.form.reset();
  el.id.value = "";
  state.editingId = null;
  showErrors({});
  el.formTitle.textContent = "Nueva tarea";
  el.modeTag.classList.add("is-hidden");
  el.btnGuardar.textContent = "Agregar tarea";
}

function startEdit(tarea) {
  state.editingId = tarea.id;
  el.id.value = tarea.id;
  el.titulo.value = tarea.titulo;
  el.materia.value = String(tarea.materiaId);
  el.fecha.value = tarea.fechaEntrega;
  el.prioridad.value = tarea.prioridad;
  el.estado.value = tarea.estado;
  el.carga.value = tarea.cargaEstimadaMinutos ? +(tarea.cargaEstimadaMinutos / 60).toFixed(2) : "";
  showErrors({});
  el.formTitle.textContent = "Editar tarea";
  el.modeTag.classList.remove("is-hidden");
  el.btnGuardar.textContent = "Guardar cambios";
  el.form.scrollIntoView({ behavior: "smooth", block: "center" });
  el.titulo.focus();
}

/* ---------- Acciones de la lista ---------- */
function onListClick(event) {
  const btn = event.target.closest("[data-action]");
  if (!btn) return;
  const id = Number(btn.closest(".task-row").dataset.id);
  const tarea = state.tareas.find((t) => t.id === id);
  if (!tarea) return;
  if (btn.dataset.action === "edit") startEdit(tarea);
  if (btn.dataset.action === "delete") {
    if (!window.confirm(`Se eliminará la tarea "${tarea.titulo}".`)) return;
    state.tareas = state.tareas.filter((t) => t.id !== id);
    if (state.editingId === id) resetForm();
    save();
    render();
  }
}

function onListChange(event) {
  const box = event.target.closest("input[type=checkbox]");
  if (!box) return;
  const id = Number(box.closest(".task-row").dataset.id);
  state.tareas = state.tareas.map((t) => t.id === id ? { ...t, estado: "entregada", porcentajeAvance: 100 } : t);
  if (state.editingId === id) resetForm();
  save();
  render();
}

/* ---------- Render ---------- */
function pendientes() {
  return state.tareas.filter((t) => t.estado !== "entregada").sort((a, b) => a.fechaEntrega.localeCompare(b.fechaEntrega));
}

function render() {
  const f = state.filtros;
  const all = pendientes();
  const visibles = all.filter((t) =>
    (!f.materia || String(t.materiaId) === f.materia) &&
    (!f.prioridad || t.prioridad === f.prioridad) &&
    (!f.estado || t.estado === f.estado) &&
    (!f.texto || t.titulo.toLowerCase().includes(f.texto) || (materiaDe(t.materiaId)?.nombre || "").toLowerCase().includes(f.texto)));

  el.btnFiltrar.classList.toggle("is-on", Boolean(f.materia || f.prioridad || f.estado));
  el.pendCount.textContent = visibles.length;
  el.empty.classList.toggle("is-hidden", visibles.length > 0);
  el.list.innerHTML = visibles.map((t) => {
    const [pLabel, pClass] = PRIORIDAD[t.prioridad] || PRIORIDAD.media;
    const late = diasRestantes(t.fechaEntrega) < 0;
    return `<article class="task-row${late ? " is-late" : ""}" data-id="${t.id}">
      <input type="checkbox" aria-label="Marcar como completada: ${esc(t.titulo)}" />
      <strong>${esc(t.titulo)}</strong>${chipMateria(materiaDe(t.materiaId))}
      <span class="task-date">${fmtFecha(t.fechaEntrega)}</span><span class="chip ${pClass}">${pLabel}</span>
      <div class="row-actions">
        <button type="button" class="icon-button" data-action="edit" aria-label="Editar tarea">✎</button>
        <button type="button" class="icon-button icon-button--delete" data-action="delete" aria-label="Eliminar tarea">🗑</button>
      </div></article>`;
  }).join("");

  const proximas = all.slice(0, 4);
  el.dueCount.textContent = proximas.length;
  el.dueEmpty.classList.toggle("is-hidden", proximas.length > 0);
  el.due.innerHTML = proximas.map((t) => {
    const m = materiaDe(t.materiaId);
    const d = diasRestantes(t.fechaEntrega);
    return `<article class="due-row"><span class="dot" style="background:${esc(m?.color || "#94a3b8")}"></span>
      <div><strong>${esc(t.titulo)}</strong><small>${esc(t.descripcion || "")}</small></div>${chipMateria(m)}
      <span>${fmtFecha(t.fechaEntrega)}</span>
      <span class="days-box${d < 0 ? " is-late" : ""}">${d}<small>${Math.abs(d) === 1 ? "día" : "días"}</small></span></article>`;
  }).join("");
}
