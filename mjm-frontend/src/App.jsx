import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
import { addDoc, collection } from 'firebase/firestore';
import { db } from './config/firebase';
import { useAuthStore } from './store/authStore';

// Carga Diferida (Code Splitting): La landing page no descarga módulos administrativos ni Recharts
const Login = lazy(() => import('./pages/Login'));
const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'));
const DashboardKPIs = lazy(() => import('./pages/dashboard/DashboardKPIs'));
const Inventario = lazy(() => import('./pages/dashboard/Inventario'));
const HojaDeVida = lazy(() => import('./pages/dashboard/HojaDeVida'));
const Calendario = lazy(() => import('./pages/dashboard/Calendario'));
const KanbanMetrologico = lazy(() => import('./pages/dashboard/KanbanMetrologico'));
const AsegMetrologico = lazy(() => import('./pages/dashboard/AsegMetrologico'));
import RoleRoute from './components/RoleRoute';
import GembaErrorBoundary from './components/GembaErrorBoundary';
import { reportGembaError } from './utils/gembaBlackBox';
import { ERP_NAV_CONFIG } from './utils/erpNav';
const ErpBuzonGerencia = lazy(() => import('./pages/dashboard/erp/ErpBuzonGerencia'));
const ErpComercial = lazy(() => import('./pages/dashboard/erp/ErpComercial'));
const ErpCatalogo = lazy(() => import('./pages/dashboard/erp/ErpCatalogo'));
const ErpCotizador = lazy(() => import('./pages/dashboard/erp/ErpCotizador'));
const ErpOrdenes = lazy(() => import('./pages/dashboard/erp/ErpOrdenes'));
const ErpLaboratorio = lazy(() => import('./pages/dashboard/erp/ErpLaboratorio'));
const ErpLiberacion = lazy(() => import('./pages/dashboard/erp/ErpLiberacion'));
const ErpProyectosHitos = lazy(() => import('./pages/dashboard/erp/ErpProyectosHitos'));
const ErpTesoreria = lazy(() => import('./pages/dashboard/erp/ErpTesoreria'));
const ErpGastosCampo = lazy(() => import('./pages/dashboard/erp/ErpGastosCampo'));
const ErpCronogramaGlobal = lazy(() => import('./pages/dashboard/erp/ErpCronogramaGlobal'));
const ErpSimuladorAseguramiento = lazy(() => import('./pages/dashboard/erp/ErpSimuladorAseguramiento'));
const ErpIndicadores = lazy(() => import('./pages/dashboard/erp/ErpIndicadores'));
const OfertaPublicaCliente = lazy(() => import('./pages/public/OfertaPublicaCliente'));
const EstadoPublicoOS = lazy(() => import('./pages/public/EstadoPublicoOS'));

const ERP_VIEW_MAP = {
  gerencia: ErpBuzonGerencia,
  comercial: ErpComercial,
  catalogo: ErpCatalogo,
  cotizador: ErpCotizador,
  ordenes: ErpOrdenes,
  laboratorio: ErpLaboratorio,
  liberacion: ErpLiberacion,
  proyectos: ErpProyectosHitos,
  tesoreria: ErpTesoreria,
  gastos: ErpGastosCampo,
  'cronograma-global': ErpCronogramaGlobal,
  'simulador-aseguramiento': ErpSimuladorAseguramiento,
  indicadores: ErpIndicadores,
};
const ChatbotSubmissions = lazy(() => import('./pages/dashboard/ChatbotSubmissions'));
const Settings = lazy(() => import('./pages/dashboard/Settings'));
const IAVerificationLab = lazy(() => import('./pages/dashboard/IAVerificationLab'));
const HojaDeVidaPrint = lazy(() => import('./pages/dashboard/HojaDeVidaPrint'));
const Cotizador = lazy(() => import('./pages/dashboard/Cotizador'));
const PanolPrestamos = lazy(() => import('./pages/dashboard/PanolPrestamos'));
const BIComando = lazy(() => import('./pages/dashboard/BIComando'));

const PageLoader = () => (
  <div className="min-h-screen bg-[#050b14] flex flex-col items-center justify-center gap-4">
    <div className="w-10 h-10 border-4 border-[#EE8C2C] border-t-transparent rounded-full animate-spin" />
    <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.3em]">Cargando módulo...</p>
  </div>
);

const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuthStore();

  // ⏳ Esperar a que Firebase confirme la sesión antes de redirigir
  if (loading) {
    return <PageLoader />;
  }

  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

export const FeatureRoute = ({ feature, anyOf, children }) => {
  const tenant = useAuthStore((state) => state.tenant);
  const user = useAuthStore((state) => state.user);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const features = tenant?.features || {};
  const isMjmInShadow =
    feature === 'erp_mjm' &&
    tenant?.estadoSuscripcion === 'gestion_interna_mjm' &&
    (isSuperAdmin || user?.tenantId === 'mjm-interno');
  const allowed = isMjmInShadow || (Array.isArray(anyOf) && anyOf.length > 0
    ? anyOf.some((key) => features[key] === true)
    : Boolean(feature && features[feature] === true));

  return allowed ? children : <Navigate to="/dashboard" replace />;
};

