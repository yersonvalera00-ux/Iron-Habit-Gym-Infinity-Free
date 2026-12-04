/**
 * ==========================================================================
 * HELPER DE SESIÓN Y ROLES — Iron Habit Gym
 * Centraliza la normalización de roles (por defecto 'socio'), el inicio de
 * sesión en almacenamiento local, la sincronización con la sesión PHP y las
 * comprobaciones de permisos en la interfaz.
 * ==========================================================================
 */

const ROL_POR_DEFECTO = "socio";

const PERMISOS_POR_ROL = {
  recepcion: [
    "socios.ver",
    "socios.crear",
    "socios.editar",
    "pagos.ver",
    "pagos.crear",
    "membresias.ver",
    "membresias.gestionar"
  ],
  socio: [
    "perfil.ver",
    "pagos.ver_propios",
    "membresias.ver_propias",
    "rutinas.ver_propias"
  ]
};

/**
 * Normaliza cualquier variante de rol a 'admin', 'recepcion' o 'socio'.
 * Cualquier valor desconocido o vacío cae siempre al rol básico 'socio'.
 * @param {string|null|undefined} rol
 * @returns {"admin"|"recepcion"|"socio"}
 */
function normalizarRol(rol) {
  if (typeof rol !== "string") return ROL_POR_DEFECTO;
  const limpio = rol.trim().toLowerCase();

  if (limpio === "admin" || limpio === "administrador") return "admin";
  if (limpio === "recepcion" || limpio === "recepción" || limpio === "recepcionista") return "recepcion";
  if (limpio === "socio" || limpio === "cliente") return "socio";
  return ROL_POR_DEFECTO;
}

/**
 * Devuelve una etiqueta legible para mostrar en la UI del dashboard.
 * @param {string|null|undefined} rol
 * @returns {string}
 */
function etiquetaRol(rol) {
  const normalizado = normalizarRol(rol);
  if (normalizado === "admin") return "Administrador";
  if (normalizado === "recepcion") return "Recepcionista";
  return "Socio";
}

/**
 * Obtiene el usuario activo desde localStorage con su rol normalizado.
 * @returns {object|null}
 */
function obtenerUsuarioActivo() {
  try {
    const raw = localStorage.getItem("active_user");
    if (!raw) return null;
    const usuario = JSON.parse(raw);
    if (!usuario || typeof usuario !== "object") return null;
    return {
      ...usuario,
      rol: normalizarRol(usuario.rol)
    };
  } catch (e) {
    return null;
  }
}

/**
 * Inicia o actualiza la sesión del usuario en localStorage asegurando que el
 * rol quede normalizado (por defecto 'socio') y sin exponer contraseñas.
 * @param {object} usuario
 * @param {object} [opciones]
 * @param {boolean} [opciones.forzarRolSocio=false]
 * @returns {object}
 */
function guardarSesionUsuario(usuario, { forzarRolSocio = false } = {}) {
  const rolFinal = forzarRolSocio ? ROL_POR_DEFECTO : normalizarRol(usuario && usuario.rol);
  const sesionLimpia = {
    id: usuario && usuario.id ? usuario.id : "u_" + Date.now(),
    nombre: (usuario && usuario.nombre) ? String(usuario.nombre).trim() : "",
    email: (usuario && usuario.email) ? String(usuario.email).trim().toLowerCase() : "",
    rol: rolFinal,
    id_socio: usuario && usuario.id_socio !== undefined ? usuario.id_socio : null
  };

  if (usuario && usuario.avatar) {
    sesionLimpia.avatar = usuario.avatar;
  }

  localStorage.setItem("is_logged_in", "true");
  localStorage.setItem("active_user", JSON.stringify(sesionLimpia));
  return sesionLimpia;
}

/**
 * Verifica si el usuario activo tiene permiso para mostrar/ejecutar una acción UI.
 * @param {string} permiso
 * @returns {boolean}
 */
function puedeUI(permiso) {
  const usuario = obtenerUsuarioActivo();
  if (!usuario) return false;

  const rol = normalizarRol(usuario.rol);
  if (rol === "admin") return true;

  const lista = PERMISOS_POR_ROL[rol] || PERMISOS_POR_ROL.socio;
  return lista.includes(permiso);
}

/**
 * Sincroniza la sesión del frontend con el backend PHP (?accion=me) para
 * garantizar que el rol refleje exactamente el autorizado en el servidor.
 * @returns {Promise<object|null>}
 */
async function sincronizarSesionServidor() {
  if (window.location.protocol === "file:") {
    return obtenerUsuarioActivo();
  }

  try {
    const resp = await fetch("api/auth.php?accion=me", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store"
    });
    if (!resp.ok) return null;

    const payload = await resp.json();
    if (!payload || !payload.exito || !payload.datos) return null;

    const actual = obtenerUsuarioActivo() || {};
    const fusionado = {
      ...actual,
      ...payload.datos,
      rol: normalizarRol(payload.datos.rol)
    };
    return guardarSesionUsuario(fusionado);
  } catch (e) {
    return null;
  }
}
