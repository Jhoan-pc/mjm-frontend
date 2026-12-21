# 🛡️ MJM ERP Administrativo & Operativo (Fase 2) — Contrato Canónico de Arquitectura (`SPEC_FASE_2_ERP_MJM.md`)

> **Documento Canónico de Especificación (Spec-Anchored — `/arquitecto`)**  
> **Versión:** 2.5.0 (Hitos 1–5 + Malla de Seguridad Caja Negra implementados y verificados en local: `54/54` tests PASS, `vite build` OK)  
> **Fecha:** 2026-12-18  
> **Base Operativa:** `mjm-frontend` (Fase 1 `v2.1.0` + Fase 2 `v2.5.0` en local `http://localhost:3005`, **JavaScript puro + JSDoc**, sin TypeScript ni Zod en `package.json`)  
> **Vínculos Canónicos:** [`SPEC.md`](../../SPEC.md) (`v2.1.0`) · [`PROJECT_ATLAS.md`](./PROJECT_ATLAS.md) (`v2.5.0`)  
> **Alcance:** Reestructuración operacional y administrativa de **Asesorías Integrales MJM S.A.S.** (absorbe **AppSheet** completo + **HubSpot** + **Matriz operativa Excel** + **Excel de flujo de efectivo**; deja **únicamente a Siigo** como sistema externo contable/DIAN).

---

## 0. Leyes Marciales de Arquitectura & Estrategia de Desarrollo

- **Núcleos Intocables (`READ-ONLY LOCK`):**
  - `src/utils/metrologyCore.js`, `src/utils/panolRules.js`, `src/utils/biComandoCore.js`, `src/utils/code128.js` y sus suites `test/metrology.test.js`, `test/panol.test.js`, `test/biComando.test.js`, `test/certificateEval.test.js`.
  - `src/services/instruments.js` permanece protegido en `READ-ONLY LOCK` mientras vivan las 3 suites standalone en `test/` (`challenger_tenant_isolation.test.js`, `reviewer_m1_security_stress.mjs`, `challenger_m1_2_empirical.js`) que lo consumen.
  - Flujos actuales de clientes externos (`deltapruebas-sandbox`, `OUumulD5EqPIbuHXb1P1`, `armada-piloto`, `sandboxdemo`) y la ruta heredada `/dashboard/cotizador` (`src/pages/dashboard/Cotizador.jsx`), la cual permanece restringida exclusivamente a `superadmin` conforme `SPEC.md §1.2` (`RED-02`).
- **Regla de Diseño Visual (Fase 1 Intocable / Kit Compartido ERP en Fase 2 + Portales Públicos):**
  - **Prohibida** la adopción de Stitch (`DESIGN.md` / `screen.png`) y **cero cambios de diseño visual/UI** sobre las vistas de Fase 1 (salvo limpieza puntual de leaks/mocks reales en `DashboardKPIs.jsx`, `HojaDeVidaPrint.jsx`, `Calendario.jsx` y `HojaDeVida.jsx`).
  - Para **Fase 2 (`/dashboard/erp/*`)** y los **2 Portales Públicos** (`src/pages/public/OfertaPublicaCliente.jsx` y `src/pages/public/EstadoPublicoOS.jsx`), se autoriza y estandariza el **Kit Compartido ERP (`src/components/erp/`)**: `ErpPageHeader.jsx`, `ErpStatCard.jsx`, `ErpStatusBadge.jsx`, `ErpEmptyState.jsx`, `ErpActionModal.jsx`, `ErpField.jsx`, `ErpDrawer.jsx`, `ErpDataTable.jsx` y `ErpWorkspaceTabs.jsx`.
  - El layout de Fase 2 adopta diseño **Tabla Full-Width + Slide-Over Drawer** (sin formularios fijos permanentes a la izquierda), respiro `pt-5 sm:pt-6 max-w-[1440px] mx-auto` aplicado **exclusivamente** a `/dashboard/erp/*` (sin afectar Fase 1), poda de jerga técnica (`M0..M9`, `FSM`, `Shadow Tenants`, `Padre->Hijo`, `idempotente`, enums `snake_case`) y guía operativa bajo demanda mediante botón `?` en `ErpPageHeader.jsx`.
  - El Kit ERP utiliza tokens institucionales **`#234c74` (`mjm-navy`)** y **`#f7931b` (`mjm-orange`)** junto a las clases base de `src/index.css` (`.premium-card`, `.input-precision` con fondo sólido `bg-white dark:bg-slate-900` en `<select>`, `font-space`, `font-data`, prohibiendo utilidades Tailwind v4 inexistentes como `shadow-xs`/`backdrop-blur-xs`). Prohíbe `window.prompt`/`window.confirm` en **las 13 vistas ERP y 2 portales públicos** (solo `ErpActionModal`), prohíbe `<select>` con `bg-transparent` en todo ERP (incluido `ShadowTenantSwitcher.jsx`), y exige firma manuscrita `<canvas>` PNG (`data:image/png;base64,...`) en `ErpLiberacion.jsx` y como precondición obligatoria en `erpService.transitionOrdenServicioRemote` (eliminando cualquier fallback `FIRMA_*`).
- **Regla de Auto-Explicación de Pantallas (`REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0`):**
  - Toda vista operativa `/dashboard/erp/*` DEBE incorporar `ProcessTooltip` (`src/components/erp/ProcessTooltip.jsx`) sobre KPIs/fórmulas/candados y `ModuleProcessGuide` (`src/components/erp/ModuleProcessGuide.jsx`, accesible vía botón `?` en `ErpPageHeader.jsx` aceptando `guide` o `guideKey`) con diccionario centralizado `src/utils/erpGuides.js` (manteniendo cada vista `<= 600` líneas).
- **Estrategia de "Cables Pelados" (*Clean Boundary Harness*):**
  - Todo el ERP interno vive bajo rutas `/dashboard/erp/*` protegidas por `<FeatureRoute feature="erp_mjm" />` y roles internos MJM (`isMjmStaff()`).
  - Si un cliente del ERP también usa el SaaS de metrología, se vincula mediante `clientTenantId` opcional en `ClienteERP`, sin mezclar datos financieros internos dentro del tenant del cliente.
- **Toolchain Real & Headless Core + Thin UI:**
  - El repositorio usa **JavaScript ES Modules + JSDoc (`@typedef`)** (cero archivos `.ts`/`.tsx` y cero dependencias nuevas como `zod`). La validación de esquemas en `erpCore.js` y `scripts/migrate_appsheet_erp.mjs` usa funciones puras JS deterministas.
  - Toda matemática financiera y transición FSM vive en `src/utils/erpCore.js`, cubierto por `test/erpCore.test.js` (`node --test`).
  - Vistas React `.jsx <= 600 líneas`, exclusivamente `lucide-react` (cero emojis en UI operativa), tokens `#234c74` (`mjm-navy`) y `#f7931b` (`mjm-orange`), búsqueda insensible a tildes/mayúsculas/`ñ`, e inputs numéricos con clamping en `onBlur`.
- **Fuente Única Externa:**
  - **Siigo** es el único sistema externo conservado (facturación electrónica DIAN, impuestos, retenciones oficiales y contabilidad), enlazado por `siigoFacturaNum` y `siigoCotizacionNum`.

---

## 1. Misión del Sistema, Tenant Interno & Integración UI

```mermaid
flowchart LR
    E1["1. Captación y Calificación<br/>(Leads + Empresas)"] --> E2["2. Oferta y Aceptación<br/>(Cotizador 8 Líneas)"]
    E2 --> E3["3. Apertura OS y Programación<br/>(OS Atómica + Ingreso Opcional)"]
    E3 --> E4["4. Ejecución y Liberación<br/>(Lab / Externos / Mant. / 5 Líneas)"]
    E4 --> E5["5. Entrega, Facturación y Caja<br/>(Actas + Siigo Ref + Tesorería)"]
    E5 --> E6["6. Postventa y Renovación<br/>(Alertas Aniversario -> Etapa 1)"]
    EX["Transversal EX-01..EX-05<br/>Urgente | Subcontratación | No Conforme | Reclamación | Cambio Alcance"] -.-> E3
    EX -.-> E4
```

### 1.1 Tenant Interno (`mjm-interno`) vs. `deltapruebas-sandbox`
- **Tenant Interno Dedicado:** `MJM_INTERNAL_TENANT_ID = 'mjm-interno'` (con `tenants/mjm-interno.features.erp_mjm = true`).
- **Asignación de `tenantId` & Navegación Shadow Tenants (`B-02`):**
  - Los 5 roles internos (`mjm_gerente`, `mjm_admin`, `mjm_asistente`, `mjm_apoyo`, `mjm_contadora`) tienen `tenantId: 'mjm-interno'` en `usuarios/{uid}` y Custom Claims.
  - `superadmin` puede operar `mjm-interno` y conmutar a cualquier tenant cliente (`deltapruebas-sandbox`, `armada-piloto`, etc.) vía `switchTenant()`.
  - `mjm_gerente` y `mjm_admin` operan hojas de vida e inventario de clientes con `estadoSuscripcion === 'gestion_interna_mjm'` mediante un conmutador restringido **`switchShadowTenant(clientTenantId)`** en `authStore.js` / `DashboardLayout.jsx` que **únicamente** lista y abre tenants `'gestion_interna_mjm'` (sin otorgar `isSuperAdmin`, sin acceso a tenants `'activo_saas'` ni a `/dashboard/settings`, y con botón rápido para regresar a `mjm-interno`).
- **Ajustes obligatorios en `DashboardLayout.jsx`, `authStore.js`, `Login.jsx`, `Settings.jsx` y Cloud Functions:**
  - Agregar badges de rol explícitos para `mjm_gerente`, `mjm_admin`, `mjm_asistente`, `mjm_apoyo`, `mjm_contadora` (evitando caer en `Cliente Corporativo`).
  - Reescribir el selector de breadcrumb en `DashboardLayout.jsx:395` usando coincidencia por ruta completa (`location.pathname.startsWith(...)` o mapa exacto) en lugar de `.split('/').pop()` para evitar colisión entre `/dashboard/cotizador` (legacy) y `/dashboard/erp/cotizador`.
  - Cuando `user.rol` sea `mjm_*` (no `superadmin`), el menú lateral agrupa los 13 módulos ERP en **5 Workspaces** (`Dirección`, `Comercial`, `Operaciones`, `Finanzas`, `Planeación`) con iconos propios y sub-tabs superiores (`ErpWorkspaceTabs`), manteniendo `ERP_NAV_CONFIG` plano para `App.jsx` y permisos por rol (en `Login.jsx:37` redirigir por defecto a `/dashboard/erp/gerencia` para `mjm_gerente`, `/dashboard/erp/ordenes` para `mjm_admin`, `/dashboard/erp/comercial` para `mjm_asistente`, `/dashboard/erp/laboratorio` para `mjm_apoyo`, `/dashboard/erp/tesoreria` para `mjm_contadora`), ocultando módulos exclusivos de clientes SaaS (`pañol`, `bi_comando`) si no están habilitados en `mjm-interno`.
  - **Blindaje de Autenticación (`authStore.js` + `usuarios/{uid}`):**
    1. Eliminar los emails quemados `admin@mjm.com` y `proyectos@asesoriasmjm.com` en `authStore.js:183-184` (resolver `isSuperAdmin` exclusivamente por Custom Claims y `usuarios/{uid}`).
    2. Extender `usuarios/{uid}` con `activo: boolean` (default `true`), `fechaExpiracionAcceso?: number | null` (**Unix epoch ms UTC** — nunca string `YYYY-MM-DD`, para comparación nativa segura con `request.time.toMillis()` en Firestore Rules; `null` si no expira) y `competenciasMagnitudes?: string[]`; validar `activo !== false` y expiración vigente tanto en `login()` como en `initializeAuth()` y en `firestore.rules`, con botón **Revocar Acceso en 1 Clic** (Cloud Function `revokeUserSession`, autorizada solo para `superadmin | mjm_gerente | mjm_admin` sobre usuarios de `mjm-interno`, usando `admin.auth().revokeRefreshTokens(uid)`).
    3. Validar compatibilidad dual `estadoSuscripcion` / `suscripcion_activa` tanto en `login()` como en `initializeAuth()` (hoy omitida en `initializeAuth`) y en `firestore.rules`: un usuario externo no-MJM solo accede si `estadoSuscripcion === 'activo_saas'` **o** `(!estadoSuscripcion && suscripcion_activa !== false)` — quedando bloqueados `'gestion_interna_mjm'`, `'suspendido'` y `suscripcion_activa === false`. En `Settings.jsx` (`toggleTenantStatus`), sincronizar siempre ambos campos (`suscripcion_activa` y `estadoSuscripcion`).
    4. Actualizar `resolveDefaultMjmTenant` y `formatTenantsList` en `authStore.js:9-59`: si falla la lectura del doc tenant de **cualquier** usuario no-SuperAdmin (`!tenantData`), hacer `fail-closed` (sin fallback silencioso a `'deltapruebas-sandbox'`).
    5. Aprovisionamiento obligatorio con Custom Claims (`B-09`): `/dashboard/settings` (`Settings.jsx`) continúa siendo **exclusivo de `isSuperAdmin`** (sincronizando siempre `suscripcion_activa` + `estadoSuscripcion` e invocando `provisionErpUser`), mientras que `mjm_gerente | mjm_admin` gestionan usuarios internos `mjm_*` **exclusivamente desde `ErpComercial.jsx`** invocando `provisionErpUser` y `revokeUserSession` bajo **jerarquía estricta en servidor**: `superadmin` puede crear/editar/revocar cualquier rol; `mjm_gerente` puede crear/editar/revocar roles `mjm_admin | mjm_asistente | mjm_apoyo | mjm_contadora` dentro de `mjm-interno`; y **`mjm_admin` únicamente puede crear/editar/revocar `mjm_asistente | mjm_apoyo | mjm_contadora`** (prohibido en servidor que `mjm_admin` cree, modifique o revoque cuentas `mjm_gerente` o `superadmin`). Fija Custom Claims `{ tenantId, rol, isSuperAdmin, activo }` requeridos por `storage.rules`.

### 1.2 Subcolecciones bajo `tenants/mjm-interno/`
- `erp_clientes/{id}`
- `erp_catalogo_servicios/{id}` (familias Padre -> Hijo con pricing dual e IPC anual)
- `erp_oportunidades/{id}`
- `erp_cotizaciones/{id}`
- `erp_oferta_eventos/{id}` (telemetría inmutable de aperturas, descargas PDF y sesiones únicas de `/oferta/:token`)
- `erp_ordenes_servicio/{id}`
- `erp_equipos_os/{id}`
- `erp_hitos_os/{id}` (plantillas de hitos para las 5 líneas sin ingreso de equipo en M6)
- `erp_mantenimientos/{id}`
- `erp_inventario_lab/{id}` (Carril A Propio: vitrina, repuestos, insumos Kanban Min-Max y `stockEnDemo`)
- `erp_movimientos_inventario/{id}` (kardex inmutable de entradas, reservas, consumos y muestras/demo)
- `erp_remisiones_logisticas/{id}` (M4.1: actas `ING`/`ENT`/`REM`, salidas/retornos de subcontratación con fotos y muestras/demostración)
- `erp_temperatura_lab/{id}`
- `erp_movimientos_caja/{id}`
- `erp_gastos_campo/{id}` (M7.3: viáticos, peajes, hospedaje, alimentación y gastos operativos con soporte fotográfico)
- `erp_lotes_siigo/{id}` (M7.2: bitácora inmutable de cortes exportados a Siigo con candado `loteSiigoId`)
- `erp_excepciones/{id}`
- `erp_proveedores/{id}` (Maestro de Proveedores y Laboratorios Aliados `EX-02`, acreditación ONAC y Lead Time real)
- `erp_actas_reunion/{id}` (Modo Reunión Lunes/Viernes en M9: agenda en vivo, snapshot KPIs y compromisos)
- `inventario_metrologico/{id}` (reutiliza colección nativa de Fase 1 sobre `mjm-interno` para trazabilidad y vigencia de **Patrones Propios de MJM**)
- `erp_listado_maestro/{id}` (control documental ISO 9001/17025 que reemplaza el Excel Listado Maestro en M9)
- `erp_simulaciones_aseguramiento/{id}` (escenarios comerciales de optimización metrológica a 5 años por cliente)
- `erp_counters/{tipo}` (`'COT'`, `'OS'`, `'ING'`, `'ENT'`, `'MANT'`, `'REM'`)
- `erp_config/parametros`

### 1.3 Modelo Shadow Tenant & Cronograma Maestro Agregado (Puente Total Fase 2 ↔ Fase 1)
- **Shadow Tenants Pre-Aprovisionados (`tenants/{clientTenantId}`):** Todo `ClienteERP` con instrumentos recibe un tenant propio en Fase 1 con `estadoSuscripcion: 'gestion_interna_mjm' | 'activo_saas' | 'suspendido'` (default `'gestion_interna_mjm'`) y `suscripcion_activa: false` hasta la activación comercial SaaS.
  - Mientras está en `'gestion_interna_mjm'`, el equipo MJM (`mjm_gerente | mjm_admin | superadmin`) opera hojas de vida, informes, certificados liberados en `M5` y cronograma a 5 años (`activities`) sobre las colecciones nativas de Fase 1 (`tenants/{clientTenantId}/inventario_metrologico`, `activities`), sin acceso de login para usuarios externos.
  - Al concretar la venta adicional del SaaS, activar al cliente requiere **1 clic** cambiando `estadoSuscripcion = 'activo_saas'`, `suscripcion_activa = true` y aprovisionando su usuario `cliente_admin` vía `provisionErpUser`, heredando el 100% de su histórico metrológico ya cargado.
- **Cronograma Maestro Agregado Cross-Tenant (`/dashboard/erp/cronograma-global`):** Calendario consolidado de solo lectura sobre la colección raíz `activities` cruzando todos los tenants (`activo_saas` + `gestion_interna_mjm`), filtrable por cliente, magnitud, tipo de rutina (`Calibración`, `Verificación`, `Mantenimiento`, `Calificación`) y rango de fechas para `superadmin | mjm_gerente | mjm_admin`. Requiere índices compuestos `(tenantId ASC, fechaProgramada ASC)` y `(tipo ASC, fechaProgramada ASC)` sobre `activities` en `firestore.indexes.json`; el filtro por `magnitud` se resuelve en cliente cruzando contra `inventario_metrologico` de los tenants seleccionados (sin modificar `metrologyCore.js` en `READ-ONLY LOCK`).

