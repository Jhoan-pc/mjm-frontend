# MJM Metrología SaaS - Especificación de Arquitectura & Contrato de Negocio (SDD)

> **Documento Canónico de Especificación (Spec-Anchored)**  
> **Versión:** 2.1.0 (Consagración Atlas Forense & Cierre de Brechas SDD — Enmienda Cartógrafo/Arquitecto)  
> **Fecha de Validación:** Diciembre 2026  
> **Estado:** Activo en Producción (`http://localhost:3005`)  
> **Anexo Pericial Vinculante:** [`docs/architecture/PROJECT_ATLAS.md`](./docs/architecture/PROJECT_ATLAS.md) (`v2.5.0` — Radiografía física 100% + Tablero `RED-01`..`RED-24` + Convergencia Fase 2)  
> **Contrato Fase 2 (ERP MJM):** [`docs/architecture/SPEC_FASE_2_ERP_MJM.md`](./docs/architecture/SPEC_FASE_2_ERP_MJM.md) (`v2.5.0`)  
> **Ecosistema:** Delta CoreTech / MJM Asesorías Integrales

---

## 1. Misión del Sistema & Contexto de Dominio

### 1.1 Propósito General
**MJM Metrología** es una plataforma SaaS multi-tenant diseñada para la gestión integral del parque de instrumentos de medición industrial, aseguramiento metrológico en planta, trazabilidad metrológica (INM), planificación operativa a 5 años y auditoría asistida por Inteligencia Artificial multimodal bajo estándares **ISO/IEC 17025:2017**, **ISO 10012** y la guía **JCGM 106:2012**.

### 1.2 Perfiles de Usuario & Roles (RBAC)
1. **SuperAdmin (MJM Core):**
   - Control total de la plataforma.
   - Capacidad de conmutar entre diferentes *tenants* en caliente (`allTenants`).
   - Gestión de clientes, tarifas y cotizador.
2. **Administrador de Tenant (`cliente_admin`):**
   - Acceso exclusivo al inventario, hojas de vida, cronograma, pañol, préstamos y purga de simulados de su empresa (`tenantId`).
   - Aprobación de comprobaciones de planta, descargas de certificados y *override* justificado de préstamos.
3. **Comandante / BI Ejecutivo (`comandante_bi`) & Operador de Pañol (`operador_panol`):**
   - `comandante_bi`: acceso de lectura consolidada y simulación financiera (5 años + IPC + `.mjmreport` en memoria + PDF) sobre las 4 plantas del tenant.
   - `operador_panol`: lectura/escritura en `herramientas_mano`, `funcionarios` y `prestamos` (Code128, sin capacidad de `override_supervisor` ni borrados/purga); lectura en `inventario_metrologico`/`activities` y registro de comprobaciones rápidas in-situ.
4. **Metrólogo de Planta / Operador (`operador`):**
   - Registro de comprobaciones rápidas in-situ contra patrones de referencia.
   - Consulta de fichas técnicas y estados de los equipos.
5. **Modo Sandbox / Demo (`sandboxdemo` / `demo`):**
   - Capa efímera aislada en `sessionStorage` (`mjm_demo_*`). Permite a prospectos interactuar con el sistema sin escribir en las colecciones maestras de Firestore.

```typescript
interface UsuarioPerfil {
  id: string;                       // UID de Firebase Auth expuesto en authStore (user.id)
  uid?: string;                     // Alias opcional
  email: string;
  nombre: string;
  rol: 'superadmin' | 'cliente_admin' | 'comandante_bi' | 'operador_panol' | 'operador' | 'demo';
  tenantId: string;
  planta_id?: string;
}
```

---

## 2. Restricciones Técnicas & Ecosistema

### 2.1 Stack Tecnológico
- **Framework Frontend:** React 19 (`^19.2.4`) + Vite 8 (`^8.0.2`).
- **Enrutamiento:** React Router DOM v7 (`^7.13.2`) con *Lazy Loading* (Code Splitting).
- **Gestor de Estado:** Zustand 5 (`^5.0.12`) con persistencia reactiva de Firestore y capa de sesión efímera.
- **Backend & Almacenamiento:** Firebase v12 (`^12.11.0`) — Auth, Firestore Database y Storage (PDFs).
- **IA Multimodal:** Google Gemini API (`gemini-2.5-flash` / `gemini-2.0-flash`) para auditoría de certificados PDF.
- **Visualización & UI:** Tailwind CSS 3.4, Lucide React (`^1.7.0`), Framer Motion, Recharts y `react-to-print` para hojas de vida.

### 2.2 Red & Puertos Dev
- **Puerto Dev Asignado:** `3005` (Estricto: `"dev": "vite --port 3005"`, registrado en `PROJECTS_PORTS_REGISTRY.md`).
- **URL Local:** `http://localhost:3005`
- **Producción Hosting:** Firebase Hosting (`mjm-core-bd.web.app`).

### 2.3 Directivas de Estilo & Tokens Institucionales
- **Color Principal MJM:** `#234c74` (Azul Corporativo / `--color-mjm-navy`)
- **Color Secundario MJM:** `#f7931b` / `#EE8C2C` (Naranja Metrología / `--color-mjm-orange`)
- **Dark Theme Base:** `#050b14` (Fondo de carga y paneles oscuros)
- **Directiva de Iconos:** Exclusivamente `lucide-react` (prohibido el uso de emojis en tablas e interfaces operativas).

---

## 3. Modelo de Dominio & Contratos de Datos

### 3.1 Entidad: Instrumento Metrológico (`tenants/{tenantId}/inventario_metrologico/{id}`)
```typescript
interface InstrumentoMetrologico {
  id: string;
  codigoMJM: string;               // Identificador único (ej: MJM-DIM-001)
  codigo?: string;                 // Alias legacy equivalente a codigoMJM
  nombre: string;                  // Nombre del equipo (ej: Calibrador Pie de Rey Digital)
  marca: string;                   // Marca fabricante (Mitutoyo, Starrett, Fluke)
  modelo: string;                  // Modelo comercial
  serie: string;                   // Número de serie del fabricante
  ubicacion: string;               // Área física o planta (ej: Mecanizado CNC, Calidad)
  responsable: string;             // Nombre del custodio del instrumento
  magnitud: MagnitudMetrologica;    // Dimensional, Masa, Temperatura, Presión, Eléctrica
  rango_medicion: string;          // Ej: 0 - 150 mm, 0 - 10 bar
  resolucion: string;              // Ej: 0.01 mm, 0.1 °C
  tolerancia_proceso: number;      // Error Máximo Permitido (EMP) del proceso (en unidad base)
  unidad_medida: string;           // mm, kg, °C, bar, V, etc.
  riesgo_operativo: 'Crítica' | 'Alta' | 'Media' | 'Baja';
  estado: 'Operativo' | 'En Calibración' | 'Fuera de Servicio' | 'De Baja' | 'Activo' | 'Vencido' | 'No Conforme';
  planta_id?: string;              // Ej: 'planta-1'..'planta-4' (cuando multi_planta = true)
  valor_reposicion?: number;       // Valor comercial de reemplazo en COP (entero)
  costo_calibracion_est?: number;  // Costo unitario estimado de calibración (COP)
  costo_mantenimiento_est?: number;// Costo unitario estimado de mantenimiento preventivo (COP)
  costo_verificacion_est?: number; // Costo unitario estimado de verificación intermedia (COP)
  costo_calificacion_est?: number; // Costo unitario estimado de calificación (COP)
  es_simulado?: boolean;           // true solo para datos semilla de plantas simuladas
  prestamo_activo_id?: string | null; // Lock determinístico para runTransaction anti-doble-préstamo
  foto_url?: string;               // URL en Firebase Storage
  certificado_url?: string;        // Último certificado PDF vigente
  rutinas?: {
    calibracion?: boolean;
    calibracion_frecuencia?: number; // Meses (ej. 12)
    calibracion_fecha_inicial?: string; // YYYY-MM-DD
    calibracion_anos?: number;       // Horizonte (defecto: 5)
    verificacion?: boolean;
    verificacion_frecuencia?: number;
    verificacion_fecha_inicial?: string;
    mantenimiento?: boolean;
    mantenimiento_frecuencia?: number;
    mantenimiento_fecha_inicial?: string;
    calificacion?: boolean;
    calificacion_frecuencia?: number;
    calificacion_fecha_inicial?: string;
  };
  createdAt: string;
  updatedAt: string;
}

type MagnitudMetrologica = 
  | 'Longitud / Dimensional'
  | 'Masa / Pesaje'
  | 'Temperatura / Humedad'
  | 'Presión / Vacío'
  | 'Electricidad / Electrónica';
```

