# 🧭 Atlas Topológico Estructural & Matriz de Correspondencia E2E

## Proyecto: MJM Metrología SaaS (`mjm-frontend`)
## Versión Atlas: `v2.6.0` (Único Atlas Canónico Vigente — Fase 1 `v2.1.0` + Fase 2 ERP MJM `v2.6.0` 5 Workspaces & Shared ERP Kit + Auditoría E2E Flujos)
## Marco Normativo: Vinculado a [`SPEC.md`](../../SPEC.md) (`v2.1.0`) y [`SPEC_FASE_2_ERP_MJM.md`](./SPEC_FASE_2_ERP_MJM.md) (`v2.6.0`)
## Fecha de Levantamiento: `2026-12-21T13:55:00-05:00`
## Cobertura Forense: 100% de los bytes inspeccionados (44 archivos activos en `src/` — 43 `.js/.jsx` + `index.css` — tras poda segura de 6 huérfanos, `functions/index.js` v2 Node 22, `firestore.rules`, `storage.rules`, `firestore.indexes.json`, `firebase.json`, `index.html`, `tailwind.config.js`, `vite.config.js`, `package.json`, `12` suites en `test/`)

> **Vínculo Constitucional con el SDD:**
> Este Atlas constituye el anexo pericial y radiografía física del [`SPEC.md`](../../SPEC.md). Certifica la correspondencia exacta entre los requerimientos contractuales y los bytes reales desplegados en disco en `C:\Projects\mjm-frontend\mjm-frontend` (Puerto Dev `3005`, Firebase `mjm-core-bd`).

---

## 1. 📊 Macro-Diagrama de Valor Transaccional (Value Stream Map)

```mermaid
flowchart LR
    classDef ok fill:#064e3b,stroke:#10b981,color:#ecfdf5
    classDef red fill:#7f1d1d,stroke:#ef4444,color:#fef2f2
    classDef warn fill:#78350f,stroke:#f59e0b,color:#fffbeb

    L["D01 Landing Público<br/>/ (668L)"]:::warn --> AUTH["D02 Auth & Multi-Tenant<br/>/login + authStore + DashboardLayout"]:::red
    AUTH --> KPI["D03 Dashboard KPIs<br/>/dashboard (565L)"]:::warn
    AUTH --> INV["D04 Inventario & Jerarquía<br/>/dashboard/inventario (1799L)"]:::red
    INV --> HDV["D05 Hoja de Vida & Print<br/>/dashboard/inventario/:id + /imprimir/:id"]:::red
    AUTH --> CAL["D06 Cronograma Heijunka<br/>/dashboard/calendario (909L)"]:::red
    AUTH --> KAN["D07 Kanban Operativo<br/>/dashboard/kanban (753L)"]:::red
    AUTH --> ASEG["D08 Aseguramiento & Shewhart<br/>/dashboard/aseguramiento (1380L)"]:::red
    AUTH --> IA["D09 Laboratorio IA PDF<br/>/dashboard/ia-lab (925L)"]:::red
    AUTH --> PAN["D10 Pañol Code128<br/>/dashboard/panol (1174L)"]:::ok
    AUTH --> BI["D11 BI de Comando & .mjmreport<br/>/dashboard/bi-comando (666L)"]:::ok
    AUTH --> SET["D12 Settings, CRM & Cotizador<br/>/dashboard/settings + /cotizador + /solicitudes"]:::red

    INV --> FS[("Firestore<br/>tenants/{id}/inventario_metrologico")]:::ok
    CAL & KAN --> ACT[("Firestore Root<br/>activities/{id}")]:::warn
    CAL & KAN --> MAIL[("Firestore Root<br/>mail/{id} + emailAlertService")]:::red
    IA --> GEM["Cloud Function v2 Proxy<br/>analyzeMetrologyCertificate (Node 22 + Gemini 2.5/2.0)"]:::warn
    IA & INV --> STG[("Firebase Storage<br/>storage.rules")]:::warn
    STG -.-> FN["Cloud Function v2<br/>functions/index.js (Node 22, pendiente IAM Cloud Build)"]:::warn
```

---

## 2. 🎨 Radiografía Visual, Sistema de Diseño & Mapa de Píxeles

### 2.1 Tokens CSS (`src/index.css`) vs. `tailwind.config.js`
| Token / Regla | `src/index.css` (`:root` / `.dark`) | `tailwind.config.js` | Estado / Divergencia |
| :--- | :--- | :--- | :--- |
| **Primario** | `--primary: #1E3A5F` | `primary: '#78B7D0'` | 🔴 **Desalineado** (Azul oscuro vs Cyan claro) |
| **Secundario** | `--secondary: #0F172A` | `secondary: { light: '#1A202C', dark: '#171F33' }` | 🟡 Leve desfase |
| **Terciario / Acento** | `--tertiary: #D97706` | `tertiary: '#E3A06D'` | 🔴 **Desalineado** |
| **Marca MJM** | No declarado en `:root`, inyectado vía `App.jsx:67-68` (`--color-mjm-navy`, `--color-mjm-orange`) | `mjm-navy: '#234c74'`, `mjm-orange: '#f7931b'` | 🟢 Consistente con `SPEC.md §2.3` |
| **Superficies Día/Noche** | Día `#F8FAFC` / `#FFFFFF`; Noche `#080C14` / `#101726` / `#151F33` | `darkMode: 'class'` | 🟢 Operativo |
| **Tipografías** | `Inter` (body), `Space Grotesk` (`h1-h4`, `.font-space`), `Roboto Mono` (`.font-data`, `tabular-nums`) | `space`, `inter`, `mono` | 🟢 Cargadas en `index.html:63` |
| **Plugins Tailwind** | Clases usadas: `animate-in`, `fade-in`, `zoom-in-95`, `slide-in-from-top-2`, `.canvas-card`, `.subtle-scroll`, `.custom-scrollbar`, `flex-2`, `shadow-xs`, `sm:h-4.5` | `plugins: []` (sin `tailwindcss-animate`) | 🔴 **Clases fantasma sin efecto en Tailwind 3.4** |

