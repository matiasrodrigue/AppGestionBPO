const STORAGE_KEY = "priorizacion_horas_v1";
const SESSION_KEY = "priorizacion_sesion_usuario";

/* --- CONFIGURACIÓN DE USUARIOS Y ÁREAS --- */
const USUARIOS = {
  "victoria@ypf.com": { nombre: "Victoria", area: "Desarrollo", clavesArea: ["desa", "desarrollo"], verHoras: false },
  "carolina@ypf.com": { nombre: "Carolina", area: "Desarrollo", clavesArea: ["desa", "desarrollo"], verHoras: false },
  "julieta@ypf.com":  { nombre: "Julieta",  area: "Compensaciones", clavesArea: ["compe", "compensaciones"], verHoras: false },
  "eliana@ypf.com":   { nombre: "Eliana",   area: "Liderazgo", clavesArea: ["lider", "liderazgo"], verHoras: false },
  "mery@ypf.com":     { nombre: "Mery",     area: "Reclutamiento", clavesArea: ["reclu", "reclutamiento"], verHoras: false },
  "bpo@ypf.com":      { nombre: "BPO Admin", area: "Todas", clavesArea: null, verHoras: true }
};

let usuarioActual = null;

let CONFIG = { titulo: "Priorización de horas · Mis Proyectos", meta: 200 };
let DATA = [];
let ESCENARIOS = [];
let ESC_AUTO = false;
let AREAS = [];
let INICIAL = 0;
let state = {};
let filtro = "Todas", q = "";
let ORIGEN_ACTUAL = "datos de ejemplo";

const $ = s => document.querySelector(s);
const escHTML = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const normalizar = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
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

function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

/* --- CONTROL DE ACCESO Y VISIBILIDAD --- */
function coincideAreaUsuario(areaItem) {
  if (!usuarioActual || !usuarioActual.clavesArea) return true; // bpo@ypf.com ve todo
  const norm = normalizar(areaItem);
  return usuarioActual.clavesArea.some(clave => norm.includes(clave));
}

function datosVisibles() {
  return DATA.filter(x => coincideAreaUsuario(x.a));
}

function aplicarPermisosUsuario() {
  const overlay = $("#loginOverlay");
  const wrap = $("#appWrap");
  const userBar = $("#userBar");

  if (!usuarioActual) {
    if (overlay) overlay.style.display = "flex";
    if (wrap) wrap.style.display = "none";
    if (userBar) userBar.style.display = "none";
    return;
  }

  if (overlay) overlay.style.display = "none";
  if (wrap) wrap.style.display = "block";
  if (userBar) userBar.style.display = "flex";
  if ($("#userInfo")) $("#userInfo").textContent = `${usuarioActual.email} · Área: ${usuarioActual.area}`;

  // Solo bpo@ypf.com puede ver horas y paneles de gestión de horas
  document.body.classList.toggle("sin-horas", !usuarioActual.verHoras);

  // Si tiene área fija, ocultamos los chips de filtro de otras áreas
  if ($("#filtroAreaWrap")) {
    $("#filtroAreaWrap").style.display = usuarioActual.verHoras ? "flex" : "none";
  }
  filtro = "Todas";
  renderAll();
}

function iniciarSesion(emailRaw) {
  const email = normalizar(emailRaw);
  const perfil = USUARIOS[email];
  const errEl = $("#loginError");
  if (!perfil) {
    if (errEl) errEl.textContent = "Correo no autorizado. Verificá el mail ingresado.";
    return false;
  }
  usuarioActual = { email, ...perfil };
  sessionStorage.setItem(SESSION_KEY, email);
  if (errEl) errEl.textContent = "";
  aplicarPermisosUsuario();
  return true;
}

function cerrarSesion() {
  usuarioActual = null;
  sessionStorage.removeItem(SESSION_KEY);
  if ($("#loginEmail")) $("#loginEmail").value = "";
  if ($("#loginError")) $("#loginError").textContent = "";
  aplicarPermisosUsuario();
}

