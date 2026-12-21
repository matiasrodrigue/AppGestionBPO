const STORAGE_KEY = "priorizacion_horas_v1";
const SESSION_KEY = "priorizacion_sesion_usuario";
const NOTIF_KEY = "priorizacion_notificaciones_por_usuario_v4";

const ESTADOS_PERMITIDOS = ["Finalizada", "En curso", "Listo"];

const USUARIOS = {
  "veronica.cornes@ypf.com": { nombre: "Veronica", area: "Desarrollo", clavesArea: ["desa", "desarrollo"], verHoras: false },
  "carolina.woodgate@ypf.com": { nombre: "Carolina", area: "Desarrollo", clavesArea: ["desa", "desarrollo"], verHoras: false },
  "julieta.iglesias@ypf.com":  { nombre: "Julieta",  area: "Compensaciones", clavesArea: ["compe", "compensaciones"], verHoras: false },
  "eliana.s.trujillo@ypf.com":   { nombre: "Eliana",   area: "Liderazgo", clavesArea: ["lider", "liderazgo"], verHoras: false },
  "maria.cuestas@ypf.com":     { nombre: "Mery",     area: "Reclutamiento", clavesArea: ["reclu", "reclutamiento"], verHoras: false },
  "matiasagustin.rodriguez@ypf.com":      { nombre: "BPO Admin", area: "Todas", clavesArea: null, verHoras: true }
};

let usuarioActual = null;
let vistaActiva = "principal"; // "principal" | "dashboard"

let CONFIG = { titulo: "Priorización de horas · Todas las horas", meta: 200 };
let DATA = [];
let ESCENARIOS = [];
let ESC_AUTO = false;
let AREAS = [];
let INICIAL = 0;
let state = {};
let snapshotPrevio = {};
let notifPorUsuario = {};
let dropdownAbierto = false;
let filtro = "Todas", filtroEntregable = "Todos", q = "";
let ORIGEN_ACTUAL = "datos de ejemplo";

const $ = s => document.querySelector(s);
const escHTML = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const normalizar = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const fmt = n => Number.isInteger(n) ? String(n) : Number(n).toFixed(1);
const total = () => DATA.reduce((s, x) => s + (state[x.id] ? state[x.id].h : x.h), 0);
const totalEsc = e => DATA.reduce((s, x) => s + (x.id in e.cambios ? e.cambios[x.id] : x.h), 0);

const PALETA = [
  ["#E0E9FA", "#0033A0"], ["#DDF3FB", "#00739E"], ["#E8E4FA", "#4B3BA8"], ["#E3F5EC", "#1E8E5A"],
  ["#FFF1DD", "#9A5B00"], ["#EEF0F4", "#44546A"], ["#FBE9EA", "#A12A33"], ["#E6F7F5", "#0E7C70"]
];
const colorArea = a => {
  const [bg, fg] = PALETA[Math.max(0, AREAS.indexOf(a)) % PALETA.length];
  return `background:${bg};color:${fg}`;
};

function claseBadgeEstado(estadoRaw) {
  const norm = normalizar(estadoRaw);
  if (/finaliz|terminad|complet|cerrad|hecho/.test(norm)) return "fin";
  if (/listo/.test(norm)) return "listo";
  if (/curso|progres|desarroll|testing|prueba/.test(norm)) return "curso";
  if (/pendient|analisis|espera|por hacer/.test(norm)) return "pend";
  if (/posterg|cancel|frenad|bloquead/.test(norm)) return "post";
  return "otro";
}

function renderBadgeEstado(estadoRaw) {
  const texto = String(estadoRaw ?? "").trim() || "Sin estado";
  const cls = claseBadgeEstado(texto);
  return `<span class="badge-estado ${cls}">${escHTML(texto)}</span>`;
}

function renderEstadoCelda(item, esBpo) {
  const estadoActual = String(item.es ?? "").trim() || "En curso";
  if (!esBpo) {
    return renderBadgeEstado(estadoActual);
  }
  const cls = claseBadgeEstado(estadoActual);
  const opciones = ESTADOS_PERMITIDOS.includes(estadoActual)
    ? ESTADOS_PERMITIDOS
    : [estadoActual, ...ESTADOS_PERMITIDOS];

  return `
    <select class="estado-select ${cls}" aria-label="Estado de ${escHTML(item.t)}">
      ${opciones.map(op => `<option value="${escHTML(op)}" ${op === estadoActual ? "selected" : ""}>${escHTML(op)}</option>`).join("")}
    </select>
  `;
}

function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

function claveEmail(emailRaw) {
  return normalizar(emailRaw).replace(/\s+/g, "");
}

function asegurarBandejaUsuario(emailRaw) {
  const email = claveEmail(emailRaw);
  if (!email) return [];
  if (!Array.isArray(notifPorUsuario[email])) {
    notifPorUsuario[email] = [];
  }
  return notifPorUsuario[email];
}

function usuarioPuedeVerArea(email, perfil, areaItem) {
  if (!perfil) return false;
  if (perfil.verHoras || !perfil.clavesArea) return true;
  const norm = normalizar(areaItem);
  return perfil.clavesArea.some(clave => norm.includes(clave));
}

function crearSnapshotActual() {
  const snap = {};
  DATA.forEach(x => {
    const s = state[x.id] || { h: x.h, nota: "" };
    snap[x.id] = {
      h: Number(s.h),
      nota: String(s.nota ?? "").trim(),
      es: String(x.es ?? "").trim(),
      area: x.a,
      titulo: x.t
    };
  });
  return snap;
}

function guardarNotificaciones() {
  try {
    localStorage.setItem(NOTIF_KEY, JSON.stringify({
      porUsuario: notifPorUsuario,
      snapshotPrevio
    }));
  } catch (e) {}
}

function poblarInicialesPorUsuario() {
  Object.entries(USUARIOS).forEach(([email, perfil]) => {
    const k = claveEmail(email);
    const iniciales = DATA
      .filter(x => usuarioPuedeVerArea(k, perfil, x.a) && String((state[x.id] && state[x.id].nota) || "").trim() !== "")
      .map(x => {
        const post = Number((state[x.id] && state[x.id].h) ?? x.h) <= 0;
        return {
          id: `${x.id}-init-${k}-${Date.now()}`,
          itemId: x.id,
          area: x.a,
          postergada: post,
          titulo: `${x.id} · ${x.t}`,
          mensaje: perfil.verHoras
            ? `Novedad / acción registrada: "${String(state[x.id].nota).trim()}"`
            : "Tenés un nuevo comentario",
          fecha: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
          leida: false
        };
      });
    notifPorUsuario[k] = iniciales;
  });
}

function cargarNotificacionesIniciales() {
  notifPorUsuario = {};
  Object.keys(USUARIOS).forEach(email => {
    notifPorUsuario[claveEmail(email)] = [];
  });

  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.porUsuario && typeof parsed.porUsuario === "object") {
        Object.keys(USUARIOS).forEach(email => {
          const k = claveEmail(email);
          notifPorUsuario[k] = Array.isArray(parsed.porUsuario[k]) ? parsed.porUsuario[k] : [];
        });
      }
      snapshotPrevio = parsed.snapshotPrevio && typeof parsed.snapshotPrevio === "object"
        ? parsed.snapshotPrevio
        : crearSnapshotActual();
    } else {
      snapshotPrevio = crearSnapshotActual();
      poblarInicialesPorUsuario();
      guardarNotificaciones();
    }
  } catch (e) {
    snapshotPrevio = crearSnapshotActual();
    poblarInicialesPorUsuario();
  }
}