### 3.2 Entidad: Actividad Programada (`activities/{id}`)
Generada automáticamente por el motor `buildExpectedActivities` proyectada a 5 años según la frecuencia de cada rutina:
```typescript
interface ActividadOperativa {
  id?: string;
  tenantId: string;
  instrumentId: string;
  instrumentNombre: string;
  codigoMJM: string;
  tipo: 'Calibración' | 'Verificación' | 'Mantenimiento' | 'Calificación';
  subtipo_mantenimiento?: 'Preventivo' | 'Correctivo'; // Obligatorio cuando tipo === 'Mantenimiento'
  costo_real?: number;              // Opcional (default 0) en general; obligatorio (>= 0) cuando subtipo_mantenimiento === 'Correctivo'
  planta_id?: string;               // Propagado desde InstrumentoMetrologico.planta_id
  estado: 'todo' | 'in_progress' | 'doing' | 'done' | 'overdue';
  fechaProgramada: string;          // YYYY-MM-DD
  priority: 'high' | 'medium' | 'low';
  is_last_of_5_years?: boolean;
  es_simulado?: boolean;            // Propagado desde InstrumentoMetrologico.es_simulado para purga en 1 clic
  createdAt: string;
}
```
> **Normalización de código vivo:** `buildExpectedActivities` debe priorizar `instrumentData.codigoMJM || instrumentData.codigo || ''` y propagar `planta_id` y `es_simulado` hacia cada actividad generada **omitiendo las claves cuando sean `undefined`** (evitando errores de `addDoc` en Firestore y preservando `test/metrology.test.js`). `inventoryStore.syncActivitiesInFirestore` debe actualizar `planta_id` y `es_simulado` en las actividades `'todo'` existentes, e `updateInstrument` debe invocar `syncActivitiesInFirestore` cuando cambie cualquiera de ambos campos. `inventoryStore.updateActivityStatus` debe persistir explícitamente `subtipo_mantenimiento` y `costo_real` (coaccionado a `Number` finito `>= 0`, default `0`) dentro de `newLog` en `inventario_metrologico.historial[]`. Asimismo, cuando `Calendario.jsx` (L866–876) y `KanbanMetrologico.jsx` (L659–669) autogeneren un mantenimiento tras un cierre `'No Conforme'`, deben emitir `tipo: 'Mantenimiento'` + `subtipo_mantenimiento: 'Correctivo'` propagando `planta_id` y `es_simulado` (omitiendo `undefined`), y `ClosureModal.jsx` debe reconocer también el valor legacy `tipo === 'Mantenimiento Correctivo'` como `'Mantenimiento'` + `'Correctivo'` para que registros históricos sigan computando en `RCR`. Finalmente, `DashboardLayout.jsx` (`stats.enProceso`) debe contar `'in_progress'` y `'doing'` como equivalentes de actividad en ejecución, y los estados de instrumento `'Vencido' | 'No Conforme' | 'Fuera de Servicio' | 'De Baja'` se normalizan como no aptos para préstamo.

### 3.3 Entidad: Comprobación en Planta / Verificación Intermedia
Registrada en la subcolección de historial del instrumento o en la colección central de comprobaciones:
```typescript
interface ComprobacionPlanta {
  id?: string;
  tenantId: string;
  instrumentId: string;
  fecha: string;                    // ISO Date
  patronReferencia: string;         // Nombre del patrón (ej: Bloque Longitudinal Grado 1)
  patronCertificado: string;        // Número de certificado INM (ej: INM-CAL-2026-089)
  valorPatron: number;              // Valor nominal del patrón ($V_P$)
  valorLeido: number;               // Lectura del instrumento en planta ($V_L$)
  errorVal: number;                 // $V_L - V_P$
  consumoPct: number;               // $(|\text{errorVal}| / \text{EMP}) \times 100$
  declaracion: 'Conforme' | 'No Conforme';
  unidadMedida: string;
  temperatura: number;              // Nominal 20.0 °C
  humedad: number;                  // Nominal 55 %RH
  responsable: string;
  notas?: string;
}
```

### 3.4 Entidad: Lead de Demo Sandbox (`leads_demo/{id}`)
Registro comercial capturado cuando un visitante del Modo Sandbox desbloquea el análisis de demostración en `/dashboard/ia-lab`:
```typescript
interface LeadDemoSandbox {
  id?: string;
  nombre: string;
  empresa: string;
  email: string;
  whatsapp: string;
  instrumento: string;              // Instrumento del dictamen de muestra
  certificadoNombre: string;        // Nombre del PDF cargado en la demo
  veredicto: 'Conforme' | 'No Conforme' | 'Zona de Duda';
  fecha: string;                    // ISO Date
  timestamp: any;                   // serverTimestamp()
}
```
> **Degradación elegante:** Si la escritura en `leads_demo` falla por reglas de red o permisos en entorno efímero, el flujo desbloquea la vista de demostración localmente en `sessionStorage` sin bloquear la experiencia del visitante.

### 3.5 Entidad: Configuración de Tenant & Feature Flags (`tenants/{tenantId}`)
```typescript
interface PlantaConfig {
  id: string;                       // Ej: 'planta-1'..'planta-4'
  nombre: string;                   // Ej: 'Planta 1 (Base Principal)'
  es_simulada?: boolean;            // false en Planta 1 real, true en Plantas 2-4 simuladas
}

interface TenantFeatures {
  costos_5_anios?: boolean;         // Default estricto: false cuando se omite
  prestamos_qr?: boolean;           // Default estricto: false (préstamos por código de barras)
  herramientas_no_asegurables?: boolean; // Default estricto: false
  multi_planta?: boolean;           // Default estricto: false
  bi_comando?: boolean;             // Default estricto: false
}

interface TenantConfig {
  id: string;
  nombre_empresa: string;
  features?: TenantFeatures;        // Si es undefined, TODAS las capacidades piloto evalúan false
  plantas?: PlantaConfig[];         // Por defecto 4 plantas en armada-piloto; extensible a N
}
```

