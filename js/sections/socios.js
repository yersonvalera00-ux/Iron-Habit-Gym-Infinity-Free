/**
 * ==========================================================================
 * PESTAÑA: GESTIÓN DE SOCIOS — sections/socios.html
 * La BD MySQL es la fuente de verdad: la lista se recarga del servidor tras cada
 * cambio y sobrescribe la caché de localStorage (nunca se mezcla ni la contradice).
 * Los botones se muestran según permisos, pero el backend valida siempre.
 *   crear  -> guardar.php (admin, recepcion)
 *   editar -> api/socios.php PUT (admin, recepcion)
 *   borrar -> api/socios.php DELETE (solo admin)
 *   socio  -> solo ve su propia ficha (read-only)
 * Requiere js/session.js (llamarAPI, puedeUI, escaparHTML).
 * ==========================================================================
 */
const AUTOSAVE_KEY_SOCIO = "draft_form_socio";
const API_SOCIOS = "api/socios.php";
const API_GUARDAR = "guardar.php";

function aFichaLocal(s) {
  return {
    peso: s.peso ?? "",
    estatura: s.estatura ?? "",
    grasa: s.grasa ?? "",
    musculo: s.musculo ?? "",
    antecedentes: s.antecedentes ?? ""
  };
}

/** Descarga todos los socios visibles para el rol y reemplaza la caché local. */
async function cargarSociosDesdeServidor() {
  const filas = [];
  let pagina = 1;
  let total = 0;
  do {
    const j = await llamarAPI(`${API_SOCIOS}?limite=100&pagina=${pagina}`);
    filas.push(...j.datos.socios);
    total = j.datos.total;
    pagina++;
    if (j.datos.socios.length === 0) break;
  } while (filas.length < total);

  socios = filas.map(s => ({
    id: Number(s.id_socio),
    nombre: s.nombre_completo,
    telefono: s.telefono,
    email: s.email,
    membresiaId: s.membresia,
    fecha: s.fecha_ingreso,
    estado: s.estado
  }));
  fichasCorporales = {};
  filas.forEach(s => { fichasCorporales[Number(s.id_socio)] = aFichaLocal(s); });
  guardarBD();
}

function initTabSocios() {
  const form = document.getElementById("form-socio");

  // Un socio solo consulta: se oculta el formulario, filtros y contador
  if (!puedeUI("socios.crear")) {
    const tarjeta = form?.closest(".section-card");
    if (tarjeta) {
      tarjeta.style.display = "none";
      if (tarjeta.parentElement) tarjeta.parentElement.style.gridTemplateColumns = "1fr";
    }

    const filterBar = document.getElementById("socios-filter-bar");
    if (filterBar) filterBar.style.display = "none";

    const countBadge = document.getElementById("socios-count-badge");
    if (countBadge) countBadge.style.display = "none";

    const titleEl = document.getElementById("socios-list-title");
    if (titleEl) titleEl.textContent = "Estado de mi Membresía";

    const topbarTitle = document.getElementById("topbar-section-title");
    if (topbarTitle) topbarTitle.innerText = "Mi Cuenta y Membresía";

    const navSocio = document.querySelector('.sidebar-link[data-tab="tab-socios"]');
    if (navSocio) {
      const icono = navSocio.querySelector("i");
      if (icono) {
        navSocio.replaceChildren(icono, document.createTextNode(" Mi Membresía"));
      } else {
        navSocio.innerHTML = `<i class="ti ti-users"></i> Mi Membresía`;
      }
    }
  }

  document.getElementById("socio-fecha").value = fechaHoyISO();

  const huboBorrador = restaurarAutosave(form, AUTOSAVE_KEY_SOCIO);
  if (huboBorrador) mostrarToast("Se restauró el borrador que estabas llenando.", "info");

  activarAutosave(form, AUTOSAVE_KEY_SOCIO);
  activarLimpiezaDeErroresEnVivo(form);

  form.addEventListener("submit", handleSocioSubmit);
  document.getElementById("btn-cancel-socio").addEventListener("click", resetSocioForm);

  const searchInput = document.getElementById("socios-search-input");
  const filterEstado = document.getElementById("socios-filter-estado");
  if (searchInput) searchInput.addEventListener("input", renderizarListaSocios);
  if (filterEstado) filterEstado.addEventListener("change", renderizarListaSocios);

  refrescarSocios();
}