---

## 2. Modelo de Dominio & Contratos (JSDoc / Interfaces Canónicas)

### 2.1 Roles Internos MJM & Líneas de Negocio
```javascript
/** @typedef {'superadmin'|'mjm_gerente'|'mjm_admin'|'mjm_asistente'|'mjm_apoyo'|'mjm_contadora'} RolInternoMJM */

/** @typedef {'calibracion'|'verificacion'|'mantenimiento'|'asesoria_consultoria'|'planes_aseguramiento'|'capacitacion'|'software_saas'|'suministros_industriales'} LineaNegocioMJM */

export const LINEAS_CON_INGRESO_EQUIPO = new Set([
  'calibracion',
  'verificacion',
  'mantenimiento',
]);
```

### 2.2 Parámetros Configurables (`tenants/mjm-interno/erp_config/parametros`)
```javascript
/**
 * @typedef {Object} ErpParametrosConfig
 * @property {number} umbralDescuentoSinGerenciaPct   // Default: 0
 * @property {number} umbralCompraAsistenteCOP        // Default: 200000
 * @property {number} umbralCompraAdminSinGerenciaCOP // Default: 1000000
 * @property {number} slaRespuestaReclamacionHoras    // Default: 24
 * @property {number} criterioUrgenciaHorasMax        // Default: 48
 * @property {number} revisionExternaMuestraPct       // Default: 10
 * @property {number} retencionDocumentalAnios        // Default: 5
 * @property {string} versionManualOficial            // Default: '2.0'
 * @property {number} ivaDefaultPct                   // Default: 19
 * @property {number} gastosIndirectosPct             // % fijo configurable de gastos indirectos/administrativos (Default: 10)
 * @property {number} tasaFinancieraMensualPct        // Default: 1.5 (% mensual por costo de capital en créditos 30/60 días)
 * @property {number} colchonImprevistosDefaultPct    // Default: 0 (configurable por línea/oferta, ej. 3%-5% en suministros/proyectos)
 * @property {number} umbralDesviacionCostoPct        // Default: 10 (% sobre costoPresupuestadoCOP que dispara alerta en Watchdog)
 * @property {number} diasMaxCustodiaPostLiberacion   // Default: 15 (alerta Watchdog si equipo liberado no es retirado)
 * @property {number} diasSobrestockSinRotacion       // Default: 90 (alerta capital inmovilizado en vitrina)
 * @property {number} umbralSaturacionCapacidadPct    // Default: 80 (% de carga semanal que dispara alerta de saturación)
 * @property {number} horasSemanalesCapacidadLab      // Default: 40 (capacidad base semanal del laboratorio/Gerente)
 * @property {number} diasAvisoPatronPropioMjm        // Default: 60 (alerta Watchdog antes de vencer patrón propio)
 * @property {boolean} modoAusenciaGerente            // Default: false; toggle de continuidad operativa y aviso a clientes
 * @property {string} [mensajeAusenciaGerente]
 * @property {string|null} [gerenteSuplenteUid]      // Solo asignable por mjm_gerente | superadmin
 * @property {number|null} [suplenciaHastaEpochMs]   // Unix epoch ms UTC; al vencer caduca automáticamente en firestore.rules
 * @property {string} [siigoTipoComprobanteFactura]   // Código tipo factura de venta en Siigo Nube
 * @property {string} [siigoTipoComprobanteGasto]     // Código tipo documento soporte / compra / gasto en Siigo Nube
 * @property {string} [siigoCentroCostoDefault]       // Centro de costo estándar Siigo
 * @property {string} [siigoPlantillaVersion]         // Ej: 'SiigoNube_v2026_1' validada con Contadora
 * @property {Record<string, string>} [siigoFormasPagoMap] // Mapeo condicionesPago -> código forma de pago Siigo
 * @property {Record<string, string>} [siigoCuentasGastoPUCMap] // Mapeo categoría gasto campo -> cuenta PUC Siigo
 * @property {{extensionMesesRiesgoBaja:number, extensionMesesRiesgoMedia:number, verificacionIntermediaFrecuenciaMeses:number, costoVerificacionDefaultSiFaltaCOP:number, descuentoConsolidacionInHousePct:number, tarifaLicenciaSaasMensualCOP:number, descuentoAcuerdoMjmPct:number}} simuladorDefaults // Defaults: {24, 18, 6, 25000, 15, 290000, 12}
 * @property {Record<LineaNegocioMJM, {objetivoPct:number, minimoPct:number}>} margenesPorLinea // Umbrales de margen objetivo y mínimo por línea de negocio en erp_config/parametros (editables por mjm_gerente; si falta en config, fallback a defaults iniciales en erpCore.js)
 * @property {number} margenMacroPisoRatio            // Default: 0.5 (piso ponderado = minimoPct * 0.5 en modo macro)
 */
```

### 2.3 Entidades Comerciales, OS, Tesorería, Excepciones y Contadores
```javascript
/**
 * @typedef {Object} ServicioCatalogoPadre
 * @property {string} id
 * @property {'padre'} tipo              // Discriminador obligatorio en erp_catalogo_servicios
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {string} nombre             // Ej: 'Calibración', 'Mantenimiento', 'Reparación'
 * @property {number} precioBasePadreCOP // Ajustable anualmente por IPC
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} ServicioCatalogoHijo
 * @property {string} id
 * @property {'hijo'} tipo               // Discriminador obligatorio en erp_catalogo_servicios
 * @property {string} padreId
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {string} nombre             // Ej: 'Mantenimiento de termómetros'
 * @property {string} unidad
 * @property {'herencia_pct'|'precio_fijo'} modoPricing
 * @property {number} desviacionPct      // Ej: -20 o +30 (sincronizado con precioHijoCOP)
 * @property {number} precioHijoCOP      // >= 0
 * @property {boolean} tarifaCongelada   // Si true, no hereda ajuste anual IPC del padre
 * @property {number} costoBaseEstCOP    // Línea base de costo constante
 * @property {string} [codigoProductoSiigo] // Homologación para archivo plano Siigo Nube
 */

/**
 * @typedef {Object} AcuerdoComercialVigente
 * @property {boolean} activo
 * @property {string} fechaInicio        // YYYY-MM-DD
 * @property {string} fechaFin           // YYYY-MM-DD
 * @property {'anticipado'|'contado'|'contra_entrega'|'credito_30'|'credito_60'|'hitos'} condicionesPagoPactadas
 * @property {Record<string, number>} [tarifasCongeladasPorServicio]
 */

/**
 * @typedef {Object} ClienteERP
 * @property {string} id
 * @property {string} razonSocial
 * @property {string} [siglas]
 * @property {string} nit
 * @property {string} contactoPrincipal
 * @property {string} [cargoContacto]
 * @property {string} email
 * @property {string} [telefono]
 * @property {string} [whatsappE164]     // Validación ^\+[1-9]\d{1,14}$
 * @property {string} [direccion]
 * @property {string} [ciudad]
 * @property {string} [direccionFacturacion]
 * @property {string} [regimenTributario]       // Ej: 'Responsable de IVA' | 'No Responsable' | 'Gran Contribuyente'
 * @property {string} [responsabilidadFiscal]  // Código DIAN (ej. O-13, O-15, O-23, O-47, R-99-PN)
 * @property {string} [correoFacturacion]      // Buzón recepción factura electrónica DIAN
 * @property {boolean} perfilFiscalCompleto    // Obligatorio === true antes de facturar/cerrar OS
 * @property {'prospecto'|'efectivo'|'acuerdo_vigente'} [tipoRelacion]
 * @property {AcuerdoComercialVigente} [acuerdoComercial]
 * @property {string} [clientTenantId]
 * @property {boolean} [sincronizadoSiigo] // Default: false; pasa a true tras exportarse en Archivo 1 (Terceros)
 * @property {boolean} [desactivarAvisoAutomatico] // Si true, M8 no encola correos automáticos en mail/{id}
 * @property {'appsheet'|'manual'} [origenMigracion]
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/** @typedef {'captada'|'calificada'|'cotizada'|'aceptada'|'perdida'} EstadoOportunidad */

/**
 * @typedef {Object} OportunidadComercial
 * @property {string} id
 * @property {string} clienteId
 * @property {string} clienteNombre
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {'correo'|'whatsapp'|'llamada'|'chatbot'|'aniversario_postventa'} origen
 * @property {EstadoOportunidad} estado
 * @property {string} responsableUid
 * @property {string} fechaProximaAccion // YYYY-MM-DD
 * @property {string} [motivoCierrePerdida] // Obligatorio si estado === 'perdida'
 * @property {string} [cotizacionId]
 * @property {string} [osId]
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/** @typedef {'borrador'|'pendiente_aprobacion'|'enviada'|'aceptada'|'rechazada'|'vencida'} EstadoCotizacion */

/**
 * @typedef {Object} HojaCosteoPreOferta
 * @property {Array<{categoria:'proveedor'|'repuestos'|'mano_obra'|'subcontratacion'|'fletes', descripcion:string, proveedorNombre?:string, montoCOP:number}>} costosDirectos
 * @property {Array<{categoria:'viaticos'|'desplazamiento'|'mensajeria'|'empaques'|'otro', descripcion:string, montoCOP:number}>} gastosAsociados
 * @property {number} gastosIndirectosPct
 * @property {number} gastosIndirectosCOP
 * @property {number} colchonImprevistosPct
 * @property {number} colchonImprevistosCOP
 * @property {number} plazoPagoDias                   // 0 (anticipado/contado/contra_entrega), 30, 60 o promedio hitos
 * @property {number} tasaFinancieraMensualPct
 * @property {number} baseSimuladaCOP                 // Base neta simulada en M2.0 (o baseNetaCOP en Cotización)
 * @property {number} costoFinancieroPlazoCOP         // Math.round(baseSimuladaCOP * (plazoPagoDias / 30) * (tasaFinancieraMensualPct / 100))
 * @property {number} costoDirectoTotalCOP
 * @property {number} gastosAsociadosTotalCOP
 * @property {number} costoTotalPresupuestadoCOP
 * @property {number} margenObjetivoLineaPct
 * @property {number} margenMinimoLineaPct
 * @property {'verde'|'amarillo_sacrificio'|'rojo_bloqueado'} semaforoMargen
 * @property {string} [justificacionSacrificioMargen]
 * @property {boolean} modoNegociacionMacro           // True para acuerdos macro/volumen con margen flexibilizado
 * @property {string} [motivoNegociacionMacro]        // Obligatorio si modoNegociacionMacro === true
 */

/**
 * @typedef {Object} ItemCotizacionSnapshot
 * @property {string} id
 * @property {string} [servicioHijoId]
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {string} descripcion
 * @property {string} unidad
 * @property {number} cantidad           // > 0
 * @property {number} precioBaseCOP      // >= 0
 * @property {number} factorModalidadCOP // >= 0 (ej. recargo In-House)
 * @property {number} factorViaticosCOP  // >= 0
 * @property {number} factorUrgenciaCOP  // >= 0 (EX-01)
 * @property {number} precioUnitarioCOP  // max(0, precioBaseCOP + factorModalidadCOP + factorViaticosCOP + factorUrgenciaCOP)
 * @property {number} ivaItemPct         // 0 | 19
 * @property {number} costoEstimadoCOP   // >= 0
 * @property {string} [codigoProductoSiigo]
 */

/**
 * @typedef {Object} VersionCotizacionSnapshot
 * @property {number} version            // 1, 2, 3...
 * @property {ItemCotizacionSnapshot[]} items
 * @property {HojaCosteoPreOferta} [hojaCosteo] // Análisis interno Capa 1 pre-oferta
 * @property {number} subtotalCOP
 * @property {number} descuentoPct
 * @property {number} valorDescuentoCOP
 * @property {number} ivaCOP
 * @property {number} totalCOP
 * @property {number} margenEstimadoPct
 * @property {string} motivoAjuste       // Ej: 'Oferta inicial', 'Descuento por volumen'
 * @property {string} emitidoPorUid
 * @property {string} emitidoAt
 */

/**
 * @typedef {Object} CotizacionMJM
 * @property {string} id
 * @property {string} consecutivo        // Único: COT-YYYY-NNNN (sin duplicar en rondas de negociación)
 * @property {number} versionActual      // 1..N
 * @property {VersionCotizacionSnapshot[]} historialVersiones
 * @property {string} [oportunidadId]
 * @property {string} clienteId
 * @property {string} clienteNombre
 * @property {string} contacto
 * @property {LineaNegocioMJM} lineaPrincipal
 * @property {ItemCotizacionSnapshot[]} items
 * @property {number} subtotalCOP
 * @property {number} descuentoPct       // 0..100
 * @property {number} valorDescuentoCOP
 * @property {number} ivaPct             // 0 | 19
 * @property {number} ivaCOP
 * @property {number} totalCOP           // subtotalCOP - valorDescuentoCOP + ivaCOP (retenciones oficiales se liquidan en Siigo)
 * @property {HojaCosteoPreOferta} [hojaCosteo] // Snapshot activo de costeo pre-oferta (solo Capa 1)
 * @property {number} margenEstimadoPct
 * @property {number} validezDias
 * @property {'anticipado'|'contado'|'contra_entrega'|'credito_30'|'credito_60'|'hitos'} condicionesPago
 * @property {boolean} requierePagoPrevioEntrega
 * @property {string} notas
 * @property {EstadoCotizacion} estado
 * @property {string} [aprobadaPorUid]
 * @property {string} [fechaAprobacion]
 * @property {string} [fechaEnvio]         // Timestamp ISO fijado al transicionar a 'enviada'
 * @property {string} [aceptacionDocumentoUrl]
 * @property {string} [siigoCotizacionNum]
 * @property {string} [tokenPublicoOferta] // Token opaco único para ruta pública /oferta/:token (sin píxeles bloqueados)
 * @property {number} [aperturasCount]     // Default: 0
 * @property {string} [ultimaAperturaAt]   // Timestamp ISO
 * @property {number} [descargasPdfCount]  // Default: 0
 * @property {number} [dispositivosUnicosCount] // Default: 0
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/** @typedef {'1_apertura'|'2_programada'|'3_en_ejecucion'|'4_pendiente_liberacion'|'5_liberada'|'6_entregada_cerrada'|'bloqueada_excepcion'|'cancelada'} EstadoOS */

/**
 * @typedef {Object} OrdenServicioMJM
 * @property {string} id
 * @property {string} consecutivoOS      // Formato: OS-NNNN (histórico >= 1015)
 * @property {string} [cotizacionId]
 * @property {number} [costoPresupuestadoCOP] // Congelado desde CotizacionMJM al aceptar para cruce en M7
 * @property {boolean} osSinCotizacionPrevia // True cuando llega equipo directo sin oferta previa
 * @property {boolean} pendienteLegalizacionOC // True hasta vincular cotización/OC formal
 * @property {string} [oportunidadId]
 * @property {string} clienteId
 * @property {string} clienteNombre
 * @property {string} [clientTenantId]   // Propagado desde ClienteERP.clientTenantId para sync M5 y acceso rápido
 * @property {ItemCotizacionSnapshot[]} items // Congelados al crear desde cotización (o actualizados vía EX-05 / legalización)
 * @property {number} subtotalOSCOP      // >= 0
 * @property {number} descuentoOSCOP     // >= 0
 * @property {number} baseNetaOSCOP      // subtotalOSCOP - descuentoOSCOP
 * @property {number} ivaOSCOP           // >= 0
 * @property {number} totalOSCOP         // baseNetaOSCOP + ivaOSCOP
 * @property {'anticipado'|'contado'|'contra_entrega'|'credito_30'|'credito_60'|'hitos'} condicionesPago
 * @property {number} plazoPagoDias      // 0, 30, 60 o promedio hitos
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {boolean} requiereIngresoEquipo
 * @property {'laboratorio'|'en_sitio'|'remoto'} modalidadServicio
 * @property {boolean} esUrgente
 * @property {boolean} esSubcontratada
 * @property {string} [proveedorId]      // Referencia a erp_proveedores/{id}
 * @property {string} [proveedorExternoNombre]
 * @property {'anticipado_para_iniciar'|'contra_entrega_certificado'|'credito_proveedor'} [condicionPagoProveedor]
 * @property {'no_aplica'|'pendiente_pago'|'pagado'} [pagoProveedorEstado]
 * @property {boolean} [certificadoExternoRecibido] // En EX-02, puede regresar el equipo con esto en false hasta pagar al proveedor
 * @property {string[]} [patronesMjmIds] // IDs en tenants/mjm-interno/inventario_metrologico usados en calibración
 * @property {string} [tokenPublicoEstado] // Token opaco único para ruta pública /estado/:token
 * @property {EstadoOS} estado
 * @property {EstadoOS} [estadoPrevio]    // Obligatorio al entrar a 'bloqueada_excepcion'
 * @property {'esperando_repuesto'|'en_proveedor_externo'|'esperando_aprobacion_cliente'|'equipo_no_conforme'|'reclamacion'} [motivoBloqueo]
 * @property {string} [bloqueadaDesdeAt] // Timestamp ISO para pausar reloj SLA
 * @property {number} horasPausadasSLA   // Default: 0; acumulado al salir de 'bloqueada_excepcion'
 * @property {'alta'|'media'|'baja'} prioridad
 * @property {string} responsableAsignadoUid
 * @property {string} fechaCompromiso    // YYYY-MM-DD
 * @property {string} [ordenCompraCliente]
 * @property {boolean} descargoMantenimientoFirmado
 * @property {string} [descargoUrl]      // Firma digital en pantalla (canvas) o PDF escaneado
 * @property {string} [firmaIngresoUrl]  // Firma digital en pantalla (canvas) o PDF escaneado
 * @property {string} [firmaEntregaUrl]  // Firma digital en pantalla (canvas) o PDF escaneado
 * @property {string} [ejecutadoPorUid]
 * @property {string} [liberadoPorUid]   // Exclusivo mjm_gerente | superadmin (aprobación/firma digital obligatoria en pantalla)
 * @property {string} [fechaLiberacion]
 * @property {string} [firmaLiberacionHash] // Sello digital de liberación en pantalla
 * @property {boolean} autorrevisadoDiferido // True automático si ejecutadoPorUid === liberadoPorUid
 * @property {boolean} muestraRevisionExterna // Marcado aleatorio/muestral según revisionExternaMuestraPct
 * @property {boolean} requierePagoPrevioEntrega
 * @property {'pendiente'|'parcial'|'pagado_total'} estadoPago
 * @property {string} [siigoFacturaNum]
 * @property {string} [loteSiigoId]      // Candado anti-duplicados de exportación masiva M7.2
 * @property {string} [entregaFisicaAt]
 * @property {string} [entregaDocumentalAt]
 * @property {string} [actaIngresoNum]   // Formato: ING-NNNN
 * @property {string} [actaEntregaNum]   // Formato: ENT-NNNN
 * @property {string} [motivoCancelacion]
 * @property {number} reprocesosCount    // Default: 0; incrementado (+1) al reabrir por EX-04
 * @property {string} [fechaReprocesoAt] // Timestamp ISO actualizado en cada reapertura por EX-04
 * @property {string} [observaciones]
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} MovimientoCajaMJM
 * @property {string} id
 * @property {'ingreso_factura'|'recaudo_real'|'egreso_costo_os'|'egreso_imprevisto_reproceso'|'egreso_gasto_fijo'|'obligacion_tributaria'} tipo
 * @property {string} [osId]
 * @property {string} [consecutivoOS]
 * @property {string} clienteOProveedor
 * @property {string} [siigoDocumentoNum]
 * @property {string} [siigoNotaCreditoNum] // Referencia Nota Crédito Siigo en devoluciones/reprocesos
 * @property {string} [origenInventarioMovId] // Enlace único 1:1 cuando proviene de salida_consumo_os (anti-doble-conteo)
 * @property {string} [origenGastoCampoId]    // Enlace único 1:1 cuando proviene de un GastoCampoMJM aprobado con osId
 * @property {number} [notaCreditoBaseExIvaCOP] // >= 0 y <= baseGravableExIvaCOP; valor ex-IVA de la Nota Crédito Siigo aplicada
 * @property {number} [baseGravableExIvaCOP]  // Subtotal ex-IVA (>= 0); obligatorio en 'ingreso_factura' y notas crédito para Margen Real
 * @property {number} [ivaMovimientoCOP]      // >= 0
 * @property {number} montoEsperadoCOP   // > 0 (total con IVA o valor del egreso)
 * @property {number} montoPagadoCOP     // >= 0, <= montoEsperadoCOP
 * @property {number} saldoPendienteCOP  // max(0, montoEsperadoCOP - montoPagadoCOP)
 * @property {number} [retencionesSiigoCOP] // >= 0 (informativo desde Siigo)
 * @property {string} fechaEsperada      // YYYY-MM-DD
 * @property {string} [fechaReal]        // YYYY-MM-DD
 * @property {'proyectado'|'parcial'|'pagado'|'vencido'} estado
 * @property {string} registradoPorUid
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} ExcepcionERP
 * @property {string} id
 * @property {string} osId
 * @property {'EX-01'|'EX-02'|'EX-03'|'EX-04'|'EX-05'} codigo
 * @property {string} descripcion
 * @property {'abierta'|'en_tratamiento'|'resuelta'|'rechazada'} estado
 * @property {boolean} bloqueaOS
 * @property {string} reportadoPorUid
 * @property {string} [aprobadoPorUid]   // mjm_gerente | superadmin
 * @property {string} [resolucion]
 * @property {string} createdAt
 * @property {string} [resolvedAt]
 */

/**
 * @typedef {Object} HitoProyectoOS
 * @property {string} id
 * @property {string} osId
 * @property {string} consecutivoOS
 * @property {string} clienteId
 * @property {LineaNegocioMJM} lineaNegocio
 * @property {number} orden
 * @property {string} titulo
 * @property {string} entregableRequerido
 * @property {'pendiente'|'en_curso'|'aprobado_cliente'|'facturado'} estado
 * @property {number} porcentajeCobro    // 0..100
 * @property {number} montoHitoCOP       // >= 0
 * @property {string} [evidenciaUrl]
 * @property {string} [siigoFacturaNum]
 * @property {string} [loteSiigoId]      // Candado anti-duplicados de exportación masiva M7.2
 * @property {string} [aprobadoAt]
 */

/**
 * @typedef {Object} MovimientoInventarioMJM
 * @property {string} id
 * @property {string} itemId
 * @property {'entrada_compra'|'entrada_devolucion'|'reserva_os'|'liberacion_reserva'|'salida_venta_vitrina'|'salida_consumo_os'|'salida_muestra_demo'|'retorno_muestra_demo'|'ajuste_conteo'} tipo
 * @property {number} cantidad           // > 0
 * @property {string} [osId]
 * @property {number} costoUnitarioCOP   // >= 0
 * @property {string} registradoPorUid
 * @property {string} createdAt
 */

/**
 * @typedef {Object} DocumentoMaestroISO
 * @property {string} id
 * @property {string} codigo             // Ej: 'F-MJM-004', 'PR-01'
 * @property {string} titulo
 * @property {string} proceso
 * @property {string} versionVigente
 * @property {string} fechaAprobacion    // YYYY-MM-DD
 * @property {string} responsableUid
 * @property {string} [archivoUrl]
 * @property {'vigente'|'en_revision'|'obsoleto'} estado
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} SimulacionAseguramientoMJM
 * @property {string} id
 * @property {string} clienteId
 * @property {string} clientTenantId
 * @property {string} fechaSimulacion    // ISO Date
 * @property {number} ipcPct             // 0..15
 * @property {number} horizonteAnios     // Default: 5
 * @property {number} escenarioActualCOP
 * @property {number} escenarioOptimizadoCOP
 * @property {number} escenarioAcuerdoMjmCOP
 * @property {number} ahorro5AniosCOP
 * @property {number} ahorroPct
 * @property {{extensionIntervalosPorRiesgo:boolean, verificacionesIntermedias:boolean, consolidacionJornadasInHouse:boolean, reemplazosRCR:boolean}} palancasAplicadas
 * @property {string} creadoPorUid
 */

/**
 * @typedef {Object} GastoCampoMJM
 * @property {string} id
 * @property {string} [osId]             // Vinculación directa a OS cuando aplica para afectar Margen Real
 * @property {string} [consecutivoOS]
 * @property {'transporte_peajes'|'hospedaje'|'alimentacion'|'mensajeria'|'repuesto_ruta'|'otro'} categoria
 * @property {string} descripcion
 * @property {string} [proveedorNombre]
 * @property {string} [nitProveedor]
 * @property {number} montoCOP           // > 0
 * @property {string} fechaGasto         // YYYY-MM-DD
 * @property {'caja_menor'|'anticipo_viaticos'|'tarjeta_corporativa'|'reembolso_empleado'} medioPago
 * @property {'factura_electronica'|'documento_soporte'|'recibo_sin_factura'} tipoSoporte
 * @property {string} soporteFotoUrl     // Foto / PDF desde móvil o PC
 * @property {string} [cuentaPucSiigo]
 * @property {string} [centroCostoSiigo]
 * @property {'registrado'|'aprobado'|'rechazado'|'exportado_siigo'} estado
 * @property {string} [motivoRechazo]
 * @property {string} registradoPorUid
 * @property {string} [aprobadoPorUid]   // mjm_admin | mjm_contadora | mjm_gerente | superadmin
 * @property {string} [loteSiigoId]
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} LoteExportacionSiigo
 * @property {string} id                 // loteSiigoId único
 * @property {'terceros'|'facturas_venta'|'gastos_comprobante'} tipoArchivo
 * @property {string} fechaCorte         // YYYY-MM-DD
 * @property {number} cantidadFilas      // 1..500 (límite de plantilla Siigo Nube)
 * @property {string[]} documentosIncluidosIds
 * @property {string} exportadoPorUid
 * @property {string} createdAt
 */

/**
 * @typedef {Object} ProveedorERP
 * @property {string} id
 * @property {string} razonSocial
 * @property {string} nit
 * @property {'laboratorio_subcontratacion'|'suministros'|'repuestos'|'mixto'} tipo
 * @property {'acreditado_onac'|'trazable_no_acreditado'|'mantenimiento_especializado'|'suministros'} nivelAcreditacion
 * @property {'aprobado'|'pendiente_aprobacion'} estadoAprobacion // Default: 'aprobado'; 'pendiente_aprobacion' si lo crea mjm_asistente en M4.1
 * @property {string} [acreditacionOnacCodigo]
 * @property {string} [acreditacionVigenciaHasta] // YYYY-MM-DD
 * @property {string[]} [magnitudesAcreditadas]
 * @property {number} leadTimePromedioDias
 * @property {number} calificacionCumplimiento // 1..5
 * @property {string} contactoEmail
 * @property {string} telefono
 * @property {'anticipado_para_iniciar'|'contra_entrega_certificado'|'credito_proveedor'} condicionPagoProveedor // Default: 'credito_proveedor'
 * @property {boolean} activo
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} ActaReunionDireccion
 * @property {string} id
 * @property {'lunes_operativa'|'viernes_financiera'} tipoReunion
 * @property {string} fecha              // YYYY-MM-DD
 * @property {Record<string, any>} snapshotKpis
 * @property {Array<{responsableUid:string, accion:string, fechaLimite:string, completado:boolean}>} compromisos
 * @property {string} creadoPorUid
 * @property {string} createdAt
 */

/**
 * @typedef {Object} EventoOfertaMJM
 * @property {string} id
 * @property {string} cotizacionId
 * @property {string} token
 * @property {'apertura'|'descarga_pdf'|'aceptacion_oc'} tipoEvento
 * @property {string} deviceFingerprintHash
 * @property {string} createdAt
 */

/**
 * @typedef {Object} RemisionLogisticaMJM   // erp_remisiones_logisticas/{id} (M4.1)
 * @property {string} id
 * @property {string} consecutivo            // ING-NNNN | ENT-NNNN | REM-NNNN
 * @property {'ingreso_cliente'|'salida_cliente'|'salida_subcontratacion'|'retorno_subcontratacion'|'despacho_venta'|'despacho_muestra_demo'|'retorno_muestra_demo'} tipo
 * @property {string} [osId]
 * @property {string} [consecutivoOS]
 * @property {string} [cotizacionId]
 * @property {string} [oportunidadId]
 * @property {string} [clienteId]
 * @property {string} [clienteNombre]
 * @property {string} [proveedorId]
 * @property {string} [proveedorNombre]
 * @property {Array<{equipoOsId?:string, itemInventarioId?:string, osId?:string, consecutivoOS?:string, descripcion:string, modelo?:string, serial?:string, codigoInterno?:string, cantidad:number, accesorios?:Array<{descripcion:string, cantidad:number, verificadoSalida?:boolean, verificadoRetorno?:boolean}>}>} items // Soporta remisiones agrupadas multi-equipo / multi-OS
 * @property {string} [transportadoraOGuia]
 * @property {string} responsableEnvioUid
 * @property {string} [responsableReciboNombre]
 * @property {boolean} [notificarClientePorCorreo] // Opcional en UI (default false) según exigencias del cliente; si true encola mail/{id}
 * @property {string} fechaEvento            // YYYY-MM-DD
 * @property {string} [fechaEstimadaRetorno] // YYYY-MM-DD (obligatorio en salida_subcontratacion y despacho_muestra_demo)
 * @property {string[]} fotosSalidaUrls      // Storage tenants/mjm-interno/erp/logistica/{id}/... (>= 1 obligatoria en salida_subcontratacion y despacho_muestra_demo)
 * @property {string[]} fotosRetornoUrls     // >= 1 obligatoria en retorno_subcontratacion y retorno_muestra_demo
 * @property {string} [firmaDigitalUrl]
 * @property {'conforme'|'novedad'|'no_aplica'} condicionFisica
 * @property {string} [observacionesCondicion]
 * @property {boolean} [certificadoExternoRecibido] // En retorno_subcontratacion: false si el laboratorio aliado retiene certificado por pago pendiente
 * @property {'en_demostracion'|'devuelto_conforme'|'devuelto_novedad'|'convertido_a_venta'} [estadoDemo]
 * @property {string} [remisionOrigenId]     // Enlaza retorno_* o despacho_venta convertido desde demo con la salida original
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} CounterERP
 * @property {string} prefijo            // 'COT' | 'OS' | 'ING' | 'ENT' | 'MANT' | 'REM'
 * @property {number} valor              // Entero >= 1
 * @property {string} updatedAt
 */
```