### 2.2 Jerarquía Real de Capas (`z-index`), Sticky & `@media print`
- **Landing Pública (`/`):** Fondo fijo `z-0` (`#hero-bg-layer`) → Secciones `z-10` / `z-20` → Header fijo `z-50` (`#main-nav`) → Widget WhatsApp `z-[95]` → Modal Dossier `z-[100]` (botón cerrar `z-[130]`) → Modal Certificado ISO `z-[140]` → Modal Video `z-[150]` (botón cerrar `z-[160]`).
- **Dashboard (`DashboardLayout.jsx`):** Sidebar colapsable desktop (`localStorage('mjm_desktop_sidebar')`) + Drawer móvil + Topbar fija `52px` + Banner Demo naranja (`isDemo`).
- **Tablas & Toolbars Sticky:** `Inventario.jsx` (toolbar 52px + `thead` opaco 0px gap), `KanbanMetrologico.jsx` (toolbar opaca + tabs móviles `xl:hidden` + scroll `snap-x`), `Calendario.jsx` (barra mes + días Lunes–Domingo), `HojaDeVida.jsx` (tabla historial sticky), `AsegMetrologico.jsx` (`MasterLogModal` header opaco).
- **Impresión (`@media print`):**
  - `src/index.css`: **0 reglas globales `@media print`**.
  - `HojaDeVidaPrint.jsx` (`/dashboard/inventario/imprimir/:id`): fuera de `DashboardLayout`, lienzo Letter Portrait con barra `no-print`.
  - `PrintableHV.jsx` (componente alternativo): `height: '270mm', overflow: 'hidden'` (`L13`) recorta filas de historial y firmas si exceden una página.
  - `Cotizador.jsx` & `BIComando.jsx`: secciones imprimibles vía `window.print()` / `react-to-print`.

### 2.3 Cumplimiento Headless Core + Thin UI (`<= 600 líneas`)
**11 de 18 vistas/layouts** y **2 componentes compartidos** exceden el límite contractual de `600 líneas`:
1. `Inventario.jsx` — **1,799 L** (3.0x)
2. `AsegMetrologico.jsx` — **1,380 L** (2.3x, mezcla fórmulas en `L1028-1031`, `L1229-1231`)
3. `Settings.jsx` — **1,196 L** (2.0x, mezcla cálculo 50/50 socio-MJM)
4. `PanolPrestamos.jsx` — **1,174 L** (2.0x, lógica pura sí delegada a `panolRules.js` + `code128.js`)
5. `ClosureModal.jsx` — **1,045 L** (1.7x, mezcla 3 formularios + upload Storage + combobox)
6. `IAVerificationLab.jsx` — **925 L** (1.5x, mezcla lógica Guard Band en `ISOComparator`)
7. `Calendario.jsx` — **909 L** (1.5x)
8. `HojaDeVida.jsx` — **875 L** (1.5x, incluye `EditInstrumentModal` de 372 L)
9. `ServicesPortfolio.jsx` — **764 L** (1.3x)
10. `KanbanMetrologico.jsx` — **753 L** (1.3x)
11. `Landing.jsx` — **668 L** (1.1x)
12. `BIComando.jsx` — **666 L** (1.1x, lógica pura sí delegada a `biComandoCore.js`)
13. `DashboardLayout.jsx` — **628 L** (1.05x)
14. `HierarchyTree.jsx` — **619 L** (1.03x)

---

## 3. 🗺️ Mapeo Topológico por Dominios vs. Fases del `SPEC.md` (4 Capas)

### D01: Landing Pública & Conversión (Responde a `SPEC.md §4.10`)
- **Capa 1 (Vistas):** `src/pages/Landing.jsx` (`/`, 668 L) — 7 subcomponentes inline (`TrustBar`, `AlcanceSection`, `MetricsProofBar`, `NosotrosSection`, `EquipoSection`, `CTASection`, `BrandsCarousel`, `Footer`).
- **Capa 2 (Componentes):** `LandingHeader.jsx` (186 L), `HeroSection.jsx` (170 L), `ServicesPortfolio.jsx` (764 L), `PlatformVideoPlayer.jsx` (433 L), `ChatbotWidget.jsx` (44 L).
- **Capa 3 (Servicios/Stores):** `useAuthStore.loginDemo()` para entrar a Sandbox.
- **Capa 4 (Persistencia):** Ninguna directa (copy/métricas quemadas; desconectado de `contentStore`).
- **Cumplimiento:** Con Desviación (`RED-20`, `RED-22`, `RED-23`).

### D02: Autenticación, Multi-Tenant & Shell (`SPEC.md §1.2, §4.3, §4.9`)
- **Capa 1 (Vistas/Shell):** `src/App.jsx` (134 L: `PrivateRoute`, `<FeatureRoute>`, `isSuperAdmin` en `/solicitudes` y `/settings`), `src/pages/Login.jsx` (291 L), `src/layouts/DashboardLayout.jsx` (628 L).
- **Capa 2 (Componentes):** `ErrorBoundary.jsx` (40 L — sin telemetría, expone stack trace en UI).
- **Capa 3 (Stores):** `src/store/authStore.js` (441 L: `initializeAuth`, `login`, `loginDemo`, `switchTenant`, `logout`, `registerCleanup`).
- **Capa 4 (Persistencia/Reglas):** `usuarios/{uid}`, `tenants/{tenantId}`, `firestore.rules:52-114` (resolución híbrida Claims + fallback `usuarios`).
- **Cumplimiento:** Con Desviación (`RED-02`, `RED-13`, `RED-14`).

### D03: Dashboard KPIs (`SPEC.md §4.11`)
- **Capa 1 (Vistas):** `src/pages/dashboard/DashboardKPIs.jsx` (`/dashboard`, 565 L) — 4 KPI cards, `BarChart` Plan vs Real, `PieChart` Criticidad, 3 barras de progreso, `RadarChart` 6 magnitudes, tabla Alertas Críticas (`.slice(0, 5)`), tarjeta IA.
- **Capa 3 (Stores):** `useInventoryStore` (`loadInstruments`, `loadActivities`).
- **Capa 4 (Persistencia):** Lectura reactiva vía listeners de `inventoryStore`.
- **Cumplimiento:** Con Desviación (`RED-21` fórmulas ISO 10012 duplicadas en `L42-48` y `L175-182`, `RED-23` mocks `94.2%`, `0.25 EMP`, `'Planta Dorada'`, `'2026'`).

