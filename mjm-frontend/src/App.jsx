import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing from './pages/Landing';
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
  const features = tenant?.features || {};
  const allowed = Array.isArray(anyOf) && anyOf.length > 0
    ? anyOf.some((key) => features[key] === true)
    : Boolean(feature && features[feature] === true);

  return allowed ? children : <Navigate to="/dashboard" replace />;
};

function AppRoutes() {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const tenant = useAuthStore((state) => state.tenant);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);

  useEffect(() => {
    const unsub = initializeAuth();
    return () => {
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
            <Route path="cotizador" element={<Cotizador />} />
            <Route path="settings" element={isSuperAdmin ? <Settings /> : <Navigate to="/dashboard" replace />} />
          </Route>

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
  );
}

export default AppRoutes;
