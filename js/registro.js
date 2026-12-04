/**
 * ==========================================================================
 * LÓGICA DE REGISTRO / CREAR CUENTA — registro.html
 * Iron Habit Gym · Ficha 3186630
 * Garantiza que todo usuario nuevo se registre con el rol básico 'socio',
 * sin permitir enviar o forzar roles superiores desde el cliente.
 * ==========================================================================
 */

const ROL_REGISTRO_PUBLICO = "socio";

document.addEventListener("DOMContentLoaded", () => {
  if (typeof redirigirSiYaHaySesion === "function" && redirigirSiYaHaySesion()) return;

  const form = document.getElementById("form-registro");
  if (!form) return;

  eliminarCamposDeRolNoAutorizados(form);

  if (typeof activarLimpiezaDeErroresEnVivo === "function") activarLimpiezaDeErroresEnVivo(form);

  form.addEventListener("submit", handleRegistroSubmit);

  // Configurar botones accesibles de visibilidad de contraseña
  configurarBotonesOjo(form);

  const btnGoogleReg = document.getElementById("btn-google-register");
  if (btnGoogleReg) {
    btnGoogleReg.addEventListener("click", (e) => {
      if (window.location.protocol === "file:") {
        e.preventDefault();
        mostrarToast("Debes abrir el sistema desde XAMPP (http://localhost/iron-habit/registro.html) para que PHP y Google funcionen.", "warning");
      }
    });
  }

  // Validación de coincidencia de contraseñas en vivo
  const passInput = document.getElementById("reg-password");
  const confirmInput = document.getElementById("reg-password-confirm");
  const errConfirm = document.getElementById("err-reg-password-confirm");

  confirmInput.addEventListener("input", () => {
    if (confirmInput.value && confirmInput.value !== passInput.value) {
      confirmInput.classList.add("field-invalid");
      if (errConfirm) errConfirm.textContent = "Las contraseñas no coinciden.";
    } else {
      confirmInput.classList.remove("field-invalid");
      if (errConfirm) errConfirm.textContent = "";
    }
  });
});

/**
 * Elimina cualquier campo de rol inyectado en el DOM para impedir escalación desde el cliente.
 * @param {HTMLFormElement} form
 */
function eliminarCamposDeRolNoAutorizados(form) {
  if (!form) return;
  form.querySelectorAll('[name="rol"], [name="role"], #reg-rol, [data-role]').forEach((el) => el.remove());
}

async function handleRegistroSubmit(event) {
  event.preventDefault();
  const form = event.target;

  eliminarCamposDeRolNoAutorizados(form);

  if (typeof validarFormulario === "function" && !validarFormulario(form)) {
    mostrarToast("Por favor completa los campos requeridos.", "warning");
    return;
  }

  const nombre = document.getElementById("reg-nombre").value.trim();
  const email = document.getElementById("reg-email").value.trim().toLowerCase();
  const pass = document.getElementById("reg-password").value;
  const passConfirm = document.getElementById("reg-password-confirm").value;

  // Validación de contraseñas iguales
  if (pass !== passConfirm) {
    const confirmInput = document.getElementById("reg-password-confirm");
    const errConfirm = document.getElementById("err-reg-password-confirm");
    confirmInput.classList.add("field-invalid");
    if (errConfirm) errConfirm.textContent = "Las contraseñas no coinciden.";
    confirmInput.focus();
    mostrarToast("Las contraseñas no coinciden.", "error");
    return;
  }

  // Validación de longitud mínima de contraseña
  if (pass.length < 8) {
    const passInput = document.getElementById("reg-password");
    const errPass = document.getElementById("err-reg-password");
    passInput.classList.add("field-invalid");
    if (errPass) errPass.textContent = "La contraseña debe tener al menos 8 caracteres.";
    passInput.focus();
    mostrarToast("La contraseña debe tener al menos 8 caracteres.", "warning");
    return;
  }

  const btnSubmit = document.getElementById("btn-register-submit");
  if (btnSubmit) btnSubmit.disabled = true;

  try {
    // 1. Intentar registro en backend PHP si no estamos en file://
    if (window.location.protocol !== "file:") {
      try {
        // Nunca enviamos 'rol' en el cuerpo: el servidor asigna 'socio' por defecto
        const respuesta = await fetch("api/auth.php?accion=registro", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ nombre, email, password: pass })
        });

        const contenidoJson = await respuesta.json().catch(() => null);

        if (respuesta.ok && contenidoJson && contenidoJson.exito) {
          const datos = contenidoJson.datos || {};
          const usuarioSesion = finalizarRegistroYIniciarSesion({
            id: datos.id || "u_" + Date.now(),
            nombre: datos.nombre || nombre,
            email: datos.email || email,
            rol: ROL_REGISTRO_PUBLICO,
            id_socio: datos.id_socio ?? null
          }, pass);

          mostrarToast(`¡Cuenta de ${usuarioSesion.rol} creada! Iniciando sesión...`, "success");
          setTimeout(() => {
            window.location.href = "dashboard.html";
          }, 900);
          return;
        }

        // Error controlado de negocio (correo duplicado o datos inválidos)
        if (contenidoJson && contenidoJson.exito === false && respuesta.status >= 400 && respuesta.status < 500) {
          if (respuesta.status === 409) {
            const emailInput = document.getElementById("reg-email");
            const errEmail = document.getElementById("err-reg-email");
            if (emailInput) {
              emailInput.classList.add("field-invalid");
              emailInput.focus();
            }
            if (errEmail) errEmail.textContent = contenidoJson.mensaje || "Este correo ya se encuentra registrado.";
          }
          mostrarToast(contenidoJson.mensaje || "No se pudo completar el registro.", "error");
          return;
        }
      } catch (errApi) {
        // Si no hay servidor PHP disponible (ej. servidor estático), continuamos con respaldo local
      }
    }

    // 2. Respaldo local (file:// o entorno sin PHP) — siempre con rol básico 'socio'
    let listaUsuarios = JSON.parse(localStorage.getItem("admin_datos"));
    if (!listaUsuarios || !Array.isArray(listaUsuarios)) {
      listaUsuarios = typeof administrador !== "undefined" ? administrador : [];
    }

    const correoExiste = listaUsuarios.some(u => u.email && u.email.toLowerCase() === email);
    if (correoExiste) {
      const emailInput = document.getElementById("reg-email");
      const errEmail = document.getElementById("err-reg-email");
      emailInput.classList.add("field-invalid");
      if (errEmail) errEmail.textContent = "Este correo ya se encuentra registrado.";
      emailInput.focus();
      mostrarToast("El correo electrónico ya está registrado.", "error");
      return;
    }

    const usuarioSesion = finalizarRegistroYIniciarSesion({
      id: "u_" + Date.now(),
      nombre,
      email,
      rol: ROL_REGISTRO_PUBLICO,
      id_socio: null
    }, pass);

    mostrarToast(`¡Cuenta creada con rol ${usuarioSesion.rol}! Iniciando sesión...`, "success");
    setTimeout(() => {
      window.location.href = "dashboard.html";
    }, 900);
  } finally {
    if (btnSubmit) btnSubmit.disabled = false;
  }
}