### D04: Inventario & Jerarquía Organizacional (`SPEC.md §3.1, §4.1, §4.9`)
- **Capa 1 (Vistas):** `src/pages/dashboard/Inventario.jsx` (`/dashboard/inventario`, 1,799 L) — vistas Tabla/Cuadrícula, buscador, 4 píldoras de conteo, `IndustrialWizard` (4 pasos), `BulkUploadModal` (dropzone bloqueado), `InstrumentDetailsModal` (galería + lightbox + editor de rutinas).
- **Capa 2 (Componentes):** `src/components/HierarchyTree.jsx` (619 L — 8 niveles, alta de nodos/tenants).
- **Capa 3 (Stores/Utils):** `useInventoryStore` (`addInstrument`, `updateInstrument`, `syncActivitiesInFirestore`), `metrologyCore.buildExpectedActivities`, `src/data/seedData.js` (76 L).
- **Capa 4 (Persistencia):** `tenants/{tenantId}/inventario_metrologico/{id}`, `activities/{id}`, `tenants/{tenantId}/hierarchy/{id}`, Storage `tenants/{tenantId}/instrumentos/{id}/...`.
- **Cumplimiento:** Con Desviación (`RED-11`, `RED-12`, `RED-13`, `RED-20`, `RED-21`).

### D05: Hoja de Vida & Golden Print (`SPEC.md §4.4`)
- **Capa 1 (Vistas):** `src/pages/dashboard/HojaDeVida.jsx` (`/dashboard/inventario/:id`, 875 L + `EditInstrumentModal`), `src/pages/dashboard/HojaDeVidaPrint.jsx` (`/dashboard/inventario/imprimir/:id`, 583 L).
- **Capa 2 (Componentes):** `src/components/dashboard/PrintableHV.jsx` (182 L).
- **Capa 3 (Stores/Utils):** `useInventoryStore.getInstrumentFromFirestore`, `metrologyCore.calculateNextRoutineDate`.
- **Capa 4 (Persistencia):** `tenants/{tenantId}/inventario_metrologico/{id}`.
- **Huérfano eliminado:** `src/pages/dashboard/HojasDeVida.jsx` (eliminado en poda 5S segura; `RED-06`).
- **Cumplimiento:** Con Desviación (`RED-06`, `RED-13`, `RED-17`, `RED-22`, `RED-23`).

### D06: Cronograma Maestro (Heijunka) & Alertas Email (`SPEC.md §4.5`)
- **Capa 1 (Vistas):** `src/pages/dashboard/Calendario.jsx` (`/dashboard/calendario`, 909 L) — grilla mensual L–D, drawer lateral día/mes, modal nueva actividad.
- **Capa 2 (Componentes):** `src/components/dashboard/ClosureModal.jsx` (1,045 L — Mantenimiento/Calificación/Calibración).
- **Capa 3 (Servicios/Stores):** `useInventoryStore` (`addActivity`, `updateActivityStatus`), `emailAlertService.js` (252 L), `laboratoryService.js` (106 L).
- **Capa 4 (Persistencia):** `activities/{id}`, `tenants/{tenantId}/laboratorios/{id}`, `tenants/{tenantId}/historial_alertas/{id}`, `mail/{id}`.
- **Cumplimiento:** Con Desviación (`RED-13`, `RED-15`, `RED-18`, `RED-21`).

### D07: Tablero Kanban Operativo (`SPEC.md §4.6`)
- **Capa 1 (Vistas):** `src/pages/dashboard/KanbanMetrologico.jsx` (`/dashboard/kanban`, 753 L) — 4/5 columnas, Drag & Drop + botones táctiles, filtros por tipo, tabs móviles.
- **Capa 2 (Componentes):** `ClosureModal.jsx`.
- **Capa 3 (Servicios/Stores):** `useInventoryStore.updateActivityStatus` (rollback optimista), `emailAlertService.js`.
- **Capa 4 (Persistencia):** `activities/{id}`, `tenants/{tenantId}/inventario_metrologico/{id}`.
- **Huérfano eliminado:** `src/pages/dashboard/KanbanMantenimiento.jsx` (eliminado en poda 5S segura; `RED-06`).
- **Cumplimiento:** Con Desviación (`RED-06`, `RED-17`).

### D08: Aseguramiento Metrológico & Carta Shewhart (`SPEC.md §3.3, §4.2`)
- **Capa 1 (Vistas):** `src/pages/dashboard/AsegMetrologico.jsx` (`/dashboard/aseguramiento`, 1,380 L) — 4 KPIs, grid de tarjetas por instrumento, `NewCheckModal`, `MasterLogModal`, `TrendChartModal` (Shewhart $\pm\text{EMP}$).
- **Capa 3 (Stores/Utils):** `useInventoryStore.recordPlantCheck`, `metrologyCore.calculateMetrologicalCheck`.
- **Capa 4 (Persistencia):** `tenants/{tenantId}/inventario_metrologico/{id}` (`historial[]`), `activities/{id}`.
- **Cumplimiento:** Con Desviación Crítica (`RED-08`, `RED-09`, `RED-13`, `RED-17`).

```mermaid
sequenceDiagram
    participant U as Usuario Planta
    participant V as AsegMetrologico / NewCheckModal
    participant S as inventoryStore.recordPlantCheck
    participant F as Firestore (inventario + activities)
    U->>V: Ingresa V_p, V_l, EMP
    V->>S: recordPlantCheck(instId, payload)
    S->>F: updateDoc(inventario_metrologico.historial[])
    S->>F: addActivity({ ..., estado: 'done' })
    Note over S,F: RED-08: addActivity sobrescribe estado: 'todo' en L371/L389
```

### D09: Laboratorio IA Multimodal (Gemini) (`SPEC.md §4.3`)
- **Capa 1 (Vistas):** `src/pages/dashboard/IAVerificationLab.jsx` (`/dashboard/ia-lab`, 925 L) — FSM `idle -> scanning -> verified | error`, visor PDF, `<ISOComparator />`, paywall esmerilado `isDemo`.
- **Capa 3 (Servicios/Stores):** `src/services/geminiMetrologyService.js` (225 L — `fetch` directo a Gemini), `useInventoryStore`.
- **Capa 4 (Persistencia/Backend):** `leads_demo/{id}`, Storage `tenants/{tenantId}/certificates/...`, `functions/index.js` (`metrologyBotVerifier` onObjectFinalized).
- **Cumplimiento:** Con Desviación Crítica (`RED-01`, `RED-03`, `RED-12`, `RED-13`).

### D10: Pañol de Herramientas & Préstamos Code128 (`SPEC.md §3.6–3.8, §4.7`)
- **Capa 1 (Vistas):** `src/pages/dashboard/PanolPrestamos.jsx` (`/dashboard/panol`, 1,174 L, protegido por `<FeatureRoute anyOf={['prestamos_qr', 'herramientas_no_asegurables']}>`) — 4 tabs, escáner USB, Poka-Yoke, SVG Code128.
- **Capa 3 (Stores/Utils):** `src/store/panolStore.js` (325 L — `runTransaction` con lock `prestamo_activo_id`), `src/utils/panolRules.js` (111 L), `src/utils/code128.js` (63 L).
- **Capa 4 (Persistencia):** `tenants/{tenantId}/{herramientas_mano, funcionarios, prestamos, inventario_metrologico}`.
- **Cumplimiento:** Mayormente Conforme (`RED-19` brecha menor de calibraciones vencidas en `runTransaction` + ausencia de capa demo + borrado sin `confirm`).

