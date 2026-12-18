/**
 * @fileoverview Diccionario centralizado de guías operativas y tooltips para pantallas ERP MJM.
 * Mantiene las vistas .jsx bajo 600 líneas (REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0).
 */

export const ERP_MODULE_GUIDES = {
  gerencia: {
    roleTitle: 'M0 · Buzón Único de Gerencia',
    purpose: 'Centraliza alertas del Watchdog, aprobaciones pendientes de margen, liberaciones de OS y excepciones críticas.',
    steps: [
      { title: '1. Revisar Severidad Alta', instruction: 'Atiende primero OS vencidas, pendientes de liberación y pagos anticipados a proveedores.', tip: 'Cada tarjeta lleva directo a la OS o cotización.' },
      { title: '2. Aprobar o Rechazar', instruction: 'Las cotizaciones amarillas/rojas y excepciones EX-01..05 requieren decisión explícita.', tip: 'La suplencia temporal habilita estas acciones solo hasta su fecha límite.' },
      { title: '3. Control de Ausencia', instruction: 'Activa Modo Ausencia y designa un mjm_admin suplente cuando no estés disponible.', tip: 'Al vencer la fecha límite, el permiso caduca automáticamente.' },
    ],
    criteria: {
      good: ['Resolver bloqueos con trazabilidad y responsable', 'Delegar suplencia con fecha límite exacta'],
      bad: ['Liberar OS con patrones vencidos', 'Aprobar cotizaciones en rojo sin justificación'],
    },
    sla: 'Respuesta máxima 24h en reclamaciones EX-04 y liberaciones.',
  },
  comercial: {
    roleTitle: 'M1 · CRM, Prospectos & Usuarios Internos',
    purpose: 'Gestiona oportunidades desde captación hasta aceptación formal con perfil fiscal DIAN completo y control de accesos internos.',
    steps: [
      { title: '1. Captar y Calificar', instruction: 'Registra el lead con WhatsApp E.164 (+57...) y califícalo antes de cotizar.', tip: 'Tanto mjm_admin como mjm_gerente pueden calificar.' },
      { title: '2. Perfil Fiscal Completo', instruction: 'Antes de facturar o cerrar OS, completa NIT, régimen, responsabilidad DIAN y correo de facturación.', tip: 'Siigo excluye clientes sin perfilFiscalCompleto.' },
      { title: '3. Shadow Tenant & Accesos', instruction: 'Crea clientes Shadow en 1 clic y provisiona/revoca colaboradores mjm_* desde aquí.', tip: 'Revocar corta la sesión activa al instante.' },
    ],
    criteria: {
      good: ['Validar NIT y teléfono E.164', 'Mantener fechaProximaAccion al día'],
      bad: ['Facturar prospectos sin perfil fiscal completo', 'Intentar escalar roles por encima de tu jerarquía'],
    },
    sla: 'Seguimiento comercial cada <= 48h en ofertas enviadas.',
  },
  cotizador: {
    roleTitle: 'M2 · Costeo Pre-Oferta & Cotizador Versionado',
    purpose: 'Calcula costos reales con financiamiento por plazo, evalúa el semáforo de margen y versiona ofertas sin duplicar consecutivos.',
    steps: [
      { title: '1. Hoja de Costeo (Capa 1)', instruction: 'Ingresa costos directos, gastos asociados, indirectos y plazo de pago.', tip: 'El cliente nunca ve esta hoja ni en PDF ni en /oferta/:token.' },
      { title: '2. Semáforo de Margen', instruction: 'Verde permite envío por Admin; amarillo/rojo o modo macro requieren Gerencia.', tip: 'El costo financiero del crédito 30/60d se descuenta del margen.' },
      { title: '3. Negociación Versionada', instruction: 'Al reabrir una oferta enviada, se conserva el COT y rota el token público.', tip: 'El enlace anterior queda marcado como versión reemplazada.' },
    ],
    criteria: {
      good: ['Usar ítems del catálogo Padre->Hijo', 'Registrar motivo de ajuste en cada nueva versión'],
      bad: ['Modificar precios tras estado aceptada (usar EX-05)', 'Enviar ofertas en rojo sin justificación'],
    },
    sla: 'Validez contada desde fechaEnvio; alerta automática a <= 3 días de vencer.',
  },
  ordenes: {
    roleTitle: 'M3 · Órdenes de Servicio & Excepciones',
    purpose: 'Orquesta el ciclo completo de la OS desde apertura hasta entrega, controlando descargo, competencias y excepciones.',
    steps: [
      { title: '1. Programación y Descargo', instruction: 'Asigna responsable y fecha compromiso; mantenimiento exige descargo firmado.', tip: 'Si no hubo cotización previa, legaliza OC antes de liberar.' },
      { title: '2. Ejecución & Excepciones', instruction: 'Registra avances o bloquea temporalmente con EX-01..05 para pausar el SLA.', tip: 'Las horas pausadas se descuentan del Cycle Time.' },
      { title: '3. Entrega Contra Pago', instruction: 'Con requierePagoPrevioEntrega activo, la entrega exige estadoPago = pagado_total.', tip: 'El portal /estado/:token solo libera descarga si está pagado.' },
    ],
    criteria: {
      good: ['Documentar motivo de bloqueo antes de pausar OS', 'Verificar competencias del metrólogo'],
      bad: ['Pasar a 5_liberada sin firma de Gerencia', 'Entregar equipos retenidos por cartera sin autorización'],
    },
    sla: 'Cumplimiento de fechaCompromiso descontando horasPausadasSLA.',
  },
  laboratorio: {
    roleTitle: 'M4 & M4.1 · Laboratorio, Logística & Inventario Dual',
    purpose: 'Controla ejecución técnica, temperatura/humedad, patrones propios y remisiones físicas separando inventario propio de equipos en custodia.',
    steps: [
      { title: '1. Ingreso & Salida Física', instruction: 'Usa búsqueda multi-concepto (serial, código, OS) y registra fotos obligatorias.', tip: 'Verifica checklist de accesorios ida y vuelta.' },
      { title: '2. Subcontratación EX-02', instruction: 'Solo proveedores activos con acreditación vigente (ONAC si aplica).', tip: 'El equipo puede retornar antes aunque falte el certificado por pago.' },
      { title: '3. Carril A vs Carril B', instruction: 'Muestras demo descuentan stockDisponible sin facturar hasta convertirse en venta.', tip: 'Mantén patrones propios vigentes para no bloquear M5.' },
    ],
    criteria: {
      good: ['Adjuntar fotos en salidas y retornos', 'Registrar temperatura/humedad diaria'],
      bad: ['Mezclar equipos de clientes con vitrina propia', 'Enviar a proveedor con acreditación ONAC vencida'],
    },
    sla: 'Retorno de subcontratación y muestras demo vigilado por Watchdog.',
  },
  liberacion: {
    roleTitle: 'M5 · Liberación Técnica & Puente SaaS',
    purpose: 'Firma digitalmente la liberación final de la OS, valida patrones vigentes y sincroniza certificados hacia el Shadow Tenant del cliente.',
    steps: [
      { title: '1. Validar Equipos y Patrones', instruction: 'Confirma todos los equipos terminados y patrones propios vigentes.', tip: 'Si ejecutaste y liberas tú mismo, queda trazado autorrevisadoDiferido.' },
      { title: '2. Firmar Liberación', instruction: 'Estampa firma en pantalla para sellar firmaLiberacionHash y pasar a 5_liberada.', tip: 'Bloqueado si falta legalizar OC o certificado externo.' },
      { title: '3. Sync Automático Fase 1', instruction: 'La Cloud Function copia el PDF y actualiza historial[] en el tenant del cliente.', tip: 'Al pasar a activo_saas el cliente hereda todo su histórico.' },
    ],
    criteria: {
      good: ['Verificar OC legalizada antes de liberar', 'Confirmar certificado externo en OS subcontratadas'],
      bad: ['Liberar con patrón vencido o fuera de servicio', 'Reabrir sin flujo formal EX-04'],
    },
    sla: 'Sincronización inmediata a Fase 1 al liberar (si no hay retención por pago).',
  },
  tesoreria: {
    roleTitle: 'M7 & M7.2 · Tesorería, Margen Real & Lotes Siigo',
    purpose: 'Concilia cartera, registra gastos reales y Notas Crédito ex-IVA, y exporta lotes planos idempotentes para Siigo Nube.',
    steps: [
      { title: '1. Cartera y Pagos', instruction: 'Registra recaudos sobre facturas proyectadas y vigila pagos anticipados EX-02.', tip: 'El saldo pendiente actualiza el candado contra entrega.' },
      { title: '2. Margen Real por OS', instruction: 'Cruza ingreso neto ex-IVA (restando Notas Crédito) contra egresos reales.', tip: 'Cero doble conteo: consumos y gastos aprobados generan 1 espejo.' },
      { title: '3. Exportación Siigo', instruction: 'Genera lotes <= 500 filas sin partir facturas y sella con loteSiigoId.', tip: 'Requiere plantillas oficiales validadas con Contadora.' },
    ],
    criteria: {
      good: ['Validar perfilFiscalCompleto antes de exportar terceros', 'Usar Notas Crédito ex-IVA sobre el ingreso afectado'],
      bad: ['Exportar documentos que ya tienen loteSiigoId', 'Superar 500 filas en un mismo lote'],
    },
    sla: 'Corte semanal sin facturas duplicadas ni cartera oculta.',
  },
  catalogo: {
    roleTitle: 'M2.0 · Catálogo Maestro de Servicios & Precios IPC',
    purpose: 'Administra servicios Padre e Hijo en 8 líneas de negocio, herencia de tarifas y reajuste anual por IPC respetando tarifas congeladas.',
    steps: [
      { title: '1. Estructura Padre → Hijo', instruction: 'Define primero el servicio Padre y luego los Hijos por magnitud/rango.', tip: 'Puedes fijar precio por desviación porcentual o tarifa fija.' },
      { title: '2. Ajuste Anual IPC', instruction: 'Aplica incremento IPC desde el catálogo sin alterar ítems con tarifaCongelada.', tip: 'Solo mjm_gerente y mjm_admin ajustan tarifas.' },
    ],
    criteria: {
      good: ['Mantener ítems ligados a su línea de negocio', 'Marcar tarifaCongelada en contratos pactados'],
      bad: ['Duplicar servicios sin código único', 'Modificar tarifas en cotizaciones ya aceptadas'],
    },
    sla: 'Actualización de tarifas vigente antes de emitir nuevas cotizaciones.',
  },
  proyectos: {
    roleTitle: 'M6 · Proyectos por Hitos & Planes de Aseguramiento',
    purpose: 'Controla contratos por hitos de asesoría, capacitación o software SaaS con entregables aprobados y facturación parcial.',
    steps: [
      { title: '1. Definir Hitos', instruction: 'Desglosa el proyecto en hitos con porcentaje y fecha compromiso.', tip: 'Cada hito aprobado por cliente habilita facturación en M7.2.' },
      { title: '2. Aprobación & Cierre', instruction: 'Registra acta de aprobación del cliente antes de liberar el hito.', tip: 'Evita facturar hitos en estado pendiente.' },
    ],
    criteria: {
      good: ['Vincular evidencia de entregable en cada hito', 'Respetar cronograma pactado'],
      bad: ['Exportar a Siigo hitos sin estado aprobado_cliente'],
    },
    sla: 'Seguimiento semanal por fecha de hito.',
  },
  gastos: {
    roleTitle: 'M7.1 · Gastos de Campo & Viáticos',
    purpose: 'Permite registrar viáticos, insumos y gastos operativos con soporte fotográfico obligatorio y aprobación según umbral.',
    steps: [
      { title: '1. Registrar Soporte', instruction: 'Sube foto o PDF del recibo e indica la OS asociada si aplica.', tip: 'Todo gasto con osId impacta el Margen Real en M7.' },
      { title: '2. Aprobación & Exportación', instruction: 'Mando aprueba el gasto para habilitar su comprobante en Siigo.', tip: 'Un gasto aprobado no se vuelve a editar.' },
    ],
    criteria: {
      good: ['Asociar el gasto a su OS cuando sea directo', 'Adjuntar soporte legible'],
      bad: ['Aprobar gastos sin comprobante', 'Duplicar registros ya exportados'],
    },
    sla: 'Legalización de gastos dentro de la semana de ejecución.',
  },
  indicadores: {
    roleTitle: 'M9 · Tablero de Dirección, KPIs & SGC',
    purpose: 'Consolida los 5 KPIs del manual, Margen Real vs. Estimado, Cycle Time P90, Listado Maestro SGC y Modo Reunión L/V.',
    steps: [
      { title: '1. Lectura de Salud Operativa', instruction: 'Revisa OS atrasadas, cartera vencida, conversión y tasa de reproceso EX-04.', tip: 'El Cycle Time P90 descuenta horas pausadas por excepción.' },
      { title: '2. Comité Semanal', instruction: 'Activa Modo Reunión para registrar compromisos y generar Acta L/V.', tip: 'Exclusivo de Dirección y Contadora.' },
    ],
    criteria: {
      good: ['Tomar acciones sobre desviaciones de margen > 10%', 'Documentar actas semanales'],
      bad: ['Ignorar alertas de patrones vencidos o reprocesos repetidos'],
    },
    sla: 'Revisión semanal cada lunes y viernes.',
  },
  'cronograma-global': {
    roleTitle: 'M8 · Cronograma Global & Postventa Aniversario',
    purpose: 'Visualiza vencimientos de calibraciones, mantenimientos y planes de aseguramiento con renovación automática a 30 días.',
    steps: [
      { title: '1. Monitorear Vencimientos', instruction: 'Filtra por ventana de 30, 60 o 90 días y cliente Shadow o SaaS.', tip: 'El job diario crea oportunidades de postventa automáticamente.' },
      { title: '2. Contactar & Renovar', instruction: 'Convierte la alerta en nueva cotización antes del vencimiento.', tip: 'Respeta el flag desactivarAvisoAutomatico del cliente.' },
    ],
    criteria: {
      good: ['Gestionar renovaciones con >= 30 días de anticipación', 'Mantener datos de contacto actualizados'],
      bad: ['Dejar vencer certificados críticos sin seguimiento'],
    },
    sla: 'Aviso automático diario a las 06:00 COT (30 días antes).',
  },
  'simulador-aseguramiento': {
    roleTitle: 'M9.2 · Simulador Comercial de Ahorro 5 Años',
    purpose: 'Proyecta escenarios Actual vs. Optimizado vs. Acuerdo MJM combinando rutinas 5 años y correctivos RCR sin alterar el inventario.',
    steps: [
      { title: '1. Seleccionar Inventario', instruction: 'Carga el inventario del cliente Shadow o SaaS y ajusta las 4 palancas.', tip: 'Opera sobre clones profundos sin modificar Fase 1.' },
      { title: '2. Emitir Dossier', instruction: 'Imprime o presenta el ahorro proyectado a 5 años para cerrar acuerdos macro.', tip: 'Equipos sin valor de reposición muestran advertencia automática.' },
    ],
    criteria: {
      good: ['Verificar valor_reposicion antes de activar palanca RCR', 'Presentar comparativo en comité comercial'],
      bad: ['Sobrescribir frecuencias reales del cliente desde el simulador'],
    },
    sla: 'Simulación determinística instantánea.',
  },
};