### 2.4 Entidades Migradas de AppSheet
```javascript
/**
 * @typedef {Object} EquipoOrdenServicio            // erp_equipos_os/{id}
 * @property {string} id
 * @property {string} osId
 * @property {string} consecutivoOS
 * @property {string} clienteId
 * @property {string} [clientTenantId]              // Copia de OrdenServicioMJM.clientTenantId
 * @property {string} [instrumentId]                // ID en tenants/{clientTenantId}/inventario_metrologico/{instrumentId}; obligatorio para sync M5 -> Fase 1 si clientTenantId existe
 * @property {string} equipo
 * @property {string} magnitud
 * @property {string} [marca]
 * @property {string} [modelo]
 * @property {string} [serial]
 * @property {string} [codigoInterno]
 * @property {string} [rango]
 * @property {string} [metodo]
 * @property {string} [usoAplicacion]
 * @property {string} [numEtiqueta]
 * @property {string} [fechaEntrada]                // YYYY-MM-DD
 * @property {Array<{descripcion:string, cantidad:number}>} accesorios
 * @property {string[]} fotosUrls                   // Rutas Storage tenants/mjm-interno/erp/equipos/{id}/...
 * @property {'no_iniciado'|'en_proceso'|'novedad'|'pendiente_liberacion'|'liberado'|'entregado'} estadoEquipo
 * @property {string} [fechaCertificado]            // YYYY-MM-DD (fecha de calibración/verificación ejecutada)
 * @property {string} [certificadoStoragePath]      // 'tenants/mjm-interno/erp/certificados/{osId}/{equipoId}.pdf' (fuente para la Cloud Function)
 * @property {string} [certificadoUrl]              // URL HTTPS descargable (getDownloadURL / token) copiada por syncCertificateToClientTenant en 'certificates/{clientTenantId}/{instrumentId}/{fecha}.pdf' (compatible con <iframe src={pdfModalUrl}> en HojaDeVida.jsx)
 * @property {string} [avisoAniversarioFecha]       // YYYY-MM-DD
 * @property {'appsheet'|'manual'} [origenMigracion]
 * @property {string} createdAt
 * @property {string} updatedAt
 */
```
- `RegistroMantenimientoMJM` (`erp_mantenimientos/{id}`): `osId`, `equipoId`, `tipoMantenimiento` (`PREVENTIVO | PREDICTIVO | CORRECTIVO`), `estadoResultado`, `estadoInicial`, `trabajoRealizado`, `conclusion`, `fotosUrls` (máx. 8), `consecutivoMant` (`MANT-NNNN`), `responsableUid`, `fechaEjecucion` (YYYY-MM-DD).
- `RegistroTemperaturaLab` (`erp_temperatura_lab/{id}`): `fechaHora` (ISO-8601 con offset `-05:00`), `temperaturaC`, `humedadRelativaPct` (`0..100`), `registradoPorUid`.
- `ItemInventarioLab` (`erp_inventario_lab/{id}` — **Carril A: Inventario Propio MJM**, estrictamente separado de equipos en custodia):
  - `codigo`, `codigoProductoSiigo`, `descripcion`, `categoriaPropia`: `'vitrina_venta' | 'repuesto_insumo' | 'patron_laboratorio'`, `politicaReposicion`: `'kanban_minmax' | 'bajo_pedido'`, `stockActual >= 0`, `stockReservado >= 0`, `stockEnDemo >= 0` (unidades prestadas en muestra/demostración, siguen siendo activo de MJM), `stockDisponible >= 0`, `stockMinimoSeguridad >= 0`, `stockMaximo >= 0` (`0` = calcular por fórmula de respaldo §3.1), `leadTimeProveedorDias >= 0`, `costoUnitarioPromedioCOP >= 0`, `unidad`, `ultimaSalidaAt`, `updatedAt`.
- **Carril B: Inventario en Custodia de Clientes (WIP Servicios)** — derivado determinísticamente de `erp_equipos_os` + `OrdenServicioMJM.estado` (cero mezcla con mercancía vendible, sin colección propia):
  - `'cola_recibido'` (`1_apertura | 2_programada`) → `'wip_en_proceso'` (`3_en_ejecucion | 4_pendiente_liberacion | bloqueada_excepcion`) → `'listo_entrega'` (`5_liberada`) → `'entregado'` (`6_entregada_cerrada`).

---

## 3. Fórmulas Financieras, KPIs & Máquina de Estados (FSM)

> **Convenciones globales de `erpCore.js`:** todos los montos son enteros COP (`Math.round`); toda entrada numérica pasa por `toSafeNumber(x) = Number.isFinite(Number(x)) ? Number(x) : 0`; toda división tiene guarda `denominador > 0`; las fechas `YYYY-MM-DD` se interpretan en `America/Bogota` (`-05:00`, sin DST) mediante `parseEndOfDayBogotaMs(ymd) = Date.parse(ymd + 'T23:59:59.999-05:00')` y `parseStartOfDayBogotaMs(ymd) = Date.parse(ymd + 'T00:00:00.000-05:00')`; las horas entre timestamps ISO se calculan `horasEntre(a, b) = (Date.parse(b) - Date.parse(a)) / 3600000`. Prohibido concatenar strings con números.

### 3.1 Fórmulas Exactas en `src/utils/erpCore.js`

#### 3.1.1 Catálogo Padre → Hijo (pricing dual + IPC)
```javascript
// Sincronización dual (el usuario edita precio O desviación; la otra se deriva):
syncHijoDesdeDesviacion(hijo, padre) =>
  ({ ...hijo, precioHijoCOP: Math.max(0, Math.round(padre.precioBasePadreCOP * (1 + hijo.desviacionPct / 100))) })
syncDesviacionDesdePrecio(hijo, padre) =>
  padre.precioBasePadreCOP > 0
    ? ({ ...hijo, desviacionPct: Math.round(((hijo.precioHijoCOP / padre.precioBasePadreCOP) - 1) * 10000) / 100 })
    : ({ ...hijo, desviacionPct: 0 })            // guarda: padre en 0 nunca divide
// Ajuste anual IPC (ipcPct en 0..30):
aplicarIpcPadre(padre, hijos, ipcPct) => {
  nuevoPadre = Math.round(padre.precioBasePadreCOP * (1 + ipcPct / 100));
  hijos.map(h => h.tarifaCongelada ? h                                       // candado contractual: intacto
    : h.modoPricing === 'herencia_pct' ? syncHijoDesdeDesviacion(h, { precioBasePadreCOP: nuevoPadre })
    : /* 'precio_fijo' */ { ...h, precioHijoCOP: Math.round(h.precioHijoCOP * (1 + ipcPct / 100)) });
}
// Liquidación por ítem en cotización (la línea base nunca se modifica en el catálogo):
precioUnitarioCOP = Math.max(0, precioBaseCOP + factorModalidadCOP + factorViaticosCOP + factorUrgenciaCOP)
```