### D11: BI Ejecutivo de Comando & Offline `.mjmreport` (`SPEC.md §4.8`)
- **Capa 1 (Vistas):** `src/pages/dashboard/BIComando.jsx` (`/dashboard/bi-comando`, 666 L, protegido por `<FeatureRoute feature="bi_comando">`) — Proyección 5 años + slider IPC 0–15%, RCR 12 meses, Radar préstamos, consolidación `.mjmreport` en memoria, PDF `react-to-print`, purga `es_simulado`.
- **Capa 3 (Stores/Utils):** `src/utils/biComandoCore.js` (309 L), `src/utils/purgeSimulated.js` (58 L), `useInventoryStore`, `usePanolStore`.
- **Capa 4 (Persistencia):** Lectura de stores + `writeBatch` <= 450 ops en purga.
- **Cumplimiento:** Conforme en lógica core (`RED-21` >600L, acoplamiento implícito a `DashboardLayout` para `loadActivities`).

### D12: Ajustes, CRM, Cotizador & Solicitudes (`SPEC.md §4.12–4.14`)
- **Capa 1 (Vistas):**
  - `src/pages/dashboard/Settings.jsx` (`/dashboard/settings`, 1,196 L, `isSuperAdmin`).
  - `src/pages/dashboard/Cotizador.jsx` (`/dashboard/cotizador`, 393 L, **sin guarda** en `App.jsx:115`).
  - `src/pages/dashboard/ChatbotSubmissions.jsx` (`/dashboard/solicitudes`, 155 L, `isSuperAdmin`, **sin enlace en sidebar**).
- **Capa 2 (Componentes):** `HierarchyTree.jsx` (619 L), `<Cotizador />`.
- **Capa 3 (Stores/Services):** `useContentStore` (83 L), `SecondaryUserCreator` (Firebase Auth), `emailAlertService`.
- **Capa 4 (Persistencia):** `tenants`, `usuarios`, `content/landing`, `chatbot_submissions`.
- **Cumplimiento:** Con Desviación Crítica (`RED-02`, `RED-10`, `RED-20`).

### 3.1 Inventario de Archivos Muertos / Duplicados / Scripts Sueltos (`RED-06`)
| Archivo | Líneas | Consumidores Activos | Diagnóstico |
| :--- | :---: | :---: | :--- |
| `src/pages/dashboard/HojasDeVida.jsx` | 230 | 0 | 🟢 **Eliminado** (duplicado legacy mock no enrutado) |
| `src/pages/dashboard/KanbanMantenimiento.jsx` | 145 | 0 | 🟢 **Eliminado** (duplicado legacy mock no enrutado) |
| `src/services/firebaseConfig.js` | 19 | 0 | 🟢 **Eliminado** (duplicado muerto de `src/config/firebase.js`) |
| `src/services/organizations.js` | 29 | 0 | 🟢 **Eliminado** (0 usos) |
| `src/services/stichGateway.js` | 58 | 0 | 🟢 **Eliminado** (0 usos) |
| `src/services/instruments.js` | 18 | 0 en `src/` | Conservado temporalmente: referenciado por 3 suites standalone (`challenger_tenant_isolation.test.js`, `reviewer_m1_security_stress.mjs`, `challenger_m1_2_empirical.js`) |
| Raíz `*.js` (`check_db.js`, `seed_80.js`, `mjm.js`, `index-BVkYdlgw.js`, etc.) + `scratch/*.js` | — | 0 en runtime | Scripts operativos/residuos sueltos en raíz del repo |

---

## 4. 🗄️ Mapa de Datos, Reglas de Seguridad & Cobertura de Tests

### 4.1 Colecciones Firestore & Rutas Storage
| Ruta | Tipo | Regla `firestore.rules` / `storage.rules` | Riesgo / Hallazgo |
| :--- | :--- | :--- | :--- |
| `tenants/{tenantId}/inventario_metrologico/{id}` | Subcolección | `belongsToTenant` + lista blanca (`operador`/`operador_panol` limitados) | 🟢 Blindado en reglas |
| `tenants/{tenantId}/{herramientas_mano, funcionarios, prestamos}` | Subcolección | `isTenantAdmin` o `isOperadorPanol` (`override_supervisor` protegido) | 🟢 Blindado en reglas |
| `tenants/{tenantId}/{laboratorios, historial_alertas, hierarchy}` | Subcolección | Lista blanca positiva por rol | 🟢 Blindado en reglas |
| `activities/{id}` | Colección Raíz | Filtrada por `tenantId` en reglas y queries | 🟡 `inventoryStore` consulta `tenantId+instrumentId` sin índice en `firestore.indexes.json` |
| `usuarios/{uid}` / `tenants/{tenantId}` | Colección Raíz | Lectura propia / SuperAdmin; escritura SuperAdmin | 🟢 Blindado |
| `leads_demo/{id}` / `chatbot_submissions/{id}` | Colección Raíz | `create` público (1–20 campos); lectura/escritura SuperAdmin | 🟡 Falta índice `chatbot_submissions(tenantId, timestamp)` |
| `mail/{id}` | Colección Raíz | `create` autenticado sin validar `tenantId` en payload | 🔴 Permite spoofing de `tenantId` (`RED-15`) |
| `Storage: tenants/{t}/**` y `certificates/{t}/**` | Bucket | `request.auth != null` + Custom Claims, **pero permite `write` libre si `t` es `sandboxdemo` o `sandbox-guest-001`** | 🔴 Asimetría con `firestore.rules` + sin fallback `usuarios` (`RED-04`) |

### 4.2 Cobertura Real de Pruebas (`test/`)
- **`npm test` (`package.json:7`) ejecuta 4 de 12 archivos (35/35 tests):** `metrology.test.js`, `panol.test.js`, `biComando.test.js`, `certificateEval.test.js`.
- **8 archivos standalone no integrados en `npm test`:** `challenger_stress.js`, `challenger_m1_2_empirical.js`, `challenger_tenant_isolation.test.js`, `challenger_m3_m4_empirical.test.js`, `challenger_m3_m4_stress.test.js`, `reviewer_m1_security_stress.mjs` + 2 loaders.
- **Sin cobertura automatizada:** `panolStore.js` (transacciones), `inventoryStore.recordPlantCheck`, `emailAlertService.js`, `geminiMetrologyService.js`, `laboratoryService.js`, `purgeSimulated.js`, `contentStore.js`.