### 3.6 Entidad: Herramienta de Mano / Pañol (`tenants/{tenantId}/herramientas_mano/{id}`)
Inventario liviano para activos no asegurables (alicates, llaves de tubos, extractores). **No posee Hoja de Vida ISO 10012, calibraciones ni proyección a 5 años.**
```typescript
interface HerramientaMano {
  id?: string;
  codigo_barras: string;            // Código único Code128 (escáner USB o etiqueta imprimible)
  nombre: string;
  marca?: string;
  planta_duena_id: string;          // Ej: 'planta-1'
  estado: 'En Pañol' | 'Prestada a Técnico' | 'Prestada a Otra Planta' | 'Dañada' | 'De Baja';
  ubicacion_actual?: string;        // Ej: 'Planta 1 - Pañol' o 'Planta 3 (En préstamo)'
  valor_reposicion?: number;        // Opcional en COP (entero) para control de pérdidas
  prestamo_activo_id?: string | null; // Lock determinístico para runTransaction anti-doble-préstamo
  es_simulado?: boolean;
  createdAt: string;
  updatedAt: string;
}
```

### 3.7 Entidad: Funcionario / Custodio (`tenants/{tenantId}/funcionarios/{id}`)
```typescript
interface Funcionario {
  id?: string;
  nombre: string;
  grado_o_cargo: string;
  documento_o_codigo: string;       // Código de barras de carnet / identificación
  planta_id: string;
  activo: boolean;
  es_simulado?: boolean;
}
```

### 3.8 Entidad: Préstamo y Traslado entre Plantas (`tenants/{tenantId}/prestamos/{id}`)
```typescript
interface PrestamoActivo {
  id?: string;
  tipo_activo: 'instrumento' | 'herramienta';
  activo_id: string;
  activo_codigo: string;            // codigoMJM o codigo_barras
  activo_nombre: string;
  modalidad: 'funcionario' | 'traslado_planta';
  estado: 'activo' | 'en_transito' | 'recibido_otra_planta' | 'devuelto'; // 'vencido' es derivado en UI (estado !== 'devuelto' && fecha_compromiso < hoy)
  planta_origen_id: string;
  planta_destino_id?: string;       // Obligatorio cuando modalidad === 'traslado_planta'
  entregado_por: string;            // Usuario/pañolero que entrega
  recibido_por_id: string;          // ID de Funcionario o responsable en planta destino
  recibido_por_nombre: string;
  fecha_salida: string;             // ISO Date/Time
  fecha_compromiso: string;         // YYYY-MM-DD
  fecha_devolucion_real?: string;   // ISO Date/Time
  override_supervisor?: {           // Solo si se autoriza préstamo de equipo vencido/No Conforme
    autorizado_por: string;
    justificacion: string;
    fecha: string;
  };
  es_simulado?: boolean;
}
```

---

## 4. Módulos del Sistema & Criterios de Aceptación (Gherkin)

### 4.1 Módulo: Inventario & Generación Automática a 5 Años
- **Descripción:** Gestión del ciclo de vida del instrumento. Al guardar o editar un equipo, el motor calcula la cascada de actividades a 5 años según las frecuencias configuradas.
- **Criterio de Aceptación 1 (Proyección de Rutinas):**
  - *Given* un instrumento con rutina de `calibracion` con fecha inicial `2026-09-01`, frecuencia de `12` meses y horizonte de `5` años.
  - *When* se guarda el instrumento en Firestore.
  - *Then* se deben generar exactamente 5 actividades de tipo `Calibración` en la colección `activities`, fechadas consecutivamente para septiembre de 2026, 2027, 2028, 2029 y 2030 con estado `'todo'`.
- **Criterio de Aceptación 2 (Sincronización No Destructiva):**
  - *Given* un instrumento con actividades previas en estado `'done'`.
  - *When* se actualiza el nombre o frecuencia del instrumento.
  - *Then* las actividades históricas `'done'` no deben borrarse ni alterarse; únicamente se sincronizan las pendientes (`'todo'`).

### 4.2 Módulo: Aseguramiento Metrológico en Planta & Control de Deriva (Shewhart)
- **Descripción:** Cálculo estricto en tiempo real del Error Sistemático y Consumo de Tolerancia del Proceso, complementado con gráficos de control estadístico de procesos (CEP / Carta de Control de Deriva de Shewhart) y Master Log de trazabilidad.
- **Reglas Matemáticas:**
  $$\text{Error} = V_{\text{leído}} - V_{\text{patrón}}$$
  $$\%\,\text{Consumo} = \frac{|\text{Error}|}{\text{Tolerancia}} \times 100$$
  $$\text{Declaración} = \begin{cases} \text{Conforme} & \text{si } |\text{Error}| \le \text{Tolerancia} \\ \text{No Conforme} & \text{si } |\text{Error}| > \text{Tolerancia} \end{cases}$$
- **Criterio de Aceptación 1 (Conformidad Metrológica):**
  - *Given* un instrumento con tolerancia de proceso (EMP) de `0.05 mm`.
  - *When* el metrólogo mide un patrón de `10.00 mm` y obtiene una lectura de `10.03 mm`.
  - *Then* el sistema calcula un error de `+0.03 mm`, un consumo de tolerancia del `60%`, y emite la declaración **«Conforme»** en color verde.
- **Criterio de Aceptación 2 (No Conformidad Inmediata):**
  - *Given* el mismo instrumento con tolerancia `0.05 mm`.
  - *When* la lectura es `10.07 mm` (error de `0.07 mm`, consumo `140%`).
  - *Then* el sistema marca **«No Conforme»** en rojo e inhabilita el cierre automático de la actividad sin justificación técnica.
- **Criterio de Aceptación 3 (Carta de Control Shewhart & Cierre Automático):**
  - *Given* una comprobación registrada mediante `recordPlantCheck`.
  - *When* se almacena el registro.
  - *Then* se cierran automáticamente actividades pendientes de tipo `Verificación` para el instrumento (`estado: 'done'`), se proyecta la deriva en el gráfico temporal contra los límites $\pm\text{EMP}$ y se guarda el evento en el historial del activo.

### 4.3 Módulo: Laboratorio de Verificación IA (Gemini Multimodal)
- **Descripción:** Análisis automatizado de certificados de calibración en formato PDF contra ISO/IEC 17025:2017 y JCGM 106.
- **Regla Canónica de Identidad (`isDemo`):**
  ```ts
  const isDemo = Boolean(
    isDemoMode ||
    (!isSuperAdmin && (
      user?.rol === 'demo' ||
      user?.id === 'sandbox-guest-001' ||
      user?.id === 'sandbox-dev-001' ||
      tenant?.id === 'sandboxdemo'
    ))
  );
  ```
  > Los usuarios autenticados reales (`isSuperAdmin`, incluido el tenant por defecto `deltapruebas-sandbox`, y los clientes industriales) **NUNCA** entran en Modo Demo y siempre ejecutan el motor real de Google Gemini.