#### 3.1.2 Hoja de Costeo Pre-Oferta (`M2.0` — Capa 1 exclusiva MJM)
- `costoDirectoTotalCOP = sum(costosDirectos[].montoCOP)`; `gastosAsociadosTotalCOP = sum(gastosAsociados[].montoCOP)`.
- `baseDirectaYGastosCOP = costoDirectoTotalCOP + gastosAsociadosTotalCOP`
- `gastosIndirectosCOP = Math.round(baseDirectaYGastosCOP * (gastosIndirectosPct / 100))`
- `colchonImprevistosCOP = Math.round(baseDirectaYGastosCOP * (colchonImprevistosPct / 100))`
- `costoTotalPresupuestadoCOP = baseDirectaYGastosCOP + gastosIndirectosCOP + colchonImprevistosCOP`
- **Mapeo `condicionesPago → plazoPagoDias` (`plazoDiasDesdeCondicion`):** `'anticipado' | 'contado' | 'contra_entrega' → 0`, `'credito_30' → 30`, `'credito_60' → 60`, `'hitos' → hojaCosteo.plazoPagoDias` (ingresado manualmente como promedio ponderado de días de cobro de los hitos; default `0`).
- `tasaFinanciamientoPlazo = (plazoPagoDias / 30) * (tasaFinancieraMensualPct / 100)`
- **Umbrales multi-línea (`resolverUmbralesMargen(items, margenesPorLinea)`):** si la oferta mezcla líneas, `margenObjetivoLineaPct = Σ(objetivoPct_l × baseNeta_l) / Σ baseNeta_l` y `margenMinimoLineaPct = Σ(minimoPct_l × baseNeta_l) / Σ baseNeta_l` (ponderado por ingreso neto de cada línea; si `Σ baseNeta_l === 0`, usar los umbrales de `lineaPrincipal`).
- **Precio sugerido incluyendo financiamiento:**
```javascript
denom = 1 - (margenObjetivoLineaPct / 100) - tasaFinanciamientoPlazo;
precioSugeridoObjetivoCOP = denom > 0
  ? Math.round(costoTotalPresupuestadoCOP / denom)
  : null;   // y retorna { error: 'MARGEN_MAS_PLAZO_EXCEDE_100' } — la UI bloquea el envío
```

#### 3.1.3 Totales, Plazo, Modo Macro & Semáforo de la Cotización
- `subtotalCOP = sum(item.cantidad * item.precioUnitarioCOP)`
- `valorDescuentoCOP = Math.round(subtotalCOP * (descuentoPct / 100))` (`descuentoPct` clamp `0..100`)
- `baseNetaCOP = subtotalCOP - valorDescuentoCOP`; `ivaCOP = Math.round(baseNetaCOP * (ivaPct / 100))`; `totalCOP = baseNetaCOP + ivaCOP`
- `costoTotalCOP = hojaCosteo ? hojaCosteo.costoTotalPresupuestadoCOP : sum(item.cantidad * item.costoEstimadoCOP)`
- `costoFinancieroPlazoCOP = Math.round(baseNetaCOP * tasaFinanciamientoPlazo)` (si `condicionesPago` se omite pero `hojaCosteo.plazoPagoDias` viene definido, conserva `hojaCosteo.plazoPagoDias` sin degradar a `0`).
- `margenEstimadoPct = baseNetaCOP > 0 ? Math.round(((baseNetaCOP - costoTotalCOP - costoFinancieroPlazoCOP) / baseNetaCOP) * 10000) / 100 : 0`
- **Semáforo normal (`modoNegociacionMacro === false`):** `'verde'` si `margenEstimadoPct >= margenObjetivoLineaPct`; `'amarillo_sacrificio'` si `margenMinimoLineaPct <= margenEstimadoPct < margenObjetivoLineaPct`; `'rojo_bloqueado'` si `margenEstimadoPct < margenMinimoLineaPct`.
- **Modo Negociación Macro (`modoNegociacionMacro === true`):** el margen se evalúa sobre el paquete consolidado (todos los ítems) y el piso pasa a `pisoMacroPct = margenMinimoLineaPct * margenMacroPisoRatio`. Semáforo: `'amarillo_sacrificio'` si `margenEstimadoPct >= pisoMacroPct`, `'rojo_bloqueado'` si `< pisoMacroPct`. Nunca es `'verde'` (siempre requiere `mjm_gerente | superadmin` + `motivoNegociacionMacro`).
- Escenario de prueba de referencia (Gherkin §6 Escenario 5) usa `plazoPagoDias = 0`.

#### 3.1.4 Margen Real por OS (cruce en M7) — sin doble conteo
```javascript
ingresoNetoFacturadoCOP(osId) =
    Σ movs[tipo === 'ingreso_factura' && osId === osId].baseGravableExIvaCOP
  − Σ movs[tipo === 'ingreso_factura' && osId === osId].(notaCreditoBaseExIvaCOP || 0)
sumEgresosRealesOSCOP(osId) =
    Σ movs[osId === osId && tipo in ['egreso_costo_os', 'egreso_imprevisto_reproceso']].montoEsperadoCOP
margenRealOSPct = ingresoNetoFacturadoCOP > 0
  ? Math.round(((ingresoNetoFacturadoCOP - sumEgresosRealesOSCOP) / ingresoNetoFacturadoCOP) * 10000) / 100
  : null   // la UI muestra "Sin facturar"
```
- **Nota Crédito:** se prohíben montos negativos. La nota se registra sobre el mismo `ingreso_factura` afectado con `siigoNotaCreditoNum` y `notaCreditoBaseExIvaCOP >= 0` (`<= baseGravableExIvaCOP`); la fórmula resta exactamente ese valor ex-IVA. Si la nota cubre el 100%, `ingresoNetoFacturadoCOP = 0` y el margen se reporta `null`.
- **Anti-doble conteo:** cada `salida_consumo_os` en `erp_movimientos_inventario` genera **exactamente 1** `MovimientoCajaMJM` espejo `tipo: 'egreso_costo_os'` con `origenInventarioMovId = mov.id` y `montoEsperadoCOP = cantidad * costoUnitarioCOP` (en la misma `runTransaction`). Los KPIs suman **solo** `erp_movimientos_caja`; jamás leen el kardex para costos.
- Cada `GastoCampoMJM` aprobado con `osId` genera 1 `egreso_costo_os` espejo con `origenGastoCampoId = gasto.id` (nuevo campo opcional en `MovimientoCajaMJM`).
- `margenRealPromedioPct` (mes/línea) = `Σ(ingresoNeto − egresos) / Σ ingresoNeto` sobre OS con `ingresoNetoFacturadoCOP > 0`, ×100 redondeado a 2 decimales; `null` si el denominador es `0`.

#### 3.1.5 Balanceo Lean de Vitrina (`calcularPoliticaStock(item, movimientos, diasPeriodo = 90)`)
```javascript
if (!(diasPeriodo > 0)) diasPeriodo = 90;
unidadesVendidasPeriodo = Σ movimientos[itemId === item.id
    && tipo in ['salida_venta_vitrina', 'salida_consumo_os']
    && Date.parse(createdAt) >= now - diasPeriodo*86400000].cantidad;
stockDisponible       = Math.max(0, stockActual - stockReservado - (Number(item.stockEnDemo) || 0));
demandaDiariaPromedio = unidadesVendidasPeriodo / diasPeriodo;
taktVentaDias         = unidadesVendidasPeriodo > 0 ? Math.round((diasPeriodo / unidadesVendidasPeriodo) * 100) / 100 : null;
puntoReorden          = politicaReposicion === 'kanban_minmax'
                          ? Math.ceil(demandaDiariaPromedio * leadTimeProveedorDias) + stockMinimoSeguridad : 0;
stockMaximoEfectivo   = politicaReposicion === 'bajo_pedido' ? 0
                          : (stockMaximo > 0 ? stockMaximo
                             : puntoReorden + Math.ceil(demandaDiariaPromedio * Math.max(leadTimeProveedorDias, 30)));
cantidadSugeridaCompra = politicaReposicion === 'kanban_minmax' && stockDisponible <= puntoReorden
                          ? Math.max(0, stockMaximoEfectivo - stockDisponible) : 0;
```

#### 3.1.6 Los 5 KPIs del Manual
1. **`osAtrasadasCount(osList, nowEpochMs)`** = conteo de `isOsAtrasada(os, nowEpochMs)`:
   ```javascript
   isOsAtrasada = (os, now) =>
     !['5_liberada', '6_entregada_cerrada', 'cancelada', 'bloqueada_excepcion'].includes(os.estado)
     && parseEndOfDayBogotaMs(os.fechaCompromiso) + (Number(os.horasPausadasSLA) || 0) * 3600000 < now;
   ```
2. **`carteraVencidaCOP`** = `Σ saldoPendienteCOP` en `erp_movimientos_caja` con `tipo === 'ingreso_factura'`, `estado !== 'pagado'` y `parseEndOfDayBogotaMs(fechaEsperada) < now`.
3. **`cajaProyectadaVsReal(movs, desdeYmd, hastaYmd)`**:
   - Proyectado: movimientos con `fechaEsperada ∈ [desde, hasta]` → ingresos = `Σ montoEsperadoCOP` (`ingreso_factura`), egresos = `Σ montoEsperadoCOP` (`egreso_*` + `obligacion_tributaria`).
   - Real: movimientos con `fechaReal ∈ [desde, hasta]` → ingresos = `Σ montoPagadoCOP` (`ingreso_factura`), egresos = `Σ montoPagadoCOP` (`egreso_*` + `obligacion_tributaria`).
   - **Recaudos:** un pago parcial/total **actualiza** `montoPagadoCOP`, `saldoPendienteCOP`, `estado` y `fechaReal` del mismo `ingreso_factura`; el tipo `recaudo_real` queda **deprecado** (no se crea, se mantiene en el enum solo por compatibilidad de migración y se ignora en KPIs).
   - Retorna `{ ingresosProyectadosCOP, ingresosRealesCOP, egresosProyectadosCOP, egresosRealesCOP, saldoNetoProyectadoCOP, saldoNetoRealCOP }`.
4. **`conversionYTiempoRespuesta(oportunidades, cotizaciones, mesYm)`**: `cerradas` = oportunidades con `estado in ['aceptada','perdida']` y `updatedAt` en el mes; `tasaConversionPct = cerradas > 0 ? Math.round((aceptadas / cerradas) * 10000) / 100 : 0`. `tiempoPromedioCotizacionHoras` = promedio de `Math.max(0, horasEntre(oportunidad.createdAt, cotizacion.createdAt))` solo sobre cotizaciones con `oportunidadId` existente (las demás se omiten); `null` si `count === 0`.
5. **`reclamacionesYReprocesos(excepciones, osList, mesYm)`**: `reclamacionesMes` = `ExcepcionERP.codigo === 'EX-04'` con `createdAt` en el mes; `reprocesosMes` = OS con `fechaReprocesoAt` en el mes; `osCerradasMes` = OS con `estado === '6_entregada_cerrada'` y `(entregaDocumentalAt || updatedAt)` en el mes; `tasaReprocesoPct = osCerradasMes > 0 ? Math.round((reprocesosMes / osCerradasMes) * 10000) / 100 : 0`.

#### 3.1.7 KPIs Prioritarios de Dirección (M9)
- **Margen Real Consolidado:** `margenRealPromedioPct` vs. `margenEstimadoPromedioPct` (§3.1.4), global y por línea.
- **Tiempo de Ciclo (`cycleTimeNetoHoras`):** solo OS con `estado in ['5_liberada', '6_entregada_cerrada']` y `fechaLiberacion` presente: `ct = Math.max(0, horasEntre(createdAt, fechaLiberacion) - (Number(horasPausadasSLA) || 0))`. Promedio = `Σct / n`; **P90 nearest-rank:** ordenar ascendente, `idx = Math.ceil(0.9 * n) - 1`, `p90 = arr[idx]`. Si `n === 0` → `{ promedio: null, p90: null }`.

#### 3.1.8 Simulador Comercial Multi-Escenario (`src/utils/erpSimuladorAseguramiento.js`)
Clean Boundary Harness: **importa** `compute5YearBudget` y `evaluateInstrumentRCR` (ambos de `biComandoCore.js`, en `READ-ONLY LOCK`) **sin modificarlos**; todas las transformaciones ocurren sobre clones profundos (`structuredClone(instruments)`). Parámetros desde `erp_config/parametros.simuladorDefaults`. Factor compuesto 5 años: `factorIpc5 = Σ_{t=0..4} (1 + ipcPct / 100)^t`.
- **Escenario A (Actual):**
  - `rutinasActualesCOP = compute5YearBudget({ instruments, ipcPct }).grandTotalCOP`.
  - `correctivosActualesCOP = Σ_inst Math.round(evaluateInstrumentRCR(inst).correctivesCost12m * factorIpc5)` (proyección a 5 años de los correctivos históricos reales de cada equipo).
  - `escenarioActualCOP = rutinasActualesCOP + correctivosActualesCOP`.
- **Escenario B (Optimizado):** sobre el clon:
  1. Si `palancas.extensionIntervalosPorRiesgo` y `inst.riesgo_operativo === 'Baja'` → `clon.rutinas.calibracion_frecuencia = (Number(clon.rutinas?.calibracion_frecuencia) || 12) + extensionMesesRiesgoBaja`; `'Media'` → `+= extensionMesesRiesgoMedia` (y equivalente en `rutinas.verificacion_frecuencia` / `mantenimiento_frecuencia` / `calificacion_frecuencia` si están activas; nunca usar `frecuencia_meses` inexistente en `metrologyCore.js`).
  2. Si `palancas.verificacionesIntermedias`, hubo extensión **y `inst.rutinas?.verificacion !== true`** (para no duplicar verificaciones ya programadas) → añadir `costosVerificacionIntermediaCOP` sumando cada `verificacionIntermediaFrecuenciaMeses` (a partir del mes 6) `Math.round((inst.costo_verificacion_est ?? costoVerificacionDefaultSiFaltaCOP) * (1 + ipcPct/100)^t)`.
  3. Si `palancas.consolidacionJornadasInHouse` → `costo_calibracion_est = Math.round(costo_calibracion_est * (1 - descuentoConsolidacionInHousePct / 100))`.
  4. Si `palancas.reemplazosRCR` y `rcr = evaluateInstrumentRCR(inst)` tiene `rcr.suggestedReplacement === true`:
     - Si `Number(inst.valor_reposicion) > 0`: el equipo se reemplaza al inicio del año 1 (`costoReposicionRcrCOP += Math.round(inst.valor_reposicion)`), sus correctivos proyectados pasan a `0` (`correctivosOpt_inst = 0`) y su `costo_calibracion_est` queda intacto para las calibraciones periódicas del equipo nuevo.
     - Si `!(Number(inst.valor_reposicion) > 0)`: **no aplica** el reemplazo a ese instrumento, conserva `correctivosOpt_inst = Math.round(rcr.correctivesCost12m * factorIpc5)` e incrementa `valorReposicionPendienteCount += 1` (advertencia en Dossier).
     - Equipos sin `suggestedReplacement` conservan `correctivosOpt_inst = Math.round(rcr.correctivesCost12m * factorIpc5)`.
  5. `escenarioOptimizadoCOP = compute5YearBudget({ instruments: clon, ipcPct }).grandTotalCOP + costosVerificacionIntermediaCOP + Σ correctivosOpt_inst + costoReposicionRcrCOP`.
- **Escenario C (Acuerdo MJM):** clona B, aplica `costo_*_est = Math.round(costo_*_est * (1 - descuentoAcuerdoMjmPct / 100))` **antes** de `compute5YearBudget`, descuenta `descuentoAcuerdoMjmPct` sobre `costosVerificacionIntermediaCOP` y `Σ correctivosOpt_inst`, y suma `tarifaLicenciaSaasMensualCOP * 12 * factorIpc5`.
- `ahorro5AniosCOP = escenarioActualCOP - escenarioAcuerdoMjmCOP`; `ahorroPct = escenarioActualCOP > 0 ? Math.round((ahorro5AniosCOP / escenarioActualCOP) * 10000) / 100 : 0`.

#### 3.1.9 Motor Determinístico Comercial (`evaluarPulsoComercial(cot, eventos, now)`)
Insumos: `CotizacionMJM.fechaEnvio`, `fechaAprobacion`, `validezDias`, `estado === 'enviada'` (en otro estado retorna `null`) y `erp_oferta_eventos` de la cotización.
- `horasDesdeEnvio = horasEntre(fechaEnvio, now)`; `aperturasCount`, `aperturasUltimas24h`, `descargasPdfCount`, `dispositivosUnicosCount = new Set(eventos.map(e => e.deviceFingerprintHash)).size`; `horasDesdeUltimaApertura`; `diasRestantesValidez = Math.ceil((Date.parse(fechaEnvio) + validezDias*86400000 - now) / 86400000)`.
- **Precedencia exacta (primera que cumpla):**
  1. `'por_vencer'` (`alerta_expiracion`): `diasRestantesValidez <= 3`.
  2. `'caliente'` (`urgente_llamar`): `aperturasUltimas24h >= 2 || descargasPdfCount >= 1 || dispositivosUnicosCount >= 2`.
  3. `'tibio'` (`seguimiento_suave`): `aperturasCount >= 1 && horasDesdeUltimaApertura >= 48`.
  4. `'no_abierta'` (`reenviar_otro_canal`): `aperturasCount === 0 && horasDesdeEnvio > 48`.
  5. `'en_espera'` (default, sin acción).
- La validez se cuenta desde `fechaEnvio` (no desde `fechaAprobacion`); la regla `vencida` de §3.2 usa la misma base.