---

## 5. 🚨 Tablero de Control de Estrellas Rojas (Lean Red Tag Board)

> Se preservan los IDs `RED-01` a `RED-07` de la auditoría previa y se incorporan `RED-08` a `RED-24` del levantamiento forense 100%.

### 🔴 Prioridad P1 — Bloqueantes de Seguridad, Datos o Crash (3 Abiertas + 6 Cerradas)
| Tag ID | Fase SPEC | Dominio | Archivo & Línea | Tipo | Evidencia Física en Código | Impacto Gemba / Producción | Contramedida Quirúrgica |
| :---: | :---: | :---: | :--- | :---: | :--- | :--- | :--- |
| **RED-01** | §3.1, §4.3 | D09 | `functions/index.js` | Tipo B / F | Prototipo desconectado que leía raíz `inventario_metrologico` sin adjuntar PDF | Corrompía esquema | 🟢 **Cerrado** (prototipo obsoleto eliminado y reemplazado por `analyzeMetrologyCertificate` v2 en Node 22) |
| **RED-02** | §1.2, §4.12 | D12 | `src/App.jsx:115` | Tipo E / F | `<Route path="cotizador" element={<Cotizador />} />` sin guarda `isSuperAdmin` | Cualquier cliente/operador/demo accedía al cotizador interno | 🟢 **Cerrado** (guarda `isSuperAdmin` aplicada en `App.jsx:115`) |
| **RED-03** | §2.1, §4.3 | D09 | `src/services/geminiMetrologyService.js`, `functions/index.js` | Tipo E / F | `VITE_GEMINI_API_KEY` en bundle cliente y cadena de modelos obsoleta | Exposición de API key en navegador y fallo en 1er intento | 🟡 **Implementado en código local** (proxy Cloud Function v2 `analyzeMetrologyCertificate` + Secret `GEMINI_API_KEY` creados; pendiente únicamente permisos IAM de Cloud Build en GCP para deploy final) |
| **RED-08** | §3.3, §4.2 | D08 | `src/store/inventoryStore.js:371,389` | Tipo D | `recordPlantCheck` pasaba `estado: 'done'`, pero `addActivity` lo sobrescribía a `'todo'` | Comprobaciones ejecutadas nacían pendientes | 🟢 **Cerrado** (`estado: activityData.estado || 'todo'`) |
| **RED-09** | §4.2 | D08 | `src/pages/dashboard/AsegMetrologico.jsx:738-761` | Tipo F | `return null` antes de dos `useMemo` en `TrendChartModal` | Crash de React al abrir/cerrar carta Shewhart | 🟢 **Cerrado** (`useMemo` movidos antes del `return null`) |
| **RED-10** | §1.2, §4.14 | D12 | `src/pages/dashboard/Settings.jsx:791-797,1152` | Tipo D / E | `Object.keys(subMenus[cat.id])` sobre Array devolvía `'0'` y `<select>` ofrecía roles legacy | Bloqueaba pestañas y creaba usuarios con roles inválidos | 🟢 **Cerrado** (`subMenus[cat.id]?.[0]?.id` y `<select>` con roles canónicos) |
| **RED-11** | §4.4 | D04/D05 | `src/pages/dashboard/Inventario.jsx:509` | Tipo A | Botón imprimir abría `/dashboard/hoja-de-vida/print/${inst.id}` | Error 404 al imprimir desde tabla | 🟢 **Cerrado** (ruta corregida a `/dashboard/inventario/imprimir/${inst.id}`) |
| **RED-13** | §1.2, §4.9 | D04-D09 | `Inventario.jsx`, `HojaDeVida.jsx`, `HojaDeVidaPrint.jsx`, `Calendario.jsx`, `AsegMetrologico.jsx`, `IAVerificationLab.jsx` | Tipo E | Botones de crear/editar/archivar/subir Storage/disparar Gemini expuestos sin guarda de rol ni tenant check en `HojaDeVida`/`HojaDeVidaPrint` | `comandante_bi`, `operador`, `operador_panol` o `demo` ven acciones prohibidas y golpean Firestore | Centralizar helper RBAC UI (`operador`/`operador_panol` solo `Verificación`) y validar `inst.tenantId` |
| **RED-14** | §4.9 | D02 | `src/store/authStore.js:176-216,305-308,338` | Tipo E | `initializeAuth` no valida `suscripcion_activa === false`; asimetría `isSuperAdmin` por email hardcoded; fallback a `deltapruebas-sandbox` | Tenant suspendido sigue operando al recargar F5; fallback no fail-closed | Validar `suscripcion_activa` en `initializeAuth`, unificar `isSuperAdmin`, fail-closed para no-SuperAdmin y `resolveDefaultMjmTenant` solo para `isSuperAdmin` |

