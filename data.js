const DATA_EJEMPLO = [
  { id: "DMND0004968", p: 1, a: "Compe", es: "Finalizada", t: "BCP: ajuste en fórmula de DC para Bono Anual – Deploy", r: "Nicolás Santoro", e: "Disponible en producción", h: 2, d: "Pasaje a producción de STRY0092323: la fórmula de DC pasa a sumar el factor desempeño (igual que FC) con nuevos valores precargados." },
  { id: "DMND0004962", p: 1, a: "Compe", es: "Finalizada", t: "BCP: Exclusión Confi de la regla", r: "Katherine Robles Capillo", e: "Configuración en test", h: 8, d: "Configurar en test STRY0075975: excluir la nómina confidencial (Área de Nómina A7) del cálculo del Bono Fuera de Convenio." },
  { id: "DMND0004964", p: 1, a: "Compe", es: "En curso", t: "BCP: Revisión del cálculo del Bono y Target para Master", r: "Nicolás Santoro", e: "Disponible en producción", h: 4, d: "Pasaje a producción de lo configurado en STRY0085512." },
  { id: "DMND0004992", p: 1, a: "Reclu", es: "En curso", t: "Categorías de OUT – Deploy", r: "Katherine Robles Capillo", e: "Disponible en producción", h: 4, d: "Pasaje a producción de categorías dentro de los estados de descalificación OUT (STRY0076004)." },
  { id: "DMND0004965", p: 1, a: "Compe", es: "Finalizada", t: "CVR: Ajuste de fórmula para Master", r: "Katherine Robles Capillo", e: "Disponible en producción", h: 4, d: "Producción de STRY0085525: cálculo proporcional de CVR por la parte FC para personas con atributo Master asignadas a un MTI." },
  { id: "DMND0005681", p: 1, a: "Reclu", es: "En curso", t: "Equipo de BP en el resto de las plantillas (menos Ejecutivos)", r: "Katherine Robles Capillo", e: "Disponible en producción", h: 3, d: "Campo Equipo de BP visible/editable en plantillas FC hasta grado 17, FC 18 a 20 y Requisición DC (STRY0083148)." },
  { id: "DMND0006624", p: 1, a: "Liderazgo", es: "Finalizada", t: "Feedback y Liderazgo Continuo – Modificación año (Prod)", r: "Leandro Yacante Roldán", e: "Disponible en producción", h: 1, d: "Pase a producción." },
  { id: "DMND0004673", p: 1, a: "Reclu", es: "En curso", t: "Integración información candidatos EC a Reclu", r: "Katherine Robles Capillo", e: "Disponible en producción", h: 18, d: "Pase a producción de lo configurado en STRY0084922." },
  { id: "STRY0098803", p: 1, a: "Reclu/Compe", es: "En curso", t: "Modificación formulario aprobación 17&UP y Ejecutivos y carta oferta", r: "Leandro Yacante Roldán", e: "Disponible en producción", h: 4, d: "Modificar formulario 18&UP y Ejecutivos y modelo de carta de Ejecutivos con BLP (STRY0096136)." },
  { id: "DMND0005703", p: 1, a: "Compe", es: "Finalizada", t: "RS: dato de marca de Expertise vigente en la posición", r: "Nicolás Santoro", e: "Disponible en producción", h: 2, d: "Que Revisión Salarial recupere correctamente la marca de Expertise vigente de la posición." },
  { id: "DMND0005700", p: 2, a: "Compe", es: "En curso", t: "BCP: Integración de cumplimiento de objetivos – testing", r: "Marcelo Olivera", e: "Configuración en testing", h: 25, d: "Configurar en test lo analizado en STRY0083156. El cálculo del Bono depende de tomar la información de los formularios." },
  { id: "DMND0005695", p: 2, a: "Compe", es: "En curso", t: "CVR: Inclusión en elegibilidad a JP", r: "Katherine Robles Capillo", e: "Configuración en test", h: 4, d: "Incluir en la regla de elegibilidad CVR las posiciones con atributo de bono JP (STRY0083152)." },
  { id: "DMND0004932", p: 2, a: "Compe", es: "En curso", t: "Funcionalidad para calificar equipos – Líder", r: "Leandro Yacante Roldán", e: "Configuración in test", h: 7, d: "Experiencia más ágil y simple para líderes de equipos numerosos." },
  { id: "STRY0098561", p: 2, a: "Compe", es: "En curso", t: "GxO 2027: Formularios Objetivos 2027 y Líder Unidad 2027 + plantillas", r: "Leandro Yacante Roldán", e: "Test + producción", h: 16, d: "Crear formularios y plantillas de carga masiva; máximo de hasta 7 objetivos en secciones VP y Unidad. Usuario: Julieta Iglesias." },
  { id: "DMND0005693", p: 2, a: "Compe", es: "En curso", t: "GxO 2027: FV", r: "Leandro Yacante Roldán", e: "Testing + producción", h: 12, d: "Crear formularios de Objetivos Trimestrales 2027 y plantillas de carga masiva." },
  { id: "DMND0005149", p: 2, a: "Reclu", es: "Pendiente", t: "Pedido de escenarios en módulo Onboarding – Fecha 5-11", r: "Katherine Robles Capillo", e: "Disponible en test", h: 15, d: "Crear 15 casos de prueba con correos reales del equipo y condiciones de la planilla (datos válidos e inválidos)." },
  { id: "DMND0005707", p: 2, a: "Compe", es: "Pendiente", t: "RS: cambio de grado a 17 o sup. no GEST", r: "Nicolás Santoro", e: "Factibilidad + posible test", h: 10, d: "Limitar cambio a grado 17+ en posiciones GEST si no tiene FIT OK; sumar el dato FIT a la planilla." },
  { id: "DMND0005115", p: 3, a: "Reclu", es: "Pendiente", t: "Readecuación Naming a módulo Reclutamiento, Onboarding y EC", r: "Katherine Robles Capillo", e: "Análisis de factibilidad", h: 10, d: "Denominación única por 'Denominación Modelo' en todo el ciclo de incorporación. Usuario: Gisele H." },
  { id: "DMND0006645", p: 3, a: "Reclu", es: "Pendiente", t: "Ajustes RMK", r: "Katherine Robles Capillo", e: "Análisis de factibilidad", h: 8, d: "Dejar solo job posting, sumar proceso de selección y mapa, cambiar 'Mi perfil' por 'Ingresá', revisar tildes. Usuarios: Denise Escudero y Fiordeliza." },
  { id: "DMND0005909", p: 3, a: "Desarrollo", es: "Pendiente", t: "Automatización reminder formularios incompletos", r: "Leandro Yacante Roldán", e: "Análisis de factibilidad", h: 5, d: "Automatizar recordatorio para quienes no completaron el formulario de desempeño." },
  { id: "DMND0004967", p: 3, a: "Compe", es: "Pendiente", t: "BCP: FC funcionamiento PA consumido", r: "Sin asignar", e: "Análisis de factibilidad", h: 10, d: "Revisar el PA de FI: descuenta el 100% en lugar del proporcional real (ej. altas / Fza. Ventas al 20%)." },
  { id: "DMND0007025", p: 3, a: "Reclu", es: "Pendiente", t: "Campañas masivas Talento Joven", r: "Sin asignar", e: "Factibilidad + posible test", h: 4, d: "Asesoramiento para campañas masivas a candidatos del formulario de Ferias de Empleo." },
  { id: "DMND0006616", p: 3, a: "Reclu", es: "Pendiente", t: "Mantenimiento Formulario/QR – Reclutamiento", r: "Katherine Robles Capillo", e: "Análisis de factibilidad", h: 3, d: "Mejoras para la gestión de ferias de reclutamiento (detalle en documento adjunto)." },
  { id: "DMND0007110", p: 4, a: "Desarrollo", es: "Pendiente", t: "Asesoría SSFF para proceso de identificación de talento", r: "Sin asignar", e: "Análisis de factibilidad", h: 10, d: "Nuevo esquema 2026 (grado 17+ con gente a cargo y ≤35 años, evaluación top-down, datos Korn Ferry). Usuario: Caro Woodgate." },
  { id: "KU", p: 5, a: "Release", es: "Pendiente", t: "Script de Pruebas y Validación KU", r: "Corina Minicucci", e: "Pruebas punta a punta", h: 50, d: "Pruebas end-to-end en Onboarding y formularios de Performance." }
];