#### 3.1.10 Submódulo `M7.2`: Exportador Masivo a Siigo (`generarLotesSiigo(corte)`)
- **Selección de documentos:**
  1. `terceros`: `ClienteERP` con `perfilFiscalCompleto === true && sincronizadoSiigo !== true`, más proveedores de gastos (`nitProveedor`) aún no sincronizados.
  2. `facturas_venta`: OS con `estado in ['5_liberada', '6_entregada_cerrada'] && !pendienteLegalizacionOC && !loteSiigoId && condicionesPago !== 'hitos'` y `HitoProyectoOS` con `estado === 'aprobado_cliente' && !loteSiigoId`.
  3. `gastos_comprobante`: `GastoCampoMJM` con `estado === 'aprobado' && !loteSiigoId`.
- **✅ Contrato M7.2 — Facturas de Venta homologado a plantilla real Siigo Nube (32 columnas `A:AF` de `Modelo de importación de facturas de ventas - Ingresos - V1.xlsx`):**
  - `SIIGO_FACTURA_VENTA_HEADERS` (32 columnas exactas, conservando `'Fecha de elaboración  '` con 2 espacios finales): `['Tipo de comprobante', 'Consecutivo', 'Identificación tercero', 'Sucursal', 'Código centro/subcentro de costos', 'Fecha de elaboración  ', 'Sigla Moneda', 'Tasa de cambio', 'Nombre contacto', 'Email Contacto', 'Orden de compra', 'Orden de entrega', 'Fecha orden de entrega', 'Código producto', 'Descripción producto', 'Identificación vendedor', 'Código de Bodega', 'Cantidad producto', 'Valor unitario', 'Valor Descuento', 'Base AIU', 'Identificación ingreso para terceros', 'Código impuesto cargo', 'Código impuesto cargo dos', 'Código impuesto retención', 'Código ReteICA', 'Código ReteIVA', 'Método de pago', 'Código forma de pago', 'Valor Forma de Pago', 'Fecha Vencimiento', 'Observaciones']`.
  - **Reglas estrictas de validación Siigo Nube:**
    - `Fecha de elaboración  ` (`F`) y `Fecha Vencimiento` (`AE`): formato `DD/MM/AAAA`; ventana máxima de 10 días de antigüedad para factura electrónica.
    - `Valor Descuento` (`T`): **valor absoluto en COP** (NO porcentaje), prorrateado entre los ítems del documento cuando exista `descuentoOSCOP`.
    - `Método de pago` (`AB`): únicamente `'Contado'` o `'Crédito'` (con tilde, hoja `Datos`). Si es `'Contado'`, `Fecha Vencimiento` (`AE`) debe ir **vacía**; si es `'Crédito'`, `AE` es **obligatoria** (`DD/MM/AAAA`) y `Valor Forma de Pago` (`AD`) cubre el 100% del total en la fila principal.
    - `Retenciones` (`Y/Z/AA`): vacías por defecto dado el **Régimen Simple de Tributación (RST, Art. 911 ET)** de MJM (`NIT 901.428.256-5`).
    - Homologación: tanto `ordenes` como `hitos` en `facturas_venta` usan el mismo layout de 32 columnas (`buildSiigoFacturaVentaFilas`).
    - Los códigos internos de MJM (`siigoTipoComprobanteFactura`, `siigoCodigoImpuestoIva`, `siigoFormasPagoMap`, `siigoCentroCostoDefault`, `siigoVendedorIdentificacion`, `siigoUltimoConsecutivoFactura`) se parametrizan en `erp_config/parametros` (pendientes de confirmación numérica de Contadora).
- **🚧 BORRADOR PENDIENTE (`Archivo 1 · Terceros` y `Archivo 3 · Gastos`):**
  - `terceros`: borrador CSV hasta recibir plantilla real (si aplica).
  - `gastos_comprobante`: borrador CSV hasta recibir la plantilla `.xlsx` de **Comprobantes Contables** de Siigo Nube de la Contadora.
- **Particionado greedy invoice-intact:** se agrupan filas por documento; se agregan documentos completos al lote actual mientras `filasLote + filasDoc <= 500`; si no caben, se abre un nuevo lote. Si un único documento tiene `> 500` filas → error `FACTURA_EXCEDE_LIMITE_500` (no se exporta; Watchdog lo eleva al Buzón M0).
- **Candado de idempotencia:** en una `runTransaction` por lote: crea `erp_lotes_siigo/{loteSiigoId}` y sella cada documento (`loteSiigoId` en OS/hitos/gastos; `sincronizadoSiigo = true` en clientes; `estado = 'exportado_siigo'` en gastos). Si algún documento ya tiene `loteSiigoId`, aborta (`DOCUMENTO_YA_EXPORTADO`).
- **Imputación `M7.3`:** al aprobar un `GastoCampoMJM` con `osId`, se crea su espejo `egreso_costo_os` (§3.1.4) y el Watchdog alerta si `sumEgresosRealesOSCOP > costoPresupuestadoCOP * (1 + umbralDesviacionCostoPct/100)`.

### 3.2 Tablas de Transición FSM (`erpCore.canTransitionOS` / `canTransitionCotizacion` / `canTransitionOportunidad`)

- **`OportunidadComercial`:**
  - `captada -> calificada` (`mjm_gerente | mjm_admin | superadmin`)
  - `calificada -> cotizada` (`mjm_admin | mjm_gerente | superadmin`, requiere `cotizacionId`)
  - `cotizada -> aceptada` (`mjm_admin | mjm_gerente | superadmin`; si el cliente es `'prospecto'`, abre el formulario mandatorio de **Perfil Fiscal** — `direccionFacturacion`, `regimenTributario`, `responsabilidadFiscal`, `correoFacturacion` — y el exportador M7.2 excluye al cliente mientras `perfilFiscalCompleto !== true`)
  - `captada | calificada | cotizada -> perdida` (`mjm_gerente | mjm_admin | superadmin`, requiere `motivoCierrePerdida` no vacío)
- **`CotizacionMJM`:**
  - `borrador -> pendiente_aprobacion` (`mjm_admin | mjm_gerente | superadmin`)
  - `borrador | pendiente_aprobacion -> enviada`: `mjm_gerente | superadmin` siempre; `mjm_admin` solo si `descuentoPct <= umbralDescuentoSinGerenciaPct && semaforoMargen === 'verde' && !modoNegociacionMacro`. Exige `justificacionSacrificioMargen` no vacía si `semaforoMargen === 'rojo_bloqueado'` y `motivoNegociacionMacro` si `modoNegociacionMacro`. Fija `fechaEnvio = now` y genera `tokenPublicoOferta` (≥ 32 bytes aleatorios, base64url).
  - **Nueva versión en negociación:** `enviada -> borrador` (`mjm_admin | mjm_gerente | superadmin`): empuja el snapshot vigente a `historialVersiones`, `versionActual += 1`, conserva `consecutivo` y **rota** `tokenPublicoOferta` (el token anterior responde "versión reemplazada").
  - `enviada -> aceptada | rechazada | vencida` (`mjm_admin | mjm_gerente | superadmin`); `vencida` también derivable automáticamente si `now > Date.parse(fechaEnvio) + validezDias*86400000`. Al `aceptada`, los ítems y precios quedan congelados (`update` denegado sobre `items`/totales salvo vía `EX-05`).
- **`OrdenServicioMJM` (transiciones válidas únicamente):**
  - `1_apertura -> 2_programada` (`mjm_admin | mjm_gerente | superadmin`)
  - `2_programada -> 3_en_ejecucion` (`mjm_gerente | mjm_admin | mjm_apoyo | mjm_asistente | superadmin`):
    - **BLOQUEADO** si `lineaNegocio === 'mantenimiento' && descargoMantenimientoFirmado !== true` (`DESCARGO_REQUERIDO`).
    - **BLOQUEADO** si el ejecutante es `mjm_apoyo` y la magnitud no figura en `usuarios/{uid}.competenciasMagnitudes` (`COMPETENCIA_NO_REGISTRADA`).
    - **BLOQUEADO** si `esSubcontratada === true` y (`!proveedor.activo` o `proveedor.estadoAprobacion === 'pendiente_aprobacion'` o (`proveedor.nivelAcreditacion === 'acreditado_onac'` && `parseEndOfDayBogotaMs(proveedor.acreditacionVigenciaHasta) < now`)) (`ACREDITACION_PROVEEDOR_VENCIDA`). Laboratorios `'trazable_no_acreditado'` y `'mantenimiento_especializado'` no exigen vigencia ONAC, solo `activo === true` y aprobado.
  - `3_en_ejecucion -> 4_pendiente_liberacion` (`mjm_gerente | mjm_apoyo | mjm_asistente | superadmin`):
    - Si `requiereIngresoEquipo`, exige `equipos.length > 0` y 0 equipos en `['no_iniciado', 'en_proceso', 'novedad']` (`EQUIPOS_INCOMPLETOS`).
    - Si `esSubcontratada === true`, exige `certificadoExternoRecibido === true` (`CERTIFICADO_PROVEEDOR_PENDIENTE`) — el equipo físico sí puede regresar antes a MJM vía `retorno_subcontratacion` aunque el proveedor retenga el certificado por pago pendiente.
  - `4_pendiente_liberacion -> 5_liberada` (**exclusivo** `mjm_gerente | superadmin`):
    - **BLOQUEADO** si `osSinCotizacionPrevia && pendienteLegalizacionOC` (`PENDIENTE_LEGALIZACION_OC`).
    - **BLOQUEADO** si en `calibracion | verificacion` algún `patronesMjmIds` en `tenants/mjm-interno/inventario_metrologico` tiene estado `'Vencido' | 'No Conforme' | 'Fuera de Servicio' | 'De Baja'` (`PATRON_PROPIO_VENCIDO`), o si `patronesMjmIds` está vacío (`PATRONES_NO_DECLARADOS`).
    - Fija `liberadoPorUid`, `fechaLiberacion`, `firmaLiberacionHash` (SHA-256 de `osId|uid|fechaLiberacion|firmaCanvasDataUrl`) y `autorrevisadoDiferido = (ejecutadoPorUid === liberadoPorUid)`; marca equipos `estadoEquipo = 'liberado'`.
  - `5_liberada -> 6_entregada_cerrada` (`mjm_asistente | mjm_admin | mjm_gerente | superadmin`): **BLOQUEADO (Candado Contra Pago)** si `requierePagoPrevioEntrega && estadoPago !== 'pagado_total'` (`PAGO_PENDIENTE_CONTRA_ENTREGA`), salvo excepción `EX-03`/`EX-04` resuelta por `mjm_gerente | superadmin` con `aprobadoPorUid`.
  - `2_programada | 3_en_ejecucion | 4_pendiente_liberacion -> bloqueada_excepcion` (`mjm_asistente | mjm_apoyo | mjm_admin | mjm_gerente | superadmin`): exige `motivoBloqueo`, guarda `estadoPrevio = estado` y `bloqueadaDesdeAt = now`.
  - `bloqueada_excepcion -> <estadoPrevio>` (**exclusivo** `mjm_gerente | superadmin`): requiere excepción vinculada `'resuelta'`; `horasPausadasSLA += Math.max(0, horasEntre(bloqueadaDesdeAt, now))`, `bloqueadaDesdeAt = null`, `motivoBloqueo = null`.
  - **`EX-04` Reapertura por reclamación** `5_liberada | 6_entregada_cerrada -> 3_en_ejecucion` (`isMjmDireccion`: `mjm_gerente | suplente mjm_admin activo | superadmin`): `reprocesosCount += 1`, `fechaReprocesoAt = now`, y reset atómico de `liberadoPorUid = null`, `fechaLiberacion = null`, `firmaLiberacionHash = null`, `autorrevisadoDiferido = false`, `entregaFisicaAt = null`, `entregaDocumentalAt = null`, `actaEntregaNum = null`; todos sus `EquipoOrdenServicio.estadoEquipo = 'en_proceso'`. Los costos del reproceso se registran como `egreso_imprevisto_reproceso`. Si el equipo regresa físicamente, se registra `entrada_devolucion` (Carril B) y, si aplica, Nota Crédito Siigo (§3.1.4).
  - **`EX-05` Cambio de Alcance** (OS en `2_programada | 3_en_ejecucion | bloqueada_excepcion`, aprobación **exclusiva** `mjm_gerente | superadmin`): (1) crea versión `v(N+1)` en la `CotizacionMJM` vinculada con `motivoAjuste = 'EX-05: ' + descripcion`; (2) tras aceptación del cliente, en **una sola `runTransaction`** actualiza en la OS `items`, `subtotalOSCOP`, `descuentoOSCOP`, `baseNetaOSCOP`, `ivaOSCOP`, `totalOSCOP`, `costoPresupuestadoCOP` y `fechaCompromiso`, y marca la `ExcepcionERP` como `'resuelta'`.
  - **Legalización OC** (`osSinCotizacionPrevia === true`): `mjm_admin | mjm_gerente | superadmin` vinculan `cotizacionId` + `ordenCompraCliente` + ítems/totales en una transacción, fijando `pendienteLegalizacionOC = false`.
  - **Logística Física `M4.1` (`erp_remisiones_logisticas`, transversal a M3/M4/M5/M6):**
    - **Identificación Lean (sin código de barras obligatorio):** la recepción y despacho usan búsqueda instantánea multi-concepto (insensible a tildes/`ñ`) por `serial`, `codigoInterno`, `modelo`, `clienteNombre`, `consecutivoOS` y `equipo`, mostrando la miniatura de `fotosUrls[0]` para confirmación visual. `code128.js` queda reservado solo para etiquetas finales de calibración/verificación cuando aplique.
    - **Remisiones agrupadas & Checklist Cero Faltantes:** `items[]` permite consolidar múltiples equipos (incluso de distintas OS del mismo cliente o proveedor) en un solo despacho/guía `REM-NNNN` / `ENT-NNNN`, heredando los accesorios de ingreso para verificación obligatoria ida y vuelta (`condicionFisica = 'novedad'` si falta alguno).
    - `ingreso_cliente` (`ING-NNNN`) y `salida_cliente` (`ENT-NNNN`): registran fotos de ingreso/entrega y firma dual; `salida_cliente` está bloqueada hasta `5_liberada` y cumplimiento de `requierePagoPrevioEntrega`. Incluyen checkbox **opcional** `"Notificar al cliente por correo"` (`notificarClientePorCorreo`, desmarcado por defecto según políticas del cliente) para encolar `mail/{id}`.
    - `salida_subcontratacion` (`REM-NNNN`, `OS` en `3_en_ejecucion`, bloqueada si `estadoAprobacion === 'pendiente_aprobacion'` o si siendo `'acreditado_onac'` tiene ONAC vencida): permite seleccionar proveedor de `erp_proveedores` o **creación rápida en sitio** (si la crea `mjm_asistente`, entra como `pendiente_aprobacion` hacia M0). Exige `fechaEstimadaRetorno` y `fotosSalidaUrls.length >= 1`. Si `condicionPagoProveedor === 'anticipado_para_iniciar'` y `pagoProveedorEstado !== 'pagado'`, el Watchdog y M7 disparan alerta prioritaria **`PAGO_ANTICIPADO_PROVEEDOR_REQUERIDO`** (aunque el equipo ya esté en las instalaciones del proveedor).
    - `retorno_subcontratacion`: exige `fotosRetornoUrls.length >= 1` y `condicionFisica`; **NO exige** `certificadoExternoRecibido === true` para ingresar el equipo físicamente de vuelta a MJM. Si `condicionFisica === 'novedad'`, abre `EX-03` con comparativa fotográfica Salida vs. Retorno; si `certificadoExternoRecibido === false` (ej. `contra_entrega_certificado`), la OS queda retenida antes de `4_pendiente_liberacion` y M7/M0 priorizan el pago al proveedor.
    - `despacho_venta` (`REM-NNNN`, Carril A): requiere `cotizacionId` aceptada o `osId`, descuenta `stockActual` y `stockReservado` (`salida_venta_vitrina` en kardex).
    - `despacho_muestra_demo` / `retorno_muestra_demo` (`REM-NNNN`, Carril A): **sin factura ni movimiento en `erp_movimientos_caja`**. Al despachar verifica `stockDisponible >= cantidad`, suma `stockEnDemo += cantidad`, registra `salida_muestra_demo` en kardex, `fechaEstimadaRetorno` y `fotosSalidaUrls.length >= 1` (`estadoDemo = 'en_demostracion'`); si tiene `oportunidadId`, actualiza en la misma transacción `OportunidadComercial.fechaProximaAccion` a `fechaEstimadaRetorno - 2 días`. Al retornar (`fotosRetornoUrls.length >= 1`) resta `stockEnDemo -= cantidad` (`retorno_muestra_demo`) y cierra `'devuelto_conforme' | 'devuelto_novedad'`. Si se vende, vincula `cotizacionId`/`osId`, resta `stockEnDemo` y `stockActual` (`salida_venta_vitrina`), pasa a `'convertido_a_venta'` y habilita M7.
- `1_apertura | 2_programada | bloqueada_excepcion -> cancelada` (`isMjmDireccion`: `mjm_gerente | suplente mjm_admin activo | superadmin`, requiere `motivoCancelacion`).