### 🟡 Prioridad P2 — Altos (Seguridad Media, Integridad, Contratos y Operación) (8 Abiertas + 2 Cerradas en Doc)
| Tag ID | Fase SPEC | Dominio | Archivo & Línea | Tipo | Evidencia Física en Código | Impacto Gemba / Producción | Contramedida Quirúrgica |
| :---: | :---: | :---: | :--- | :---: | :--- | :--- | :--- |
| **RED-04** | §4.9 | D02/D09 | `storage.rules:8-25` | Tipo E | Permite `write` a cualquier autenticado en `sandboxdemo` / `sandbox-guest-001` y solo lee Custom Claims | Abuso de cuota Storage en rutas sandbox y bloqueo a usuarios sin backfill de claims | Restringir `write` sandbox a `isSuperAdmin` y documentar/migrar backfill de claims |
| **RED-05** | §2.1 | Global | `PROJECT.md:4,6,14` | Tipo F | Decía `Vite 6 + Tailwind CSS 4` y roles antiguos | Confusión arquitectónica | 🟢 **Cerrado** en `PROJECT.md` (`Vite 8 + Tailwind CSS 3.4` + roles canónicos) |
| **RED-06** | §0 | D05/D07/S | `HojasDeVida.jsx`, `KanbanMantenimiento.jsx`, `firebaseConfig.js`, `organizations.js`, `stichGateway.js`, `instruments.js`, raíz `*.js` | Tipo C | 6 archivos muertos/duplicados en `src/` + scripts sueltos en raíz | Confusión en mantenimiento y exposición de `VITE_STICH_API_KEY` | 🟢 **Parcialmente cerrado** (6 archivos muertos eliminados en `src/`; `src/services/instruments.js` conservado intencionalmente en `READ-ONLY LOCK` por 3 suites standalone en `test/`) |
| **RED-07** | §4.10–4.14 | Global | `SPEC.md` | Tipo F | Faltaban módulos `Landing`, `DashboardKPIs`, `ChatbotSubmissions`, `Cotizador`, `Settings` y vínculo al Atlas | Módulos sin contrato SDD formal ni Golden Cases | 🟢 **Cerrado** en `SPEC.md v2.1.0` (§4.10–§4.14, Golden Cases y vínculo Atlas) |
| **RED-15** | §4.5 | D06 | `src/services/emailAlertService.js:37-147,130,174,207` | Tipo E / F | CTA apunta a `http://localhost:3005/...`, HTML interpolado sin escape, fallback `alertas@metrologia.com`, `firestore.rules:268` no valida `tenantId` en `mail` | Enlaces rotos en correos de producción y riesgo de HTML injection / spoofing | Usar `window.location.origin` / URL prod, escapar HTML y validar `tenantId` en `firestore.rules` |
| **RED-16** | §2.2 | Infra | `firebase.json:15-30` | Tipo F | Regla `Cache-Control: no-cache` en `**` sobrescribía caché de assets inmutables | Assets con hash no se cacheaban en CDN | 🟢 **Cerrado** (orden invertido; pendiente añadir CSP/HSTS) |
| **RED-17** | §4.2, §4.4, §4.6 | D05/D07/D08 | `KanbanMetrologico.jsx:399,732`; `AsegMetrologico.jsx:1052`; `HojaDeVida.jsx:723` | Tipo D | Kanban duplicaba vencidos de la semana y faltaba `await addActivity`; AsegMetrologico usa `&& !totalAlertas`; HojaDeVida pintaba `No Conforme` en verde | Métricas de alertas falsas y falso positivo visual | 🟡 **Parcialmente cerrado:** Kanban `>= todayStr` y HojaDeVida rojo `No Conforme` aplicados; pendiente `await` en `Kanban:732` y `!totalAlertas` en `AsegMetrologico:1052` |
| **RED-18** | §4.5, §4.6 | D06 | `src/components/dashboard/ClosureModal.jsx:136-141,266-274,282-333` | Tipo B / D | Fallo de Storage se silencia (`certificado_url: null`); `NaN` muestra verde `Conforme`; payload duplica nombres de campos; `PrintableHV.jsx:127` lee otros nombres | Pérdida de evidencia PDF sin aviso y riesgo de celdas vacías al imprimir | Abortar/notificar si falla upload, validar `isFinite` en `compliance` y normalizar esquema |
| **RED-19** | §4.7 | D10 | `src/store/panolStore.js:89-324,195-201`; `PanolPrestamos.jsx:894,976` | Tipo D / E | Transacción `createLoan` no valida actividades de calibración vencidas ni soporta `isDemoMode`; botones `Trash2` borran sin confirmación | Bypass de bloqueo metrológico por consola y borrados accidentales | Pasar/validar vencimiento en `createLoan`, añadir guard `isDemo` y modal/confirmación de borrado |
| **RED-20** | §4.1, §4.10, §4.12, §4.13 | D01/D04/D12 | `ServicesPortfolio.jsx:755`; `HierarchyTree.jsx:533`; `ChatbotSubmissions.jsx:144`; `Cotizador.jsx:253` | Tipo A / D | CTA video solo cierra modal sin ir al demo; `HierarchyTree` ignora `activeFilter`/`onFilterChange`; botón `Gestionar` sin `onClick`; `Cotizador` usa `Math.random()` en render | Embudo roto en landing, árbol no filtra inventario y cotización cambia de número al teclear | Conectar handler real en modal video, pasar props a `TreeNode`, implementar `Gestionar` y usar `useRef`/estado |

### 🔵 Prioridad P3 — Deuda Técnica, Refactor Thin UI & Higiene (5 Abiertas)
| Tag ID | Fase SPEC | Dominio | Archivo & Línea | Tipo | Evidencia Física en Código | Impacto Gemba / Producción | Contramedida Quirúrgica |
| :---: | :---: | :---: | :--- | :---: | :--- | :--- | :--- |
| **RED-12** | §4.1, §4.3 | D04/D09 | `src/pages/dashboard/IAVerificationLab.jsx` vs `Inventario.jsx:104` | Tipo B | Firma de `addInstrument` divergente | Deuda de inconsistencia de firma entre llamadores | 🟢 **Cerrado** (`IAVerificationLab.jsx` unificado a 1 argumento en `addInstrument`) |
| **RED-21** | §2 | Transversal | 11 páginas/layouts + `ClosureModal.jsx` + `HierarchyTree.jsx` | Tipo F | Superan 600 líneas (hasta 1,799 L); `DashboardKPIs`, `IAVerificationLab` y `AsegMetrologico` duplican lógica matemática en UI | Alta fragilidad y riesgo de regresión al editar | Desmantelar progresivamente extrayendo subcomponentes y moviendo cálculos a `src/utils/` |
| **RED-22** | §2.3 | Diseño | `src/index.css`, `tailwind.config.js`, `PrintableHV.jsx:13`, `index.html:75` | Tipo F | Paletas CSS/Tailwind divergentes, clases fantasma (`animate-in`, `.canvas-card`), `PrintableHV` recorta historial (`overflow: hidden`), `index.html` apunta a `/assets/logo_azul_sin_fondo.png` inexistente | Animaciones muertas, impresiones truncadas y logo roto en Schema.org | Alinear tokens, quitar/definir clases, arreglar `@media print` y ruta `/logo_azul_sin_fondo.png` |
| **RED-23** | §0 | Transversal | `HojaDeVidaPrint.jsx:106`, `DashboardKPIs.jsx:190,536,540`, `Inventario.jsx:1168`, `firebase.js:10-16`, `authStore.js:290` | Tipo C | Fallbacks y strings de clientes/mocks quemados (`'CHALLENGER S.A.S.'`, `'Planta Dorada'`, `'MITUTOYO'`, `'94.2%'`, `'0.25 EMP'`, `prueba@prueba.com`) | Fuga visual de datos de otros clientes o métricas ficticias | Reemplazar por fallbacks genéricos y datos reales calculados |
| **RED-24** | Compuerta 4 | Infra / QA | `ErrorBoundary.jsx`, `firestore.indexes.json`, `package.json:7` | Tipo F | Sin Caja Negra (telemetría de errores en producción), stack trace expuesto en UI, faltan índices compuestos y suites standalone | Ceguera ante errores en planta y regresiones no cubiertas en CI | Instalar Caja Negra ligera (`REF-TELEMETRIA-SENTRY-FORENSE-GEMBA`), añadir índices y mantener `35/35` en `npm test` (`certificateEval.test.js` integrado) |