- **Criterio de Aceptación 1 (Extracción IA + Decisión Determinista — `!isDemo`):**
  - *Given* un usuario autenticado con rol autorizado (`superadmin`, `sys_admin`, `cliente_admin` o legacy operativo) que carga un PDF (≤ 12 MB) en `/dashboard/ia-lab`.
  - *When* se invoca la Cloud Function `onCall` `analyzeMetrologyCertificate` (`us-central1`, Node 22, secreto `GEMINI_API_KEY`, modelo `gemini-2.5-flash` / fallback `gemini-2.0-flash`, `temperature: 0.0`).
  - *Then* la IA extrae exclusivamente metadatos y `grupos_calibracion[]` numéricos puros (solo celdas visibles, soportando tablas transpuestas y `tipo_desviacion: 'error' | 'correccion'`), y `metrologyCore.evaluateCalibrationCertificate()` calcula determinísticamente el dictamen (`|E| + U <= EMP` JCGM 106) contra el EMP real del instrumento vinculado o el EMP por escala ingresado en UI, persistiendo enums canónicos (`magnitud`, `riesgo_operativo`, `tolerancia_proceso: number`, `certificado_url` y `subtipo_mantenimiento: 'Correctivo'`).
- **Criterio de Aceptación 2 (Modo Sandbox Público — FinOps `$0` y Vidrio Esmerilado Premium — `isDemo`):**
  - *Given* un visitante en Modo Sandbox/Demo (`isDemo === true`) que carga un archivo PDF en `/dashboard/ia-lab`.
  - *When* inicia el análisis del certificado.
  - *Then* el sistema realiza **0 llamadas** a `geminiMetrologyService.js` (`$0` consumo de API), simula el escaneo (~1500 ms), genera un payload metrológico mock realista ISO 10012 (valores numéricos puros sin unidad ni `±`), cubre `<ISOComparator isDemo={true} />` con el vidrio esmerilado posicionado como **Recurso Premium**, persiste `mjm_demo_unlocked` únicamente en `sessionStorage` (limpiado en `logout()`) y, al desbloquear mediante `leads_demo`, etiqueta el dictamen explícitamente como `Datos de Demostración (ISO 10012)` en lugar de `Motor Gemini 2.5` sin escribir en el inventario real ni en Firebase Storage.
- **Criterio de Aceptación 3 (Sanitización Numérica en `ISOComparator`):**
  - *Given* valores de error, incertidumbre o tolerancia que incluyan signo `±` o unidades embebidas (ej. `"-6.0 % HR"`, `"±5.0 % HR"`).
  - *When* `ISOComparator` calcula la Banda de Guarda y renderiza las métricas/tabla.
  - *Then* extrae el valor numérico finito sin producir `NaN` y concatena la unidad una sola vez (prohibido `% HR % HR` o `± ±5.0`).

### 4.4 Módulo: Hoja de Vida Imprimible
- **Ruta Dedicada:** `/dashboard/inventario/imprimir/:id` (Renderizada fuera del `DashboardLayout` para garantizar compatibilidad estricta con hojas de estilo `@media print` en tamaño carta sin barras de scroll).

### 4.5 Módulo: Cronograma Maestro (Planificación Heijunka)
- **Ruta Principal:** `/dashboard/calendario` (Planificación temporal y programación de rutinas de calibración, verificación y mantenimiento proyectadas a 5 años).

### 4.6 Módulo: Tablero Kanban Operativo (Control de Flujo WIP & Taller)
- **Ruta Principal:** `/dashboard/kanban` (Gestión táctica del flujo de trabajo en piso y taller: Programadas, Semana en Curso, En Ejecución Técnica y Vencidas).
- **Mapeo de Estados (`§3.2`):**
  - `Programadas (Mes)`: `estado === 'todo'` con `fechaProgramada` dentro de `nextManageRange` (zona horaria `America/Bogota`, sin desfase UTC por `.toISOString()`).
  - `Semana en Curso`: `estado === 'todo'` con `fechaProgramada` dentro de `weekRange` (Lunes a Domingo local).
  - `En Ejecución Técnica`: `estado === 'doing' || estado === 'in_progress'`.
  - `Vencidas / Alerta`: `(estado === 'todo' && fechaProgramada < todayStr) || estado === 'overdue'`.
  - Ordenamiento seguro nulo: `(a.fechaProgramada || '').localeCompare(b.fechaProgramada || '')`.
- **Operabilidad & Reprogramación Directa:** 100% interactivo vía Drag & Drop o botones táctiles:
  - Soltar en `En Ejecución Técnica` (o clic en *Iniciar Actividad*): `estado = 'doing'`.
  - Soltar en `Semana en Curso`: `estado = 'todo'` y `fechaProgramada = todayStr` (reprograma a hoy para pruebas y gestión semanal).
  - Soltar en `Programadas (Mes)`: `estado = 'todo'` y, si `fechaProgramada` está fuera de `nextManageRange`, reprograma `fechaProgramada = nextManageRange.startStr`.
  - Soltar en `Cerradas Recientes` (o clic en *Finalizar / Certificar*): abre `ClosureModal` para adjuntar certificados, emitir dictamen ISO 10012 y disparar correctivos.
- **Alineación RBAC UI & Cero Fallos Silenciosos:**
  - `inventoryStore.updateActivityStatus` aplica la regla canónica `isDemo` (`§4.3`), persiste con `updateDoc` en Firestore (`!isDemo`) y, ante cualquier rechazo, **revierte el estado optimista en memoria y propaga el error** para que `KanbanMetrologico.jsx` muestre toast rojo real (prohibido toast de éxito falso o silencio en `catch`).
  - La UI deshabilita arrastre y botones de acción para `comandante_bi` (solo lectura) y restringe a `operador` / `operador_panol` únicamente a actividades con `tipo === 'Verificación'` en concordancia con `firestore.rules`.

### 4.7 Módulo Piloto Armada: Pañol de Herramientas & Préstamos (Código de Barras Code128)
- **Activación:** Visible y accesible **únicamente** cuando `tenant.features?.prestamos_qr === true` o `tenant.features?.herramientas_no_asegurables === true`.
- **Mecanismo de Lectura & Normalización:** Escáner USB de escritorio (emulación de teclado + `Enter`) y entrada manual de código, complementado con generación e impresión nativa de etiquetas SVG **Code128** (sin dependencias de cámara en `package.json`). Toda búsqueda por código se normaliza con `.trim().toUpperCase()` y busca en `herramientas_mano.codigo_barras`, `inventario_metrologico.codigoMJM || codigo` y `funcionarios.documento_o_codigo`.
- **Separación de Activos:** `herramientas_mano` opera en su propia vista liviana (`/dashboard/panol`) sin Hoja de Vida ISO 10012, sin calibraciones y sin contaminar `activities` ni KPIs metrológicos.
- **Préstamos Internos & Rotación entre Plantas:**
  - *Préstamo a Funcionario:* Registra salida desde pañol hacia un `Funcionario` (`estado: 'activo'`). El vencimiento (`esta_vencido`) se **deriva exclusivamente en UI** (`estado !== 'devuelto' && fecha_compromiso < hoy`) sin mutar `estado` en Firestore para no sobrescribir `'en_transito'` o `'recibido_otra_planta'`.
  - *Traslado entre Plantas:* Planta origen registra `modalidad: 'traslado_planta'` (`estado: 'en_transito'`); Planta destino confirma recepción (`estado: 'recibido_otra_planta'`) quedando pendiente de devolución hasta cerrar el ciclo (`estado: 'devuelto'`).