function registrarActualizacionItem(itemId, motivoManual = "") {
  const item = DATA.find(d => d.id === itemId);
  if (!item) return;
  const actual = state[itemId] || { h: item.h, nota: "" };
  const prev = snapshotPrevio[itemId] || { h: item.h, nota: "", es: item.es || "" };

  const notaActual = String(actual.nota ?? "").trim();
  const notaPrev = String(prev.nota ?? "").trim();
  const cambioComentario = notaActual !== notaPrev;
  const tieneComentarioNuevo = cambioComentario && notaActual !== "";
  const comentarioEliminado = cambioComentario && notaActual === "";

  const estadoActual = String(item.es ?? "").trim();
  const estadoPrev = String(prev.es ?? "").trim();
  const cambioEstado = estadoActual !== estadoPrev;

  const estaPostergada = Number(actual.h) <= 0;

  const detallesBpo = [];
  if (cambioEstado) {
    detallesBpo.push(`estado cambiado de "${estadoPrev || "Sin estado"}" a "${estadoActual}"`);
  }
  if (Number(actual.h) !== Number(prev.h)) {
    if (Number(actual.h) === 0) {
      detallesBpo.push("historia postergada (0 hs)");
    } else if (Number(actual.h) < Number(prev.h)) {
      detallesBpo.push(`horas reducidas de ${fmt(prev.h)} a ${fmt(actual.h)} hs`);
    } else {
      detallesBpo.push(`horas actualizadas a ${fmt(actual.h)} hs`);
    }
  }
  if (cambioComentario) {
    detallesBpo.push(notaActual ? `nuevo comentario / acción: "${notaActual}"` : "comentario eliminado");
  }

  const textoBpo = detallesBpo.length ? detallesBpo.join(" · ") : (motivoManual || "Historia actualizada");
  const horaActual = new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

  Object.entries(USUARIOS).forEach(([email, perfil]) => {
    const k = claveEmail(email);
    if (!usuarioPuedeVerArea(k, perfil, item.a)) return;

    if (perfil.verHoras) {
      const bandeja = asegurarBandejaUsuario(k).filter(n => !(n.itemId === itemId && !n.leida));
      bandeja.unshift({
        id: `${itemId}-${k}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId,
        area: item.a,
        postergada: estaPostergada,
        titulo: `${item.id} · ${item.t}`,
        mensaje: textoBpo,
        fecha: horaActual,
        leida: false
      });
      notifPorUsuario[k] = bandeja.slice(0, 40);
      return;
    }

    if (cambioEstado || tieneComentarioNuevo) {
      const partes = [];
      if (cambioEstado) partes.push(`Tu historia cambió de estado a "${estadoActual}"`);
      if (tieneComentarioNuevo) partes.push("Tenés un nuevo comentario");

      const bandeja = asegurarBandejaUsuario(k).filter(n => n.itemId !== itemId);
      bandeja.unshift({
        id: `${itemId}-${k}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId,
        area: item.a,
        postergada: estaPostergada,
        titulo: `${item.id} · ${item.t}`,
        mensaje: partes.join(" · "),
        fecha: horaActual,
        leida: false
      });
      notifPorUsuario[k] = bandeja.slice(0, 40);
    } else if (comentarioEliminado) {
      notifPorUsuario[k] = asegurarBandejaUsuario(k).filter(n => n.itemId !== itemId);
    } else if (Number(actual.h) !== Number(prev.h)) {
      asegurarBandejaUsuario(k).forEach(n => {
        if (n.itemId === itemId) n.postergada = estaPostergada;
      });
    }
  });

  snapshotPrevio[itemId] = {
    h: Number(actual.h),
    nota: notaActual,
    es: estadoActual,
    area: item.a,
    titulo: item.t
  };

  guardarNotificaciones();
  renderNotificaciones();
}

function notificacionesVisiblesUsuario() {
  if (!usuarioActual) return [];
  const k = claveEmail(usuarioActual.email);
  return asegurarBandejaUsuario(k);
}

function renderNotificaciones() {
  const badge = $("#bellBadge");
  const bell = $("#btnBell");
  const list = $("#notifList");
  if (!badge || !bell || !list || !usuarioActual) return;

  const visibles = notificacionesVisiblesUsuario();
  const noLeidas = visibles.filter(n => !n.leida).length;

  badge.textContent = noLeidas > 99 ? "99+" : String(noLeidas);
  badge.classList.toggle("hidden", noLeidas === 0);
  bell.classList.toggle("has-unread", noLeidas > 0);

  if (!visibles.length) {
    list.innerHTML = `<div class="notif-empty">No tenés actualizaciones pendientes por el momento.</div>`;
    return;
  }

  list.innerHTML = visibles.map(n => `
    <div class="notif-item ${n.leida ? "" : "unread"}" data-notif-id="${escHTML(n.id)}" data-item-id="${escHTML(n.itemId)}">
      <div class="notif-item-top">
        <span class="notif-tag">${n.leida ? "✓ Leída" : "🔔 Actualización"} · ${escHTML(n.area)}</span>
        <div class="notif-meta-right">
          <span class="notif-time">${escHTML(n.fecha)}</span>
          ${!n.leida ? `<button type="button" class="notif-mark-one" data-marcar-una="${escHTML(n.id)}">Marcar leída</button>` : ""}
        </div>
      </div>
      <button type="button" class="notif-ir-btn" data-ir-notif="${escHTML(n.id)}" data-item-id="${escHTML(n.itemId)}">
        <span class="notif-title">${escHTML(n.titulo)}</span>
        <span class="notif-desc">${escHTML(n.mensaje)}</span>
      </button>
    </div>
  `).join("");
}

function posicionarDropdownNotif() {
  const dd = $("#notifDropdown");
  const headerEl = $("header");
  if (!dd || !dropdownAbierto) return;

  if (window.innerWidth <= 640) {
    const hRect = headerEl ? headerEl.getBoundingClientRect() : null;
    const topPos = hRect ? Math.max(12, Math.round(hRect.bottom + 8)) : 176;
    const maxH = Math.min(270, Math.max(150, window.innerHeight - topPos - 24));
    dd.style.top = `${topPos}px`;
    dd.style.maxHeight = `${maxH}px`;
    const list = dd.querySelector(".notif-list");
    if (list) list.style.maxHeight = `${Math.max(100, maxH - 56)}px`;
  } else {
    dd.style.top = "";
    dd.style.maxHeight = "";
    const list = dd.querySelector(".notif-list");
    if (list) list.style.maxHeight = "";
  }
}

function toggleDropdownNotif(forzarEstado) {
  const dd = $("#notifDropdown");
  const btn = $("#btnBell");
  if (!dd || !btn) return;
  dropdownAbierto = typeof forzarEstado === "boolean" ? forzarEstado : !dropdownAbierto;
  dd.classList.toggle("open", dropdownAbierto);
  btn.setAttribute("aria-expanded", String(dropdownAbierto));
  if (dropdownAbierto) {
    renderNotificaciones();
    posicionarDropdownNotif();
  }
}

function enfocarHistoriaEnTabla(itemId) {
  if (!itemId) return;
  cambiarPantalla("principal");

  const item = DATA.find(d => d.id === itemId);
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  const estaPost = item ? esPostergada(item) : false;

  if (!esBpo && estaPost) {
    const li = document.querySelector(`#decisiones li[data-post-id="${CSS.escape(itemId)}"]`) || $("#seccionPostergadas");
    if (li) {
      li.scrollIntoView({ behavior: "smooth", block: "center" });
      if (li.tagName === "LI") {
        li.classList.remove("post-resaltada");
        void li.offsetWidth;
        li.classList.add("post-resaltada");
        setTimeout(() => li.classList.remove("post-resaltada"), 2800);
      }
    }
    return;
  }

  let tr = document.querySelector(`#tbody tr[data-id="${CSS.escape(itemId)}"]`);
  if (!tr) {
    q = "";
    if ($("#buscar")) $("#buscar").value = "";
    filtro = "Todas";
    filtroEntregable = "Todos";
    renderChips();
    renderEntregablesKU();
    renderTable();
    tr = document.querySelector(`#tbody tr[data-id="${CSS.escape(itemId)}"]`);
  }

  if (tr) {
    tr.scrollIntoView({ behavior: "smooth", block: "center" });
    tr.classList.remove("fila-resaltada");
    void tr.offsetWidth;
    tr.classList.add("fila-resaltada");
    setTimeout(() => tr.classList.remove("fila-resaltada"), 2800);
  }
}

function esPostergada(item) {
  const hActual = state[item.id] ? state[item.id].h : item.h;
  return hActual <= 0;
}

function coincideAreaUsuario(areaItem) {
  if (!usuarioActual || !usuarioActual.clavesArea) return true;
  const norm = normalizar(areaItem);
  return usuarioActual.clavesArea.some(clave => norm.includes(clave));
}

function datosVisibles() {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  return DATA.filter(x => {
    if (!coincideAreaUsuario(x.a)) return false;
    if (!esBpo && esPostergada(x)) return false;
    return true;
  });
}