/**
 * Persiste el nuevo usuario con rol 'socio' e inicia la sesión activa en localStorage.
 * @param {object} usuario
 * @param {string} passwordPlano
 * @returns {object}
 */
function finalizarRegistroYIniciarSesion(usuario, passwordPlano) {
  let listaUsuarios = JSON.parse(localStorage.getItem("admin_datos"));
  if (!listaUsuarios || !Array.isArray(listaUsuarios)) {
    listaUsuarios = typeof administrador !== "undefined" ? [...administrador] : [];
  }

  const usuarioNormalizado = {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    contrasena: passwordPlano,
    rol: ROL_REGISTRO_PUBLICO,
    id_socio: usuario.id_socio ?? null
  };

  const idx = listaUsuarios.findIndex(u => u.email && u.email.toLowerCase() === usuarioNormalizado.email.toLowerCase());
  if (idx >= 0) {
    listaUsuarios[idx] = { ...listaUsuarios[idx], ...usuarioNormalizado, rol: ROL_REGISTRO_PUBLICO };
  } else {
    listaUsuarios.push(usuarioNormalizado);
  }

  localStorage.setItem("admin_datos", JSON.stringify(listaUsuarios));
  if (typeof administrador !== "undefined") {
    administrador = listaUsuarios;
  }
  if (typeof guardarBD === "function") {
    guardarBD();
  }

  if (typeof guardarSesionUsuario === "function") {
    return guardarSesionUsuario(usuarioNormalizado, { forzarRolSocio: true });
  }

  const sesion = {
    id: usuarioNormalizado.id,
    nombre: usuarioNormalizado.nombre,
    email: usuarioNormalizado.email,
    rol: ROL_REGISTRO_PUBLICO,
    id_socio: usuarioNormalizado.id_socio
  };
  localStorage.setItem("is_logged_in", "true");
  localStorage.setItem("active_user", JSON.stringify(sesion));
  return sesion;
}

/**
 * Configura los botones de mostrar/ocultar contraseña con accesibilidad ARIA completa
 */
function configurarBotonesOjo(container) {
  container.querySelectorAll(".eye-toggle-btn").forEach(btn => {
    const targetId = btn.dataset.target;
    const targetInput = document.getElementById(targetId);
    if (!targetInput) return;

    btn.addEventListener("click", () => {
      const esPassword = targetInput.type === "password";
      targetInput.type = esPassword ? "text" : "password";

      btn.setAttribute("aria-label", esPassword ? "Ocultar contraseña" : "Mostrar contraseña");
      btn.setAttribute("aria-pressed", esPassword ? "true" : "false");

      const icon = btn.querySelector("i");
      if (icon) {
        icon.className = esPassword ? "ti ti-eye-off" : "ti ti-eye";
      }
      targetInput.focus();
    });
  });
}
