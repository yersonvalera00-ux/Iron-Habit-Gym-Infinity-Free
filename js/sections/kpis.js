/**
 * ==========================================================================
 * PESTAÑA: PANEL DE CONTROL (KPIS) — sections/kpis.html
 * initTabKpis() se ejecuta cada vez que dashboard.js inserta este fragmento.
 * ==========================================================================
 */
function escaparTextoKPI(valor) {
  if (typeof escaparHTML === "function") return escaparHTML(valor);
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatearMonedaKPI(valor) {
  const monto = Number(valor) || 0;
  if (typeof formatearMoneda === "function") return formatearMoneda(monto);
  return "$" + monto.toLocaleString("es-CO");
}

function initTabKpis() {
  const listaSocios = Array.isArray(socios) ? socios : [];
  const listaPagos = Array.isArray(pagosCaja) ? pagosCaja : [];

  const totalSocios = listaSocios.length;
  let activos = 0;
  let vencidos = 0;

  for (let i = 0; i < totalSocios; i++) {
    const estadoNorm = String(listaSocios[i]?.estado ?? "").trim().toLowerCase();
    if (estadoNorm === "activo") activos++;
    else if (estadoNorm === "vencido") vencidos++;
  }

  let totalCaja = 0;
  for (let i = 0; i < listaPagos.length; i++) {
    totalCaja += Number(listaPagos[i]?.monto) || 0;
  }

  const porcentajeActivos = totalSocios > 0 ? Math.round((activos / totalSocios) * 100) : 0;

  const elTotal = document.getElementById("kpi-total-socios");
  const elActivos = document.getElementById("kpi-active-socios");
  const elVencidos = document.getElementById("kpi-expired-socios");
  const elIngresos = document.getElementById("kpi-monthly-income");

  if (elTotal) elTotal.textContent = totalSocios;
  if (elActivos) elActivos.textContent = activos;
  if (elVencidos) elVencidos.textContent = vencidos;
  if (elIngresos) elIngresos.textContent = formatearMonedaKPI(totalCaja);

  const porcentajeEl = document.querySelector("#kpi-active-socios ~ .kpi-card-sub.up span");
  if (porcentajeEl) porcentajeEl.textContent = porcentajeActivos + "%";

  const kpiRecentTable = document.getElementById("kpi-recent-members-table");
  if (kpiRecentTable) {
    if (totalSocios === 0) {
      kpiRecentTable.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding: 1.5rem;">No hay socios registrados en el sistema. Registra uno en la sección de Socios.</td></tr>`;
    } else {
      const tarifas = (typeof configuracionTarifas === "object" && configuracionTarifas !== null) ? configuracionTarifas : {};
      kpiRecentTable.innerHTML = listaSocios.map(s => {
        const plan = tarifas[s.membresiaId]?.tipo || s.membresiaId || "Personalizado";
        const estadoOriginal = String(s.estado ?? "Pendiente").trim();
        const estadoNorm = estadoOriginal.toLowerCase();

        let badgeClass = "pending";
        if (estadoNorm === "activo") badgeClass = "active";
        else if (estadoNorm === "vencido") badgeClass = "expired";

        return `
          <tr>
            <td style="font-weight:600;">${escaparTextoKPI(s.nombre)}</td>
            <td>${escaparTextoKPI(plan)}</td>
            <td>${escaparTextoKPI(s.fecha)}</td>
            <td><span class="badge-status ${badgeClass}">${escaparTextoKPI(estadoOriginal)}</span></td>
          </tr>
        `;
      }).join("");
    }
  }

  renderizarGraficaIngresos();
}

/** Genera o actualiza la barra de ingresos SVG usada en Estadísticas */
function renderizarGraficaIngresos() {
  const container = document.getElementById("chart-bars-income-container");
  if (!container) return;

  const listaPagos = Array.isArray(pagosCaja) ? pagosCaja : [];
  let ingresosMesActual = 0;
  for (let i = 0; i < listaPagos.length; i++) {
    ingresosMesActual += Number(listaPagos[i]?.monto) || 0;
  }
  const ingresosMesAnterior = 420000;

  const alturaMax = 140;
  const ingresosMax = Math.max(ingresosMesActual, ingresosMesAnterior, 1000000);

  const alturaBarra1 = (ingresosMesAnterior / ingresosMax) * alturaMax;
  const alturaBarra2 = (ingresosMesActual / ingresosMax) * alturaMax;

  const yBarra1 = 170 - alturaBarra1;
  const yBarra2 = 170 - alturaBarra2;

  const rect1 = container.querySelector('[data-bar="anterior"]');
  const rect2 = container.querySelector('[data-bar="actual"]');
  const text1 = container.querySelector('[data-label="anterior"]');
  const text2 = container.querySelector('[data-label="actual"]');

  if (rect1 && rect2 && text1 && text2) {
    rect1.setAttribute("y", yBarra1);
    rect1.setAttribute("height", alturaBarra1);
    const title1 = rect1.querySelector("title");
    if (title1) title1.textContent = `Mes Anterior: ${formatearMonedaKPI(ingresosMesAnterior)}`;
    text1.setAttribute("y", yBarra1 - 8);
    text1.textContent = `$${Math.round(ingresosMesAnterior / 1000)}k`;

    rect2.setAttribute("y", yBarra2);
    rect2.setAttribute("height", alturaBarra2);
    const title2 = rect2.querySelector("title");
    if (title2) title2.textContent = `Mes Actual: ${formatearMonedaKPI(ingresosMesActual)}`;
    text2.setAttribute("y", yBarra2 - 8);
    text2.textContent = `$${Math.round(ingresosMesActual / 1000)}k`;
    return;
  }

  container.innerHTML = `
    <rect data-bar="anterior" x="100" y="${yBarra1}" width="50" height="${alturaBarra1}" fill="#cbd5e1" rx="4">
      <title>Mes Anterior: ${formatearMonedaKPI(ingresosMesAnterior)}</title>
    </rect>
    <text data-label="anterior" x="125" y="${yBarra1 - 8}" font-size="9" font-weight="bold" fill="#64748b" text-anchor="middle">$${Math.round(ingresosMesAnterior / 1000)}k</text>

    <rect data-bar="actual" x="230" y="${yBarra2}" width="50" height="${alturaBarra2}" fill="var(--accent)" rx="4">
      <title>Mes Actual: ${formatearMonedaKPI(ingresosMesActual)}</title>
    </rect>
    <text data-label="actual" x="255" y="${yBarra2 - 8}" font-size="10" font-weight="bold" fill="var(--accent)" text-anchor="middle">$${Math.round(ingresosMesActual / 1000)}k</text>
  `;
}