function cambiarPantalla(nombreVista) {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  vistaActiva = (nombreVista === "dashboard" && esBpo) ? "dashboard" : "principal";

  const pPrincipal = $("#pantallaPrincipal");
  const pDashboard = $("#pantallaDashboardDemandas");

  if (pPrincipal) pPrincipal.style.display = vistaActiva === "principal" ? "block" : "none";
  if (pDashboard) pDashboard.style.display = vistaActiva === "dashboard" ? "block" : "none";

  if (vistaActiva === "dashboard") {
    renderDashboardDemandas();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function aplicarPermisosUsuario() {
  const overlay = $("#loginOverlay");
  const wrap = $("#appWrap");
  const userBar = $("#userBar");

  if (!usuarioActual) {
    dropdownAbierto = false;
    cerrarModalEtapa();
    cerrarModalAreaEntregable();
    if ($("#notifDropdown")) $("#notifDropdown").classList.remove("open");
    if (overlay) overlay.style.display = "flex";
    if (wrap) wrap.style.display = "none";
    if (userBar) userBar.style.display = "none";
    return;
  }

  asegurarBandejaUsuario(usuarioActual.email);
  if (overlay) overlay.style.display = "none";
  if (wrap) wrap.style.display = "block";
  if (userBar) userBar.style.display = "flex";
  if ($("#userInfo")) $("#userInfo").textContent = `${usuarioActual.email} · Área: ${usuarioActual.area}`;

  document.body.classList.toggle("sin-horas", !usuarioActual.verHoras);

  if ($("#filtroAreaWrap")) {
    $("#filtroAreaWrap").style.display = usuarioActual.verHoras ? "flex" : "none";
  }
  filtro = "Todas";
  filtroEntregable = "Todos";
  vistaActiva = "principal";
  renderAll();
  renderNotificaciones();
  cambiarPantalla("principal");
}

function iniciarSesion(emailRaw) {
  const email = claveEmail(emailRaw);
  const perfil = USUARIOS[email];
  const errEl = $("#loginError");
  if (!perfil) {
    if (errEl) errEl.textContent = "Correo no autorizado. Verificá el mail ingresado.";
    return false;
  }
  usuarioActual = { email, ...perfil };
  try { sessionStorage.setItem(SESSION_KEY, email); } catch (e) {}
  if (errEl) errEl.textContent = "";
  aplicarPermisosUsuario();
  return true;
}

function cerrarSesion() {
  usuarioActual = null;
  vistaActiva = "principal";
  dropdownAbierto = false;
  cerrarModalEtapa();
  cerrarModalAreaEntregable();
  if ($("#notifDropdown")) $("#notifDropdown").classList.remove("open");
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  if ($("#loginEmail")) $("#loginEmail").value = "";
  if ($("#loginError")) $("#loginError").textContent = "";
  aplicarPermisosUsuario();
}

function guardarLocal() {
  try {
    const payload = { CONFIG, DATA, ESCENARIOS, ESC_AUTO, state, origen: ORIGEN_ACTUAL };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn("No se pudo guardar en localStorage:", e);
  }
}

function restaurarLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.DATA) || !saved.DATA.length) return false;

    DATA = saved.DATA;
    CONFIG = { ...CONFIG, ...(saved.CONFIG || {}) };
    ESCENARIOS = saved.ESCENARIOS || [];
    ESC_AUTO = Boolean(saved.ESC_AUTO);
    ORIGEN_ACTUAL = saved.origen || "sesión guardada";
    INICIAL = DATA.reduce((s, x) => s + x.h, 0);
    AREAS = [...new Set(DATA.map(x => x.a))];
    state = saved.state || {};
    DATA.forEach(x => {
      if (!state[x.id]) state[x.id] = { h: x.h, nota: "" };
    });

    if ($("#fuente")) {
      $("#fuente").textContent = `Origen de los datos: ${ORIGEN_ACTUAL} (guardado local) · ${DATA.length} historias · ${AREAS.length} áreas`;
    }
    return true;
  } catch (e) {
    return false;
  }
}

function cargarDatos(data, escenarios, config, origen) {
  DATA = data;
  CONFIG = { ...CONFIG, ...(config || {}) };
  ORIGEN_ACTUAL = origen;
  INICIAL = DATA.reduce((s, x) => s + x.h, 0);
  AREAS = [...new Set(DATA.map(x => x.a))];
  state = {};
  DATA.forEach(x => state[x.id] = { h: x.h, nota: "" });
  filtro = "Todas";
  filtroEntregable = "Todos";
  q = "";
  if ($("#buscar")) $("#buscar").value = "";

  if (escenarios && escenarios.length) {
    ESCENARIOS = escenarios;
    ESC_AUTO = false;
  } else {
    ESCENARIOS = generarEscenariosAuto();
    ESC_AUTO = true;
  }

  if ($("#fuente")) {
    $("#fuente").textContent = `Origen de los datos: ${origen} · ${DATA.length} historias · ${AREAS.length} áreas`;
  }
  snapshotPrevio = crearSnapshotActual();
  poblarInicialesPorUsuario();
  guardarLocal();
  guardarNotificaciones();
}

function generarEscenariosAuto() {
  const meta = CONFIG.meta, lista = [];
  if (INICIAL <= meta) return lista;

  const ordenadas = [...DATA].sort((x, y) => y.p - x.p || y.h - x.h);
  let t = INICIAL;
  const cA = {};
  for (const x of ordenadas) {
    if (t <= meta) break;
    cA[x.id] = 0;
    t -= x.h;
  }
  lista.push({ k: "A", nombre: "Postergar por menor prioridad", desc: describir(cA), cambios: cA });

  const cB = {};
  DATA.forEach(x => {
    const e = normalizar(x.e + " " + x.t);
    if (/factib|analisis|asesor/.test(e)) cB[x.id] = 0;
  });
  if (Object.keys(cB).length) {
    lista.push({ k: "B", nombre: "Postergar lo que está en análisis / factibilidad", desc: describir(cB), cambios: cB });
  }

  const f = meta / INICIAL, cC = {};
  DATA.forEach(x => {
    const n = Math.floor(x.h * f);
    if (n < x.h) cC[x.id] = n;
  });
  lista.push({
    k: lista.length ? "C" : "A",
    nombre: `Recorte parejo del ${Math.round((1 - f) * 100)}%`,
    desc: "Todas las historias bajan sus horas en la misma proporción.",
    cambios: cC
  });
  return lista;
}

function describir(cambios) {
  const items = DATA.filter(x => x.id in cambios).map(x => {
    const n = cambios[x.id];
    return n === 0 ? `${x.t} (−${fmt(x.h)})` : `${x.t}: ${fmt(x.h)}→${fmt(n)}`;
  });
  if (!items.length) return "Sin cambios.";
  return escHTML(items.slice(0, 5).join(" · ")) + (items.length > 5 ? ` y ${items.length - 5} más.` : ".");
}

function renderEncabezado() {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  const tituloMostrar = esBpo
    ? "Priorización de horas · Todas las horas"
    : `Priorización de demandas · Área ${usuarioActual ? usuarioActual.area : ""}`;

  if ($("#titulo")) $("#titulo").textContent = tituloMostrar;
  document.title = tituloMostrar;

  if ($("#subtitulo")) {
    if (esBpo) {
      $("#subtitulo").innerHTML = `Objetivo: pasar de <b>${fmt(INICIAL)} hs</b> a <b>${fmt(CONFIG.meta)} hs</b> decidiendo junto al usuario qué historias se postergan o se reducen.`;
    } else {
      $("#subtitulo").textContent = "Consultá las historias activas asignadas a tu área y filtrá por entregable.";
    }
  }

  if ($("#kInicial")) $("#kInicial").textContent = fmt(INICIAL);
  if ($("#inMeta")) $("#inMeta").value = CONFIG.meta;
  if ($("#lgMeta")) $("#lgMeta").textContent = `Meta: ${fmt(CONFIG.meta)} hs`;
  if ($("#lgIni")) $("#lgIni").textContent = `${fmt(INICIAL)} hs`;
}

function renderEscenarios() {
  if (!usuarioActual || !usuarioActual.verHoras || !$("#escenarios")) return;
  $("#escenarios").innerHTML = ESCENARIOS.length ? ESCENARIOS.map((e, i) => {
    const t = totalEsc(e), dif = INICIAL - t, ok = t <= CONFIG.meta;
    return `<button type="button" class="esc" data-i="${i}"><b>${escHTML(e.k)} · ${escHTML(e.nombre)}</b>
      <small>${e.desc}</small>
      <span class="res ${ok ? '' : 'bad'}">−${fmt(dif)} hs → ${fmt(t)} hs ${ok ? '✔' : '(no llega a la meta)'}</span></button>`;
  }).join("") : `<p class="hint" style="margin:0">Las horas estimadas ya están dentro de la meta: no hace falta recortar.</p>`;
}

function renderChips() {
  if (!$("#chips")) return;
  $("#chips").innerHTML = ["Todas", ...AREAS].map(a =>
    `<button type="button" class="chip ${a === filtro ? 'on' : ''}" data-a="${escHTML(a)}">${escHTML(a)}</button>`).join("");
}

function categoriaEntregable(entregableRaw) {
  const raw = String(entregableRaw ?? "").trim();
  const norm = normalizar(raw);
  if (!norm) return "Sin entregable";

  const tieneProd = /\bprod(uccion)?\b/.test(norm);
  const tieneTest = /\btest(ing)?\b/.test(norm);

  if (tieneProd && tieneTest) return "Test + producción";
  if (tieneProd) return "producción";
  if (tieneTest) return "test";
  if (/factib|analisis|asesor/.test(norm)) return "análisis";
  return raw;
}

function clasificarEtapaDemanda(entregableRaw) {
  const norm = normalizar(entregableRaw);
  if (/prod(uccion)?/.test(norm)) return "prod";
  if (/test(ing)?|prueba/.test(norm)) return "test";
  if (/factib|analisis|asesor/.test(norm)) return "anal";
  return "otro";
}

function obtenerGruposEntregablesArea() {
  const visibles = datosVisibles();
  const grupos = new Map();
  visibles.forEach(x => {
    const cat = categoriaEntregable(x.e);
    if (!grupos.has(cat)) grupos.set(cat, []);
    grupos.get(cat).push(x);
  });
  return { visibles, grupos };
}

