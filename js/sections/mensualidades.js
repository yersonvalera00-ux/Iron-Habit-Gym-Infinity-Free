/**
 * ==========================================================================
 * PESTAÑA: MENSUALIDADES Y CAJA — sections/mensualidades.html
 * initTabMensualidades() se ejecuta cada vez que dashboard.js inserta este fragmento.
 * ==========================================================================
 */
const AUTOSAVE_KEY_PAGO = "draft_form_pago";
const API_PAGOS = "api/pagos.php";

function normalizarPagoServidor(p) {
  return {
    id: Number(p.id),
    socioId: Number(p.socio_id ?? p.socioId),
    monto: Number(p.monto) || 0,
    metodo: p.metodo || "",
    fecha: p.fecha_pago || p.fecha || "",
    nombreSocio: p.nombre_completo || p.nombreSocio || ""
  };
}

async function initTabMensualidades() {
  const form = document.getElementById("form-pago");
  if (!form) return;

  const fechaInput = document.getElementById("pago-fecha");
  if (fechaInput && typeof fechaHoyISO === "function") {
    fechaInput.value = fechaHoyISO();
  }

  llenarDropdownSociosPago();

  const huboBorrador = typeof restaurarAutosave === "function"
    ? restaurarAutosave(form, AUTOSAVE_KEY_PAGO)
    : false;
  if (huboBorrador) mostrarToast("Se restauró el borrador del recibo que estabas llenando.", "info");

  if (typeof activarAutosave === "function") activarAutosave(form, AUTOSAVE_KEY_PAGO);
  if (typeof activarLimpiezaDeErroresEnVivo === "function") activarLimpiezaDeErroresEnVivo(form);

  form.removeEventListener("submit", handlePagoSubmit);
  form.addEventListener("submit", handlePagoSubmit);

  configurarEventosComprobante();
  await cargarPagosDesdeServidor();
}

async function cargarPagosDesdeServidor() {
  try {
    const resp = await llamarAPI(API_PAGOS);
    const lista = Array.isArray(resp.datos) ? resp.datos : [];
    pagosCaja = lista.map(normalizarPagoServidor);
    if (typeof guardarBD === "function") guardarBD();
    renderizarListaPagos();
  } catch (err) {
    renderizarListaPagos();
    mostrarToast(err.message || "No se pudieron cargar los pagos desde el servidor.", "error");
  }
}

function configurarEventosComprobante() {
  const modal = document.getElementById("modal-comprobante-pago");
  const btnX = document.getElementById("btn-cerrar-comprobante-x");
  const btnCerrar = document.getElementById("btn-cerrar-comprobante");
  const btnImprimir = document.getElementById("btn-imprimir-comprobante");

  const cerrarModal = () => {
    if (modal) modal.classList.remove("active-modal");
  };

  if (btnX) btnX.onclick = cerrarModal;
  if (btnCerrar) btnCerrar.onclick = cerrarModal;
  if (modal) {
    modal.onclick = (e) => {
      if (e.target === modal) cerrarModal();
    };
  }
  if (btnImprimir) {
    btnImprimir.onclick = () => {
      window.print();
    };
  }
}

function formatearMontoRecibo(monto) {
  const numero = Number(monto) || 0;
  if (typeof formatearMoneda === "function") return formatearMoneda(numero);
  return "$" + numero.toLocaleString("es-CO");
}

function puedeVerComprobantePago() {
  if (typeof puedeUI !== "function") return false;
  return (
    puedeUI("pagos.ver") ||
    puedeUI("pagos.crear") ||
    puedeUI("pagos.anular") ||
    puedeUI("usuarios.gestionar")
  );
}

function llenarDropdownSociosPago() {
  const select = document.getElementById("pago-socio-id");
  if (!select) return;

  const listaSocios = Array.isArray(socios) ? socios : [];
  if (listaSocios.length === 0) {
    select.innerHTML = `<option value="">-- No hay socios registrados --</option>`;
    return;
  }
  select.innerHTML = listaSocios.map(s =>
    `<option value="${escaparHTML(s.id)}">${escaparHTML(s.nombre)} (ID: #${escaparHTML(s.id)})</option>`
  ).join("");
}

