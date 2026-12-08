/* Inserta la barra lateral y el encabezado en cada pantalla.
   Uso: <div class="app-shell" data-active="tareas" data-tip="Texto del recuadro lateral" data-search="Buscar..."> ... */
(() => {
  const root = new URL("../", document.currentScript.src).href;
  const shell = document.querySelector(".app-shell");
  const content = shell.querySelector(".content-area");
  const items = [
    ["dashboard", "⌂", "Dashboard", "index.html"],
    ["materias", "📖", "Materias", "materias/index.html"],
    ["tareas", "🗒", "Tareas", "tareas/index.html"],
    ["calendario", "🗓", "Calendario", "calendario/index.html"],
    ["pronostico", "⛅", "Pronóstico", "pronostico/index.html"],
    ["pomodoro", "⏱", "Pomodoro", "pomodoro/index.html"],
    ["estadisticas", "📊", "Estadísticas", "estadisticas/index.html"],
    ["ajustes", "⚙", "Ajustes", "ajustes/index.html"],
  ];
  const nav = items
    .map(([id, icon, label, path]) => {
      const active = id === shell.dataset.active;
      return `<a href="${root}${path}" class="nav-item${active ? " is-active" : ""}"${active ? ' aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span></a>`;
    })
    .join("");
  const tip = shell.dataset.tip
    ? `<aside class="sidebar-note" aria-label="Consejo"><strong>${shell.dataset.tipTitle || "Consejo"}</strong><p>${shell.dataset.tip}</p></aside>`
    : "";

  shell.insertAdjacentHTML("afterbegin", `
    <aside class="sidebar" aria-label="Barra lateral">
      <div class="brand-card"><div class="brand-mark" aria-hidden="true">SF</div>
        <div class="brand-copy"><strong>StudentFlow</strong><span>Gestor de vida académica</span></div></div>
      <nav class="sidebar-nav" aria-label="Navegación principal">${nav}</nav>
      ${tip}
    </aside>`);

  const panel = document.createElement("section");
  panel.className = "main-panel";
  panel.innerHTML = `
    <header class="topbar" aria-label="Encabezado principal">
      <button type="button" class="menu-button" aria-label="Abrir menú">☰</button>
      <label class="global-search" for="global-search-input"><span aria-hidden="true">⌕</span>
        <input id="global-search-input" type="search" placeholder="${shell.dataset.search || "Buscar tareas, materias o eventos..."}" /></label>
      <div class="topbar-actions">
        <button type="button" class="notification-button" aria-label="Notificaciones"><span aria-hidden="true">🔔</span><span class="notification-badge">3</span></button>
        <div class="user-pill"><span class="user-avatar" id="user-avatar">E</span><span class="user-name" id="user-name">Estudiante</span></div>
      </div>
    </header>`;
  panel.appendChild(content);
  shell.appendChild(panel);
})();