function abrirModalAreaEntregable(catSeleccionada) {
  if (!usuarioActual || usuarioActual.verHoras) return;
  const { visibles, grupos } = obtenerGruposEntregablesArea();
  const esTotal = !catSeleccionada || catSeleccionada === "TOTAL" || catSeleccionada === "Todos";
  const items = esTotal ? visibles : (grupos.get(catSeleccionada) || []);

  const modal = $("#modalAreaEntregable");
  const titEl = $("#modalAreaTitulo");
  const subEl = $("#modalAreaSub");
  const bodyEl = $("#modalAreaBody");
  const footEl = $("#modalAreaFootInfo");
  if (!modal || !titEl || !subEl || !bodyEl) return;

  const tituloEtiqueta = esTotal ? "Todas las historias activas" : `Entregable: ${catSeleccionada}`;
  titEl.textContent = `${tituloEtiqueta} · Área ${usuarioActual.area}`;
  subEl.textContent = `${items.length} ${items.length === 1 ? "historia activa" : "historias activas"} en tu área`;
  if (footEl) {
    footEl.textContent = esTotal
      ? "Mostrando todas las historias activas del área."
      : `Filtro activo en tabla: ${catSeleccionada}`;
  }

  if (!items.length) {
    bodyEl.innerHTML = `<p class="vacio">No hay historias activas para este criterio en tu área.</p>`;
  } else {
    bodyEl.innerHTML = items.map(x => {
      const nota = String((state[x.id] && state[x.id].nota) || "").trim();
      return `
        <div class="area-popup-card">
          <div class="area-popup-top">
            <div class="area-popup-badges">
              <span class="area-pill-prio">P${escHTML(x.p)}</span>
              <span class="area-pill-id">${escHTML(x.id)}</span>
              <span class="tag" style="${colorArea(x.a)}">${escHTML(x.a)}</span>
              ${renderBadgeEstado(x.es)}
            </div>
          </div>
          <div class="area-popup-tit">${escHTML(x.t)}</div>
          <div class="area-popup-meta">
            <span><b>Responsable:</b> ${escHTML(x.r || "Sin asignar")}</span>
            <span><b>Entregable:</b> ${escHTML(x.e || "Sin definir")}</span>
          </div>
          ${x.d ? `<div class="area-popup-desc"><b>Detalle:</b> ${escHTML(x.d)}</div>` : ""}
          ${nota ? `<div class="post-comentario-box"><span class="nota-badge">🔔 Novedad / Acción</span> <span class="nota-ro-texto">${escHTML(nota)}</span></div>` : ""}
          <div class="area-popup-foot">
            <button type="button" class="btn sec" style="padding:5px 11px;font-size:12px" data-ir-tabla-area="${escHTML(x.id)}">Ver en tabla →</button>
          </div>
        </div>
      `;
    }).join("");
  }

  modal.classList.add("open");
}

function cerrarModalAreaEntregable() {
  const modal = $("#modalAreaEntregable");
  if (modal) modal.classList.remove("open");
}

function abrirModalEtapa(etapa) {
  const titulosEtapa = {
    prod: "En Producción",
    test: "En Test",
    anal: "En Análisis"
  };
  const nombreEtapa = titulosEtapa[etapa];
  if (!nombreEtapa) return;

  const items = DATA.filter(x => clasificarEtapaDemanda(x.e) === etapa);
  const activas = items.filter(x => !esPostergada(x));
  const hsEst = items.reduce((s, x) => s + x.h, 0);
  const hsAct = items.reduce((s, x) => s + (state[x.id] ? state[x.id].h : x.h), 0);

  const modal = $("#modalEtapa");
  const titEl = $("#modalEtapaTitulo");
  const subEl = $("#modalEtapaSub");
  const bodyEl = $("#modalEtapaBody");
  if (!modal || !titEl || !subEl || !bodyEl) return;

  titEl.textContent = `Detalle · ${nombreEtapa}`;
  subEl.textContent = `${items.length} ${items.length === 1 ? "historia" : "historias"} (${activas.length} activas) · ${fmt(hsAct)} hs actuales de ${fmt(hsEst)} hs estimadas`;

  if (!items.length) {
    bodyEl.innerHTML = `<p class="vacio">No hay historias en esta etapa actualmente.</p>`;
  } else {
    bodyEl.innerHTML = items.map(x => {
      const s = state[x.id] || { h: x.h, nota: "" };
      const post = esPostergada(x);
      return `
        <div class="modal-item">
          <div class="modal-item-top">
            <div>
              <span class="prio">P${x.p}</span> ·
              <span class="tag" style="${colorArea(x.a)}">${escHTML(x.a)}</span>
              ${renderBadgeEstado(x.es)}
              <span class="modal-item-title"> ${escHTML(x.t)}</span>
              <span class="dm"> (${escHTML(x.id)})</span>
            </div>
            <span class="${post ? "modal-pill-post" : "modal-pill-act"}">${post ? "Postergada" : "Activa"}</span>
          </div>
          <div class="modal-item-meta">
            <span><b>Responsable:</b> ${escHTML(x.r)}</span>
            <span><b>Entregable:</b> ${escHTML(x.e || "Sin definir")}</span>
            <span><b>Horas:</b> ${fmt(s.h)} / ${fmt(x.h)} hs</span>
          </div>
          ${s.nota ? `<div style="font-size:12px;color:var(--ambar)"><b>Comentario:</b> ${escHTML(s.nota)}</div>` : ""}
          <div>
            <button type="button" class="btn sec" style="padding:4px 10px;font-size:12px" data-saltar-historia="${escHTML(x.id)}">Ir a la historia en tabla →</button>
          </div>
        </div>
      `;
    }).join("");
  }

  modal.classList.add("open");
}

function cerrarModalEtapa() {
  const modal = $("#modalEtapa");
  if (modal) modal.classList.remove("open");
}

function renderDashboardDemandas() {
  if (!usuarioActual || !usuarioActual.verHoras) return;

  const sub = $("#dashSubtitulo");
  const kpisEl = $("#dashKpis");
  const distEl = $("#dashDistribucion");
  const estadoEl = $("#dashEstadoPlan");
  const areasEl = $("#dashAreas");
  if (!kpisEl || !distEl || !estadoEl || !areasEl) return;

  const totalHistorias = DATA.length;
  const activas = DATA.filter(x => !esPostergada(x));
  const postergadas = DATA.filter(x => esPostergada(x));
  const reducidas = DATA.filter(x => {
    const hAct = state[x.id] ? state[x.id].h : x.h;
    return hAct > 0 && hAct < x.h;
  });

  const contarEtapas = lista => lista.reduce((acc, item) => {
    const etapa = clasificarEtapaDemanda(item.e);
    acc[etapa] = (acc[etapa] || 0) + 1;
    return acc;
  }, { prod: 0, test: 0, anal: 0, otro: 0 });

  const cGlobal = contarEtapas(DATA);
  const cActivas = contarEtapas(activas);
  const pct = n => totalHistorias ? Math.round((n / totalHistorias) * 100) : 0;

  if (sub) {
    sub.textContent = `Fuente: ${ORIGEN_ACTUAL} · ${totalHistorias} historias registradas · ${AREAS.length} áreas`;
  }

  kpisEl.innerHTML = `
    <div class="dash-kpi hero">
      <div class="dk-lbl">Cantidad de historias</div>
      <div class="dk-num">${totalHistorias}</div>
      <div class="dk-sub">${activas.length} activas · ${postergadas.length} postergadas</div>
    </div>
    <div class="dash-kpi prod clickable" data-abrir-etapa="prod" role="button" tabindex="0" title="Ver detalle de En Producción">
      <div class="dk-lbl">En Producción</div>
      <div class="dk-num">${cGlobal.prod}</div>
      <div class="dk-sub">${cActivas.prod} activas · ${pct(cGlobal.prod)}% del total</div>
      <span class="dk-hint">Ver detalle →</span>
    </div>
    <div class="dash-kpi test clickable" data-abrir-etapa="test" role="button" tabindex="0" title="Ver detalle de En Test">
      <div class="dk-lbl">En Test</div>
      <div class="dk-num">${cGlobal.test}</div>
      <div class="dk-sub">${cActivas.test} activas · ${pct(cGlobal.test)}% del total</div>
      <span class="dk-hint">Ver detalle →</span>
    </div>
    <div class="dash-kpi anal clickable" data-abrir-etapa="anal" role="button" tabindex="0" title="Ver detalle de En Análisis">
      <div class="dk-lbl">En Análisis</div>
      <div class="dk-num">${cGlobal.anal}</div>
      <div class="dk-sub">${cActivas.anal} activas · ${pct(cGlobal.anal)}% del total</div>
      <span class="dk-hint">Ver detalle →</span>
    </div>
  `;

  const filasDist = [
    { label: "Producción", count: cGlobal.prod, cls: "prod" },
    { label: "Test / Testing", count: cGlobal.test, cls: "test" },
    { label: "Análisis / Factibilidad", count: cGlobal.anal, cls: "anal" },
    { label: "Otros entregables", count: cGlobal.otro, cls: "otro" }
  ];

  distEl.innerHTML = filasDist.map(f => `
    <div class="dist-row">
      <div class="dist-head">
        <span>${f.label}</span>
        <span><b>${f.count}</b> (${pct(f.count)}%)</span>
      </div>
      <div class="dist-track">
        <div class="dist-fill ${f.cls}" style="width:${pct(f.count)}%"></div>
      </div>
    </div>
  `).join("");

  const hsActuales = total();
  const diferenciaHs = INICIAL - hsActuales;
  estadoEl.innerHTML = `
    <div class="dist-row">
      <div class="dist-head"><span>Historias activas</span><span><b>${activas.length}</b> / ${totalHistorias}</span></div>
      <div class="dist-track"><div class="dist-fill prod" style="width:${pct(activas.length)}%"></div></div>
    </div>
    <div class="dist-row">
      <div class="dist-head"><span>Historias postergadas (0 hs)</span><span><b>${postergadas.length}</b> / ${totalHistorias}</span></div>
      <div class="dist-track"><div class="dist-fill anal" style="width:${pct(postergadas.length)}%"></div></div>
    </div>
    <div class="dist-row">
      <div class="dist-head"><span>Con alcance reducido</span><span><b>${reducidas.length}</b> historias</span></div>
      <div class="dist-track"><div class="dist-fill test" style="width:${pct(reducidas.length)}%"></div></div>
    </div>
    <div style="margin-top:12px;font-size:12px;color:var(--sub)">
      Horas: <b>${fmt(hsActuales)} hs</b> actuales de <b>${fmt(INICIAL)} hs</b> iniciales (${diferenciaHs > 0 ? `−${fmt(diferenciaHs)} hs recortadas` : "sin recorte neto"}).
    </div>
  `;

  areasEl.innerHTML = AREAS.map(area => {
    const itemsArea = DATA.filter(x => x.a === area);
    const cArea = contarEtapas(itemsArea);
    const nArea = Math.max(itemsArea.length, 1);
    const hsEst = itemsArea.reduce((s, x) => s + x.h, 0);
    const hsAct = itemsArea.reduce((s, x) => s + (state[x.id] ? state[x.id].h : x.h), 0);

    return `
      <div class="da-card">
        <div class="da-top">
          <span class="tag" style="${colorArea(area)}">${escHTML(area)}</span>
          <span class="da-count">${itemsArea.length} ${itemsArea.length === 1 ? "historia" : "historias"}</span>
        </div>
        <div class="da-metrics">
          <div class="da-box prod"><b>${cArea.prod}</b><span>Prod</span></div>
          <div class="da-box test"><b>${cArea.test}</b><span>Test</span></div>
          <div class="da-box anal"><b>${cArea.anal}</b><span>Análisis</span></div>
        </div>
        <div class="da-bar" title="Distribución Prod / Test / Análisis / Otros">
          <div class="da-seg prod" style="width:${(cArea.prod / nArea) * 100}%"></div>
          <div class="da-seg test" style="width:${(cArea.test / nArea) * 100}%"></div>
          <div class="da-seg anal" style="width:${(cArea.anal / nArea) * 100}%"></div>
          <div class="da-seg otro" style="width:${(cArea.otro / nArea) * 100}%"></div>
        </div>
        <div class="da-foot">
          <span>${fmt(hsAct)} / ${fmt(hsEst)} hs</span>
          <button type="button" class="btn sec" style="padding:4px 10px;font-size:12px" data-ir-area="${escHTML(area)}">Ver en tabla →</button>
        </div>
      </div>
    `;
  }).join("");
}

