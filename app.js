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
const total = () => DATA.reduce((s, x) => s + state[x.id].h, 0);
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
  return DATA.filter(coincideAreaUsuario);
}

function aplicarPermisosUsuario() {
  if (!usuarioActual) {
    $("#loginOverlay").style.display = "flex";
    $("#appWrap").style.display = "none";
    $("#userBar").style.display = "none";
    return;
  }

  $("#loginOverlay").style.display = "none";
  $("#appWrap").style.display = "block";
  $("#userBar").style.display = "flex";
  $("#userInfo").textContent = `${usuarioActual.email} · Área: ${usuarioActual.area}`;

  // Ocultar o mostrar horas según el rol
  document.body.classList.toggle("sin-horas", !usuarioActual.verHoras);

  // Si tiene área fija, ocultamos los chips de filtro de otras áreas
  $("#filtroAreaWrap").style.display = usuarioActual.verHoras ? "flex" : "none";
  filtro = "Todas";
  renderAll();
}

function iniciarSesion(emailRaw) {
  const email = normalizar(emailRaw);
  const perfil = USUARIOS[email];
  if (!perfil) {
    $("#loginError").textContent = "Correo no autorizado. Verificá el mail ingresado.";
    return false;
  }
  usuarioActual = { email, ...perfil };
  sessionStorage.setItem(SESSION_KEY, email);
  $("#loginError").textContent = "";
  aplicarPermisosUsuario();
  return true;
}

function cerrarSesion() {
  usuarioActual = null;
  sessionStorage.removeItem(SESSION_KEY);
  $("#loginEmail").value = "";
  $("#loginError").textContent = "";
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

    $("#fuente").textContent = `Origen de los datos: ${ORIGEN_ACTUAL} (guardado local) · ${DATA.length} historias · ${AREAS.length} áreas`;
    renderAll();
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
  $("#buscar").value = "";

  if (escenarios && escenarios.length) {
    ESCENARIOS = escenarios;
    ESC_AUTO = false;
  } else {
    ESCENARIOS = generarEscenariosAuto();
    ESC_AUTO = true;
  }

  $("#fuente").textContent = `Origen de los datos: ${origen} · ${DATA.length} historias · ${AREAS.length} áreas`;
  guardarLocal();
  renderAll();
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
  const esBpo = usuarioActual && usuarioActual.verHoras;
  const tituloMostrar = esBpo
    ? CONFIG.titulo
    : `Priorización de demandas · Área ${usuarioActual ? usuarioActual.area : ""}`;

  $("#titulo").textContent = tituloMostrar;
  document.title = tituloMostrar;

  if (esBpo) {
    $("#subtitulo").innerHTML = `Objetivo: pasar de <b>${fmt(INICIAL)} hs</b> a <b>${fmt(CONFIG.meta)} hs</b> decidiendo junto al usuario qué historias se postergan o se reducen.`;
  } else {
    $("#subtitulo").textContent = "Revisá las demandas de tu área y definí cuáles se mantienen o se postergan.";
  }

  $("#kInicial").textContent = fmt(INICIAL);
  $("#inMeta").value = CONFIG.meta;
  $("#lgMeta").textContent = `Meta: ${fmt(CONFIG.meta)} hs`;
  $("#lgIni").textContent = `${fmt(INICIAL)} hs`;
}

function renderEscenarios() {
  if (!usuarioActual || !usuarioActual.verHoras) return;
  $("#escenarios").innerHTML = ESCENARIOS.length ? ESCENARIOS.map((e, i) => {
    const t = totalEsc(e), dif = INICIAL - t, ok = t <= CONFIG.meta;
    return `<button type="button" class="esc" data-i="${i}"><b>${escHTML(e.k)} · ${escHTML(e.nombre)}</b>
      <small>${e.desc}</small>
      <span class="res ${ok ? '' : 'bad'}">−${fmt(dif)} hs → ${fmt(t)} hs ${ok ? '✔' : '(no llega a la meta)'}</span></button>`;
  }).join("") : `<p class="hint" style="margin:0">Las horas estimadas ya están dentro de la meta: no hace falta recortar.</p>`;
}

function renderChips() {
  $("#chips").innerHTML = ["Todas", ...AREAS].map(a =>
    `<button type="button" class="chip ${a === filtro ? 'on' : ''}" data-a="${escHTML(a)}">${escHTML(a)}</button>`).join("");
}

function renderTable() {
  const baseData = datosVisibles();
  const rows = baseData.filter(x => {
    const pasaArea = (filtro === "Todas" || x.a === filtro);
    const textoCompleto = normalizar(`${x.id} ${x.t} ${x.r} ${x.e} ${x.d}`);
    const pasaBusqueda = (q === "" || textoCompleto.includes(q));
    return pasaArea && pasaBusqueda;
  });

  $("#tbody").innerHTML = rows.map(x => {
    const s = state[x.id], off = s.h === 0, parc = s.h > 0 && s.h < x.h;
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
  }).join("") || `<tr><td colspan="${usuarioActual && usuarioActual.verHoras ? 8 : 7}" style="text-align:center;color:var(--sub)">Sin resultados</td></tr>`;
}

function renderResumen() {
  const esBpo = usuarioActual && usuarioActual.verHoras;

  if (esBpo) {
    const t = total(), meta = CONFIG.meta, falta = t - meta;
    $("#kActual").textContent = fmt(t);
    $("#kFalta").textContent = fmt(falta > 0 ? falta : 0);
    $("#kpiActual").className = "kpi " + (falta <= 0 ? "ok" : "");
    $("#kpiFalta").className = "kpi " + (falta > 0 ? "bad" : "ok");

    const e = $("#estado");
    if (falta > 0) {
      e.className = "estado bad";
      e.textContent = `Faltan ${fmt(falta)} hs para llegar a ${fmt(meta)}`;
    } else {
      e.className = "estado ok";
      e.textContent = falta === 0 ? `✔ Meta alcanzada: ${fmt(meta)} hs` : `✔ Meta alcanzada: ${fmt(t)} hs (${fmt(-falta)} hs de margen)`;
    }

    const base = Math.max(INICIAL, 1);
    const f = $("#fill");
    f.style.width = Math.min(100, t / base * 100) + "%";
    f.classList.toggle("over", falta > 0);
    $("#target").style.left = Math.min(99.5, meta / base * 100) + "%";

    $("#areas").innerHTML = AREAS.map(a => {
      const items = DATA.filter(x => x.a === a);
      const ini = items.reduce((s, x) => s + x.h, 0), act = items.reduce((s, x) => s + state[x.id].h, 0);
      return `<div class="area"><div class="n">${escHTML(a)}</div><div class="h">${fmt(act)} hs</div><div class="d">${ini - act > 0 ? '−' + fmt(ini - act) + ' hs' : ''}</div></div>`;
    }).join("");
  }

  // Decisiones tomadas (filtradas por área si no es BPO, y sin mostrar horas)
  const cambios = datosVisibles().filter(x => state[x.id].h < x.h);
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
    reader.onload = ev => procesarFilas(parseCSV(ev.target.result), {}, file.name);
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
    let id = String(col.id ? f[col.id] : "").