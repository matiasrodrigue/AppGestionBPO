function restaurarLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.DATA) || !saved.DATA.length) return false;

    // Si en el localStorage guardado no existe ninguna fila con área "Desarrollo",
    // pero DATA_EJEMPLO sí las tiene, refrescamos automáticamente con DATA_EJEMPLO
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

    $("#fuente").textContent = `Origen de los datos: ${ORIGEN_ACTUAL} (guardado local) · ${DATA.length} historias · ${AREAS.length} áreas`;
    renderAll();
    return true;
  } catch (e) {
    return false;
  }
}