function renderEntregablesKU() {
  const cont = $("#kuEntregables");
  if (!cont || !usuarioActual || usuarioActual.verHoras) return;

  const delArea = DATA.filter(x => coincideAreaUsuario(x.a));
  const { visibles, grupos } = obtenerGruposEntregablesArea();
  const postergadasCount = delArea.filter(x => esPostergada(x)).length;

  if (!delArea.length) {
    cont.innerHTML = `<p class="vacio">No hay historias asignadas a tu área.</p>`;
    return;
  }

  if (filtroEntregable !== "Todos" && filtroEntregable !== "TOTAL" && !grupos.has(filtroEntregable)) {
    filtroEntregable = "Todos";
  }

  const orden = ["producción", "test", "Test + producción", "análisis"];
  const entradas = [...grupos.entries()].sort(([a], [b]) => {
    const ia = orden.indexOf(a), ib = orden.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b, "es");
  });

  const tarjetaTotal = `
    <button type="button" class="ku-card total-card ${filtroEntregable === "Todos" || filtroEntregable === "TOTAL" ? "on" : ""}" data-cat="TOTAL">
      <span class="num">${visibles.length}</span>
      <span class="frase">Total Historias</span>
      <span class="meta-ku">${postergadasCount ? `${postergadasCount} postergadas · ` : ""}Ver detalle en popup</span>
    </button>`;

  const tarjetasEntregables = entradas.map(([cat, items]) => {
    return `<button type="button" class="ku-card ${filtroEntregable === cat ? "on" : ""}" data-cat="${escHTML(cat)}">
      <span class="num">${items.length}</span>
      <span class="frase">Tenés ${items.length} en ${escHTML(cat)}</span>
      <span class="meta-ku">Ver detalle en popup</span>
    </button>`;
  }).join("");

  cont.innerHTML = tarjetaTotal + tarjetasEntregables;
}

function renderComentarioCelda(notaRaw, esBpo) {
  const notaLimpia = String(notaRaw ?? "").trim();

  if (esBpo) {
    return `<input class="nota" type="text" placeholder="Motivo / acuerdo" value="${escHTML(notaRaw)}" aria-label="Comentario">`;
  }

  if (notaLimpia) {
    return `
      <div class="nota-ro alerta" role="status" aria-label="Novedad o acción requerida">
        <span class="nota-badge">🔔 Novedad / Acción</span>
        <span class="nota-ro-texto">${escHTML(notaLimpia)}</span>
      </div>`;
  }

  return `
    <div class="nota-ro">
      <span class="nota-vacia">Sin comentarios ni acciones pendientes</span>
    </div>`;
}

function renderTable() {
  if (!$("#tbody")) return;
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  const baseData = datosVisibles();
  const rows = baseData.filter(x => {
    const pasaArea = (!esBpo || filtro === "Todas" || x.a === filtro);
    const pasaEntregable = (esBpo || filtroEntregable === "Todos" || filtroEntregable === "TOTAL" || categoriaEntregable(x.e) === filtroEntregable);
    const textoCompleto = normalizar(`${x.id} ${x.es || ""} ${x.t} ${x.r} ${x.e} ${x.d} ${(state[x.id] && state[x.id].nota) || ""}`);
    const pasaBusqueda = (q === "" || textoCompleto.includes(q));
    return pasaArea && pasaEntregable && pasaBusqueda;
  });

  $("#tbody").innerHTML = rows.map(x => {
    const s = state[x.id] || { h: x.h, nota: "" };
    const off = s.h === 0, parc = s.h > 0 && s.h < x.h;
    return `<tr class="${off ? 'off' : parc ? 'parcial' : ''}" data-id="${escHTML(x.id)}">
      <td class="prio">P${x.p}</td>
      <td><span class="tag" style="${colorArea(x.a)}">${escHTML(x.a)}</span></td>
      <td>${renderEstadoCelda(x, esBpo)}</td>
      <td><div class="tit">${escHTML(x.t)}</div><div class="dm">${escHTML(x.id)}</div>
        ${x.d ? `<details><summary>Ver detalle</summary><p>${escHTML(x.d)}</p></details>` : ""}</td>
      <td>${escHTML(x.r)}</td><td>${escHTML(x.e)}</td>
      <td class="hrs col-horas"><input type="number" min="0" max="${x.h}" step="0.5" value="${s.h}" aria-label="Horas ${escHTML(x.t)}"><div class="orig">Est.: ${fmt(x.h)} hs</div></td>
      <td class="col-decision"><div class="switch"><button type="button" data-k="k" class="${!off ? 'act-k' : ''}">Mantener</button><button type="button" data-k="p" class="${off ? 'act-p' : ''}">Postergar</button></div></td>
      <td>${renderComentarioCelda(s.nota, esBpo)}</td>
    </tr>`;
  }).join("") || `<tr><td colspan="${esBpo ? 9 : 7}" style="text-align:center;color:var(--sub)">Sin resultados</td></tr>`;
}