- **Atomicidad de Préstamos y Devoluciones (`runTransaction`):** Al crear un préstamo, confirmar recepción en otra planta (validando `loan.estado === 'en_transito'`) o registrar una devolución, el sistema ejecuta una operación atómica `runTransaction()` leyendo el documento del activo (`inventario_metrologico/{activo_id}` o `herramientas_mano/{activo_id}`) vía `transaction.get(activoRef)` (sin `query()` dentro de la transacción), verificando `!activo.prestamo_activo_id` y, para instrumentos sin `override_supervisor`, que `activo.estado` no pertenezca a `['Vencido', 'No Conforme', 'Fuera de Servicio', 'De Baja']` antes de emitir. En el mismo commit crea `prestamos/{newId}` y fija `prestamo_activo_id = newId` (más `herramientas_mano.estado` en `'Prestada a Técnico'` / `'Prestada a Otra Planta'`); al registrar devolución (`estado: 'devuelto'`), libera atómicamente `prestamo_activo_id = null` (y restaura `herramientas_mano.estado = 'En Pañol'`).
- **Política Poka-Yoke & Bloqueo Anti-Doble-Préstamo:**
  - **Doble préstamo prohibido:** Se bloquea prestar cualquier `activo_id` (instrumento o herramienta) que ya tenga un préstamo abierto (`estado !== 'devuelto'`).
  - **Bloqueo de Herramienta:** Se bloquea prestar una `HerramientaMano` cuyo `estado` sea `'Dañada' | 'De Baja' | 'Prestada a Técnico' | 'Prestada a Otra Planta'`.
  - **Bloqueo Metrológico de Instrumento:** Al intentar prestar un `instrumento`, el sistema evalúa si tiene estado no apto (`'Vencido' | 'No Conforme' | 'Fuera de Servicio' | 'De Baja'`) o actividades de calibración vencidas (`estado === 'todo' && fechaProgramada < hoy`). Emite **alerta roja con bloqueo duro por defecto**; únicamente `isSuperAdmin` o `cliente_admin` puede habilitar *override* ingresando una justificación escrita obligatoria que queda auditada en `override_supervisor`.

### 4.8 Módulo Piloto Armada: BI Ejecutivo de Comando (4 Plantas, Costos 5 Años + IPC, RCR y Consolidación Offline + PDF)
- **Activación:** Visible y accesible **únicamente** cuando `tenant.features?.bi_comando === true` (`/dashboard/bi-comando`).
- **Moneda & Proyección a 5 Años con Inflación (IPC):**
  - Moneda canónica: **COP** (valores enteros).
  - El presupuesto proyectado a 5 años (año actual $t=0$ y próximos 4 años $t=1\dots4$, desglosado mes a mes) se calcula **dinámicamente** a partir de `instruments` + `buildExpectedActivities`, multiplicando cada rutina (`Calibración`, `Mantenimiento`, `Verificación`, `Calificación`) por su costo unitario estimado (`costo_*_est`, default `0` si falta) y aplicando el slider interactivo de inflación anual (`0%`–`15%`):
    $$\text{Costo}_t = \text{Costo}_{\text{base}} \times \left(1 + \frac{\text{IPC}}{100}\right)^t$$
- **Índice Reparar vs. Reemplazar (`RCR`):**
  - Se calcula con los `costo_real` de mantenimientos marcados como `subtipo_mantenimiento === 'Correctivo'` (obligatorio `>= 0` al cerrar un correctivo en `ClosureModal` y persistido en `historial[]`) en los últimos 12 meses según `historial[].fecha` (ISO `YYYY-MM-DD`):
    $$\text{RCR} = \frac{\sum \text{Correctivos (12 meses)}}{\text{valor\_reposicion}} \times 100$$
  - Semáforo: 🟢 `< 35%`, 🟡 `35% – 50%`, 🔴 `> 50%` (o `≥ 3` correctivos en 12 meses según `historial[].fecha`, o `2` calibraciones consecutivas ordenando las entradas de tipo `Calibración` por `fecha` descendente con `declaracion_conformidad === 'No Conforme'` en las 2 más recientes) → marcado como **"Sugerido para Cambio / Reposición"**.
  - **Caso borde:** Si `valor_reposicion` es `null`, `undefined` o `<= 0`, el valor numérico de `RCR` muestra `"Sin valor de reposición"` (nunca `NaN`/`Infinity`), pero los otros dos disparadores rojos independientes (`≥ 3` correctivos en 12m o `2` calibraciones No Conformes consecutivas) **sí** marcan igualmente el equipo como `"Sugerido para Cambio / Reposición"`.
- **Paquete Offline por Planta (`.mjmreport` + CSV) & Consolidación en Memoria + PDF:**
  - Cada planta exporta 1 archivo JSON `.mjmreport` (más CSV para Excel) con esquema estricto:
    `{ schemaVersion: '1.0', tenantId, plantaId, plantaNombre, exportedAt, instrumentos[], activities[], herramientas_mano[], prestamos[], funcionarios[] }`, filtrando `activities[]` por `a.planta_id === plantaId || instrumentPlantaMap[a.instrumentId] === plantaId` y `prestamos[]` por `p.planta_origen_id === plantaId || p.planta_destino_id === plantaId`.
  - Al arrastrar los reportes (hasta 4 plantas) al BI de Comando, la consolidación se ejecuta **100% en memoria local del navegador** (cero sobrescritura en Firestore) para validar la arquitectura offline; valida esquema JSON, deduplica `prestamos[]` por `prestamo.id` conservando el registro más reciente según `fecha_devolucion_real || fecha_salida`, reemplaza si llega un archivo repetido del mismo `plantaId` con aviso al usuario, y advierte si `tenantId` difiere.
  - Incluye botón **"Descargar Informe Ejecutivo PDF"** (vista limpia `@media print` tamaño carta vía `react-to-print`) para preservar la instantánea consolidada.