/* --- PERSISTENCIA EN LOCALSTORAGE --- */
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

    const tieneDesarrolloGuardado = saved.DATA.some(x => normalizar(x.a).includes("desa"));
    const tieneDesarrolloEjemplo = typeof DATA_EJEMPLO !== "undefined" && DATA_EJEMPLO.some(x => normalizar(x.a).includes("desa"));
    if (!tieneDesarrolloGuardado && tieneDesarrolloEjemplo) {
      localStorage.removeItem(STORAGE_KEY);
      return false;
    }

    DATA = saved.DATA;
    CONFIG = { ...CONFIG, ...saved.CONFIG };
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

/* --- CARGA DE DATOS --- */
function cargarDatos(data, escenarios, config, origen) {
  DATA = data;
  CONFIG = { ...CONFIG, ...config };
  ORIGEN_ACTUAL = origen;
  INICIAL = DATA.reduce((s, x) => s + x.h, 0);
  AREAS = [...new Set(DATA.map(x => x.a))];
  state = {};
  DATA.forEach(x => state[x.id] = { h: x.h, nota: "" });
  filtro = "Todas";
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
  guardarLocal();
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

/* --- RENDERIZADO --- */
function renderEncabezado() {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  const tituloMostrar = esBpo
    ? CONFIG.titulo
    : `Priorización de demandas · Área ${usuarioActual ? usuarioActual.area : ""}`;

  if ($("#titulo")) $("#titulo").textContent = tituloMostrar;
  document.title = tituloMostrar;

  if ($("#subtitulo")) {
    if (esBpo) {
      $("#subtitulo").innerHTML = `Objetivo: pasar de <b>${fmt(INICIAL)} hs</b> a <b>${fmt(CONFIG.meta)} hs</b> decidiendo junto al usuario qué historias se postergan o se reducen.`;
    } else {
      $("#subtitulo").textContent = "Revisá las demandas de tu área y definí cuáles se mantienen o se postergan.";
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

function renderTable() {
  if (!$("#tbody")) return;
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);
  const baseData = datosVisibles();
  const rows = baseData.filter(x => {
    const pasaArea = (!esBpo || filtro === "Todas" || x.a === filtro);
    const textoCompleto = normalizar(`${x.id} ${x.t} ${x.r} ${x.e} ${x.d}`);
    const pasaBusqueda = (q === "" || textoCompleto.includes(q));
    return pasaArea && pasaBusqueda;
  });

  $("#tbody").innerHTML = rows.map(x => {
    const s = state[x.id] || { h: x.h, nota: "" };
    const off = s.h === 0, parc = s.h > 0 && s.h < x.h;
    return `<tr class="${off ? 'off' : parc ? 'parcial' : ''}" data-id="${escHTML(x.id)}">
      <td class="prio">P${x.p}</td>
      <td><span class="tag" style="${colorArea(x.a)}">${escHTML(x.a)}</span></td>
      <td><div class="tit">${escHTML(x.t)}</div><div class="dm">${escHTML(x.id)}</div>
        ${x.d ? `<details><summary>Ver detalle</summary><p>${escHTML(x.d)}</p></details>` : ""}</td>
      <td>${escHTML(x.r)}</td><td>${escHTML(x.e)}</td>
      <td class="hrs col-horas"><input type="number" min="0" max="${x.h}" step="0.5" value="${s.h}" aria-label="Horas ${escHTML(x.t)}"><div class="orig">Est.: ${fmt(x.h)} hs</div></td>
      <td><div class="switch"><button type="button" data-k="k" class="${!off ? 'act-k' : ''}">Mantener</button><button type="button" data-k="p" class="${off ? 'act-p' : ''}">Postergar</button></div></td>
      <td><input class="nota" type="text" placeholder="Motivo / acuerdo" value="${escHTML(s.nota)}" aria-label="Comentario"></td>
    </tr>`;
  }).join("") || `<tr><td colspan="${esBpo ? 8 : 7}" style="text-align:center;color:var(--sub)">Sin resultados</td></tr>`;
}

function renderResumen() {
  const esBpo = Boolean(usuarioActual && usuarioActual.verHoras);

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
    const cambios = datosVisibles().filter(x => (state[x.id] ? state[x.id].h : x.h) < x.h);
    $("#decisiones").innerHTML = cambios.length ? "<ul>" + cambios.map(x => {
      const s = state[x.id];
      let acc = "";
      if (esBpo) {
        acc = s.h === 0
          ? `<b style="color:var(--rojo)">Se posterga</b> (−${fmt(x.h)} hs)`
          : `<b style="color:var(--azul2)">Se reduce</b> de ${fmt(x.h)} a ${fmt(s.h)} hs (−${fmt(x.h - s.h)} hs)`;
      } else {
        acc = s.h === 0
          ? `<b style="color:var(--rojo)">Se posterga</b>`
          : `<b style="color:var(--azul2)">Se reduce alcance</b>`;
      }
      return `<li>[${escHTML(x.a)}] ${escHTML(x.t)} – ${escHTML(x.id)}: ${acc}${s.nota ? " · <i>" + escHTML(s.nota) + "</i>" : ""}</li>`;
    }).join("") + "</ul>"
      : `<p class="vacio">Todavía no hay cambios. Marcá “Postergar” en las historias que correspondan.</p>`;
  }
}

function renderAll() {
  renderEncabezado();
  renderEscenarios();
  renderChips();
  renderTable();
  renderResumen();
}

/* --- IMPORTACIÓN / EXPORTACIÓN EXCEL Y CSV --- */
const COLUMNAS = {
  id: ["id", "demanda", "nro demanda", "numero de demanda", "dmnd", "codigo"],
  p: ["prioridad", "prio", "prio.", "p"],
  a: ["area"],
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
    const fila = { "ID": x.id, "Prioridad": x.p, "Área": x.a, "Historia": x.t, "Responsable": x.r, "Entregable": x.e, "Horas": x.h, "Detalle": x.d };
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

/* --- EVENTOS --- */
function registrarEventos() {
  if ($("#loginForm")) {
    $("#loginForm").addEventListener("submit", e => {
      e.preventDefault();
      iniciarSesion($("#loginEmail").value);
    });
  }
  if ($("#btnLogout")) $("#btnLogout").addEventListener("click", cerrarSesion);

  if ($("#escenarios")) {
    $("#escenarios").addEventListener("click", e => {
      const b = e.target.closest(".esc");
      if (!b) return;
      const esc = ESCENARIOS[+b.dataset.i];
      DATA.forEach(x => state[x.id].h = x.h);
      Object.entries(esc.cambios).forEach(([id, h]) => { if (state[id]) state[id].h = h; });
      guardarLocal();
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

  if ($("#reset")) {
    $("#reset").addEventListener("click", () => {
      datosVisibles().forEach(x => state[x.id] = { h: x.h, nota: "" });
      guardarLocal();
      renderTable();
      renderResumen();
      toast("Valores restablecidos");
    });
  }

  if ($("#tbody")) {
    $("#tbody").addEventListener("click", e => {
      const b = e.target.closest(".switch button");
      if (!b) return;
      const id = b.closest("tr").dataset.id, x = DATA.find(d => d.id === id);
      state[id].h = b.dataset.k === "p" ? 0 : x.h;
      guardarLocal();
      renderTable();
      renderResumen();
    });

    $("#tbody").addEventListener("change", e => {
      if (e.target.type !== "number") return;
      const id = e.target.closest("tr").dataset.id, x = DATA.find(d => d.id === id);
      let v = parseFloat(e.target.value);
      if (isNaN(v) || v < 0) v = 0;
      if (v > x.h) v = x.h;
      state[id].h = Math.round(v * 10) / 10;
      guardarLocal();
      renderTable();
      renderResumen();
    });

    $("#tbody").addEventListener("input", e => {
      if (!e.target.classList.contains("nota")) return;
      state[e.target.closest("tr").dataset.id].nota = e.target.value;
      guardarLocal();
      renderResumen();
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
      const cambios = datosVisibles().filter(x => state[x.id].h < x.h);
      let txt = esBpo
        ? `Resumen de priorización de horas\nHoras iniciales: ${fmt(INICIAL)} hs | Meta: ${fmt(CONFIG.meta)} hs | Resultado: ${fmt(total())} hs\n\nDecisiones:\n`
        : `Resumen de priorización de demandas · Área ${usuarioActual.area}\n\nDecisiones:\n`;

      txt += cambios.length ? cambios.map(x => {
        const s = state[x.id];
        const detalleCambio = esBpo
          ? (s.h === 0 ? `se posterga (-${fmt(x.h)} hs)` : `se reduce de ${fmt(x.h)} a ${fmt(s.h)} hs`)
          : (s.h === 0 ? "se posterga" : "se reduce alcance");
        return `- [${x.a}] ${x.t} (${x.id}): ${detalleCambio}${s.nota ? " – " + s.nota : ""}`;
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
      toast("Archivo JSON descargado");
    });
  }

  if ($("#archivoJson")) {
    $("#archivoJson").addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        try {
          const json = JSON.parse(ev.target.result);
          if (!Array.isArray(json.DATA)) throw new Error("El archivo no tiene el formato esperado.");
          DATA = json.DATA;
          CONFIG = { ...CONFIG, ...json.CONFIG };
          ESCENARIOS = json.ESCENARIOS || [];
          ESC_AUTO = Boolean(json.ESC_AUTO);
          ORIGEN_ACTUAL = file.name;
          INICIAL = DATA.reduce((s, x) => s + x.h, 0);
          AREAS = [...new Set(DATA.map(x => x.a))];
          state = json.state || {};
          DATA.forEach(x => { if (!state[x.id]) state[x.id] = { h: x.h, nota: "" }; });
          if ($("#fuente")) $("#fuente").textContent = `Origen de los datos: ${file.name} · ${DATA.length} historias · ${AREAS.length} áreas`;
          guardarLocal();
          renderAll();
          toast("Sesión JSON cargada correctamente");
        } catch (err) {
          alert("No se pudo leer el archivo JSON: " + err.message);
        }
      };
      reader.readAsText(file, "UTF-8");
      e.target.value = "";
    });
  }

  if ($("#ejemplo")) {
    $("#ejemplo").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_KEY);
      CONFIG = { titulo: "Priorización de horas · Compensaciones & Reclutamiento", meta: 200 };
      const datosBase = typeof DATA_EJEMPLO !== "undefined" ? DATA_EJEMPLO.map(x => ({ ...x })) : [];
      const escBase = typeof ESC_EJEMPLO !== "undefined" ? ESC_EJEMPLO : [];
      cargarDatos(datosBase, escBase, {}, "datos de ejemplo");
      renderAll();
      toast("Datos de ejemplo cargados");
    });
  }

  if ($("#proyectar")) $("#proyectar").addEventListener("click", () => proyeccion(true));
  if ($("#salirProy")) $("#salirProy").addEventListener("click", () => proyeccion(false));
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) document.body.classList.remove("proyeccion"); });
}

/* --- INICIALIZACIÓN --- */
function iniciarApp() {
  registrarEventos();

  if (!restaurarLocal()) {
    CONFIG = { titulo: "Priorización de horas · Compensaciones & Reclutamiento", meta: 200 };
    const datosBase = typeof DATA_EJEMPLO !== "undefined" ? DATA_EJEMPLO.map(x => ({ ...x })) : [];
    const escBase = typeof ESC_EJEMPLO !== "undefined" ? ESC_EJEMPLO : [];
    cargarDatos(datosBase, escBase, {}, "datos de ejemplo");
  }

  const mailGuardado = sessionStorage.getItem(SESSION_KEY);
  if (mailGuardado && USUARIOS[mailGuardado]) {
    iniciarSesion(mailGuardado);
  } else {
    aplicarPermisosUsuario();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarApp);
} else {
  iniciarApp();
}