---

## 6. 🎯 Plan Táctico de Cierre de Brechas (Burndown Plan en 4 Olas — Alineado a `SPEC.md §5`)

1. **Ola 3.1 — Seguridad, Contratos & Reglas (`RED-01`, `RED-02`, `RED-03`, `RED-04`, `RED-14`, `RED-15`, `RED-16`):**
   - *(Decisión CTO requerida)* Eliminar o migrar `functions/index.js` (`RED-01`) y mover Gemini a Cloud Function proxy (`RED-03`).
   - Blindar `/dashboard/cotizador` con `isSuperAdmin` (`App.jsx:115`), endurecer `storage.rules` y `mail` en `firestore.rules`, corregir `initializeAuth` y `firebase.json`.
2. **Ola 3.2 — Bugs Críticos de Funcionalidad & RBAC UI (`RED-08`, `RED-09`, `RED-10`, `RED-11`, `RED-13`, `RED-17`, `RED-18`, `RED-19`, `RED-20`):**
   - Corregir `addActivity` en `inventoryStore.js`, Rules of Hooks en `AsegMetrologico.jsx`, navegación/roles en `Settings.jsx`, ruta de impresión en `Inventario.jsx` y guardas RBAC transversales en UI.
3. **Ola 3.3 — Limpieza de Activos Muertos, Malla de Seguridad & Tests (`RED-06`, `RED-24`):**
   - Eliminar archivos huérfanos en `src/`, archivar scripts sueltos de raíz, agregar índices a `firestore.indexes.json`, integrar suites de `test/` y activar Caja Negra si el CTO lo aprueba.
4. **Ola 3.4 — Desmantelamiento Thin UI, Firma & Tokens (`RED-12`, `RED-21`, `RED-22`, `RED-23`):**
   - Unificar llamada `addInstrument`, refactorizar monolitos `> 600 L` (`Inventario.jsx`, `AsegMetrologico.jsx`, `Settings.jsx`, `ClosureModal.jsx`), alinear `index.css` / `tailwind.config.js` y limpiar datos quemados.

---

## 7. 🏁 Certificación Pericial de Correspondencia Contractual

- **Índice de Alineación SPEC-Código:** **71%** (Núcleos `metrologyCore`, `panolRules`, `biComandoCore`, `code128`, `panolStore` y `firestore.rules` sólidos; brechas de Fase 1 en RBAC UI, `authStore`, `mail` y Thin UI).
- **Total Estrellas Rojas:** **24** (**10 cerradas** [`RED-01`, `RED-02`, `RED-05`, `RED-07`, `RED-08`, `RED-09`, `RED-10`, `RED-11`, `RED-12`, `RED-16`] + **1 parcial** [`RED-06`] + **1 parcial** [`RED-17`] + **1 implementada local** [`RED-03`]; **11 abiertas** pendientes entre Ola 3.2–3.4 y Fase 2 Hito 1).
- **Dictamen Pericial:** 🟡 **FASE 1 ESTABILIZADA LOCALMENTE (35/35 tests PASS, build OK; pendiente deploy IAM de `RED-03`) — LISTO PARA CONVERGENCIA FASE 2 HITO 1.**

---

## 8. 🔀 Convergencia Fase 2 (ERP MJM — `SPEC_FASE_2_ERP_MJM.md v2.5.0`)

> **Nota de Gobierno:** El `PROJECT_ATLAS.md v2.2.0` incluido en el paquete handoff de Fase 2 (basado en la foto previa `v2.0.5`) queda **absorbido y reemplazado** por este Atlas único `v2.5.0`, sin colisión de identificadores `RED-*`. Reglas operativas vigentes incorporadas en `v2.5.0`: suplencia temporal de Gerencia acotada a `mjm_admin` (`suplenciaHastaEpochMs` sin auto-renovación), calificación de leads habilitada para `mjm_admin`, jerarquía estricta en `provisionErpUser`/`revokeUserSession`, alta de Shadow Tenants vía `createShadowTenant`, Storage habilitado para Patrones Propios/Shadow Tenants, URL HTTPS descargable en `syncCertificateToClientTenant` y auto-explicación obligatoria en todas las vistas ERP (`REF-MANUAL-OPERATIVO-IN-SITU-DRAWER v3.0`).

| Tag Fase 1 | Estado / Destino en Fase 2 | Cómo se absorbe sin regresión |
|---|---|---|
| **RED-04** (`storage.rules`) | 🟢 **Cerrado en Fase 2 Hito 1** | Cerrada escritura abierta en `sandboxdemo` / `sandbox-guest-001` (`isSuperAdmin()`), excluido `mjm-interno` de lectura genérica y sincronizados Custom Claims vía `provisionErpUser`. |
| **RED-14** (`authStore.js`) | 🟢 **Cerrado en Fase 2 Hito 1** | Eliminados emails quemados, validados `activo`/`fechaExpiracionAcceso` + `estadoSuscripcion`/`suscripcion_activa`, `fail-closed` global y `switchShadowTenant()`. |
| **RED-15** (`mail/{id}`) | 🟢 **Cerrado en Fase 2 Hito 1** | Tope `isReasonablePayload(30)` y validación de `tenantId` en `firestore.rules`. |
| **RED-24** (`firestore.indexes.json` + Caja Negra) | 🟢 **Cerrado (Hito 1 + Malla Seguridad)** | `firestore.indexes.json` actualizado; Caja Negra instalada (`gembaBlackBox.js`, `GembaErrorBoundary.jsx`, `system_telemetry_errors` en `firestore.rules`, `test/gembaBlackBox.test.js`); `52/52` tests PASS + `test/rules.test.mjs` listo (pendiente Java JDK en host para emulador). |
| **Breadcrumb `DashboardLayout.jsx`** | 🟢 **Cerrado en Fase 2 Hito 1** | Reemplazo de `.split('/').pop()` por `getBreadcrumbLabel` en `src/utils/erpNav.js`. |

