const DATA_URLS = {
  user: "../BD_datos/config/usuario.json",
  materias: "../BD_datos/materias/materias.json",
};

const STORAGE_KEY = "studentflow.materias";

const state = {
  materias: [],
  visibleMaterias: [],
  editingId: null,
  formOpen: false,
  searchTerm: "",
};

const elements = {
  userName: document.getElementById("user-name"),
  userAvatar: document.getElementById("user-avatar"),
  formCard: document.getElementById("materia-form-card"),
  formTitle: document.getElementById("form-title"),
  formModeTag: document.getElementById("form-mode-tag"),
  form: document.getElementById("materia-form"),
  materiaId: document.getElementById("materia-id"),
  nombre: document.getElementById("materia-nombre"),
  codigo: document.getElementById("materia-codigo"),
  color: document.getElementById("materia-color"),
  colorText: document.getElementById("materia-color-text"),
  toggleFormButton: document.getElementById("toggle-form-button"),
  cancelFormButton: document.getElementById("cancel-form-button"),
  materiasSearch: document.getElementById("materias-search"),
  list: document.getElementById("materias-list"),
  emptyState: document.getElementById("materias-empty-state"),
  template: document.getElementById("materia-item-template"),
};

async function initializeMateriasPage() {
  bindEvents();

  try {
    const [user, materias] = await Promise.all([loadJson(DATA_URLS.user), loadMaterias()]);

    renderUser(user);
    state.materias = materias;
    applyFilters();
    closeForm();
  } catch (error) {
    console.error("No fue posible inicializar la seccion de materias.", error);
    elements.emptyState.classList.remove("is-hidden");
    elements.emptyState.innerHTML =
      "<strong>No se pudieron cargar las materias.</strong><p>Revisa la carpeta BD_datos o ejecuta el proyecto desde un servidor local.</p>";
  }
}

function bindEvents() {
  elements.toggleFormButton.addEventListener("click", handleToggleForm);
  elements.cancelFormButton.addEventListener("click", () => {
    resetMateriaForm();
    closeForm();
  });
  elements.form.addEventListener("submit", handleFormSubmit);
  elements.materiasSearch.addEventListener("input", handleSearchInput);
  elements.color.addEventListener("input", syncColorInputsFromPicker);
  elements.colorText.addEventListener("input", syncColorInputsFromText);
  elements.list.addEventListener("click", handleListActions);
}

async function loadJson(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`No fue posible cargar ${url}`);
  }

  return response.json();
}

async function loadMaterias() {
  const savedMaterias = readMateriasFromStorage();
  if (savedMaterias) {
    return savedMaterias;
  }

  const materias = await loadJson(DATA_URLS.materias);
  saveMateriasToStorage(materias);
  return materias;
}

function readMateriasFromStorage() {
  const rawData = window.localStorage.getItem(STORAGE_KEY);
  if (!rawData) {
    return null;
  }

  try {
    return JSON.parse(rawData);
  } catch (error) {
    console.warn("No se pudo leer el almacenamiento local de materias.", error);
    return null;
  }
}

function saveMateriasToStorage(materias) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(materias));
}

function renderUser(user) {
  elements.userName.textContent = user.nombre || "Estudiante";
  elements.userAvatar.textContent = (user.nombre || "E").trim().charAt(0).toUpperCase();
}

function handleToggleForm() {
  if (state.formOpen) {
    resetMateriaForm();
    closeForm();
    return;
  }

  openCreateForm();
}

function openCreateForm() {
  state.formOpen = true;
  state.editingId = null;
  elements.formCard.classList.remove("is-hidden");
  elements.formTitle.textContent = "Nueva materia";
  elements.formModeTag.textContent = "Modo crear";
  elements.toggleFormButton.innerHTML = "<span aria-hidden='true'>×</span> Cerrar formulario";
  elements.nombre.focus();
}

function openEditForm(materia) {
  state.formOpen = true;
  state.editingId = materia.id;
  elements.formCard.classList.remove("is-hidden");
  elements.formTitle.textContent = "Editar materia";
  elements.formModeTag.textContent = "Modo edicion";
  elements.toggleFormButton.innerHTML = "<span aria-hidden='true'>×</span> Cerrar formulario";
  populateMateriaForm(materia);
  elements.nombre.focus();
}

function closeForm() {
  state.formOpen = false;
  state.editingId = null;
  elements.formCard.classList.add("is-hidden");
  elements.toggleFormButton.innerHTML = "<span aria-hidden='true'>＋</span> Nueva materia";
}

function populateMateriaForm(materia) {
  elements.materiaId.value = String(materia.id);
  elements.nombre.value = materia.nombre;
  elements.codigo.value = materia.codigo;
  elements.color.value = materia.color;
  elements.colorText.value = materia.color;
  clearErrors();
}

function resetMateriaForm() {
  elements.form.reset();
  elements.materiaId.value = "";
  elements.color.value = "#7C3AED";
  elements.colorText.value = "#7C3AED";
  clearErrors();
}

function handleFormSubmit(event) {
  event.preventDefault();

  const formData = {
    nombre: elements.nombre.value.trim(),
    codigo: elements.codigo.value.trim().toUpperCase(),
    color: elements.colorText.value.trim().toUpperCase(),
  };

  const validation = validateMateriaForm(formData);
  clearErrors();

  if (!validation.isValid) {
    renderErrors(validation.errors);
    return;
  }

  if (state.editingId) {
    updateMateria(state.editingId, formData);
  } else {
    createMateria(formData);
  }

  resetMateriaForm();
  closeForm();
  applyFilters();
}