async function handlePagoSubmit(event) {
  event.preventDefault();
  const form = event.target;

  if (typeof validarFormulario === "function" && !validarFormulario(form)) {
    mostrarToast("Revisa los campos del recibo antes de confirmar la transacción.", "warning");
    return;
  }

  const socioId = parseInt(document.getElementById("pago-socio-id").value, 10);
  const monto = parseInt(document.getElementById("pago-monto").value, 10);
  const metodo = document.getElementById("pago-metodo").value;
  const fecha = document.getElementById("pago-fecha").value;

  const listaSocios = Array.isArray(socios) ? socios : [];
  const socio = listaSocios.find(s => Number(s.id) === socioId);
  if (!socio) {
    mostrarToast("Selecciona un socio válido antes de registrar el pago.", "warning");
    return;
  }

  const btnSubmit = document.getElementById("btn-save-pago");
  if (btnSubmit) btnSubmit.disabled = true;

  try {
    const resp = await llamarAPI(API_PAGOS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        socio_id: socioId,
        monto,
        metodo,
        fecha_pago: fecha
      })
    });

    const nuevoId = resp?.datos?.id ? Number(resp.datos.id) : (
      pagosCaja.length > 0 ? Math.max(...pagosCaja.map(p => Number(p.id) || 0)) + 1 : 1
    );

    const nuevoPago = {
      id: nuevoId,
      socioId,
      monto,
      fecha,
      metodo,
      nombreSocio: socio.nombre
    };

    if (!Array.isArray(pagosCaja)) pagosCaja = [];
    pagosCaja.unshift(nuevoPago);

    const socioIndex = listaSocios.findIndex(s => Number(s.id) === socioId);
    if (socioIndex !== -1) socios[socioIndex].estado = "Activo";

    if (typeof actualizarSQLConsola === "function") actualizarSQLConsola("INSERT_PAGO", nuevoPago);
    if (typeof guardarBD === "function") guardarBD();
    mostrarToast(resp.mensaje || `Pago registrado correctamente. '${socio.nombre}' se encuentra ahora Activo.`, "success");

    if (typeof limpiarAutosave === "function") limpiarAutosave(AUTOSAVE_KEY_PAGO);
    form.reset();
    const fechaInput = document.getElementById("pago-fecha");
    if (fechaInput && typeof fechaHoyISO === "function") fechaInput.value = fechaHoyISO();
    llenarDropdownSociosPago();

    await cargarPagosDesdeServidor();
  } catch (err) {
    mostrarToast(err.message || "No se pudo registrar el pago en el servidor.", "error");
  } finally {
    if (btnSubmit) btnSubmit.disabled = false;
  }
}