function AppRoutes() {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const tenant = useAuthStore((state) => state.tenant);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);

  useEffect(() => {
    const unsub = initializeAuth();
    const persistTelemetry = (rec) => addDoc(collection(db, 'system_telemetry_errors'), rec);
    const onErr = (ev) => {
      const { user, tenant: t } = useAuthStore.getState();
      reportGembaError(
        ev?.error || ev?.message || 'WindowError',
        {
          severity: 'ERROR',
          source: 'CLIENT_BOUNDARY',
          routeOrComponent: window.location.pathname,
          tenantId: t?.estadoSuscripcion === 'gestion_interna_mjm' ? (user?.tenantId || null) : (t?.id || user?.tenantId || null),
          userIdOrStation: user?.id || null,
          rol: user?.rol || null,
        },
        persistTelemetry
      );
    };
    const onRej = (ev) => {
      const { user, tenant: t } = useAuthStore.getState();
      reportGembaError(
        ev?.reason || 'UnhandledRejection',
        {
          severity: 'ERROR',
          source: 'CLIENT_BOUNDARY',
          routeOrComponent: window.location.pathname,
          tenantId: t?.estadoSuscripcion === 'gestion_interna_mjm' ? (user?.tenantId || null) : (t?.id || user?.tenantId || null),
          userIdOrStation: user?.id || null,
          rol: user?.rol || null,
        },
        persistTelemetry
      );
    };
    window.addEventListener('error', onErr);
    window.addEventListener('unhandledrejection', onRej);
    return () => {
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
      if (unsub) unsub();
    };
  }, [initializeAuth]);

  // Inject Branding CSS Variables dynamically
  useEffect(() => {
    if (tenant) {
      const root = document.documentElement;
      root.style.setProperty('--color-mjm-navy', tenant.color_institucional_principal || '#234c74');
      root.style.setProperty('--color-mjm-orange', tenant.color_institucional_secundario || '#f7931b');
    }
  }, [tenant]);

  return (
    <GembaErrorBoundary>
      <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />

          {/* Private Dashboard Routes */}
          <Route path="/dashboard" element={<PrivateRoute><DashboardLayout /></PrivateRoute>}>
            <Route index element={<DashboardKPIs />} />

            {/* Inventario y Hojas de Vida */}
            <Route path="inventario" element={<Inventario />} />
            <Route path="inventario/:id" element={<HojaDeVida />} />

            {/* Planificador Operativo Unificado */}
            <Route path="calendario" element={<Calendario />} />

            {/* Tablero Kanban de Ejecución Táctica */}
            <Route path="kanban" element={<KanbanMetrologico />} />

            {/* Aseguramiento Metrológico */}
            <Route path="aseguramiento" element={<AsegMetrologico />} />

            {/* Otros módulos */}
            <Route path="solicitudes" element={isSuperAdmin ? <ChatbotSubmissions /> : <Navigate to="/dashboard" replace />} />
            <Route path="ia-lab" element={<IAVerificationLab />} />
            <Route
              path="panol"
              element={
                <FeatureRoute anyOf={['prestamos_qr', 'herramientas_no_asegurables']}>
                  <PanolPrestamos />
                </FeatureRoute>
              }
            />
            <Route
              path="bi-comando"
              element={
                <FeatureRoute feature="bi_comando">
                  <BIComando />
                </FeatureRoute>
              }
            />
            <Route path="cotizador" element={isSuperAdmin ? <Cotizador /> : <Navigate to="/dashboard" replace />} />
            <Route path="settings" element={isSuperAdmin ? <Settings /> : <Navigate to="/dashboard" replace />} />

            {/* ERP Interno MJM (Fase 2 — /dashboard/erp/*) */}
            {ERP_NAV_CONFIG.map((mod) => {
              const ActiveView = ERP_VIEW_MAP[mod.key];
              return (
                <Route
                  key={mod.key}
                  path={`erp/${mod.key}`}
                  element={
                    <FeatureRoute feature="erp_mjm">
                      <RoleRoute allowedRoles={mod.roles} allowSuplenteGerente={Boolean(mod.allowSuplente)}>
                        {ActiveView ? <ActiveView /> : <Navigate to="/dashboard" replace />}
                      </RoleRoute>
                    </FeatureRoute>
                  }
                />
              );
            })}
            <Route path="erp/cronograma" element={<Navigate to="/dashboard/erp/cronograma-global" replace />} />
          </Route>

          {/* Portales Públicos (Hito 2 & Hito 3) */}
          <Route path="/oferta/:token" element={<OfertaPublicaCliente />} />
          <Route path="/estado/:token" element={<EstadoPublicoOS />} />

          {/* Ruta de Impresión de Hoja de Vida - FUERA DEL LAYOUT DE DASHBOARD */}
          <Route 
            path="/dashboard/inventario/imprimir/:id" 
            element={
              <PrivateRoute>
                <HojaDeVidaPrint />
              </PrivateRoute>
            } 
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
    </GembaErrorBoundary>
  );
}

export default AppRoutes;