### 3.3 Motor Determinístico Misional (`erpCore.evaluarWatchdogOperativo`) & Puente M5 → Fase 1
- **Watchdog en Tiempo Real (función pura, sin IA, ejecutada en cliente sobre los snapshots de `erpStore.js`):** (a) OS estancadas por encima del SLA de su etapa, (b) OS en `4_pendiente_liberacion`, (c) `EX-02` con retorno vencido, (d) mantenimientos sin descargo, (e) entregas retenidas por cartera, (f) desviación de costos `> umbralDesviacionCostoPct` (bifurcando causa cliente → `EX-05` vs. absorción interna), (g) reposición Kanban (`stockDisponible <= puntoReorden`), (h) sobrestock (`stockDisponible > stockMaximoEfectivo` o sin salida en `diasSobrestockSinRotacion`), (i) custodia post-liberación `> diasMaxCustodiaPostLiberacion`, (j) saturación semanal `> umbralSaturacionCapacidadPct` de `horasSemanalesCapacidadLab`, (k) patrón propio a `<= diasAvisoPatronPropioMjm` de vencer o acreditación ONAC vencida, (l) lotes Siigo con `FACTURA_EXCEDE_LIMITE_500`, (m) `despacho_muestra_demo` con `fechaEstimadaRetorno < hoyISO` en `'en_demostracion'`, (n) `EX-02` con `condicionPagoProveedor === 'anticipado_para_iniciar'` y `pagoProveedorEstado !== 'pagado'`, y (o) equipo subcontratado ya retornado con `certificadoExternoRecibido === false` por pago pendiente al proveedor. Alimenta el **Buzón Único de Gerencia** (`/dashboard/erp/gerencia`). Salida: `Array<{ codigo, severidad: 'alta'|'media'|'baja', entidad, entidadId, mensaje }>`.
- **Puente M5 → Fase 1 (`syncCertificateToClientTenant`, Cloud Function Firestore trigger `onDocumentUpdated('tenants/mjm-interno/erp_ordenes_servicio/{osId}')`, Admin SDK):**
  - Dispara cuando `before.estado !== after.estado` hacia `'5_liberada'` (o cuando `estadoPago` pasa a `'pagado_total'` estando en `5_liberada|6_entregada_cerrada`) **y** `after.clientTenantId` existe **y** `!after.requierePagoPrevioEntrega || after.estadoPago === 'pagado_total'`.
  - Por cada `erp_equipos_os` de la OS con `instrumentId` y `certificadoStoragePath`: copia el PDF a `certificates/{clientTenantId}/{instrumentId}/{fechaCertificado}.pdf` (ruta canónica de sync M5→Fase 1 autorizada en `storage.rules`; `IAVerificationLab.jsx` conserva `tenants/{tenantId}/certificates/` para cargas manuales Fase 1), genera su **URL HTTPS descargable** (`getDownloadURL` / token de descarga compatible con `<iframe src={pdfModalUrl}>` en `HojaDeVida.jsx`), actualiza `tenants/{clientTenantId}/inventario_metrologico/{instrumentId}` según el **esquema vivo de Fase 1** (append en `historial[]`, `certificado_url` con la URL HTTPS, `lastStatus`, `estado`, y `rutinas.calibracion_fecha_inicial = fechaCertificado` conservando `rutinas.calibracion_frecuencia` intacta para que `calculateNextRoutineDate` proyecte la próxima fecha; **no** escribir `ultima_calibracion` ni `proxima_calibracion`), y crea/actualiza la `activities` correspondiente (`tenantId = clientTenantId`). Escribe `certificadoUrl` (URL HTTPS) de vuelta en el equipo. Idempotente por `(osId, equipoId, fechaCertificado)`.
  - **Sin importar ESM:** la función usa `functions/dateUtils.js` (CommonJS, `module.exports = { calculateNextRoutineDate }`), espejo exacto de la función homónima de `src/utils/metrologyCore.js`; `test/dateUtilsParity.test.js` verifica paridad de resultados en ≥ 10 casos (fin de mes, bisiesto, frecuencias 1/3/6/12/24).
- **Automatización Postventa M8 (`diasAnticipacionRenovacion = 30`):** a 30 días de vencer una calibración, mantenimiento, plan o licencia, crea `erp_oportunidades` (`origen: 'aniversario_postventa'`) y encola `mail/{id}` salvo `ClienteERP.desactivarAvisoAutomatico === true`. Idempotencia: ID determinístico `postventa_{clienteId}_{instrumentId|osId}_{fechaVencimiento}`. Ejecución: Cloud Function programada `scheduledPostventaDaily` (`onSchedule('every day 06:00', timeZone: 'America/Bogota')`).

---

## 4. Seguridad (`firestore.rules` + `storage.rules`) & Atomicidad

### 4.1 Helpers nuevos en `firestore.rules` (reutilizando `isSignedIn()`, `userDocExists()`, `getUserDoc()`, `userRole()`, `userTenantId()`, `isSuperAdmin()` existentes)
```javascript
function isActiveUser() {
  return userDocExists()
    && getUserDoc().get('activo', true) != false
    && (getUserDoc().get('fechaExpiracionAcceso', null) == null
        || (getUserDoc().fechaExpiracionAcceso is int
            && getUserDoc().fechaExpiracionAcceso >= request.time.toMillis()));
}
function isMjmRole(r)     { return isActiveUser() && userTenantId() == 'mjm-interno' && userRole() == r; }
function isMjmGerente()   { return isMjmRole('mjm_gerente'); }
function isMjmAdmin()     { return isMjmRole('mjm_admin'); }
function isMjmAsistente() { return isMjmRole('mjm_asistente'); }
function isMjmApoyo()     { return isMjmRole('mjm_apoyo'); }
function isMjmContadora() { return isMjmRole('mjm_contadora'); }
function isMjmStaff()     { return isActiveUser() && userTenantId() == 'mjm-interno'
                              && userRole() in ['mjm_gerente','mjm_admin','mjm_asistente','mjm_apoyo','mjm_contadora']; }
function isSuplenteGerenteActivo() {
  return isMjmAdmin()
    && exists(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros)
    && get(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros).data.get('modoAusenciaGerente', false) == true
    && get(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros).data.get('gerenteSuplenteUid', null) == request.auth.uid
    && get(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros).data.get('suplenciaHastaEpochMs', 0) is int
    && get(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros).data.suplenciaHastaEpochMs >= request.time.toMillis();
}
function isMjmDireccion() { return isSuperAdmin() || isMjmGerente() || isSuplenteGerenteActivo(); }
function isMjmMando()     { return isSuperAdmin() || isMjmGerente() || isMjmAdmin(); }
function onlyKeys(keys)   { return request.resource.data.diff(resource.data).affectedKeys().hasOnly(keys); }
function nonNeg(f)        { return !(f in request.resource.data) || (request.resource.data[f] is number && request.resource.data[f] >= 0); }
function tenantSubsActive(t) {   // compatibilidad dual estadoSuscripcion / suscripcion_activa
  return t.get('estadoSuscripcion', null) == 'activo_saas'
    || (t.get('estadoSuscripcion', null) == null && t.get('suscripcion_activa', true) != false);
}
```
- **Regla transversal:** todo `match /tenants/mjm-interno/erp_*/{id}` se escribe dentro de `match /tenants/{tenantId}` con guarda `tenantId == 'mjm-interno'`; **cada** `allow` incluye `isSuperAdmin() ||` como primer término. Todo `create/update` exige `isReasonablePayload(80)` y `nonNeg()` para cada campo `*COP`.

### 4.2 Matriz RBAC por colección (`tenants/mjm-interno/...`)
| Colección | read | create | update | delete |
|---|---|---|---|---|
| `erp_catalogo_servicios` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` | `isMjmMando()` | `isSuperAdmin()` |
| `erp_clientes` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando() \|\| isMjmAsistente()` | `isMjmMando() \|\| isMjmAsistente()`; `isMjmContadora()` solo `onlyKeys(['sincronizadoSiigo','updatedAt'])` | `isSuperAdmin()` |
| `erp_oportunidades` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando() \|\| isMjmAsistente()` (con `estado == 'captada'`) | `isMjmDireccion()` total; `isMjmAsistente()` solo sin cambio de `estado` (`request.resource.data.estado == resource.data.estado`); `isMjmAdmin()` solo si `request.resource.data.estado == resource.data.estado` **o** `(resource.data.estado == 'captada' && request.resource.data.estado == 'calificada')` **o** `(resource.data.estado == 'calificada' && request.resource.data.estado == 'cotizada' && request.resource.data.get('cotizacionId', '') != '')` **o** `(resource.data.estado == 'cotizada' && request.resource.data.estado == 'aceptada')` **o** `(resource.data.estado in ['captada','calificada','cotizada'] && request.resource.data.estado == 'perdida' && request.resource.data.get('motivoCierrePerdida', '') != '')` | `isSuperAdmin()` |
| `erp_cotizaciones` | `isSuperAdmin() \|\| isMjmGerente() \|\| isMjmAdmin() \|\| isMjmContadora()` | `isMjmMando()` (con `estado == 'borrador'`) | `isMjmDireccion()` total; `isMjmAdmin()` solo si `resource.data.estado != 'aceptada'` **y** transición válida: (`request.resource.data.estado == resource.data.estado` \|\| `(resource.data.estado == 'borrador' && request.resource.data.estado == 'pendiente_aprobacion')` \|\| `(resource.data.estado == 'enviada' && request.resource.data.estado in ['borrador','aceptada','rechazada','vencida'])` \|\| `(resource.data.estado in ['borrador','pendiente_aprobacion'] && request.resource.data.estado == 'enviada' && exists(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros) && request.resource.data.descuentoPct <= get(/databases/$(database)/documents/tenants/mjm-interno/erp_config/parametros).data.get('umbralDescuentoSinGerenciaPct', 0) && 'hojaCosteo' in request.resource.data && request.resource.data.hojaCosteo is map && request.resource.data.hojaCosteo.get('semaforoMargen', '') == 'verde' && request.resource.data.hojaCosteo.get('modoNegociacionMacro', false) == false)`) | `isSuperAdmin()` |
| `erp_oferta_eventos` | `isSuperAdmin() \|\| isMjmStaff()` | `false` (solo Cloud Function) | `false` | `isSuperAdmin()` |
| `erp_ordenes_servicio` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` | ver §4.3 | `isSuperAdmin()` |
| `erp_equipos_os`, `erp_mantenimientos`, `erp_temperatura_lab` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando() \|\| isMjmAsistente() \|\| isMjmApoyo()` | ídem; `estadoEquipo == 'liberado'` solo `isMjmDireccion()` | `isSuperAdmin()` |
| `erp_inventario_lab` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` | `isMjmMando() \|\| isMjmAsistente() \|\| isMjmApoyo()` con `nonNeg('stockActual') && nonNeg('stockReservado') && nonNeg('stockEnDemo')` | `isSuperAdmin()` |
| `erp_movimientos_inventario` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando() \|\| isMjmAsistente() \|\| isMjmApoyo()` con `cantidad > 0` | `false` | `isSuperAdmin()` |
| `erp_remisiones_logisticas` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando() \|\| isMjmAsistente() \|\| isMjmApoyo()` (en `salida_subcontratacion`/`despacho_muestra_demo` exige `fotosSalidaUrls.size() >= 1`; en `retorno_*` exige `fotosRetornoUrls.size() >= 1`) | `isMjmMando() \|\| isMjmAsistente()` (para cerrar `estadoDemo`, adjuntar `certificadoExternoRecibido` o firma de entrega) | `isSuperAdmin()` |
| `erp_excepciones` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmStaff()` con `estado == 'abierta'` | `isMjmDireccion()` total; resto de staff `onlyKeys(['descripcion','estado','updatedAt'])` con `request.resource.data.estado in ['abierta','en_tratamiento']` (resolver/rechazar es exclusivo de Dirección) | `isSuperAdmin()` |
| `erp_hitos_os` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` | `estado == 'aprobado_cliente'` solo `isMjmDireccion()`; `'facturado'` solo `isMjmMando()`; `isMjmContadora()` `onlyKeys(['loteSiigoId','siigoFacturaNum','updatedAt'])`; resto staff `onlyKeys(['estado','evidenciaUrl','updatedAt'])` con `estado in ['pendiente','en_curso']` | `isSuperAdmin()` |
| `erp_movimientos_caja` | `isSuperAdmin() \|\| isMjmGerente() \|\| isMjmAdmin() \|\| isMjmContadora()` | ídem, con `montoEsperadoCOP > 0 && montoPagadoCOP >= 0 && montoPagadoCOP <= montoEsperadoCOP` | ídem + mismas validaciones | `isSuperAdmin()` |
| `erp_gastos_campo` | `isSuperAdmin() \|\| isMjmGerente() \|\| isMjmAdmin() \|\| isMjmContadora() \|\| (isMjmStaff() && resource.data.registradoPorUid == request.auth.uid)` | `isMjmStaff()` con `montoCOP > 0 && estado == 'registrado' && registradoPorUid == request.auth.uid` | `isSuperAdmin() \|\| isMjmGerente() \|\| isMjmAdmin() \|\| isMjmContadora()` | `isSuperAdmin()` |
| `erp_lotes_siigo` | `isSuperAdmin() \|\| isMjmGerente() \|\| isMjmAdmin() \|\| isMjmContadora()` | ídem con `cantidadFilas > 0 && cantidadFilas <= 500` | `false` | `isSuperAdmin()` |
| `erp_proveedores` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` (con `estadoAprobacion == 'aprobado'`) \|\| `(isMjmAsistente() && request.resource.data.activo == false && request.resource.data.estadoAprobacion == 'pendiente_aprobacion')` | `isMjmMando()` | `isSuperAdmin()` |
| `erp_listado_maestro` | `isSuperAdmin() \|\| isMjmStaff()` | `isMjmMando()` | `isMjmMando()` | `isSuperAdmin()` |
| `erp_actas_reunion`, `erp_simulaciones_aseguramiento` | `isMjmMando()` | `isMjmMando()` | `isMjmMando()` | `isSuperAdmin()` |
| `erp_config/{docId}` | `isSuperAdmin() \|\| isMjmStaff()` | `isSuperAdmin() \|\| isMjmGerente()` | `isSuperAdmin() \|\| isMjmGerente()` (excluye explícitamente a suplentes) | `false` |
| `erp_counters/{tipo}` | `isSuperAdmin() \|\| isMjmStaff()` | `(isMjmMando() \|\| isMjmAsistente() \|\| (isMjmApoyo() && tipo in ['REM','MANT'])) && keys().hasOnly(['prefijo','valor','updatedAt']) && valor is int && valor >= 1` | `(isMjmMando() \|\| isMjmAsistente() \|\| (isMjmApoyo() && tipo in ['REM','MANT'])) && onlyKeys(['valor','updatedAt']) && request.resource.data.valor == resource.data.valor + 1` | `false` |

> `erp_counters` excluye a `mjm_contadora`; `mjm_asistente` emite `ING`/`ENT`/`REM`, y `mjm_apoyo` solo puede incrementar `REM` (salidas/retornos físicos) y `MANT`.

### 4.3 `erp_ordenes_servicio` — `update` por rol
- `isMjmDireccion()`: todos los campos.
- `isMjmAdmin()`: `onlyKeys(['estado','estadoPrevio','motivoBloqueo','bloqueadaDesdeAt','prioridad','responsableAsignadoUid','fechaCompromiso','ordenCompraCliente','cotizacionId','pendienteLegalizacionOC','items','subtotalOSCOP','descuentoOSCOP','baseNetaOSCOP','ivaOSCOP','totalOSCOP','costoPresupuestadoCOP','requierePagoPrevioEntrega','estadoPago','siigoFacturaNum','esUrgente','esSubcontratada','proveedorId','proveedorExternoNombre','condicionPagoProveedor','pagoProveedorEstado','certificadoExternoRecibido','patronesMjmIds','observaciones','updatedAt'])` **y** (`items`/totales/`costoPresupuestadoCOP` solo modificables si `resource.data.pendienteLegalizacionOC == true`) **y** transiciones permitidas **solo**: `request.resource.data.estado == resource.data.estado` **o** `(resource.data.estado == '1_apertura' && request.resource.data.estado == '2_programada')` **o** `(resource.data.estado == '2_programada' && request.resource.data.estado == '3_en_ejecucion' && (resource.data.lineaNegocio != 'mantenimiento' || request.resource.data.descargoMantenimientoFirmado == true))` **o** `(resource.data.estado == '3_en_ejecucion' && request.resource.data.estado == '4_pendiente_liberacion' && (resource.data.esSubcontratada != true || request.resource.data.certificadoExternoRecibido == true))` **o** `(resource.data.estado in ['2_programada','3_en_ejecucion','4_pendiente_liberacion'] && request.resource.data.estado == 'bloqueada_excepcion')` **o** `(resource.data.estado == '5_liberada' && request.resource.data.estado == '6_entregada_cerrada' && (!resource.data.requierePagoPrevioEntrega || request.resource.data.estadoPago == 'pagado_total'))` (prohíbe `'5_liberada'`, `'cancelada'`, salir de `'bloqueada_excepcion'` y reapertura `EX-04` desde `'5_liberada'`/`'6_entregada_cerrada'`).
- `isMjmAsistente()`: `onlyKeys(['descargoMantenimientoFirmado','descargoUrl','firmaIngresoUrl','firmaEntregaUrl','actaIngresoNum','entregaFisicaAt','entregaDocumentalAt','actaEntregaNum','certificadoExternoRecibido','estado','estadoPrevio','motivoBloqueo','bloqueadaDesdeAt','updatedAt'])` con transiciones permitidas **solo**: (`resource.data.estado == '2_programada' && request.resource.data.estado == '3_en_ejecucion' && (resource.data.lineaNegocio != 'mantenimiento' || request.resource.data.descargoMantenimientoFirmado == true)`), (`'3_en_ejecucion' -> '4_pendiente_liberacion'` si `resource.data.esSubcontratada != true || request.resource.data.certificadoExternoRecibido == true`), (`resource.data.estado in ['2_programada','3_en_ejecucion','4_pendiente_liberacion'] && request.resource.data.estado == 'bloqueada_excepcion'`), (`'5_liberada' -> '6_entregada_cerrada'` con `!resource.data.requierePagoPrevioEntrega || resource.data.estadoPago == 'pagado_total'`) o sin cambio de `estado`. Nunca `'5_liberada'` como destino desde otro estado.
- `isMjmApoyo()`: `onlyKeys(['ejecutadoPorUid','estado','estadoPrevio','motivoBloqueo','bloqueadaDesdeAt','observaciones','updatedAt'])` con transiciones **solo**: (`'2_programada' -> '3_en_ejecucion'` si `resource.data.lineaNegocio != 'mantenimiento' || resource.data.descargoMantenimientoFirmado == true`), (`'3_en_ejecucion' -> '4_pendiente_liberacion'` si `resource.data.esSubcontratada != true || resource.data.certificadoExternoRecibido == true`), (`['2_programada','3_en_ejecucion','4_pendiente_liberacion'] -> 'bloqueada_excepcion'`) o sin cambio de `estado`; `ejecutadoPorUid == request.auth.uid` cuando se escribe.
- `isMjmContadora()`: `onlyKeys(['loteSiigoId','siigoFacturaNum','estadoPago','pagoProveedorEstado','updatedAt'])` (sellado M7.2 y conciliación de cobro/pago a proveedor; `estadoPago` solo hacia `'parcial' | 'pagado_total'`).
- La validación de competencias (`COMPETENCIA_NO_REGISTRADA`) y patrones vigentes vive en `erpCore.canTransitionOS` (UI + servicio); las reglas cubren las compuertas de rol/estado/descargo/pago.

### 4.4 Colecciones raíz y Fase 1 (cambios aditivos, sin regresión para tenants externos)
- **`tenants/{tenantId}`:** `read`: `isSuperAdmin() || isMjmGerente() || isMjmAdmin()` → todos los tenants; `isMjmStaff()` → solo `tenantId == 'mjm-interno'`; usuarios externos → `belongsToTenant(tenantId) && tenantSubsActive(resource.data)`; `sandboxdemo` conserva solo lectura. `create`/`delete`: exclusivo `isSuperAdmin()` (Shadow Tenants se crean solo vía `createShadowTenant` Admin SDK). `update`: `isSuperAdmin() || (isMjmGerente() && tenantId != 'mjm-interno' && resource.data.get('estadoSuscripcion', null) == 'gestion_interna_mjm' && request.resource.data.estadoSuscripcion in ['gestion_interna_mjm', 'activo_saas'] && onlyKeys(['estadoSuscripcion','suscripcion_activa','features','updatedAt']))` (excluye explícitamente suplentes y protege cualquier tenant `'activo_saas'`).
- **`tenants/{tenantId}/inventario_metrologico/{id}`:** read existente + `isMjmMando()`; write existente + `isMjmMando()` cuando `tenantId == 'mjm-interno' || get(/databases/$(database)/documents/tenants/$(tenantId)).data.get('estadoSuscripcion', null) == 'gestion_interna_mjm'`.
- **`activities/{id}`:** read existente + `isMjmMando()`; write existente + `isMjmMando()` cuando el tenant del doc es `'gestion_interna_mjm'` (mismo patrón `get()`).
- **`chatbot_submissions/{id}`:** read/update existente + `isMjmGerente() || isMjmAdmin() || isMjmAsistente()`.
- **`mail/{id}`:** create existente + `(isMjmGerente() || isMjmAdmin() || isMjmAsistente())` con `isReasonablePayload(30)` (`firestore.rules:271`) y exigiendo `tenantId` válido (`RED-15`): `request.resource.data.tenantId == userTenantId()` **o** (para `isMjmMando()`) `get(/databases/$(database)/documents/tenants/$(request.resource.data.tenantId)).data.get('estadoSuscripcion', null) == 'gestion_interna_mjm'`.
- **`usuarios/{uid}`:** read existente + `(isMjmGerente() || isMjmAdmin()) && resource.data.tenantId == 'mjm-interno'`; update por jerarquía estricta sobre `resource.data.tenantId == 'mjm-interno' && onlyKeys(['activo','fechaExpiracionAcceso','competenciasMagnitudes','updatedAt'])`: `isMjmGerente()` solo sobre `resource.data.rol in ['mjm_admin','mjm_asistente','mjm_apoyo','mjm_contadora']`; `isMjmAdmin()` solo sobre `resource.data.rol in ['mjm_asistente','mjm_apoyo','mjm_contadora']` (nunca puede modificar ni desactivar a `mjm_gerente`, otro `mjm_admin` ni `superadmin`; `rol`, `tenantId` e `isSuperAdmin` solo cambian vía `provisionErpUser`). El propio usuario mantiene lectura de su doc.
- **Subcolecciones Fase 1 para externos:** `inventario_metrologico`, `activities`, etc. exigen además `tenantSubsActive(...)` e `isActiveUser()` para usuarios externos (no-superadmin).
- **Caja Negra (`system_telemetry_errors/{id}`, `REF-TELEMETRIA-SENTRY-FORENSE-GEMBA`):** `create` autenticado con `isActiveUser() && isReasonablePayload(30) && userIdOrStation == request.auth.uid`; `read` exclusivo `isSuperAdmin() || isMjmGerente()`; `update, delete: false`. Motor headless en `src/utils/gembaBlackBox.js` + `src/components/GembaErrorBoundary.jsx` (`test/gembaBlackBox.test.js`).
- **`login()`/`initializeAuth()`:** la denegación por `activo == false` o expiración se evalúa también en cliente y fuerza `signOut()`.

### 4.5 `storage.rules` (Custom Claims sincronizados por `provisionErpUser`)
```javascript
function claims()       { return request.auth.token; }
function isMjmStaffS()  { return request.auth != null && claims().tenantId == 'mjm-interno'
                            && claims().activo != false
                            && claims().rol in ['mjm_gerente','mjm_admin','mjm_asistente','mjm_apoyo','mjm_contadora']; }