### 4.9 Aislamiento Multi-Tenant, Feature Flags, Seguridad Firestore & Purga de Simulados
- **Cero Impacto en Tenants Actuales & Matriz de Roles:** `App.jsx` implementa guarda `<FeatureRoute feature="..." />`, protege `/dashboard/settings` exclusivamente para `isSuperAdmin` (alineado con `DashboardLayout.jsx` y `firestore.rules`), y `DashboardLayout.jsx` sincroniza dinámicamente `tenants/{tenant.id}` para cualquier tenant activo, alinea su verificación `isDemo` con la Regla Canónica de §4.3, mapea los breadcrumbs de `/dashboard/panol` y `/dashboard/bi-comando`, muestra badges diferenciados para `comandante_bi`, `operador_panol` y `operador`, y cuenta `'doing'` + `'in_progress'` en `stats.enProceso`. Si `tenant.features` no define un flag en `true`, la ruta y el menú permanecen inaccesibles. Dentro de `/dashboard/panol` y `/dashboard/bi-comando`, `comandante_bi` opera en modo solo lectura sobre datos de Firestore (con simulación IPC y carga `.mjmreport` en memoria) y `operador_panol` no tiene acceso a *override* de préstamos ni a purga de simulados.
- **Captura UI Condicionada por Feature Flags:** En los modales de creación/edición de instrumentos (`Inventario.jsx` y `EditInstrumentModal` en `HojaDeVida.jsx`), el selector `planta_id` se muestra únicamente si `tenant.features?.multi_planta === true`, y los campos `valor_reposicion` y `costo_*_est` únicamente si `tenant.features?.costos_5_anios === true`, dejando intactos los formularios de los clientes actuales.
- **Limpieza Hermética de Suscripciones (`Zero Bleeding`):** Todos los nuevos listeners `onSnapshot` (`herramientas_mano`, `prestamos`, `funcionarios`) se registran y cancelan obligatoriamente en `authStore.switchTenant()` y `authStore.logout()`, purgando su estado en memoria al instante.
- **Seguridad `firestore.rules`, `firestore.indexes.json` & Endurecimiento de `authStore.js`:** Antes de desplegar Fase 1 a producción, se versionarán `firestore.rules` (vía `firestore-rules-author`) y `firestore.indexes.json` en la raíz del proyecto, registrando ambos en `firebase.json` (`"firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" }`):
  - *Resolución híbrida de identidad en `firestore.rules`:* Resuelve `tenantId`, `rol` e `isSuperAdmin` desde `request.auth.token` (Custom Claims) con fallback controlado a `get(/databases/$(database)/documents/usuarios/$(request.auth.uid)).data` para no bloquear usuarios reales existentes ni al SuperAdmin antes del backfill de claims.
  - *Subcolecciones `tenants/{tenantId}/{subcollection}`:* Todas las reglas de escritura sobre colecciones maestras del tenant deben usar **lista blanca positiva de roles** (`isTenantAdmin()` y roles operativos explícitos `['admin', 'cliente_planta', 'cliente_seccion']`, prohibido autorizar por negación abierta como `!isComandanteBI()`). Cubre `inventario_metrologico`, `herramientas_mano`, `prestamos`, `funcionarios`, `laboratorios`, `historial_alertas` y `hierarchy`; exige `request.auth != null` y coincidencia de `tenantId` (o `isSuperAdmin == true`), deniega escrituras a `comandante_bi`, restringe `override_supervisor` y borrados/purga a `superadmin`/`cliente_admin`, y tipa los permisos de `operador_panol` y `operador`:
    - `operador_panol`: `create`/`update` (sin `delete`) en `herramientas_mano`, `funcionarios` y `prestamos`; en `prestamos`, `override_supervisor` está prohibido en `create` (`!('override_supervisor' in request.resource.data)`) y es **inmutable** en `update` (`!request.resource.data.diff(resource.data).affectedKeys().hasAny(['override_supervisor'])`) para permitir registrar devoluciones de préstamos autorizados por admin; en `inventario_metrologico`, `update` restringido exclusivamente vía `request.resource.data.diff(resource.data).affectedKeys().hasOnly(['prestamo_activo_id', 'historial', 'lastStatus', 'estado', 'lastVerificationAt', 'updatedAt'])` (soportando préstamos y `recordPlantCheck()`).
    - `operador`: sin permisos de escritura en `herramientas_mano`, `funcionarios` ni `prestamos`; en `inventario_metrologico`, `update` restringido exclusivamente a los campos de comprobación en planta (`['historial', 'lastStatus', 'estado', 'lastVerificationAt', 'updatedAt']`, sin editar datos maestros ni borrar).
  - *Colecciones raíz vivas:*
    - `activities/{id}`: validación por `resource.data.tenantId` / `request.resource.data.tenantId` igual al `tenantId` del usuario (o `isSuperAdmin`), usando lista blanca positiva de roles (`isTenantOperatorOrAdmin()` para escrituras generales; `operador_panol` y `operador` restringidos a `create` con `request.resource.data.tipo == 'Verificación'` y `update` con `resource.data.tipo == 'Verificación' && request.resource.data.tipo == 'Verificación'`, sin `delete`; `comandante_bi` sin escritura).
    - `usuarios/{uid}` y `tenants/{tenantId}`: lectura del propio perfil/tenant (o `isSuperAdmin`), escritura solo `isSuperAdmin`.
    - `leads_demo/{id}` y `chatbot_submissions/{id}`: `allow create: if true` (con validación básica de campos), lectura/borrado solo `isSuperAdmin`.
    - `content/{docId}`: lectura pública de `content/landing` para el sitio web, escritura solo `isSuperAdmin`.
    - `mail/{id}` y `hierarchy/{id}`: creación autenticada para roles operativos/admin del tenant o `isSuperAdmin` (en `mail`, sin lectura/borrado abierto; en `hierarchy`, lectura/escritura validando `resource.data.tenantId` / `request.resource.data.tenantId` igual al `tenantId` del usuario o `isSuperAdmin`).
    - `sandboxdemo`: lectura pública controlada únicamente sobre `tenants/sandboxdemo/**` y `activities` con `tenantId == 'sandboxdemo'` (cero escrituras sin `request.auth`) para preservar `loginDemo()`.
  - *Política de Bypasses `mjm_mock_session` y `storage.rules`:* Las cuentas operativas reales (incluido SuperAdmin) deben autenticarse vía Firebase Auth (`signInWithEmailAndPassword`) para satisfacer `request.auth != null` en `firestore.rules` y `storage.rules`; los accesos sin `request.auth` (`request.auth == null`) quedan limitados a `content/landing`, creación de `leads_demo`/`chatbot_submissions` y lectura de `sandboxdemo`. Asimismo, `storage.rules` exige Custom Claims para subida de PDFs (cubierto por `provision_armada_tenant.cjs` para `armada-piloto`; los usuarios existentes creados vía `Settings.jsx` requieren backfill de Custom Claims antes de subir PDFs).
  - *Índice compuesto (`firestore.indexes.json`):* Declara el índice compuesto sobre `activities` (`tenantId` ASC, `es_simulado` ASC) requerido por la purga en 1 clic.
  - *Endurecimiento de `src/store/authStore.js` y `src/pages/Login.jsx` (Tarea 2.1):* Eliminar los bypasses hardcoded de `mjm_mock_session` para cuentas reales (`admin@mjm.com`, `master@mjm.com`, `proyectos@asesoriasmjm.com`, `admin@industrias.com`, líneas 284–371) y la restauración de sesiones no-demo desde `mjm_mock_session` en `initializeAuth` (líneas 217–259), dejando `mjm_mock_session` exclusivamente para `sandboxdemo` (`loginDemo()`). Eliminar además el fallback inseguro en `onAuthStateChanged` que asignaba `rol: 'superadmin'` cuando falta `usuarios/{uid}` (fail-closed); en `login()`, si `!userDoc.exists()`, ejecutar `await signOut(auth)` y **lanzar `throw new Error(...)`**; y actualizar `src/pages/Login.jsx` para renderizar `err.message` en lugar de sobrescribirlo con un mensaje genérico.
  - *Aprovisionamiento `armada-piloto`:* Los usuarios del piloto se autentican vía Firebase Auth real (`signInWithEmailAndPassword`) con Custom Claims (`{ tenantId, rol, isSuperAdmin }`) y documento espejo obligatorio en `usuarios/{uid}`, aprovisionados mediante `functions/scripts/provision_armada_tenant.cjs` (requiere ejecutar previamente `npm --prefix functions install` para instalar `firebase-admin`, además de credenciales Admin SDK vía `GOOGLE_APPLICATION_CREDENTIALS` o ADC y contraseña vía `ARMADA_SEED_PASSWORD`): `admin.armada@mjm.local` (`cliente_admin`), `comandante.armada@mjm.local` (`comandante_bi`) y `panol.armada@mjm.local` (`operador_panol`).