async function deletePago(id) {
  if (!puedeUI("pagos.anular")) {
    mostrarToast("Solo un administrador puede anular pagos.", "error");
    return;
  }

  const confirmado = typeof confirmarAccion === "function"
    ? await confirmarAccion("¿Deseas anular esta transacción de pago de mensualidad?")
    : confirm("¿Deseas anular esta transacción de pago de mensualidad?");
  if (!confirmado) return;

  try {
    await llamarAPI(`${API_PAGOS}?id=${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    pagosCaja = pagosCaja.filter(p => Number(p.id) !== Number(id));
    if (typeof guardarBD === "function") guardarBD();
    renderizarListaPagos();
    mostrarToast("Transacción anulada.", "success");
  } catch (err) {
    mostrarToast(err.message || "No se pudo anular el pago.", "error");
  }
}

function verComprobantePago(id) {
  if (!puedeVerComprobantePago()) {
    mostrarToast("No tienes permiso para ver comprobantes de pago.", "error");
    return;
  }

  const listaPagos = Array.isArray(pagosCaja) ? pagosCaja : [];
  const pago = listaPagos.find(p => Number(p.id) === Number(id));
  if (!pago) {
    mostrarToast("No se encontró el registro de pago seleccionado.", "warning");
    return;
  }

  const listaSocios = Array.isArray(socios) ? socios : [];
  const socio = listaSocios.find(s => Number(s.id) === Number(pago.socioId));
  const nombreReal = socio?.nombre || pago.nombreSocio || "Socio Eliminado";

  const codigoRecibo = `#P-${escaparHTML(pago.id)}`;
  const fechaPago = escaparHTML(pago.fecha || "");
  const metodoPago = escaparHTML(pago.metodo || "");
  const montoFormateado = escaparHTML(formatearMontoRecibo(pago.monto));
  const nombreSocio = escaparHTML(nombreReal);
  const idSocioTexto = escaparHTML(`#${pago.socioId}`);
  const estadoSocio = escaparHTML(socio && socio.estado ? socio.estado : "Activo");

  const contenido = document.getElementById("comprobante-pago-contenido");
  const modal = document.getElementById("modal-comprobante-pago");
  if (!contenido || !modal) return;

  contenido.innerHTML = `
    <div class="recibo-factura">
      <div class="recibo-factura-top">
        <div>
          <h4>Iron Habit Gym</h4>
          <p>Comprobante de Pago de Mensualidad</p>
        </div>
        <div class="recibo-factura-meta">
          <span class="recibo-folio-badge">Recibo ${codigoRecibo}</span>
          <small>Fecha: ${fechaPago}</small>
        </div>
      </div>

      <div class="recibo-factura-grid">
        <div>
          <div class="recibo-campo-label">Socio</div>
          <div class="recibo-campo-valor">${nombreSocio}</div>
          <div class="recibo-campo-label">ID Socio</div>
          <div class="recibo-campo-valor">${idSocioTexto}</div>
        </div>
        <div>
          <div class="recibo-campo-label">Método de Pago</div>
          <div class="recibo-campo-valor">${metodoPago}</div>
          <div class="recibo-campo-label">Estado del Socio</div>
          <div class="recibo-campo-valor"><span class="recibo-estado-tag">${estadoSocio}</span></div>
        </div>
      </div>

      <table class="recibo-detalle-tabla">
        <thead>
          <tr>
            <th>Concepto</th>
            <th>Fecha</th>
            <th class="recibo-text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Mensualidad / Caja (${codigoRecibo})</td>
            <td>${fechaPago}</td>
            <td class="recibo-text-right"><strong>${montoFormateado}</strong></td>
          </tr>
        </tbody>
      </table>

      <div class="recibo-total-box">
        <span>Total Registrado</span>
        <span class="recibo-total-monto">${montoFormateado}</span>
      </div>

      <p class="recibo-pie-nota">
        Soporte generado desde el módulo de Mensualidades y Caja de Iron Habit Gym.
      </p>
    </div>
  `;

  modal.classList.add("active-modal");
}

function renderizarListaPagos() {
  const pagosListBody = document.getElementById("pagos-list-body");
  if (!pagosListBody) return;

  const listaPagos = Array.isArray(pagosCaja) ? pagosCaja : [];
  if (listaPagos.length === 0) {
    pagosListBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding: 1.5rem;">Ningún ingreso registrado en caja por el momento.</td></tr>`;
    return;
  }

  const listaSocios = Array.isArray(socios) ? socios : [];
  const mostrarRecibo = puedeVerComprobantePago();
  const puedeAnular = typeof puedeUI === "function" && puedeUI("pagos.anular");

  pagosListBody.innerHTML = listaPagos.map(p => {
    const socio = listaSocios.find(s => Number(s.id) === Number(p.socioId));
    const socioNombre = socio?.nombre || p.nombreSocio || "Socio Eliminado";
    const idSeguro = escaparHTML(p.id);
    const btnRecibo = mostrarRecibo
      ? `<button type="button" class="btn-dash btn-dash-secondary btn-dash-sm" onclick="verComprobantePago(${idSeguro})" title="Ver / Imprimir comprobante"><i class="ti ti-printer"></i></button>`
      : "";
    const btnAnular = puedeAnular
      ? `<button type="button" class="btn-dash btn-dash-danger btn-dash-sm" onclick="deletePago(${idSeguro})" title="Anular pago"><i class="ti ti-trash"></i></button>`
      : "";

    return `
      <tr>
        <td>#P-${idSeguro}</td>
        <td style="font-weight:600;">${escaparHTML(socioNombre)}</td>
        <td style="font-weight:bold; color:var(--success);">${escaparHTML(formatearMontoRecibo(p.monto))}</td>
        <td>${escaparHTML(p.metodo)}</td>
        <td>${escaparHTML(p.fecha)}</td>
        <td style="display:flex; gap:0.375rem; flex-wrap:wrap;">${btnRecibo}${btnAnular}</td>
      </tr>
    `;
  }).join("");
}