function isMandoS()     { return request.auth != null && (claims().isSuperAdmin == true
                            || (claims().tenantId == 'mjm-interno' && claims().rol in ['mjm_gerente','mjm_admin'])); }
function okFile()       { return request.resource.size < 10 * 1024 * 1024
                            && request.resource.contentType.matches('application/pdf|image/(jpeg|png|webp)'); }

match /tenants/mjm-interno/erp/{area}/{docId}/{file} {   // area in equipos|mantenimientos|firmas|certificados|gastos|evidencias|listado|logistica|aceptaciones
  allow read:   if claims().isSuperAdmin == true || isMjmStaffS();
  allow create: if (claims().isSuperAdmin == true || isMjmStaffS()) && okFile();
  allow update, delete: if claims().isSuperAdmin == true;   // evidencias inmutables
}
match /tenants/mjm-interno/{sub}/{allPaths=**} {   // Patrones Propios MJM en Fase 1 (Inventario/ClosureModal/IAVerificationLab)
  allow read:  if claims().isSuperAdmin == true || isMjmStaffS();
  allow write: if isMandoS() && sub in ['instrumentos', 'actividades', 'certificates'] && okFile();
}
match /certificates/{tenantId}/{allPaths=**} {   // destino sync M5 -> Fase 1 + cargas manuales SaaS (mantiene patrón compatible con tests standalone)
  allow read:  if request.auth != null && (claims().tenantId == tenantId || claims().isSuperAdmin == true || isMandoS());
  allow write: if (request.auth != null && (claims().tenantId == tenantId || claims().isSuperAdmin == true || isMandoS())) && okFile();
}
```
- La regla genérica existente `match /tenants/{tenantId}/{allPaths=**}` restringe escritura en `mjm-interno` (solo vía las reglas explícitas anteriores) y permite a `isMandoS()` leer/escribir cargas de Shadow Tenants (`tenants/{clientTenantId}/...` mientras `isMandoS()` opere desde `switchShadowTenant`, o vía Signed URL), cerrando **`RED-04`** restringiendo `write` en `sandboxdemo` y `sandbox-guest-001` exclusivamente a `isSuperAdmin`.
- **Custom Claims & `isSuperAdmin()`:** `provisionErpUser` fija `{ tenantId, rol, isSuperAdmin, activo }`; `revokeUserSession` fija `activo: false`, `isSuperAdmin: false` y `rol: 'revocado'` tanto en claims como en `usuarios/{uid}` y llama `revokeRefreshTokens(uid)` (neutralizando también a cualquier superadmin desactivado aunque `isSuperAdmin()` de Fase 1 no invoque `isActiveUser()`). La UI fuerza `getIdToken(true)` tras cambios de rol.

### 4.6 Rutas públicas (sin login, solo vía Cloud Functions `onCall`/`onRequest`)
- **`getPublicOfferAndRecordEvent({ token, tipoEvento, deviceFingerprintHash })`:** busca `erp_cotizaciones` por `tokenPublicoOferta` (índice simple), rechaza si `estado != 'enviada'` o vencida, registra `erp_oferta_eventos` (rate-limit: máx. 1 evento por `(cotizacionId, deviceFingerprintHash, tipoEvento)` cada 10 min para `apertura` y `descarga_pdf`, respaldado por índice compuesto en `firestore.indexes.json`), incrementa contadores en la cotización y retorna proyección sanitizada (`consecutivo`, `versionActual`, `clienteNombre`, `items` sin `costoEstimadoCOP`, totales, `validezDias`, `condicionesPago`) — **nunca** `hojaCosteo`.
- **`uploadPublicQuoteAcceptance({ token, fileBase64, contentType, nombreFirmante })` (`B-07`):** valida token y estado `enviada`, `application/pdf | image/jpeg | image/png`. Para no exceder el límite duro HTTP de **10 MiB** en Cloud Functions v2 (`base64` suma ~33%), fija tope **`<= 7 MB`** reales si viaja en `fileBase64` `onCall` (recomendado: emitir **Signed Upload URL** de Cloud Storage si se requieren adjuntos hasta `10 MB`). Guarda en `tenants/mjm-interno/erp/aceptaciones/{cotizacionId}/{ts}`, fija `aceptacionDocumentoUrl`, registra evento `aceptacion_oc` y crea una entrada en el Buzón M0 (la transición a `aceptada` la confirma `mjm_admin | mjm_gerente`).
- **`getPublicOsStatus({ token })`:** retorna `{ consecutivoOS, clienteNombre, lineaNegocio, estado, fechaCompromiso, requierePagoPrevioEntrega, estadoPago, puedeDescargar, equipos }`, donde cada equipo incluye `certificadoUrl` (URL tokenizada de Storage) **solo** si `estado in ['5_liberada', '6_entregada_cerrada'] && (!requierePagoPrevioEntrega || estadoPago == 'pagado_total')`; en otro caso `null`.
- Tokens: ≥ 32 bytes `crypto.randomBytes`, base64url; índices de campo único sobre `tokenPublicoOferta` y `tokenPublicoEstado`.

---

## 5. Arquitectura de Módulos, Rutas, Cloud Functions & Migración AppSheet

### 5.1 Rutas `/dashboard/erp/*` (lazy en `src/App.jsx`, envueltas en `<FeatureRoute feature="erp_mjm" />` + nuevo `<RoleRoute allowedRoles={[...]} />`)
`<RoleRoute>` (nuevo, `src/components/RoleRoute.jsx`): lee `user.rol`, `user.isSuperAdmin` e `isSuplenteGerenteActivo` (derivado en `authStore` desde `erp_config/parametros` cuando `modoAusenciaGerente === true`, `gerenteSuplenteUid === user.id` y `suplenciaHastaEpochMs >= Date.now()`); `superadmin` siempre pasa; cuando `isSuplenteGerenteActivo === true` habilita `/dashboard/erp/gerencia` y `/dashboard/erp/liberacion` para ese `mjm_admin`; si el rol no está en `allowedRoles` redirige a la ruta de aterrizaje del rol (§1.1).

| Ruta | Componente | `allowedRoles` (además de `superadmin`) |
|---|---|---|
| `/dashboard/erp/gerencia` | `ErpBuzonGerencia.jsx` (M0) | `mjm_gerente` (+ `mjm_admin` si `isSuplenteGerenteActivo`) |
| `/dashboard/erp/comercial` | `ErpComercial.jsx` (M1 + clientes + revocación) | `mjm_gerente`, `mjm_admin`, `mjm_asistente` |
| `/dashboard/erp/cotizador` | `ErpCotizador.jsx` (M2.0 + M2) | `mjm_gerente`, `mjm_admin` |
| `/dashboard/erp/catalogo` | `ErpCatalogo.jsx` (Padre→Hijo + IPC) | `mjm_gerente`, `mjm_admin` |
| `/dashboard/erp/ordenes` | `ErpOrdenes.jsx` (M3 Kanban + Cronograma) | los 5 `mjm_*` (contadora solo lectura) |
| `/dashboard/erp/laboratorio` | `ErpLaboratorio.jsx` (M4 + **M4.1 Recepción, Subcontratación y Despachos** + inventario dual + proveedores + patrones) | `mjm_gerente`, `mjm_admin`, `mjm_asistente`, `mjm_apoyo` |
| `/dashboard/erp/liberacion` | `ErpLiberacion.jsx` (M5 firma digital) | `mjm_gerente` (+ `mjm_admin` si `isSuplenteGerenteActivo`) |
| `/dashboard/erp/proyectos` | `ErpProyectosHitos.jsx` (M6) | `mjm_gerente`, `mjm_admin`, `mjm_asistente`, `mjm_apoyo` |
| `/dashboard/erp/tesoreria` | `ErpTesoreria.jsx` (M7 + M7.2) | `mjm_gerente`, `mjm_admin`, `mjm_contadora` |
| `/dashboard/erp/gastos` | `ErpGastosCampo.jsx` (M7.3 móvil) | los 5 `mjm_*` |
| `/dashboard/erp/indicadores` | `ErpIndicadores.jsx` (M9 KPIs + Listado Maestro + Modo Reunión + Ausencia) | `mjm_gerente`, `mjm_admin` |
| `/dashboard/erp/cronograma-global` | `ErpCronogramaGlobal.jsx` (M8) | `mjm_gerente`, `mjm_admin` |
| `/dashboard/erp/simulador-aseguramiento` | `ErpSimuladorAseguramiento.jsx` (M8) | `mjm_gerente`, `mjm_admin` |

- **Rutas públicas** (fuera de `DashboardLayout`, sin `PrivateRoute`): `/oferta/:token` → `OfertaPublicaCliente.jsx`; `/estado/:token` → `EstadoPublicoOS.jsx`. Ambas consumen solo las Cloud Functions de §4.6.
- `firebase.json` → `hosting.rewrites` ya enruta `**` a `index.html`; no requiere cambios para rutas SPA.

### 5.2 Cloud Functions (`functions/`, Node 22, CommonJS, `firebase-functions` v2, `B-01`)
- `functions/package.json`: conserva `"engines": { "node": "22" }` (Node 20 fue decomisado por GCP el `2026-10-30`) y `firebase.json` conserva el formato arreglo `"functions": [{ "source": "functions", "codebase": "default" }]`.
- **`functions/index.js` vigente:** ya implementa `analyzeMetrologyCertificate` (v2 `onCall`, `gemini-2.5-flash`/`gemini-2.0-flash`, Secret `GEMINI_API_KEY`); debe **conservarse intacta** y únicamente añadir `'mjm_gerente'` y `'mjm_admin'` a `ALLOWED_ROLES` (tanto en `functions/index.js` como en `ALLOWED_IA_ROLES` de `src/pages/dashboard/IAVerificationLab.jsx`).
- Funciones nuevas: `provisionErpUser` (onCall), `revokeUserSession` (onCall), `createShadowTenant` (onCall, autorizada para `superadmin | mjm_gerente | mjm_admin`, crea `tenants/{slug}` con `estadoSuscripcion: 'gestion_interna_mjm'`, `suscripcion_activa: false`, manteniendo `tenants` cerrado a `create` desde navegador), `syncCertificateToClientTenant` (onDocumentUpdated), `getPublicOfferAndRecordEvent` (onCall), `uploadPublicQuoteAcceptance` (onCall), `getPublicOsStatus` (onCall), `scheduledPostventaDaily` (onSchedule). Módulos auxiliares: `functions/dateUtils.js`, `functions/authz.js` (verificación de rol vía `usuarios/{uid}` + claims).

### 5.3 Script de Migración (`scripts/migrate_appsheet_erp.mjs`)
Lee CSV/JSON exportados de AppSheet (`Empresas`, `Servicios`, `Accesorios`, `Mantenimientos`, `inventario`, `Temperatura Laboratorios`), valida en JS puro, deduplica clientes por `nit` normalizado, preserva `consecutivoOS` y fija `erp_counters/OS.valor = max(consecutivo histórico)` (el siguiente consecutivo emitido será `max + 1`). Modo `--dry-run` obligatorio antes de escribir; usa Admin SDK con credencial local de servicio (nunca desde el navegador).

---

## 6. Plan de Verificación & Criterios de Aceptación (Gherkin)

- **Escenario 1 (Línea sin equipo):** *Given* una `CotizacionMJM` aceptada de `capacitacion` *When* se convierte a `OrdenServicioMJM` *Then* `requiereIngresoEquipo === false` y avanza a `6_entregada_cerrada` sin `erp_equipos_os`.
- **Escenario 2 (Compuerta Mantenimiento):** *Given* OS `mantenimiento` en `2_programada` con `descargoMantenimientoFirmado === false` *When* pasa a `3_en_ejecucion` *Then* `canTransitionOS()` → `{ allowed: false, reason: 'DESCARGO_REQUERIDO' }` y `firestore.rules` deniega a `mjm_asistente`/`mjm_apoyo`.
- **Escenario 3 (Liberación Exclusiva Gerente):** *Given* OS en `4_pendiente_liberacion` y rol `mjm_admin`, `mjm_asistente` o `mjm_apoyo` *When* intenta `5_liberada` *Then* `canTransitionOS()` y `firestore.rules` rechazan.
- **Escenario 4 (Entrega Contra Pago):** *Given* OS en `5_liberada` con `requierePagoPrevioEntrega === true` y `estadoPago !== 'pagado_total'` *When* `mjm_asistente` intenta cerrar *Then* `PAGO_PENDIENTE_CONTRA_ENTREGA`, regla deniega y `getPublicOsStatus` retorna `certificadoDownloadUrl: null`.
- **Escenario 5 (Totales & Margen, plazo 0):** *Given* `subtotalCOP = 1000000`, `descuentoPct = 10`, `ivaPct = 19`, `costoTotalCOP = 450000`, `plazoPagoDias = 0` *Then* `baseNetaCOP = 900000`, `ivaCOP = 171000`, `totalCOP = 1071000`, `margenEstimadoPct = 50`; y un `ingreso_factura` de `1071000` con `montoPagadoCOP = 500000` → `saldoPendienteCOP = 571000`, `estado = 'parcial'`.
- **Escenario 5b (Impacto de plazo):** mismo caso con `credito_60` y `tasaFinancieraMensualPct = 1.5` → `costoFinancieroPlazoCOP = 27000`, `margenEstimadoPct = 47`.
- **Escenario 5c (Guarda precio sugerido):** `margenObjetivoLineaPct = 98`, `credito_60`, tasa `1.5` → `{ error: 'MARGEN_MAS_PLAZO_EXCEDE_100', precioSugeridoObjetivoCOP: null }`.
- **Escenario 6 (Aislamiento Multi-Tenant):** *Given* un usuario de `armada-piloto` o `sandboxdemo` *When* consulta `tenants/mjm-interno/erp_ordenes_servicio` *Then* `PERMISSION_DENIED`.
- **Escenario 7 (Usuario revocado):** *Given* `usuarios/{uid}.activo = false` *When* lee cualquier `erp_*` *Then* `PERMISSION_DENIED` y la UI ejecuta `signOut()`.
- **Escenario 8 (Siigo 500 filas):** *Given* 3 facturas de 200, 200 y 150 líneas *When* `generarLotesSiigo` *Then* 2 lotes (`400`, `150`) sin partir facturas; una factura de 501 líneas → `FACTURA_EXCEDE_LIMITE_500`.
- **Escenario 9 (Idempotencia Siigo):** *Given* una OS con `loteSiigoId` *When* se genera otro corte *Then* no se incluye.
- **Escenario 10 (IPC):** padre `100000`, hijo herencia `-20%`, hijo precio fijo `50000`, hijo congelado `70000`, IPC `5%` → padre `105000`, hijos `84000`, `52500`, `70000`.
- **Escenario 11 (EX-04):** reabrir OS `6_entregada_cerrada` → `reprocesosCount + 1`, campos de liberación/entrega en `null`, equipos `'en_proceso'`.
- **Escenario 12 (P90):** `ct = [10,20,30,40,50,60,70,80,90,100]` → promedio `55`, `p90 = 90`.
- **Escenario 13 (Retorno Subcontratado sin Certificado):** *Given* OS `EX-02` con `condicionPagoProveedor = 'contra_entrega_certificado'` y `salida_subcontratacion` registrada *When* regresa físicamente con `fotosRetornoUrls` (`certificadoExternoRecibido = false`) *Then* se acepta el `retorno_subcontratacion`, Watchdog genera alerta de pago pendiente en M7/M0 y `3_en_ejecucion -> 4_pendiente_liberacion` permanece bloqueada (`CERTIFICADO_PROVEEDOR_PENDIENTE`) hasta pagar y adjuntar certificado.
- **Escenario 14 (Muestra / Demostración sin Factura):** *Given* `ItemInventarioLab` con `stockActual = 5`, `stockReservado = 1`, `stockEnDemo = 0` (`stockDisponible = 4`) *When* se emite `despacho_muestra_demo` por `2` unidades con foto *Then* `stockEnDemo = 2`, `stockDisponible = 2`, `stockActual` sigue en `5` y no se crea `MovimientoCajaMJM`; al convertirse a venta luego, `stockEnDemo = 0` y `stockActual = 3`.
- **Validación mínima por entrega:** `npm test` (incluye `test/erpCore.test.js`, `test/erpSimulador.test.js`, `test/dateUtilsParity.test.js`), `npm run build`, `firebase deploy --only firestore:rules,storage --dry-run` y pruebas de reglas con `@firebase/rules-unit-testing` + emulador (dependencia **devDependency** autorizada) con exit `0`.

---

## 7. Mapeo Exacto de Migración AppSheet → Firestore (`scripts/migrate_appsheet_erp.mjs`)

Basado en la inspección directa de la app **Asesorías Integrales MJM (v1.000132)**:

| Tabla AppSheet | Campos Clave Origen | Colección Destino (`tenants/mjm-interno/`) | Regla de Transformación / Deduplicación |
|---|---|---|---|
| `Empresas` | `ID`, `EMPRESA SOLICITANTE`, `SIGLAS`, `NIT`, `Solicitado por (Nombre)`, `Cargo`, `Dirección`, `Ciudad / País`, `Correo Electronico`, `Telefono`, `Celular` | `erp_clientes/{id}` | Deduplicar por `nit` normalizado (sin puntos/guion/DV); `Celular` → `whatsappE164` si cumple `^\+[1-9]\d{1,14}$` (anteponer `+57` a móviles de 10 dígitos), si no → `telefono` + advertencia; `perfilFiscalCompleto = false`, `tipoRelacion = 'efectivo'`, `origenMigracion = 'appsheet'`. |
| `Servicios` (cabecera por `OS`) | `OS`, `EMPRESA SOLICITANTE`, `Fecha solicitud`, `Subcontratación`, `Cotización`, `Factura`, `Orden de compra`, `Tipo de servicio`, `Estado del servicio` | `erp_ordenes_servicio/{id}` | Agrupar por `OS`; `No iniciado → 1_apertura`, `En Proceso → 3_en_ejecucion`, `Novedad → bloqueada_excepcion` (`estadoPrevio = '3_en_ejecucion'`, `motivoBloqueo = 'equipo_no_conforme'`), `Terminado` + `Fecha de salida → 6_entregada_cerrada`, `Terminado` sin salida `→ 5_liberada`. `items = []`, totales `0`, `estadoPago = Factura ? 'pagado_total' : 'pendiente'`, `loteSiigoId = 'MIGRADO_APPSHEET'` (excluye histórico del exportador). `erp_counters/OS.valor = max(OS)`. |
| `Servicios` (detalle) + `Accesorios` | `Equipo`, `Magnitud`, `Marca`, `Modelo`, `Serial`, `Codigo interno`, `Rango del equipo`, `Método`, `Uso o Aplicación`, `N. etiqueta`, `Fecha de Entrada`, `Calibrado / Verificado por`, `Fecha certificado`, `Ubicación certificado`, `Aviso aniversario`, `foto`, `FOTO SERIAL`, `FOTO NOVEDAD`, `foto observaciones` | `erp_equipos_os/{id}` | Vincular a `osId`; `Related Accesorios → accesorios[]`; URLs de fotos conservadas; `Ubicación certificado → certificadoStoragePath` solo si es ruta Storage, si no se guarda en `observaciones`. |
| `Mantenimientos` | `Etiqueta`, `OS`, `Equipo`, `Serial`, `Fecha de ejecución`, `Responsable`, `Estado`, `TIPO DE MANTENIMIENTO`, `Observaciones / Diagnóstico del Laboratorio`, `FOTO 1..8` | `erp_mantenimientos/{id}` | Vincular por `OS`; `FOTO 1..8 → fotosUrls[]`; `erp_counters/MANT.valor = max`. |
| `inventario` | Código (`MTM-T-222`), stock, descripción | `erp_inventario_lab/{id}` | `stockActual = Math.max(0, Number(stock) || 0)`, `categoriaPropia = 'repuesto_insumo'`, `politicaReposicion = 'bajo_pedido'` hasta parametrizar. |
| `Temperatura Laboratorios` | `ID`, `Hora`, `Temperatura`, `Humedad` | `erp_temperatura_lab/{id}` | `Hora → ISO-8601 -05:00`; `temperaturaC`, `humedadRelativaPct`. |

---

## 8. Contratos de Capa de Datos (`erpService.js` & `erpStore.js`)

### 8.1 Limpieza de Suscripciones (`Zero Bleeding`)
- `erpStore.js` registra todos sus `onSnapshot` mediante `registerCleanup(fn)` de `authStore.js`; `switchTenant()` y `logout()` cancelan listeners y vacían el estado.
- Los listeners de `erp_cotizaciones` y `erp_movimientos_caja` solo se abren si el rol tiene lectura (evita `PERMISSION_DENIED` en `mjm_asistente`/`mjm_apoyo`).

### 8.2 Operación Atómica de Consecutivos & Conversión Cotización → OS
```javascript
// Patrón obligatorio en erpService.js (runTransaction):
// 1. Leer tenants/mjm-interno/erp_counters/{tipo}   // tipo in 'COT'|'OS'|'ING'|'ENT'|'MANT'|'REM'
// 2. Si no existe: create { prefijo: tipo, valor: 1, updatedAt } -> consecutivo = 1
//    Si existe:    nuevoValor = snap.data().valor + 1 -> update { valor: nuevoValor, updatedAt }
// 3. Formatear:
//    COT: `COT-${year}-${String(valor).padStart(4, '0')}`   // contador COT es global (no se reinicia por año)
//    OS:  `OS-${String(valor).padStart(4, '0')}`
//    ING/ENT/MANT/REM: `${tipo}-${String(valor).padStart(4, '0')}`
// 4. Escribir el documento nuevo en la misma transacción.
// Conversión aceptada -> OS: en UNA transacción: counter OS++, crear OS (items/totales/costoPresupuestadoCOP/condicionesPago/
//   plazoPagoDias/requierePagoPrevioEntrega/clientTenantId copiados), actualizar cotización (osId) y oportunidad (osId, estado 'aceptada'),
//   crear ingreso_factura proyectado (fechaEsperada = fechaCompromiso + plazoPagoDias) y generar tokenPublicoEstado.
```

---

## 9. Controles Específicos por Línea de Negocio & Formatos Imprimibles (`react-to-print`)

| Línea de Negocio | `requiereIngresoEquipo` | Entregable & Control Específico |
|---|---|---|
| `calibracion` | `true` | Certificado + etiqueta Brother (si aplica); `patronesMjmIds` obligatorio; liberación exclusiva `mjm_gerente`. |
| `verificacion` | `true` | Informe de verificación + etiqueta; criterio de aceptación definido; `patronesMjmIds` obligatorio. |
| `mantenimiento` | `true` | Informe (`ESTADO INICIAL`, `MANTENIMIENTO`, `CONCLUSIÓN`); **bloqueado sin `descargoMantenimientoFirmado`**. |
| `asesoria_consultoria` | `false` | Informe diagnóstico, recomendaciones y acta de validación (hitos M6). |
| `planes_aseguramiento` | `false` | Plan, inventario, procedimientos y evidencias por hito; sin soportes → "No disponible". |
| `capacitacion` | `false` | Asistencia, material y certificado de asistencia; firma `mjm_gerente`. |
| `software_saas` | `false` | Accesos (activación de Shadow Tenant en 1 clic), guía y acta de puesta en marcha. |
| `suministros_industriales` | `false` | Remisión, evidencia de entrega, manuales y garantía; descuenta Carril A. |

**Formatos imprimibles (`@media print` carta, sin `overflow: hidden`):** (1) Cotización comercial (`ErpCotizador.jsx`, sin costos Capa 1); (2) Acta de Ingreso & `F-MJM-004` (color: **Naranja** Calibración, **Azul** Verificación, **Amarillo** Mantenimiento); (3) Acta de Entrega (solo `5_liberada`/`6_entregada_cerrada` respetando contra pago); (4) Informe de Mantenimiento (≤ 8 fotos); (5) Dossier Comercial de Ahorro 5 años (`ErpSimuladorAseguramiento.jsx`); (6) Acta de Reunión L/V.

---

## 10. Plan de Ejecución por Sprints (Hitos para el Desarrollador Principal)

| Hito | Entregables Exactos | Criterio de Cierre |
|---|---|---|
| **Hito 1: Núcleo Puro, Seguridad & Identidad** | `src/utils/erpCore.js` (§3.1–§3.3 completas), `test/erpCore.test.js` (Escenarios 1–12), `firestore.rules` (§4.1–§4.4, incluye `isSuplenteGerenteActivo` acotado a `mjm_admin` + `tenants` update acotado + calificación `mjm_admin`), `storage.rules` (§4.5, incluye `aceptaciones`, Patrones Propios `mjm-interno`, Shadow Tenants y cierre `RED-04`), `firestore.indexes.json` (`activities` ×2 + tokens), `authStore.js` (roles `mjm_*`, `switchShadowTenant`, `isSuplenteGerenteActivo`, `activo`/expiración, dual suscripción, `fail-closed` global para no-SuperAdmin, sin emails quemados), `Login.jsx` (aterrizaje por rol), `DashboardLayout.jsx` (extraer menú ERP y conmutador Shadow Tenant para Thin UI, badges, breadcrumbs ruta completa), `App.jsx` (`FeatureRoute` + `RoleRoute`), `src/components/RoleRoute.jsx`, `src/components/erp/ProcessTooltip.jsx`, `src/components/erp/ModuleProcessGuide.jsx`, `src/utils/erpGuides.js`, `IAVerificationLab.jsx` (`ALLOWED_IA_ROLES` + `mjm_gerente`/`mjm_admin`), `Settings.jsx` (sync dual suscripción + `provisionErpUser`, solo `isSuperAdmin`). Cloud Functions `provisionErpUser` (jerarquía estricta), `revokeUserSession`, `createShadowTenant` (validación slugs + `.create()` atómico), `functions/authz.js`; mantener `functions/package.json` **Node 22**, `firebase.json` en arreglo `functions[]` y `analyzeMetrologyCertificate` (+ roles `mjm_gerente`/`mjm_admin`). Tenant `mjm-interno` + `erp_config/parametros` sembrados. | `npm test` 100% PASS; pruebas de reglas en emulador (Escenarios 3, 4, 6, 7); `firebase deploy --only firestore:rules,storage --dry-run` exit 0; clientes Fase 1 sin regresión (`test/metrology|panol|biComando|certificateEval`). |
| **Hito 2: Comercial, Catálogo, Costeo, Cotizador & Ofertas** | `src/services/erpService.js` (`runTransaction`), `src/store/erpStore.js`, `ErpComercial.jsx`, `ErpCatalogo.jsx`, `ErpCotizador.jsx` (M2.0 + versiones + PDF), `ErpBuzonGerencia.jsx` (M0 v1), `OfertaPublicaCliente.jsx`; Cloud Functions `getPublicOfferAndRecordEvent`, `uploadPublicQuoteAcceptance`. | Flujo `Lead → Costeo → Cotización v1→v2 → Envío → Apertura → Aceptación → OS` atómico; Escenarios 5, 5b, 5c, 10; `npm run build` exit 0. |
| **Hito 3: OS, Laboratorio, Logística M4.1, Liberación & Puente Fase 1** | `ErpOrdenes.jsx` (Kanban + Cronograma + EX-01..05), `ErpLaboratorio.jsx` (M4 + **M4.1 Recepción/Subcontratación con fotos/Despachos venta y muestras demo**, `erp_remisiones_logisticas`, mantenimientos, temperatura, proveedores con condición de pago, patrones, inventario dual `stockEnDemo`, impresiones), `ErpLiberacion.jsx`, `ErpProyectosHitos.jsx` (M6), `EstadoPublicoOS.jsx`; Cloud Functions `syncCertificateToClientTenant`, `getPublicOsStatus`, `functions/dateUtils.js` + `test/dateUtilsParity.test.js`. | Compuertas descargo / competencia / patrones / contra pago / fotos subcontratación verificadas; Escenarios 11, 13, 14; sync a Shadow Tenant probado en emulador. |
| **Hito 4: Tesorería, Siigo, Gastos & Migración** | `ErpTesoreria.jsx` (M7 + M7.2), `ErpGastosCampo.jsx` (M7.3), `generarLotesSiigo` + plantilla validada con Contadora, `scripts/migrate_appsheet_erp.mjs` (`--dry-run`). | Escenarios 8, 9; migración en seco sin errores; archivos aceptados por Siigo en ambiente de prueba. |
| **Hito 5: Postventa, Simulador, KPIs & Dirección** | `ErpCronogramaGlobal.jsx`, `ErpSimuladorAseguramiento.jsx` + `src/utils/erpSimuladorAseguramiento.js` + `test/erpSimulador.test.js`, `ErpIndicadores.jsx` (Margen Real, Ciclo, 5 KPIs, Listado Maestro, Modo Reunión, Ausencia), Cloud Function `scheduledPostventaDaily`. | Escenario 12; Dossier imprimible; auditoría `tirano` + Goldfish Modo 2 (Drift Check) `🟢`. |

---

## 11. Matriz de Ensamble Lego (Solo Lógica de Procesos — Arsenal Global + `frufresco`)

> **Restricción absoluta:** Se porta **únicamente** lógica determinista pura en **JavaScript ES Modules + JSDoc** (o CommonJS en `functions/`). Prohibido importar Next.js, Supabase, TypeScript o cualquier diseño visual/UI de `frufresco` o Stitch.

| Módulo Fase 2 | Origen de Refacción | Lógica Pura Portable (SÍ entra) | Lógica / Dependencia Vetada (NO entra) |
|---|---|---|---|
| **M1 CRM & Leads** | `frufresco`: `storefrontContracts.ts`, `ClientsModule.tsx` | Validación de payload de lead, normalización telefónica colombiana a E.164 (`+57...`), `splitContactName` y flujo lógico Prospecto → Cliente Formal con Perfil Fiscal DIAN en `runTransaction` Firestore. | `NextResponse`, `@supabase/supabase-js`, UI `adminTheme` y estados `new\|contacted\|converted\|rejected` (usar `EstadoOportunidad`). |
| **M2 Cotizador & Versiones** | `frufresco`: `quotes/page.tsx`, `quotes/[id]/page.tsx` | Algoritmo de hilo de versiones (`parent_quote_id` → `v1..vN`) y cálculo de deltas de precio/margen entre `v1` y `vN`. | `costFreshnessGuard.ts` (caducidad 15 días de Corabastos bloquearía tarifas anuales por IPC), `agreementEffectiveGuard`, `computeLineWeightKg`. |
| **Portales Públicos (`/oferta/:token`, `/estado/:token`)** | `frufresco`: `beaconToken.ts` | Disciplina `crypto.timingSafeEqual` / tokens aleatorios de ≥ 32 bytes **exclusivamente en `functions/` (Node)**. | Importar `crypto`/`Buffer`/`process.env` en Vite browser; patrón `api/quotes/[id]/public` sin token opaco (`select('*')`). |
| **M7.2 Exportador Siigo Nube** | Arsenal: `REF-PUENTE-ERP-WORLD-OFFICE` + `frufresco` `worldOfficeProcurementExport.ts` | Funciones puras JS sin librerías: **`calculateDianDV`** (Módulo 11 DIAN), `cleanTaxId` (separar NIT de DV) y `resolveProviderCreditDays`. | Layout de 45 columnas World Office, `bogotaDateToExcelSerial`, `'INVESTMENTS CORTES SAS'` y dependencia `xlsx` hasta validar plantillas reales de Siigo. |
| **Seguridad, Auth, Multi-Tenant & Caja Negra** | Arsenal Global (`REF-MULTITENANT-*`, `REF-AUTH-PROVISIONING-*`, `REF-TELEMETRIA-SENTRY-FORENSE-GEMBA`) | Patrón `fail-closed` en `authStore.js`, sync de Custom Claims vía `provisionErpUser` y telemetría de errores `RED-24`. | — |
| **M6 Hitos & M9 SGC / Actas** | Desarrollo limpio sobre `erpCore.js` | FSM de hitos facturables, Listado Maestro ISO 9001/17025 y Modo Reunión L/V. | — |
| **Auto-Explicación de Pantallas (Todas las vistas ERP)** | Arsenal: `REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0` (`frufresco` `ProcessTooltip.tsx` + `RoleProcessGuide.tsx`) | `ProcessTooltip.jsx` (auto-posicionado anti-recorte) + `ModuleProcessGuide.jsx` + diccionario centralizado `erpGuides.js` (sin cambiar diseño visual de Fase 1). | Librerías externas de tours (`intro.js`, `react-joyride`, `shepherd.js`) y textos de ayuda quemados en las vistas `.jsx`. |