function renderResumen() {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);

  if ($("#tituloDecisiones")) {
    $("#tituloDecisiones").textContent = esBpo ? "Decisiones registradas" : "Historias Postergadas";
  }

  if (esBpo) {
    const t = total(), meta = CONFIG.meta, falta = t - meta;
    if ($("#kActual")) $("#kActual").textContent = fmt(t);
    if ($("#kFalta")) $("#kFalta").textContent = fmt(falta > 0 ? falta : 0);
    if ($("#kpiActual")) $("#kpiActual").className = "kpi " + (falta <= 0 ? "ok" : "");
    if ($("#kpiFalta")) $("#kpiFalta").className = "kpi " + (falta > 0 ? "bad" : "ok");

    const e = $("#estado");
    if (e) {
      if (falta > 0) {
        e.className = "estado bad";
        e.textContent = `Faltan ${fmt(falta)} hs para llegar a ${fmt(meta)}`;
      } else {
        e.className = "estado ok";
        e.textContent = falta === 0 ? `✔ Meta alcanzada: ${fmt(meta)} hs` : `✔ Meta alcanzada: ${fmt(t)} hs (${fmt(-falta)} hs de margen)`;
      }
    }

    const base = Math.max(INICIAL, 1);
    const f = $("#fill");
    if (f) {
      f.style.width = Math.min(100, t / base * 100) + "%";
      f.classList.toggle("over", falta > 0);
    }
    if ($("#target")) $("#target").style.left = Math.min(99.5, meta / base * 100) + "%";

    if ($("#areas")) {
      $("#areas").innerHTML = AREAS.map(a => {
        const items = DATA.filter(x => x.a === a);
        const ini = items.reduce((s, x) => s + x.h, 0), act = items.reduce((s, x) => s + (state[x.id] ? state[x.id].h : x.h), 0);
        return `<div class="area"><div class="n">${escHTML(a)}</div><div class="h">${fmt(act)} hs</div><div class="d">${ini - act > 0 ? '−' + fmt(ini - act) + ' hs' : ''}</div></div>`;
      }).join("");
    }
  }

  if ($("#decisiones")) {
    if (!esBpo) {
      const postergadasArea = DATA.filter(x => coincideAreaUsuario(x.a) && esPostergada(x));
      $("#decisiones").innerHTML = postergadasArea.length
        ? "<ul>" + postergadasArea.map(x => {
            const nota = String((state[x.id] && state[x.id].nota) || "").trim();
            return `
              <li data-post-id="${escHTML(x.id)}">
                <span class="tag" style="${colorArea(x.a)}">${escHTML(x.a)}</span>
                ${renderBadgeEstado(x.es)}
                <b>${escHTML(x.t)}</b> <span class="dm">(${escHTML(x.id)})</span> ·
                <b style="color:var(--rojo)">Postergada</b>
                ${x.r ? `<span class="dm"> · Resp.: ${escHTML(x.r)}</span>` : ""}
                ${nota
                  ? `<div class="post-comentario-box"><span class="nota-badge">🔔 Novedad / Acción</span> <span class="nota-ro-texto">${escHTML(nota)}</span></div>`
                  : `<div class="dm">Sin comentario registrado.</div>`
                }
              </li>`;
          }).join("") + "</ul>"
        : `<p class="vacio">No hay historias postergadas en tu área.</p>`;
      return;
    }

    const cambios = DATA.filter(x => coincideAreaUsuario(x.a) && (state[x.id] ? state[x.id].h : x.h) < x.h);
    $("#decisiones").innerHTML = cambios.length ? "<ul>" + cambios.map(x => {
      const s = state[x.id];
      const acc = s.h === 0
        ? `<b style="color:var(--rojo)">Se posterga</b> (−${fmt(x.h)} hs)`
        : `<b style="color:var(--azul2)">Se reduce</b> de ${fmt(x.h)} a ${fmt(s.h)} hs (−${fmt(x.h - s.h)} hs)`;
      return `<li data-post-id="${escHTML(x.id)}">[${escHTML(x.a)}] ${x.es ? `(${escHTML(x.es)}) ` : ""}${escHTML(x.t)} – ${escHTML(x.id)}: ${acc}${s.nota ? " · <i>" + escHTML(s.nota) + "</i>" : ""}</li>`;
    }).join("") + "</ul>"
      : `<p class="vacio">Todavía no hay cambios registrados.</p>`;
  }
}

function renderAll() {
  renderEncabezado();
  renderEscenarios();
  renderChips();
  renderEntregablesKU();
  renderTable();
  renderResumen();
  renderNotificaciones();
  if (vistaActiva === "dashboard") {
    renderDashboardDemandas();
  }
}

const COLUMNAS = {
  id: ["id", "demanda", "nro demanda", "numero de demanda", "dmnd", "codigo"],
  p: ["prioridad", "prio", "prio.", "p"],
  a: ["area"],
  es: ["estado", "status", "situacion"],
  t: ["historia", "historia / demanda", "titulo", "nombre"],
  r: ["responsable"],
  e: ["entregable"],
  h: ["horas", "hs", "horas estimadas", "estimacion"],
  d: ["detalle", "descripcion"]
};

function leerArchivo(file) {
  if (!file) return;
  const ext = file.name.split(".").pop().toLowerCase();
  const reader = new FileReader();
  reader.onerror = () => alert("No se pudo leer el archivo.");
  if (ext === "csv") {
    reader.onload = ev => { procesarFilas(parseCSV(ev.target.result), {}, file.name); renderAll(); };
    reader.readAsText(file, "UTF-8");
  } else {
    if (typeof XLSX === "undefined") {
      alert("No se pudo cargar el lector de Excel.");
      return;
    }
    reader.onload = ev => {
      try {
        const wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
        const nombreHoja = wb.SheetNames.find(n => normalizar(n) === "historias") || wb.SheetNames[0];
        const filas = XLSX.utils.sheet_to_json(wb.Sheets[nombreHoja], { defval: "" });
        const config = {};
        const hojaCfg = wb.SheetNames.find(n => normalizar(n) === "config");
        if (hojaCfg) {
          XLSX.utils.sheet_to_json(wb.Sheets[hojaCfg], { header: 1, defval: "" }).forEach(([k, v]) => {
            const c = normalizar(k);
            if (c === "meta") {
              const n = parseFloat(String(v).replace(",", "."));
              if (n > 0) config.meta = n;
            }
            if (c === "titulo" && String(v).trim()) config.titulo = String(v).trim();
          });
        }
        procesarFilas(filas, config, file.name);
        renderAll();
      } catch (err) {
        alert("El archivo no se pudo interpretar como Excel: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  }
}

function leerJSON(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => alert("No se pudo leer el archivo JSON.");
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!parsed || !Array.isArray(parsed.DATA) || !parsed.DATA.length) {
        alert("El JSON no contiene una estructura válida con DATA.");
        return;
      }
      DATA = parsed.DATA;
      CONFIG = { ...CONFIG, ...(parsed.CONFIG || {}) };
      ESCENARIOS = Array.isArray(parsed.ESCENARIOS) ? parsed.ESCENARIOS : generarEscenariosAuto();
      ESC_AUTO = Boolean(parsed.ESC_AUTO);
      ORIGEN_ACTUAL = file.name;
      INICIAL = DATA.reduce((s, x) => s + x.h, 0);
      AREAS = [...new Set(DATA.map(x => x.a))];
      state = parsed.state || {};
      DATA.forEach(x => {
        if (!state[x.id]) state[x.id] = { h: x.h, nota: "" };
      });
      if ($("#fuente")) {
        $("#fuente").textContent = `Origen de los datos: ${ORIGEN_ACTUAL} · ${DATA.length} historias · ${AREAS.length} áreas`;
      }
      snapshotPrevio = crearSnapshotActual();
      poblarInicialesPorUsuario();
      guardarLocal();
      guardarNotificaciones();
      renderAll();
      toast("JSON cargado correctamente");
    } catch (err) {
      alert("No se pudo interpretar el archivo JSON: " + err.message);
    }
  };
  reader.readAsText(file, "UTF-8");
}

function parseCSV(texto) {
  texto = texto.replace(/^\uFEFF/, "");
  const primera = texto.split("\n")[0];
  const sep = primera.split(";").length > primera.split(",").length ? ";" : ",";
  const filas = [];
  let fila = [], campo = "", comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; }
        else comillas = false;
      } else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ""; }
    else if (c === "\n") { fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else if (c !== "\r") campo += c;
  }
  if (campo !== "" || fila.length) { fila.push(campo); filas.push(fila); }
  const enc = filas.shift() || [];
  return filas.filter(f => f.some(v => String(v).trim() !== ""))
    .map(f => Object.fromEntries(enc.map((h, i) => [h, f[i] ?? ""])));
}

function procesarFilas(filas, config, nombreArchivo) {
  if (!filas.length) { alert("El archivo no tiene filas con datos."); return; }
  const headers = [...new Set(filas.flatMap(f => Object.keys(f)))];
  const col = {};
  Object.entries(COLUMNAS).forEach(([campo, alias]) => { col[campo] = headers.find(h => alias.includes(normalizar(h))); });
  if (!col.t || !col.h) {
    alert("No encontré las columnas obligatorias 'Historia' (o 'Título') y 'Horas'.");
    return;
  }
  const colsEsc = headers.filter(h => normalizar(h).startsWith("escenario"));
  const num = v => { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? NaN : Math.max(0, Math.round(n * 10) / 10); };
  const usados = new Set(), data = [];
  filas.forEach((f, i) => {
    const t = String(f[col.t] ?? "").trim();
    if (!t) return;
    let id = String(col.id ? f[col.id] : "").trim() || `FILA-${i + 2}`;
    if (usados.has(id)) id = `${id}-${i + 2}`;
    usados.add(id);
    const pm = String(col.p ? f[col.p] : "").match(/\d+/);
    data.push({
      id, t,
      p: pm ? Number(pm[0]) : 9,
      a: String(col.a ? f[col.a] : "").trim() || "Sin área",
      es: String(col.es ? f[col.es] : "").trim() || "Sin estado",
      r: String(col.r ? f[col.r] : "").trim() || "Sin asignar",
      e: String(col.e ? f[col.e] : "").trim(),
      h: num(f[col.h]) || 0,
      d: String(col.d ? f[col.d] : "").trim(),
      _fila: f
    });
  });
  if (!data.length) { alert("No se encontró ninguna historia válida en el archivo."); return; }

  const letras = "ABCDEFGHIJ";
  const escenarios = colsEsc.map((h, i) => {
    const cambios = {};
    data.forEach(x => {
      const v = x._fila[h];
      if (String(v).trim() === "") return;
      const n = num(v);
      if (!isNaN(n) && n < x.h) cambios[x.id] = n;
    });
    const resto = String(h).trim().replace(/^escenario\s*/i, "");
    const nombre = resto.replace(/^[A-Za-z0-9]{1,2}\s*[-–:·]\s*/, "") || resto || `Escenario ${i + 1}`;
    return { k: letras[i] || String(i + 1), nombre, desc: "", cambios };
  });
  data.forEach(x => delete x._fila);
  cargarDatos(data, null, config, nombreArchivo);
  if (escenarios.length) {
    escenarios.forEach(e => e.desc = describir(e.cambios));
    ESCENARIOS = escenarios;
    ESC_AUTO = false;
    guardarLocal();
    renderEscenarios();
  }
  toast(`Importadas ${data.length} historias`);
}