const ESC_EJEMPLO = [
  {
    k: "A",
    nombre: "Recorte compartido Compe / Reclu",
    desc: "Compe posterga: BCP FC funcionamiento PA (10) y RS cambio de grado 17+ no GEST (10).<br>Reclu posterga: Readecuación Naming (10), Ajustes RMK (8) y Mantenimiento Formulario/QR (3).",
    cambios: { DMND0004967: 0, DMND0005707: 0, DMND0005115: 0, DMND0006645: 0, DMND0006616: 0 }
  },
  {
    k: "B",
    nombre: "Ajustar pruebas KU + factibilidades Reclu",
    desc: "Script de Pruebas KU de 50 a 35 hs (−15).<br>Reclu posterga: Readecuación Naming (10), Ajustes RMK (8), Campañas masivas Talento Joven (4) y Formulario/QR (3).",
    cambios: { KU: 35, DMND0005115: 0, DMND0006645: 0, DMND0007025: 0, DMND0006616: 0 }
  },
  {
    k: "C",
    nombre: "Postergar todo lo que está en análisis de factibilidad",
    desc: "Sale todo lo numerado 3 y 4 (análisis/asesoría) de Compe, Reclu y Desarrollo. Se mantiene todo lo de deploy y testing.",
    cambios: { DMND0005115: 0, DMND0006645: 0, DMND0005909: 0, DMND0004967: 0, DMND0007025: 0, DMND0006616: 0, DMND0007110: 0 }
  }
];