### Inventario Real Fase 2 Consagrado en Disco (`v2.5.0`)
- **Núcleos & Utilidades:** `src/utils/erpCore.js`, `src/utils/erpSimuladorAseguramiento.js`, `src/utils/erpGuides.js`, `src/utils/erpNav.js`, `src/utils/gembaBlackBox.js`, `src/hooks/useErpBootstrap.js`.
- **Servicios & Store:** `src/services/erpService.js`, `src/store/erpStore.js`, `src/config/firebase.js` (`functions` exportado).
- **Componentes & Guardas:** `src/components/RoleRoute.jsx`, `src/components/GembaErrorBoundary.jsx`, `src/components/erp/` (`ErpPageHeader`, `ErpStatCard`, `ErpStatusBadge`, `ErpEmptyState`, `ErpActionModal`, `ErpField`, `ErpDrawer`, `ErpDataTable`, `ErpWorkspaceTabs`, `ProcessTooltip`, `ModuleProcessGuide`, `ShadowTenantSwitcher`).
- **13 Módulos ERP en 5 Workspaces (`/dashboard/erp/*`):** `ErpBuzonGerencia.jsx`, `ErpComercial.jsx`, `ErpCatalogo.jsx`, `ErpCotizador.jsx`, `ErpOrdenes.jsx`, `ErpLaboratorio.jsx`, `ErpLiberacion.jsx`, `ErpProyectosHitos.jsx`, `ErpTesoreria.jsx`, `ErpGastosCampo.jsx`, `ErpCronogramaGlobal.jsx`, `ErpSimuladorAseguramiento.jsx`, `ErpIndicadores.jsx`.
- **Portales Públicos:** `src/pages/public/OfertaPublicaCliente.jsx` (`/oferta/:token`), `src/pages/public/EstadoPublicoOS.jsx` (`/estado/:token`).

### Cierre de Auditoría E2E de Flujos del Atlas (`2026-12-21`)
- **Fase 2 ERP — Flujos Críticos Reparados:**
  - `erpService.js`: `costoEstimadoCOP: totales.costoTotalCOP ?? 0` en borradores/edición de cotizaciones; `createRemisionLogistica` con `tx.get` antes de `tx.set`; limpieza de aceptación/telemetría al versionar oferta; registro `EX-04` en `erp_excepciones` al reabrir OS; `updatedAt` en `erp_movimientos_inventario` y `erp_lotes_siigo`; lectura previa de oportunidad en `acceptCotizacionAndCreateOS`.
  - `erpStore.js` & `authStore.js`: listeners `movimientosInv`, `lotesSiigo` y `ofertaEventos` ordenados por `createdAt`; método `loadShadowTenants()` implementado; referencia estable de cleanup en `_extraCleanups`.
  - `App.jsx` & `DashboardLayout.jsx`: `FeatureRoute` y sidebar habilitados para staff MJM al inspeccionar Shadow Tenants; telemetría `system_telemetry_errors` con `user.tenantId` en Shadow Tenants; `syncTenant` desacoplado de `isDarkMode`.
  - `firestore.rules`, `storage.rules` & `functions/index.js`: `loteSiigoId` habilitado para `mjm_admin` en OS y hitos aprobados; `sincronizadoSiigo` habilitado para `mjm_contadora` en `erp_proveedores`; transición `captada|calificada -> cotizada -> aceptada` alineada en `erp_oportunidades`; fallback a `usuarios/{uid}` en `storage.rules`; validación de vigencia `OFERTA_VENCIDA` en `uploadPublicQuoteAcceptance`.
  - **Vistas ERP (`13/13` <= 600 L):** `ErpCronogramaGlobal` consulta por `tenantId` autorizado (sin `permission-denied`); `ErpCotizador` agrega `lineaPrincipal`, `validezDias`, `notas`, `requierePagoPrevioEntrega`, botón `Solicitar Aprobación Gerencia` y link de OC; `ErpBuzonGerencia` valida modo ausencia y enlaza módulos/OC; `ErpLaboratorio` captura `instrumentId`/`resultadoConformidad`, respeta RBAC en inventario/logística y MIME; `ErpLiberacion` oculta liberar si `pendienteLegalizacionOC` y filtra `ocModal`; `ErpProyectosHitos` respeta RBAC y cancelación de archivo; `ErpTesoreria` pasa totales COP a Siigo y campos fiscales/OS en movimiento manual; `ErpGastosCampo` agrega `nitProveedor`, `fechaGasto` y link a soporte.
- **Fase 1 — Cables Pelados Conectados:**
  - `ServicesPortfolio.jsx:755` (`Explorar en Vivo` en video modal -> demo `/dashboard`), `HierarchyTree.jsx:533` (`activeFilter`/`onFilterChange`), `ChatbotSubmissions.jsx:144` (`Gestionar` -> WhatsApp/Email), `KanbanMetrologico.jsx:732` (`await addActivity`), `AsegMetrologico.jsx:1052` (alerta vencida sin supresión), `ClosureModal.jsx:136,265` (`Pendiente` en `NaN` y error explícito en Storage), `emailAlertService.js:130` (origen dinámico), `PanolPrestamos.jsx:894,976` (confirmación + `.catch`), `index.html:75` (`/logo_azul_sin_fondo.png`).
- **Pendiente para Producción (solo bajo orden `publish`):** Desplegar `firestore.rules`, `storage.rules`, `functions/index.js` y `hosting` en `mjm-core-bd` (no publicado aún).
- **Backend & Scripts:** `functions/authz.js`, `functions/dateUtils.js`, `functions/index.js` (`provisionErpUser`, `revokeUserSession`, `createShadowTenant`, `getPublicOfferAndRecordEvent`, `uploadPublicQuoteAcceptance`, `getPublicOsStatus`, `syncCertificateToClientTenant`, `scheduledPostventaDaily`, `analyzeMetrologyCertificate`), `scripts/seed-erp-mjm.mjs`, `scripts/migrate_appsheet_erp.mjs`.
- **Pruebas:** `53/53` PASS en `npm test` (8 suites: `metrology`, `panol`, `biComando`, `certificateEval`, `erpCore`, `dateUtilsParity`, `erpSimulador`, `gembaBlackBox`) + `test/rules.test.mjs` (`@firebase/rules-unit-testing@^5.0.0`).
- **Pendientes Externos:** (1) Java JDK en host para correr `npm run test:rules` en emulador local, (2) códigos internos de Siigo Nube de Contadora + `.xlsx` de Comprobantes Contables + exportación real AppSheet.