async function refrescarSocios() {
  const lista = document.getElementById("socios-list-body");
  if (lista) lista.innerHTML = `<div class="mini-list-empty">Cargando socios...</div>`;
  try {
    await cargarSociosDesdeServidor();
  } catch (e) {
    socios = [];
    fichasCorporales = {};
    if (typeof guardarBD === "function") {
      guardarBD();
    }
    mostrarToast(e.message, "error");
  }
  renderizarListaSocios();
}

async function handleSocioSubmit(event) {
  event.preventDefault();
  const form = event.target;

  if (!validarFormulario(form)) {
    mostrarToast("Revisa los campos marcados para poder registrar al socio.", "warning");
    return;
  }

  const idSocio = document.getElementById("socio-id").value;
  const esEdicion = idSocio !== "";
  if (!puedeUI(esEdicion ? "socios.editar" : "socios.crear")) {
    mostrarToast("No tienes permiso para esta acción.", "error");
    return;
  }

  const datos = {
    nombre_completo: document.getElementById("socio-nombre").value.trim(),
    telefono: document.getElementById("socio-telefono").value.trim(),
    email: document.getElementById("socio-email").value.trim(),
    membresia: document.getElementById("socio-membresia").value,
    fecha_ingreso: document.getElementById("socio-fecha").value,
    estado: document.getElementById("socio-estado").value,
    peso: document.getElementById("socio-peso").value,
    estatura: document.getElementById("socio-estatura").value,
    grasa: document.getElementById("socio-grasa").value,
    musculo: document.getElementById("socio-musculo").value,
    antecedentes: document.getElementById("socio-antecedentes").value.trim()
  };

  const btnGuardar = document.getElementById("btn-save-socio");
  btnGuardar.disabled = true;
  btnGuardar.innerText = "Guardando...";

  try {
    if (esEdicion) {
      await llamarAPI(`${API_SOCIOS}?id=${encodeURIComponent(idSocio)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos)
      });
      actualizarSQLConsola("UPDATE_SOCIO", {
        id: idSocio, nombre: datos.nombre_completo, telefono: datos.telefono, email: datos.email, estado: datos.estado
      });
      mostrarToast("Socio actualizado en la base de datos.", "success");
    } else {
      const fd = new FormData();
      fd.append("nombre_completo", datos.nombre_completo);
      fd.append("telefono", datos.telefono);
      fd.append("email", datos.email);
      fd.append("membresia", datos.membresia);
      fd.append("fecha", datos.fecha_ingreso);
      fd.append("estado", datos.estado);
      fd.append("peso", datos.peso);
      fd.append("estatura", datos.estatura);
      fd.append("grasa", datos.grasa);
      fd.append("musculo", datos.musculo);
      fd.append("antecedentes", datos.antecedentes);

      await llamarAPI(API_GUARDAR, { method: "POST", body: fd });
      actualizarSQLConsola("INSERT_SOCIO", {
        nombre: datos.nombre_completo, telefono: datos.telefono, email: datos.email,
        fecha: datos.fecha_ingreso, estado: datos.estado, membresiaId: datos.membresia,
        ficha: { peso: datos.peso, estatura: datos.estatura, grasa: datos.grasa, musculo: datos.musculo, antecedentes: datos.antecedentes }
      });
      mostrarToast("✓ Socio guardado en la base de datos MySQL.", "success");
    }

    limpiarAutosave(AUTOSAVE_KEY_SOCIO);
    resetSocioForm();
    await refrescarSocios();
  } catch (error) {
    btnGuardar.innerText = esEdicion ? "Guardar Cambios" : "Guardar Registro";
    mostrarToast(error.message, "error");
  } finally {
    btnGuardar.disabled = false;
  }
}

function editSocio(id) {
  if (!puedeUI("socios.editar")) {
    mostrarToast("No tienes permiso para editar socios.", "error");
    return;
  }
  const socio = socios.find(s => s.id === id);
  if (!socio) return;

  document.getElementById("socio-id").value = socio.id;
  document.getElementById("socio-nombre").value = socio.nombre;
  document.getElementById("socio-telefono").value = socio.telefono;
  document.getElementById("socio-email").value = socio.email;
  document.getElementById("socio-membresia").value = socio.membresiaId;
  document.getElementById("socio-fecha").value = socio.fecha;
  document.getElementById("socio-estado").value = socio.estado;

  const ficha = fichasCorporales[id];
  document.getElementById("socio-peso").value = ficha ? ficha.peso : "";
  document.getElementById("socio-estatura").value = ficha ? ficha.estatura : "";
  document.getElementById("socio-grasa").value = ficha ? ficha.grasa : "";
  document.getElementById("socio-musculo").value = ficha ? ficha.musculo : "";
  document.getElementById("socio-antecedentes").value = ficha ? ficha.antecedentes : "";

  document.getElementById("socio-form-title").innerText = "Editar Datos de Socio: " + socio.nombre;
  document.getElementById("btn-save-socio").innerText = "Guardar Cambios";
  document.getElementById("form-socio").scrollIntoView({ behavior: "smooth" });
}

async function deleteSocio(id) {
  if (!puedeUI("socios.eliminar")) {
    mostrarToast("Solo un administrador puede eliminar socios.", "error");
    return;
  }
  const confirmado = await confirmarAccion("¿Estás seguro de que deseas eliminar este socio? Esta acción no se puede deshacer.");
  if (!confirmado) return;

  try {
    await llamarAPI(`${API_SOCIOS}?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    // Datos que aún viven solo en localStorage (pagos/rutinas de la demo)
    pagosCaja = pagosCaja.filter(p => p.socioId !== id);
    rutinasAsignadas = rutinasAsignadas.filter(r => r.socioId !== id);
    actualizarSQLConsola("DELETE_SOCIO", { id });
    mostrarToast("Socio eliminado del sistema.", "success");
    await refrescarSocios();
  } catch (error) {
    mostrarToast(error.message, "error");
  }
}

function resetSocioForm() {
  document.getElementById("socio-id").value = "";
  document.getElementById("form-socio").reset();
  document.getElementById("socio-form-title").innerText = "Registrar Nuevo Socio";
  document.getElementById("btn-save-socio").innerText = "Guardar Registro";
  document.getElementById("socio-fecha").value = fechaHoyISO();

  document.querySelectorAll("#form-socio .field-invalid").forEach(el => el.classList.remove("field-invalid"));
  document.querySelectorAll("#form-socio .field-error-msg").forEach(el => el.textContent = "");
}

function viewFichaCorporal(id) {
  const socio = socios.find(s => s.id === id);
  const ficha = fichasCorporales[id];
  if (!socio) return;

  const modal = document.getElementById("modal-ficha-corporal");
  const body = document.getElementById("modal-ficha-body");
  document.getElementById("modal-ficha-title").innerText = "Historial Corporal — " + socio.nombre;

  if (!ficha || (!ficha.peso && !ficha.estatura)) {
    body.innerHTML = `<p style="text-align:center; color:var(--text-muted);">El socio no tiene medidas físicas iniciales registradas en su ficha.</p>`;
  } else {
    const imcResult = calcularIMC(ficha.peso, ficha.estatura);
    const caja = (titulo, valor) => `
      <div style="background:var(--bg-input); padding:10px; border-radius:8px;">
        <p style="font-size:0.75rem; color:var(--text-muted);">${titulo}</p>
        <p style="font-size:1.25rem; font-weight:bold; color:var(--text-main);">${escaparHTML(valor)}</p>
      </div>`;

    let html = `
      <div style="display:flex; flex-direction:column; gap:15px;">
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
          ${caja("Peso Corporal", ficha.peso + " kg")}
          ${caja("Estatura", ficha.estatura + " cm")}
        </div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
          ${caja("Grasa Corporal", (ficha.grasa || "-") + " %")}
          ${caja("Masa Muscular", (ficha.musculo || "-") + " %")}
        </div>
    `;

    if (imcResult) {
      html += `
        <div style="border: 1px solid var(--input-border); border-radius:10px; padding:15px; text-align:center; background-color: rgba(var(--accent-rgb), 0.02);">
          <p style="font-size:0.8rem; color:var(--text-muted); margin-bottom:5px;">Índice de Masa Corporal (IMC)</p>
          <p style="font-size:2.25rem; font-weight:800; color:var(--accent); line-height:1;">${imcResult.valor}</p>
          <span style="display:inline-block; margin-top:8px; font-size:0.8rem; font-weight:bold; padding:2px 12px; border-radius:12px; background-color:${imcResult.color}; color:white;">
            Rango: ${imcResult.rango}
          </span>
        </div>
      `;
    }

    html += `
        <div style="background:var(--bg-input); padding:12px; border-radius:8px;">
          <h4 style="font-size:0.85rem; margin-bottom:5px;">Antecedentes y Notas Médicas:</h4>
          <p style="font-size:0.8rem; color:var(--text-sub); line-height:1.4;">${escaparHTML(ficha.antecedentes) || "Ninguno registrado."}</p>
        </div>
      </div>
    `;
    body.innerHTML = html;
  }

  modal.classList.add("active-modal");
}

/** Filtra en memoria los socios cargados por nombre_completo/nombre, email y estado. */
function filtrarSocios(lista, textoBusqueda = "", estadoSeleccionado = "") {
  const termino = String(textoBusqueda || "").trim().toLowerCase();
  const estado = String(estadoSeleccionado || "").trim().toLowerCase();

  return (Array.isArray(lista) ? lista : []).filter(s => {
    const nombre = String(s.nombre ?? s.nombre_completo ?? "").toLowerCase();
    const email = String(s.email ?? "").toLowerCase();
    const coincideTexto = !termino || nombre.includes(termino) || email.includes(termino);
    const coincideEstado = !estado || String(s.estado ?? "").trim().toLowerCase() === estado;
    return coincideTexto && coincideEstado;
  });
}

function renderizarListaSocios() {
  const sociosListBody = document.getElementById("socios-list-body");
  if (!sociosListBody) return;

  const searchInput = document.getElementById("socios-search-input");
  const filterEstado = document.getElementById("socios-filter-estado");
  const textoBusqueda = searchInput ? searchInput.value : "";
  const estadoSeleccionado = filterEstado ? filterEstado.value : "";

  const totalSocios = socios.length;
  const sociosFiltrados = filtrarSocios(socios, textoBusqueda, estadoSeleccionado);
  const totalFiltrados = sociosFiltrados.length;

  const badgeCount = document.getElementById("socios-count-badge");
  if (badgeCount) {
    const etiquetaTotal = totalSocios === 1 ? "socio" : "socios";
    badgeCount.innerText = `Mostrando ${totalFiltrados} de ${totalSocios} ${etiquetaTotal}`;
  }

  if (totalSocios === 0) {
    sociosListBody.innerHTML = `<div class="mini-list-empty">${
      puedeUI("socios.crear")
        ? "Caja de socios vacía. Agrega tu primer registro a la izquierda."
        : "Tu cuenta aún no está vinculada a una ficha de socio. Pide a recepción que la vincule."
    }</div>`;
    return;
  }

  if (totalFiltrados === 0) {
    sociosListBody.innerHTML = `<div class="mini-list-empty">No hay socios que coincidan con la búsqueda o el estado seleccionado.</div>`;
    return;
  }

  const puedeEditar = puedeUI("socios.editar");
  const puedeEliminar = puedeUI("socios.eliminar");

  sociosListBody.innerHTML = sociosFiltrados.map(s => {
    let badgeClass = "pending";
    if (s.estado === "Activo") badgeClass = "active";
    if (s.estado === "Vencido") badgeClass = "expired";

    const iniciales = s.nombre.trim().split(/\s+/).map(n => n[0]).join("").toUpperCase().slice(0, 2);
    const nombre = escaparHTML(s.nombre);
    const email = escaparHTML(s.email);

    return `
      <div class="mini-list-item">
        <div class="mini-list-avatar">${escaparHTML(iniciales)}</div>
        <div class="mini-list-info">
          <p class="mini-list-name" title="${nombre}">${nombre}</p>
          <p class="mini-list-sub" title="${email}">${email}</p>
        </div>
        <div class="mini-list-right">
          <span class="badge-status ${badgeClass}">${escaparHTML(s.estado)}</span>
          <div class="mini-list-actions">
            ${puedeEditar ? `<button class="btn-dash btn-dash-secondary btn-dash-icon" onclick="editSocio(${s.id})" title="Editar"><i class="ti ti-edit"></i></button>` : ""}
            <button class="btn-dash btn-dash-secondary btn-dash-icon" onclick="viewFichaCorporal(${s.id})" title="Ver Ficha Corporal"><i class="ti ti-activity-heartbeat"></i></button>
            ${puedeEliminar ? `<button class="btn-dash btn-dash-danger btn-dash-icon" onclick="deleteSocio(${s.id})" title="Eliminar"><i class="ti ti-trash"></i></button>` : ""}
          </div>
        </div>
      </div>
    `;
  }).join('');
}