export const ERP_MODULE_TOOLTIPS = {
  gerencia: 'patronPropioVigente',
  comercial: 'perfilFiscalDian',
  cotizador: 'margenEstimado',
  catalogo: 'margenEstimado',
  ordenes: 'candadoContraPago',
  laboratorio: 'patronPropioVigente',
  liberacion: 'patronPropioVigente',
  proyectos: 'candadoContraPago',
  gastos: 'margenEstimado',
  tesoreria: 'candadoContraPago',
  indicadores: 'margenEstimado',
  'cronograma-global': 'patronPropioVigente',
  'simulador-aseguramiento': 'margenEstimado',
};

export const ERP_TOOLTIPS = {
  margenEstimado: {
    title: 'Margen Estimado con Plazo',
    formula: '(Base Neta - Costo Total - Costo Financiero Plazo) / Base Neta',
    description: 'Descuenta el costo de capital de financiar 30 o 60 días de crédito para no vender con falsa rentabilidad.',
    consequence: 'Si cae en amarillo o rojo, Admin no puede enviar sin aprobación de Gerencia.',
  },
  candadoContraPago: {
    title: 'Candado Contra Entrega',
    description: 'Impide cerrar entrega física/documental y bloquea la descarga del certificado en /estado/:token mientras exista saldo.',
    consequence: 'Exige estadoPago = pagado_total o excepción aprobada por Gerencia.',
  },
  patronPropioVigente: {
    title: 'Vigencia de Patrones Propios MJM',
    description: 'Verifica en inventario_metrologico de mjm-interno que ningún patrón usado esté Vencido o No Conforme.',
    consequence: 'Bloquea la transición 4_pendiente_liberacion -> 5_liberada.',
  },
  perfilFiscalDian: {
    title: 'Perfil Fiscal DIAN & WhatsApp E.164',
    description: 'Exige NIT, dirección, régimen, responsabilidad fiscal (O-13/O-15/...) y correo de facturación antes de emitir factura.',
    consequence: 'El exportador a Siigo (M7.2) excluye automáticamente clientes con perfilFiscalCompleto = false.',
  },
};
