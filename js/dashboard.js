/**
 * ==========================================================================
 * SHELL DEL DASHBOARD — dashboard.html
 * Ficha 3186630 · SENA Centro de Servicios Financieros
 *
 * 1. Protege la ruta: verifica la sesión EN EL SERVIDOR (api/auth.php?accion=me).
 * 2. Muestra solo las pestañas que el rol puede usar (el backend vuelve a validar).
 * 3. Cargador maestro (fetch + innerHTML) y History API.
 * 4. Barra lateral, tema y cierre de sesión (invalida la sesión PHP).
 * Requiere js/session.js cargado antes que este archivo.
 * ==========================================================================
 */

const registroSecciones = {
  "tab-kpis": { url: "sections/kpis.html", titulo: "Panel de Control", init: () => window.initTabKpis && window.initTabKpis() },
  "tab-socios": { url: "sections/socios.html", titulo: "Gestión de Socios (Clientes)", init: () => window.initTabSocios && window.initTabSocios() },
  "tab-mensualidades": { url: "sections/mensualidades.html", titulo: "Control de Mensualidades y Caja", init: () => window.initTabMensualidades && window.initTabMensualidades() },
  "tab-rutinas": { url: "sections/rutinas.html", titulo: "Asignación de Rutinas de Entrenamiento", init: () => window.initTabRutinas && window.initTabRutinas() },
  "tab-estadisticas": { url: "sections/estadisticas.html", titulo: "Reportes y Gráficas de Rendimiento", init: () => window.initTabEstadisticas && window.initTabEstadisticas() },
  "tab-configuracion": { url: "sections/configuracion.html", titulo: "Configuración del Sistema", init: () => window.initTabConfiguracion && window.initTabConfiguracion() }
};

const panel = () => document.getElementById("dashboard-view-panel");

/** Pestañas visibles según los permisos que el servidor entregó para el rol. */
function tabsPermitidas() {
  const todas = Object.keys(registroSecciones);
  if (puedeUI("usuarios.gestionar")) return todas;                              // admin
  if (puedeUI("socios.ver")) return todas.filter(t => t !== "tab-configuracion"); // recepcion
  return ["tab-socios"];                                                         // socio: solo lo suyo
}

function aplicarRolEnMenu() {
  const permitidas = tabsPermitidas();
  document.querySelectorAll(".sidebar-link[data-tab]").forEach(btn => {
    btn.style.display = permitidas.includes(btn.dataset.tab) ? "" : "none";
  });
}