function validateMateriaForm(data) {
  const errors = {};

  if (!data.nombre) {
    errors.nombre = "El nombre de la materia es obligatorio.";
  }

  if (!data.codigo) {
    errors.codigo = "El codigo es obligatorio.";
  } else if (!/^[A-Z]{2,6}-\d{2,4}$/.test(data.codigo)) {
    errors.codigo = "Usa un formato similar a ALG-101.";
  }

  if (!/^#[0-9A-F]{6}$/i.test(data.color)) {
    errors.color = "Ingresa un color hexadecimal valido.";
  }

  const duplicatedMateria = state.materias.find((materia) => {
    const sameId = state.editingId && materia.id === state.editingId;
    if (sameId) {
      return false;
    }

    return materia.nombre.toLowerCase() === data.nombre.toLowerCase() || materia.codigo === data.codigo;
  });

  if (duplicatedMateria) {
    if (duplicatedMateria.nombre.toLowerCase() === data.nombre.toLowerCase()) {
      errors.nombre = "Ya existe una materia con ese nombre.";
    }

    if (duplicatedMateria.codigo === data.codigo) {
      errors.codigo = "Ya existe una materia con ese codigo.";
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function renderErrors(errors) {
  Object.entries(errors).forEach(([field, message]) => {
    const errorElement = document.querySelector(`[data-error-for="${field}"]`);
    if (errorElement) {
      errorElement.textContent = message;
    }
  });
}

function clearErrors() {
  document.querySelectorAll(".field-error").forEach((element) => {
    element.textContent = "";
  });
}

function createMateria(data) {
  const newMateria = {
    id: generateNextId(),
    usuarioId: 1,
    nombre: data.nombre,
    codigo: data.codigo,
    color: data.color,
    creditos: null,
    activa: true,
  };

  state.materias = [...state.materias, newMateria];
  saveMateriasToStorage(state.materias);
}

function updateMateria(id, data) {
  state.materias = state.materias.map((materia) => {
    if (materia.id !== id) {
      return materia;
    }

    return {
      ...materia,
      nombre: data.nombre,
      codigo: data.codigo,
      color: data.color,
    };
  });

  saveMateriasToStorage(state.materias);
}

function deleteMateria(id) {
  const materia = state.materias.find((item) => item.id === id);
  if (!materia) {
    return;
  }

  const confirmed = window.confirm(`Se eliminara la materia "${materia.nombre}".`);
  if (!confirmed) {
    return;
  }

  state.materias = state.materias.filter((item) => item.id !== id);
  saveMateriasToStorage(state.materias);
  applyFilters();

  if (state.editingId === id) {
    resetMateriaForm();
    closeForm();
  }
}

function generateNextId() {
  const ids = state.materias.map((materia) => materia.id);
  return ids.length ? Math.max(...ids) + 1 : 1;
}

function handleSearchInput(event) {
  state.searchTerm = event.target.value.trim().toLowerCase();
  applyFilters();
}

function applyFilters() {
  state.visibleMaterias = filterMaterias(state.searchTerm);
  renderMaterias(state.visibleMaterias);
}

function filterMaterias(query) {
  if (!query) {
    return [...state.materias].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }

  return state.materias
    .filter((materia) => {
      return (
        materia.nombre.toLowerCase().includes(query) ||
        materia.codigo.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

function renderMaterias(materias) {
  elements.list.innerHTML = "";

  if (!materias.length) {
    elements.emptyState.classList.remove("is-hidden");
    return;
  }

  elements.emptyState.classList.add("is-hidden");

  const fragment = document.createDocumentFragment();

  materias.forEach((materia) => {
    fragment.appendChild(renderMateriaItem(materia));
  });

  elements.list.appendChild(fragment);
}

function renderMateriaItem(materia) {
  const templateNode = elements.template.content.firstElementChild.cloneNode(true);

  templateNode.dataset.id = String(materia.id);
  templateNode.querySelector(".materia-title").textContent = materia.nombre;
  templateNode.querySelector(".materia-code").textContent = materia.codigo;

  const swatch = templateNode.querySelector(".materia-swatch");
  const dot = templateNode.querySelector(".materia-color-dot");

  swatch.style.backgroundColor = materia.color;
  dot.style.backgroundColor = materia.color;
  dot.setAttribute("title", materia.color);
  dot.setAttribute("aria-label", `Color ${materia.color}`);

  return templateNode;
}

function handleListActions(event) {
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) {
    return;
  }

  const row = actionButton.closest(".materia-item");
  if (!row) {
    return;
  }

  const materiaId = Number(row.dataset.id);
  const materia = state.materias.find((item) => item.id === materiaId);
  if (!materia) {
    return;
  }

  const action = actionButton.dataset.action;
  if (action === "edit") {
    openEditForm(materia);
  }

  if (action === "delete") {
    deleteMateria(materiaId);
  }
}

function syncColorInputsFromPicker(event) {
  elements.colorText.value = event.target.value.toUpperCase();
}

function syncColorInputsFromText(event) {
  const value = event.target.value.toUpperCase();
  event.target.value = value;

  if (/^#[0-9A-F]{6}$/i.test(value)) {
    elements.color.value = value;
  }
}

initializeMateriasPage();