- **Purga en 1 Clic (`es_simulado: true`):** Ubicada en la barra de cabecera de `/dashboard/bi-comando` (visible únicamente para `isSuperAdmin` o `user?.rol === 'cliente_admin'`) con doble confirmación; elimina en lotes `writeBatch` de máximo `450` operaciones los registros con `es_simulado === true` en las 5 colecciones (`inventario_metrologico`, `activities`, `herramientas_mano`, `prestamos`, `funcionarios`), manteniendo intactos los datos reales de `Planta 1`.

### 4.10 Módulo: Landing Pública & Conversión (`/`)
- **Descripción:** Portal comercial y de autoridad técnica ISO 9001:2015 / NTC-ISO/IEC 17025 con hero interactivo, portafolio de 6 servicios, simulador de plataforma (`PlatformVideoPlayer`), marcas aliadas, acceso directo a Demo Sandbox (`loginDemo()`) y canal WhatsApp.
- **Invariante Contractual:** Todo CTA de demostración en vivo debe invocar `loginDemo()` antes de navegar a `/dashboard` o `/dashboard/ia-lab`, y los textos/métricas deben mantenerse consistentes con el branding oficial de Asesorías Integrales MJM S.A.S.

### 4.11 Módulo: Dashboard KPIs (`/dashboard`)
- **Descripción:** Tablero ejecutivo en tiempo real con 4 indicadores maestros, cumplimiento mensual Plan vs. Real, distribución por criticidad, cobertura por tipo de rutina, radar de magnitudes y alertas de deriva metrológica.
- **Invariante Contractual:** Todo cálculo de deriva y cumplimiento debe consumir funciones puras de `src/utils/metrologyCore.js` (prohibido duplicar fórmulas en la vista o mostrar métricas simuladas quemadas sin etiqueta explícita).

### 4.12 Módulo: Cotizador de Servicios (`/dashboard/cotizador`)
- **Descripción:** Generador de propuestas económicas en COP (subtotal, descuento, IVA 19%, total) con formato imprimible `@media print`.
- **Invariante Contractual (§1.2):** Acceso restringido **exclusivamente a `isSuperAdmin`** tanto en navegación como en `App.jsx`. La referencia de cotización debe ser estable durante la edición (prohibido regenerar con `Math.random()` en render) y mostrar datos fiscales reales de MJM.

### 4.13 Módulo: Solicitudes Comerciales / ChatbotSubmissions (`/dashboard/solicitudes`)
- **Descripción:** Bandeja de entrada de solicitudes técnicas y comerciales capturadas en `chatbot_submissions/{id}`.
- **Invariante Contractual (§1.2):** Acceso restringido **exclusivamente a `isSuperAdmin`**, enlazado en la sección Sistema del sidebar de `DashboardLayout.jsx`, con gestión de estado operativa y lectura segura de `Timestamp`.

### 4.14 Módulo: Ajustes, CRM & Jerarquía (`/dashboard/settings`)
- **Descripción:** Consola administrativa SuperAdmin para parametrización de alertas por tenant, identidad visual (`contentStore`), árbol organizacional (`HierarchyTree`), gestión de suscripciones/tenants y aprovisionamiento de usuarios en Firebase Auth + `usuarios/{uid}`.
- **Invariante Contractual:** Cambio de categoría debe resolver el primer submenú válido del arreglo (`subMenus[cat.id]?.[0]?.id`), y el selector de rol de creación de usuarios debe emitir exclusivamente roles canónicos de `§1.2` (`cliente_admin`, `comandante_bi`, `operador_panol`, `operador`).

---

## 5. Matriz de Tareas Atómicas (Roadmap de Mantenimiento SDD)