function filasExport(conResultado) {
  return DATA.map(x => {
    const fila = {
      "ID": x.id,
      "Prioridad": x.p,
      "Área": x.a,
      "Estado": x.es || "",
      "Historia": x.t,
      "Responsable": x.r,
      "Entregable": x.e,
      "Horas": x.h,
      "Detalle": x.d
    };
    if (conResultado) {
      const s = state[x.id] || { h: x.h, nota: "" };
      fila["Horas finales"] = s.h;
      fila["Decisión"] = s.h === 0 ? "Postergar" : s.h < x.h ? "Reducir" : "Mantener";
      fila["Comentario"] = s.nota;
    } else {
      ESCENARIOS.forEach(e => { fila[`Escenario ${e.k} - ${e.nombre}`] = (x.id in e.cambios) ? e.cambios[x.id] : ""; });
    }
    return fila;
  });
}

function descargarExcel(filas, archivo) {
  if (typeof XLSX === "undefined") { descargarCSV(filas, archivo.replace(/\.xlsx$/, ".csv")); return; }
  const wb = XLSX.utils.book_new();
  const hoja = XLSX.utils.json_to_sheet(filas);
  hoja["!cols"] = Object.keys(filas[0] || {}).map(k => ({ wch: Math.min(60, Math.max(10, k.length + 2)) }));
  XLSX.utils.book_append_sheet(wb, hoja, "Historias");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Clave", "Valor"], ["Titulo", CONFIG.titulo], ["Meta", CONFIG.meta], ["Horas resultado", total()]]), "Config");
  XLSX.writeFile(wb, archivo);
}