async function cargarSeccion(tabId, { pushState = true } = {}) {
  const seccion = registroSecciones[tabId];
  if (!seccion) return;

  if (!tabsPermitidas().includes(tabId)) {
    mostrarToast("No tienes permiso para acceder a esta sección.", "warning");
    if (tabId !== tabsPermitidas()[0]) cargarSeccion(tabsPermitidas()[0], { pushState });
    return;
  }

  const contenedor = panel();
  contenedor.innerHTML = `
    <div class="section-loading-state">
      <i class="ti ti-loader-2 spin-icon"></i>
      <span>Cargando sección...</span>
    </div>
  `;

  try {
    const respuesta = await fetch(seccion.url, { cache: "no-store" });
    if (!respuesta.ok) throw new Error("No se pudo cargar " + seccion.url);
    const html = await respuesta.text();

    contenedor.innerHTML = html;

    document.querySelectorAll(".sidebar-link[data-tab]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    document.getElementById("topbar-section-title").innerText = seccion.titulo;

    seccion.init();

    if (typeof aplicarRestriccionesDeEntrada === "function") {
      aplicarRestriccionesDeEntrada(contenedor);
    }
    if (pushState) {
      history.pushState({ tab: tabId }, "", "?tab=" + tabId);
    }
    document.getElementById("dashboard-sidebar").classList.remove("show-sidebar");

  } catch (error) {
    contenedor.innerHTML = `
      <div class="section-loading-state" style="color:var(--danger);">
        <i class="ti ti-alert-triangle"></i>
        <span>No se pudo cargar esta sección. Verifica que el sitio se esté sirviendo desde un servidor (no con doble clic al archivo).</span>
      </div>
    `;
    mostrarToast("Error al cargar la sección: " + error.message, "error");
  }
}

function pestañaDesdeURL() {
  const tab = new URLSearchParams(window.location.search).get("tab");
  const permitidas = tabsPermitidas();
  return registroSecciones[tab] && permitidas.includes(tab) ? tab : permitidas[0];
}

window.addEventListener("popstate", (event) => {
  const tab = (event.state && event.state.tab) || pestañaDesdeURL();
  cargarSeccion(tab, { pushState: false });
});

document.addEventListener("DOMContentLoaded", async () => {
  // La sesión válida la decide el servidor, no localStorage
  const usuario = await verificarSesionServidor();
  if (!usuario) {
    window.location.href = "login.html";
    return;
  }

  pintarDatosUsuarioActivo();
  aplicarRolEnMenu();

  document.querySelectorAll(".sidebar-link[data-tab]").forEach(btn => {
    btn.addEventListener("click", () => cargarSeccion(btn.dataset.tab));
  });

  document.getElementById("btn-toggle-sidebar").addEventListener("click", toggleSidebar);
  document.getElementById("btn-close-sidebar").addEventListener("click", toggleSidebar);
  document.getElementById("btn-toggle-theme").addEventListener("click", toggleDarkMode);
  document.getElementById("btn-logout").addEventListener("click", handleLogout);
  document.getElementById("btn-close-ficha-modal").addEventListener("click", closeFichaModal);
  document.getElementById("btn-close-ficha-modal-2").addEventListener("click", closeFichaModal);

  const tabInicial = pestañaDesdeURL();
  cargarSeccion(tabInicial, { pushState: false });
  history.replaceState({ tab: tabInicial }, "", "?tab=" + tabInicial);

  document.addEventListener("click", (e) => {
    const sidebar = document.getElementById("dashboard-sidebar");
    const toggleBtn = document.getElementById("btn-toggle-sidebar");
    if (sidebar && sidebar.classList.contains("show-sidebar")) {
      if (!sidebar.contains(e.target) && !toggleBtn.contains(e.target)) {
        sidebar.classList.remove("show-sidebar");
      }
    }
  });
});

function pintarDatosUsuarioActivo() {
  const user = usuarioActivo();
  if (!user) return;

  document.getElementById("current-user-name").innerText = user.nombre;
  document.getElementById("topbar-user-display").innerText = user.nombre.split(" ")[0];
  const rolEl = document.getElementById("current-user-role");
  if (rolEl) rolEl.innerText = user.rol_etiqueta || "Usuario";

  const currentAvatar = document.getElementById("current-user-avatar");
  const topbarAvatar = document.getElementById("topbar-avatar");

  if (user.avatar) {
    const crearImg = () => {
      const img = document.createElement("img");
      img.src = user.avatar;
      img.alt = user.nombre;
      img.referrerPolicy = "no-referrer";
      img.style.cssText = "width:100%;height:100%;border-radius:50%;object-fit:cover;";
      return img;
    };
    if (currentAvatar) { currentAvatar.innerHTML = ""; currentAvatar.appendChild(crearImg()); }
    if (topbarAvatar) { topbarAvatar.innerHTML = ""; topbarAvatar.appendChild(crearImg()); }
  } else {
    const iniciales = user.nombre.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
    if (currentAvatar) currentAvatar.innerText = iniciales;
    if (topbarAvatar) topbarAvatar.innerText = iniciales;
  }
}

function toggleSidebar() {
  document.getElementById("dashboard-sidebar").classList.toggle("show-sidebar");
}

async function handleLogout() {
  const confirmado = await confirmarAccion("¿Estás seguro de que deseas cerrar sesión de forma segura?");
  if (!confirmado) return;

  try {
    await fetch("api/auth.php?accion=logout", { method: "POST", credentials: "same-origin" });
  } catch (e) { /* aun sin red, se limpia la sesión local */ }
  limpiarSesionLocal();
  window.location.href = "index.php";
}

function closeFichaModal() {
  document.getElementById("modal-ficha-corporal").classList.remove("active-modal");
}