- [x] **Tarea 1.0 (Completada):** Extracción de ingeniería inversa y consolidación del `SPEC.md` canónico.
- [x] **Tarea 1.1 (Completada):** Auditoría de consistencia: Se agregaron `resolucion`, `rango_min`, `rango_max`, selector de `estado` y sincronización canónica de `criticidad` con `riesgo_operativo` en `EditInstrumentModal` de `HojaDeVida.jsx`.
- [x] **Tarea 1.2 (Completada):** Creación de suite de pruebas unitarias (`test/metrology.test.js` ejecutado con `npm test` / Node nativo `node --test`) para el motor `buildExpectedActivities` y el cálculo de consumo de tolerancia ISO 10012, corrigiendo el bug de incremento anual en cascada a 5 años.
- [x] **Tarea 1.3 (Completada):** Verificación y endurecimiento de las reglas de Firebase Storage (`storage.rules`) para aislar carpetas de certificados y evidencias por `tenantId` (`tenants/{tenantId}/...`).
- [x] **Tarea 1.4 (Completada):** Limpieza del archivo huérfano `src/store/inventoryStore.js-tmp.txt` y consolidación de cambios en Git.
- [x] **Tarea 1.5 (Completada):** Corrección de contraste y accesibilidad visual WCAG en modal de detalle (`Inventario.jsx`): Badge de código de activo (`#0B1326` con texto `#f7931b`) y botón de acción principal `Ver Expediente Completo` (`bg-mjm-navy text-white`).
- [x] **Tarea 1.6 (Completada):** Reactivación y rediseño del Tablero Kanban Operativo (`/dashboard/kanban`) con barra flotante de filtros, operabilidad táctil y Drag & Drop, y reorganización semántica del Sidebar en 4 categorías de flujo de valor metrológico.
- [x] **Tarea 1.7 (Completada):** Blindaje FinOps del Modo Sandbox (`isDemo`) en `IAVerificationLab.jsx` (0 llamadas a Gemini con mock ISO 10012 + vidrio esmerilado Recurso Premium + `sessionStorage`), preservación de Gemini real para SuperAdmin/clientes, y sanitización numérica en `ISOComparator` para erradicar unidades duplicadas y `NaN` en Banda de Guarda.
- [x] **Tarea 2.1 (Completada — Fase 1 Armada):** Versionar `firestore.rules` (vía `firestore-rules-author`) y `firestore.indexes.json` en `firebase.json`, endurecer `authStore.js` + `Login.jsx` (eliminar bypasses `mjm_mock_session` no-demo, fail-closed + `throw new Error` + limpieza total de listeners), proteger `/dashboard/settings` para `isSuperAdmin`, implementar `TenantConfig.features` + `<FeatureRoute />` en `App.jsx` y sincronización/roles/breadcrumbs/isDemo en `DashboardLayout.jsx`.
- [x] **Tarea 2.2 (Completada — Fase 1 Armada):** Extender `InstrumentoMetrologico`, `metrologyCore.js` (omitiendo `undefined`), `ClosureModal.jsx` (soportando también `'Mantenimiento Correctivo'` legacy), normalizar autogeneración de correctivos en `Calendario.jsx` + `KanbanMetrologico.jsx`, actualizar `inventoryStore.js` (`syncActivitiesInFirestore` + `newLog` con `costo_real` finito `>= 0`) y formularios (`Inventario.jsx` / `HojaDeVida.jsx` condicionados por feature flags).
- [x] **Tarea 2.3 (Completada — Fase 1 Armada):** Construir módulo Pañol de Herramientas (`herramientas_mano`), directorio `funcionarios`, etiquetas SVG Code128 + lectura USB y control atómico (`runTransaction` con lock `prestamo_activo_id`) de préstamos/traslados entre 4 plantas (`prestamos`) con Poka-Yoke de bloqueo + override supervisor.
- [x] **Tarea 2.4 (Completada — Fase 1 Armada):** Construir tablero **BI Ejecutivo de Comando** (`/dashboard/bi-comando`) con proyección a 5 años + slider IPC (`0%–15%`), índice `RCR` Reparar vs. Reemplazar, radar de préstamos, export/import `.mjmreport` + CSV en memoria local y descarga en PDF (`react-to-print`).
- [x] **Tarea 2.5 (Completada — Fase 1 Armada):** Ejecutar `npm --prefix functions install` y crear script `functions/scripts/provision_armada_tenant.cjs` (credenciales `GOOGLE_APPLICATION_CREDENTIALS`/ADC + Auth + Custom Claims + espejo `usuarios/{uid}` + tenant `armada-piloto` con Planta 1 real y Plantas 2–4 simuladas `es_simulado: true`) y botón de purga en lotes (`≤ 450` ops/batch).
- [ ] **Ola 3.1 (Pendiente — Cierre P1 Seguridad & Infra — Sujeta a decisión CTO en `RED-01`/`RED-03`):** Resolver `RED-01` (`functions/index.js`: eliminar o migrar a subcolección), `RED-02` (`/dashboard/cotizador` guarda `isSuperAdmin`), `RED-03` (proxy Cloud Function `onCall`/`onRequest` para Gemini sin `VITE_GEMINI_API_KEY` en cliente), `RED-04` (`storage.rules`), `RED-14` (`authStore.js`: validar `suscripcion_activa`, unificar `isSuperAdmin`, fail-closed para no-SuperAdmin y `resolveDefaultMjmTenant` solo para `isSuperAdmin`), `RED-15` (`emailAlertService.js` + `mail` rules) y `RED-16` (`firebase.json` Cache-Control).
- [ ] **Ola 3.2 (Pendiente — Cierre P1/P2 Bugs Funcionales & RBAC UI):** Resolver `RED-08` (`inventoryStore.recordPlantCheck`), `RED-09` (`AsegMetrologico` Rules of Hooks), `RED-10` (`Settings` navegación y selector de roles canónicos; legacy solo en `firestore.rules`), `RED-11` (`Inventario` ruta print), `RED-13` (helper RBAC UI transversal: `operador`/`operador_panol` solo `Verificación` en planta, sin crear/editar inventario ni ejecutar Gemini/Storage) y `RED-17`..`RED-20`.
- [ ] **Ola 3.3 (Pendiente — Limpieza & Malla de Seguridad):** Resolver `RED-06` (eliminar archivos muertos en `src/` y archivar scripts raíz) y `RED-24` (índices `firestore.indexes.json`, integrar suites `test/` a `npm test` y Caja Negra `REF-TELEMETRIA-SENTRY-FORENSE-GEMBA`).
- [ ] **Ola 3.4 (Pendiente — Refactor Thin UI, Firma & Tokens):** Resolver `RED-12` (unificar firma de llamadas a `addInstrument`, ya mitigada en runtime por sobrecarga), `RED-21` (desmantelar vistas `> 600 L` y extraer fórmulas), `RED-22` (alinear `index.css` / `tailwind.config.js` / `@media print` / `index.html`) y `RED-23` (erradicar mocks/fallbacks quemados).

---

## 6. Matriz de Refacciones del Arsenal Global, Golden Cases & Malla de Seguridad

| Refacción del Arsenal | Aplicación en MJM Metrología | Estado |
| :--- | :--- | :---: |
| `REF-SUITE-GESTION-METROLOGICA-ISO10012` | Motor `metrologyCore.js`, carta Shewhart, confirmación IA PDF | 🟢 Ensamblada |
| `REF-MULTITENANT-INGRESO-Y-AISLAMIENTO` | `tenants/{tenantId}/...`, `authStore.switchTenant`, cuarentena `sandboxdemo` | 🟢 Ensamblada (Endurecer `RED-04`, `RED-14`) |
| `REF-PDF-GOLDEN-PRINT-MEMBRETE` | `HojaDeVidaPrint.jsx` y `BIComando` PDF Letter Portrait | 🟡 Unificar con `PrintableHV.jsx` (`RED-22`) |
| `REF-AI-EVALS-GOLDEN-DATASET-HARNESS` | Suite `npm test` (`metrology`, `panol`, `biComando` — 31/31) | 🟡 Integrar las 8 suites standalone (`RED-24`) |
| `REF-TELEMETRIA-SENTRY-FORENSE-GEMBA` | Caja Negra de errores en producción (`ErrorBoundary` + listeners) | 🔴 **Pendiente (Compuerta 4)** |
| `REF-CICD-GITHUB-ACTIONS-GATEKEEPER` | Gatekeeper automático pre-merge (`tsc` + `npm test` + `vite build`) | 🔴 Pendiente |

### Golden Cases Canónicos (Compuerta 1)
1. **GC-01 (Confirmación ISO 10012):** Instrumento con `EMP = 0.05 mm`, patrón `10.00 mm`, lectura `10.03 mm`, `U = 0.01 mm` → `|E| + U = 0.04 <= 0.05` (`80%`), dictamen `'Conforme'` (persiste en historial y actividad `'done'`).
2. **GC-02 (Aislamiento Multi-Tenant & RBAC):** Usuario `operador_panol` de `armada-piloto` no puede acceder a `/dashboard/cotizador` ni `/dashboard/settings`, ni modificar `override_supervisor` en `prestamos`.
3. **GC-03 (Proyección 5 Años + IPC):** Rutina de calibración anual (`12` meses) desde `2026-01-31` genera 5 actividades sin rollover de febrero (`2027-01-31`..`2030-01-31`) y presupuesto con `IPC = 10%` aplica $(1.10)^t$.
