/**
 * ==========================================================================
 * SESIÓN, PERMISOS Y HELPERS DE API — Iron Habit Gym (Consolidado)
 * Cargar DESPUÉS de js/common.js (y storage.js si existe) en login, registro y dashboard.
 * ==========================================================================
 */

const ROL_POR_DEFECTO = "socio";

function normalizarRol(rol) {
  if (!rol) return null;
  const v = String(rol).trim().toLowerCase();
  if (v === "admin" || v === "administrador") return "admin";
  if (v === "recepcion" || v === "recepción" || v === "recepcionista") return "recepcion";
  if (v === "socio" || v === "cliente") return "socio";
  return null;
}

function etiquetaRol(rol) {
  const r = normalizarRol(rol);
  if (r === "admin") return "Administrador";
  if (r === "recepcion") return "Recepción";
  if (r === "socio") return "Socio";
  return "Usuario";
}

function usuarioActivo() {
  try {
    return JSON.parse(localStorage.getItem("active_user"));
  } catch (e) {
    return null;
  }
}

function obtenerUsuarioActivo() {
  return usuarioActivo();
}

function rolActivo() {
  const u = usuarioActivo();
  return u && u.rol ? normalizarRol(u.rol) : null;
}

/** Permisos recibidos del servidor (/me). Es visual: el backend vuelve a validar. */
function puedeUI(permiso) {
  const u = usuarioActivo();
  if (!u) return false;
  const p = Array.isArray(u.permisos) ? u.permisos : [];
  if (p.includes("*") || p.includes(permiso)) return true;

  // Respaldo de matriz si permisos aún no vino en caché
  const rol = normalizarRol(u.rol);
  if (rol === "admin") return true;
  if (rol === "recepcion") {
    return ["socios.ver", "socios.crear", "socios.editar", "pagos.ver", "pagos.crear", "membresias.ver", "membresias.gestionar"].includes(permiso);
  }
  if (rol === "socio") {
    return ["perfil.ver", "socios.ver_propio", "pagos.ver_propio", "pagos.ver_propios", "membresias.ver_propias", "rutinas.ver_propias"].includes(permiso);
  }
  return false;
}

function guardarSesionUsuario(usuario, { forzarRolSocio = false } = {}) {
  if (!usuario) return null;
  const rolFinal = forzarRolSocio ? ROL_POR_DEFECTO : (normalizarRol(usuario.rol) || ROL_POR_DEFECTO);
  const limpio = {
    ...usuario,
    rol: rolFinal,
    rol_etiqueta: usuario.rol_etiqueta || etiquetaRol(rolFinal),
  };
  localStorage.setItem("is_logged_in", "true");
  localStorage.setItem("active_user", JSON.stringify(limpio));
  return limpio;
}

function limpiarSesionLocal() {
  localStorage.removeItem("is_logged_in");
  localStorage.removeItem("active_user");
}

/** Consulta al servidor (fuente de verdad); devuelve usuario vigente o null. */
async function verificarSesionServidor() {
  try {
    const r = await fetch("api/auth.php?accion=me", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.exito || !j.datos) {
      limpiarSesionLocal();
      return null;
    }
    const u = { ...(usuarioActivo() || {}), ...j.datos };
    return guardarSesionUsuario(u);
  } catch (e) {
    limpiarSesionLocal();
    return null;
  }
}

async function sincronizarSesionServidor() {
  return verificarSesionServidor();
}

/** fetch JSON con envío de cookies de sesión y manejo uniforme de 401/errores. */
async function llamarAPI(url, opciones = {}) {
  const resp = await fetch(url, {
    credentials: "same-origin",
    ...opciones,
  });
  let json = null;
  try {
    json = await resp.json();
  } catch (e) {
    /* respuesta no JSON */
  }
  if (resp.status === 401) {
    limpiarSesionLocal();
    window.location.href = "login.html";
    throw new Error("Tu sesión expiró. Inicia sesión nuevamente.");
  }
  if (!resp.ok || !json || !json.exito) {
    throw new Error((json && json.mensaje) || "Error del servidor (" + resp.status + ").");
  }
  return json;
}

function escaparHTML(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function mostrarToast(mensaje, tipo = "info") {
  const container = document.getElementById("toast-container");
  if (!container) {
    alert(mensaje);
    return;
  }

  const iconos = {
    success: "ti-circle-check",
    error: "ti-alert-circle",
    warning: "ti-alert-triangle",
    info: "ti-info-circle",
  };

  const toast = document.createElement("div");
  toast.className = `toast-item toast-${tipo}`;
  toast.innerHTML = `<i class="ti ${iconos[tipo] || iconos.info}"></i><span></span>
    <button class="toast-close" aria-label="Cerrar notificación"><i class="ti ti-x"></i></button>`;
  toast.querySelector("span").textContent = mensaje;
  container.appendChild(toast);

  const cerrar = () => {
    toast.classList.add("toast-hide");
    setTimeout(() => toast.remove(), 250);
  };
  toast.querySelector(".toast-close").addEventListener("click", cerrar);
  setTimeout(cerrar, 4500);
}