function descargarCSV(filas, archivo) {
  const enc = Object.keys(filas[0] || {});
  const celda = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const txt = "\uFEFF" + [enc.map(celda).join(";"), ...filas.map(f => enc.map(k => celda(f[k])).join(";"))].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
  a.download = archivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function proyeccion(activar) {
  document.body.classList.toggle("proyeccion", activar);
  if (activar && document.documentElement.requestFullscreen) { document.documentElement.requestFullscreen().catch(() => {}); }
  if (!activar && document.fullscreenElement) { document.exitFullscreen().catch(() => {}); }
}

function registrarEventos() {
  if ($("#loginForm")) {
    $("#loginForm").addEventListener("submit", e => {
      e.preventDefault();
      iniciarSesion($("#loginEmail").value);
    });
  }
  if ($("#btnLogout")) $("#btnLogout").addEventListener("click", cerrarSesion);

  if ($("#btnBell")) {
    $("#btnBell").addEventListener("click", e => {
      e.stopPropagation();
      toggleDropdownNotif();
    });
  }

  window.addEventListener("resize", () => {
    if (dropdownAbierto) posicionarDropdownNotif();
  });

  document.addEventListener("click", e => {
    if (dropdownAbierto && !e.target.closest("#notifWrap") && !e.target.closest("#notifDropdown")) {
      toggleDropdownNotif(false);
    }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      cerrarModalEtapa();
      cerrarModalAreaEntregable();
      if (dropdownAbierto) toggleDropdownNotif(false);
    }
  });

  if ($("#btnCerrarModalArea")) $("#btnCerrarModalArea").addEventListener("click", cerrarModalAreaEntregable);
  if ($("#btnCerrarAreaModalBtn")) $("#btnCerrarAreaModalBtn").addEventListener("click", cerrarModalAreaEntregable);
  if ($("#btnVerTodasAreaModal")) {
    $("#btnVerTodasAreaModal").addEventListener("click", () => {
      filtroEntregable = "Todos";
      renderEntregablesKU();
      renderTable();
      cerrarModalAreaEntregable();
      toast("Mostrando todas las historias activas del área");
    });
  }
  if ($("#modalAreaEntregable")) {
    $("#modalAreaEntregable").addEventListener("click", e => {
      if (e.target === $("#modalAreaEntregable")) {
        cerrarModalAreaEntregable();
        return;
      }
      const btnIr = e.target.closest("[data-ir-tabla-area]");
      if (btnIr) {
        const itemId = btnIr.dataset.irTablaArea;
        cerrarModalAreaEntregable();
        enfocarHistoriaEnTabla(itemId);
      }
    });
  }

  if ($("#btnCerrarModalEtapa")) $("#btnCerrarModalEtapa").addEventListener("click", cerrarModalEtapa);
  if ($("#modalEtapa")) {
    $("#modalEtapa").addEventListener("click", e => {
      if (e.target === $("#modalEtapa")) cerrarModalEtapa();
    });
    $("#modalEtapa").addEventListener("click", e => {
      const btnSaltar = e.target.closest("[data-saltar-historia]");
      if (!btnSaltar) return;
      const itemId = btnSaltar.dataset.saltarHistoria;
      cerrarModalEtapa();
      enfocarHistoriaEnTabla(itemId);
    });
  }

  if ($("#btnMarcarLeidas")) {
    $("#btnMarcarLeidas").addEventListener("click", e => {
      e.stopPropagation();
      if (!usuarioActual) return;
      const k = claveEmail(usuarioActual.email);
      const bandeja = asegurarBandejaUsuario(k);
      bandeja.forEach(n => { n.leida = true; });
      guardarNotificaciones();
      renderNotificaciones();
      toast("Tus notificaciones se marcaron como leídas");
    });
  }

  if ($("#btnLimpiarNotif")) {
    $("#btnLimpiarNotif").addEventListener("click", e => {
      e.stopPropagation();
      if (!usuarioActual) return;
      const k = claveEmail(usuarioActual.email);
      notifPorUsuario[k] = [];
      guardarNotificaciones();
      renderNotificaciones();
      toast("Tu bandeja de notificaciones se limpió");
    });
  }

  if ($("#notifList")) {
    $("#notifList").addEventListener("click", e => {
      if (!usuarioActual) return;
      const k = claveEmail(usuarioActual.email);
      const bandeja = asegurarBandejaUsuario(k);

      const btnUna = e.target.closest("[data-marcar-una]");
      if (btnUna) {
        e.stopPropagation();
        const target = bandeja.find(n => n.id === btnUna.dataset.marcarUna);
        if (target) target.leida = true;
        guardarNotificaciones();
        renderNotificaciones();
        toast("Notificación marcada como leída");
        return;
      }

      const btnIr = e.target.closest("[data-ir-notif]");
      if (!btnIr) return;
      const target = bandeja.find(n => n.id === btnIr.dataset.irNotif);
      if (target) target.leida = true;
      guardarNotificaciones();
      renderNotificaciones();
      toggleDropdownNotif(false);
      enfocarHistoriaEnTabla(btnIr.dataset.itemId);
    });
  }

  if ($("#btnResumenDemandas")) $("#btnResumenDemandas").addEventListener("click", () => cambiarPantalla("dashboard"));
  if ($("#btnVolverTablero")) $("#btnVolverTablero").addEventListener("click", () => cambiarPantalla("principal"));

  if ($("#dashKpis")) {
    $("#dashKpis").addEventListener("click", e => {
      const card = e.target.closest("[data-abrir-etapa]");
      if (!card) return;
      abrirModalEtapa(card.dataset.abrirEtapa);
    });
    $("#dashKpis").addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest("[data-abrir-etapa]");
      if (!card) return;
      e.preventDefault();
      abrirModalEtapa(card.dataset.abrirEtapa);
    });
  }

  if ($("#dashAreas")) {
    $("#dashAreas").addEventListener("click", e => {
      const btn = e.target.closest("[data-ir-area]");
      if (!btn) return;
      filtro = btn.dataset.irArea;
      renderChips();
      renderTable();
      cambiarPantalla("principal");
      toast(`Filtrado por área: ${filtro}`);
    });
  }

  if ($("#escenarios")) {
    $("#escenarios").addEventListener("click", e => {
      const b = e.target.closest(".esc");
      if (!b) return;
      const esc = ESCENARIOS[+b.dataset.i];
      if (!esc) return;
      const modificados = new Set();
      DATA.forEach(x => {
        if (!state[x.id]) state[x.id] = { h: x.h, nota: "" };
        if (Number(state[x.id].h) !== Number(x.h)) modificados.add(x.id);
        state[x.id].h = x.h;
      });
      Object.entries(esc.cambios || {}).forEach(([id, h]) => {
        const item = DATA.find(d => d.id === id);
        if (state[id] && item) {
          const nuevoH = Math.max(0, Math.min(item.h, h));
          if (Number(state[id].h) !== Number(nuevoH)) modificados.add(id);
          state[id].h = nuevoH;
        }
      });
      guardarLocal();
      modificados.forEach(id => registrarActualizacionItem(id));
      renderEntregablesKU();
      renderTable();
      renderResumen();
      toast("Escenario " + esc.k + " aplicado");
    });
  }

  if ($("#chips")) {
    $("#chips").addEventListener("click", e => {
      const b = e.target.closest(".chip");
      if (!b) return;
      filtro = b.dataset.a;
      renderChips();
      renderTable();
    });
  }

  if ($("#buscar")) {
    $("#buscar").addEventListener("input", e => {
      q = normalizar(e.target.value);
      renderTable();
    });
  }

  if ($("#kuEntregables")) {
    $("#kuEntregables").addEventListener("click", e => {
      const card = e.target.closest(".ku-card");
      if (!card) return;
      const cat = card.dataset.cat;
      filtroEntregable = (cat === "TOTAL") ? "Todos" : cat;
      renderEntregablesKU();
      renderTable();
      abrirModalAreaEntregable(cat);
    });
  }

  if ($("#reset")) {
    $("#reset").addEventListener("click", () => {
      const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
      q = "";
      if ($("#buscar")) $("#buscar").value = "";
      filtroEntregable = "Todos";

      if (!esBpo) {
        renderEntregablesKU();
        renderTable();
        renderResumen();
        toast("Filtros restablecidos");
        return;
      }

      filtro = "Todas";
      const afectados = DATA.filter(x => coincideAreaUsuario(x.a) && (state[x.id] ? Number(state[x.id].h) !== Number(x.h) || String(state[x.id].nota ?? "").trim() !== "" : false));
      DATA.filter(x => coincideAreaUsuario(x.a)).forEach(x => state[x.id] = { h: x.h, nota: "" });
      guardarLocal();
      afectados.forEach(x => registrarActualizacionItem(x.id, "Valores restablecidos"));
      renderChips();
      renderEntregablesKU();
      renderTable();
      renderResumen();
      toast("Valores restablecidos");
    });
  }

  if ($("#tbody")) {
    $("#tbody").addEventListener("click", e => {
      const b = e.target.closest(".switch button");
      if (!b) return;
      const tr = b.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id, x = DATA.find(d => d.id === id);
      if (!x) return;
      if (!state[id]) state[id] = { h: x.h, nota: "" };
      state[id].h = b.dataset.k === "p" ? 0 : x.h;
      guardarLocal();
      registrarActualizacionItem(id);
      renderEntregablesKU();
      renderTable();
      renderResumen();
    });

    $("#tbody").addEventListener("change", e => {
      if (e.target.type !== "number") return;
      const tr = e.target.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id, x = DATA.find(d => d.id === id);
      if (!x) return;
      if (!state[id]) state[id] = { h: x.h, nota: "" };
      let v = parseFloat(e.target.value);
      if (isNaN(v) || v < 0) v = 0;
      if (v > x.h) v = x.h;
      state[id].h = Math.round(v * 10) / 10;
      guardarLocal();
      registrarActualizacionItem(id);
      renderEntregablesKU();
      renderTable();
      renderResumen();
    });

    $("#tbody").addEventListener("input", e => {
      if (!e.target.classList.contains("nota")) return;
      if (!usuarioActual || !usuarioActual.verHoras) return;
      const tr = e.target.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id;
      const x = DATA.find(d => d.id === id);
      if (!state[id]) state[id] = { h: x ? x.h : 0, nota: "" };
      state[id].nota = e.target.value;
      guardarLocal();
      renderResumen();
    });

    $("#tbody").addEventListener("change", e => {
      if (!e.target.classList.contains("nota")) return;
      if (!usuarioActual || !usuarioActual.verHoras) return;
      const tr = e.target.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id;
      registrarActualizacionItem(id);
    });

    $("#tbody").addEventListener("change", e => {
      if (!e.target.classList.contains("estado-select")) return;
      if (!usuarioActual || !usuarioActual.verHoras) return;
      const tr = e.target.closest("tr");
      if (!tr) return;
      const id = tr.dataset.id;
      const x = DATA.find(d => d.id === id);
      if (!x) return;

      const nuevoEstado = e.target.value;
      if (x.es === nuevoEstado) return;

      x.es = nuevoEstado;
      guardarLocal();
      registrarActualizacionItem(id);
      renderTable();
      renderResumen();
      toast(`Estado actualizado a "${nuevoEstado}"`);
    });
  }

  if ($("#inMeta")) {
    $("#inMeta").addEventListener("change", e => {
      const v = parseFloat(e.target.value);
      if (isNaN(v) || v <= 0) {
        e.target.value = CONFIG.meta;
        toast("La meta tiene que ser mayor a 0");
        return;
      }
      CONFIG.meta = Math.round(v * 10) / 10;
      if (ESC_AUTO) ESCENARIOS = generarEscenariosAuto();
      guardarLocal();
      renderEncabezado();
      renderEscenarios();
      renderResumen();
    });
  }

  if ($("#copiar")) {
    $("#copiar").addEventListener("click", () => {
      const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
      const cambios = DATA.filter(x => coincideAreaUsuario(x.a) && (state[x.id] ? state[x.id].h : x.h) < x.h);
      let txt = esBpo
        ? `Resumen de priorización de horas\nHoras iniciales: ${fmt(INICIAL)} hs | Meta: ${fmt(CONFIG.meta)} hs | Resultado: ${fmt(total())} hs\n\nDecisiones:\n`
        : `Resumen de priorización de demandas · Área ${usuarioActual.area}\n\nDecisiones:\n`;

      txt += cambios.length ? cambios.map(x => {
        const s = state[x.id];
        const detalleCambio = esBpo
          ? (s.h === 0 ? `se posterga (-${fmt(x.h)} hs)` : `se reduce de ${fmt(x.h)} a ${fmt(s.h)} hs`)
          : (s.h === 0 ? "se posterga" : "se reduce alcance");
        return `- [${x.a}] (${x.es || "Sin estado"}) ${x.t} (${x.id}): ${detalleCambio}${s.nota ? " – " + s.nota : ""}`;
      }).join("\n") : "- Sin cambios";

      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(() => toast("Resumen copiado"), () => prompt("Copiá el resumen:", txt));
      } else {
        prompt("Copiá el resumen:", txt);
      }
    });
  }

  if ($("#imprimir")) $("#imprimir").addEventListener("click", () => window.print());

  if ($("#archivo")) {
    $("#archivo").addEventListener("change", e => {
      leerArchivo(e.target.files[0]);
      e.target.value = "";
    });
  }

  if ($("#archivoJson")) {
    $("#archivoJson").addEventListener("change", e => {
      leerJSON(e.target.files[0]);
      e.target.value = "";
    });
  }

  if ($("#ejemplo")) {
    $("#ejemplo").addEventListener("click", () => {
      if (typeof DATA_EJEMPLO === "undefined") return;
      cargarDatos(
        structuredClone(DATA_EJEMPLO),
        typeof ESC_EJEMPLO !== "undefined" ? structuredClone(ESC_EJEMPLO) : null,
        { titulo: "Priorización de horas · Todas las horas", meta: 200 },
        "datos de ejemplo"
      );
      renderAll();
      toast("Datos de ejemplo cargados");
    });
  }

  if ($("#proyectar")) $("#proyectar").addEventListener("click", () => proyeccion(true));
  if ($("#salirProy")) $("#salirProy").addEventListener("click", () => proyeccion(false));

  const drop = $("#drop");
  if (drop) {
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", e => leerArchivo(e.dataTransfer.files[0]));
  }

  if ($("#plantilla")) $("#plantilla").addEventListener("click", () => descargarExcel(filasExport(false), "Plantilla_priorizacion_horas.xlsx"));
  if ($("#exportar")) $("#exportar").addEventListener("click", () => descargarExcel(filasExport(true), "Resultado_priorizacion_horas.xlsx"));

  if ($("#exportarJson")) {
    $("#exportarJson").addEventListener("click", () => {
      const payload = { fechaGuardado: new Date().toISOString(), CONFIG, DATA, ESCENARIOS, ESC_AUTO, state };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "priorizacion_horas.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast("JSON exportado");
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  registrarEventos();

  if (!restaurarLocal() && typeof DATA_EJEMPLO !== "undefined") {
    cargarDatos(
      structuredClone(DATA_EJEMPLO),
      typeof ESC_EJEMPLO !== "undefined" ? structuredClone(ESC_EJEMPLO) : null,
      { titulo: "Priorización de horas · Todas las horas", meta: 200 },
      "datos de ejemplo"
    );
  }

  cargarNotificacionesIniciales();

  try {
    const sesionGuardada = sessionStorage.getItem(SESSION_KEY);
    if (sesionGuardada && USUARIOS[sesionGuardada]) {
      usuarioActual = { email: sesionGuardada, ...USUARIOS[sesionGuardada] };
    }
  } catch (e) {}

  aplicarPermisosUsuario();
});