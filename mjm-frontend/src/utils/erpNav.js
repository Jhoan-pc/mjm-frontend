/**
 * @fileoverview Helpers de navegación en 5 Workspaces, breadcrumbs limpios y badges RBAC para ERP MJM.
 * Mantiene ERP_NAV_CONFIG plano para compatibilidad directa con App.jsx.
 */

export const ERP_WORKSPACES = [
  { key: 'direccion', label: 'Dirección', iconName: 'Inbox' },
  { key: 'comercial', label: 'Comercial', iconName: 'Briefcase' },
  { key: 'operaciones', label: 'Operaciones', iconName: 'Microscope' },
  { key: 'finanzas', label: 'Finanzas', iconName: 'Landmark' },
  { key: 'planeacion', label: 'Planeación', iconName: 'CalendarClock' },
];

export const ERP_NAV_CONFIG = [
  { key: 'gerencia', workspace: 'direccion', label: 'Buzón & Aprobaciones', path: '/dashboard/erp/gerencia', roles: ['mjm_gerente'], allowSuplente: true },
  { key: 'indicadores', workspace: 'direccion', label: 'KPIs & SGC', path: '/dashboard/erp/indicadores', roles: ['mjm_gerente', 'mjm_admin'] },

  { key: 'comercial', workspace: 'comercial', label: 'Oportunidades & Clientes', path: '/dashboard/erp/comercial', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente'] },
  { key: 'cotizador', workspace: 'comercial', label: 'Cotizador', path: '/dashboard/erp/cotizador', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'catalogo', workspace: 'comercial', label: 'Catálogo & Tarifas', path: '/dashboard/erp/catalogo', roles: ['mjm_gerente', 'mjm_admin'] },
  { key: 'simulador-aseguramiento', workspace: 'comercial', label: 'Simulador 5 Años', path: '/dashboard/erp/simulador-aseguramiento', roles: ['mjm_gerente', 'mjm_admin'] },

  { key: 'ordenes', workspace: 'operaciones', label: 'Órdenes de Servicio', path: '/dashboard/erp/ordenes', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo', 'mjm_contadora'] },
  { key: 'laboratorio', workspace: 'operaciones', label: 'Laboratorio & Logística', path: '/dashboard/erp/laboratorio', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo'] },
  { key: 'liberacion', workspace: 'operaciones', label: 'Liberación Técnica', path: '/dashboard/erp/liberacion', roles: ['mjm_gerente'], allowSuplente: true },
  { key: 'proyectos', workspace: 'operaciones', label: 'Proyectos & Hitos', path: '/dashboard/erp/proyectos', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo'] },

  { key: 'tesoreria', workspace: 'finanzas', label: 'Tesorería & Cartera', path: '/dashboard/erp/tesoreria', roles: ['mjm_gerente', 'mjm_admin', 'mjm_contadora'] },
  { key: 'gastos', workspace: 'finanzas', label: 'Gastos de Campo', path: '/dashboard/erp/gastos', roles: ['mjm_gerente', 'mjm_admin', 'mjm_asistente', 'mjm_apoyo', 'mjm_contadora'] },

  { key: 'cronograma-global', workspace: 'planeacion', label: 'Cronograma & Renovaciones', path: '/dashboard/erp/cronograma-global', roles: ['mjm_gerente', 'mjm_admin'] },
];

const EXACT_BREADCRUMBS = {
  '/dashboard': 'Tablero General',
  '/dashboard/inventario': 'Inventario de Activos',
  '/dashboard/calendario': 'Cronograma de Calibración',
  '/dashboard/kanban': 'Gestión Operativa',
  '/dashboard/ia-lab': 'Confirmación Metrológica (ISO 10012)',
  '/dashboard/aseguramiento': 'Comprobación Metrológica en Planta',
  '/dashboard/panol': 'Pañol & Préstamos',
  '/dashboard/bi-comando': 'BI Ejecutivo de Comando',
  '/dashboard/cotizador': 'Cotizador SaaS',
  '/dashboard/solicitudes': 'Solicitudes Chatbot',
  '/dashboard/settings': 'Ajustes del Sistema',
  '/dashboard/erp/gerencia': 'Dirección · Buzón & Aprobaciones',
  '/dashboard/erp/comercial': 'Comercial · Oportunidades & Clientes',
  '/dashboard/erp/cotizador': 'Comercial · Cotizador',
  '/dashboard/erp/catalogo': 'Comercial · Catálogo & Tarifas',
  '/dashboard/erp/ordenes': 'Operaciones · Órdenes de Servicio',
  '/dashboard/erp/laboratorio': 'Operaciones · Laboratorio & Logística',
  '/dashboard/erp/liberacion': 'Operaciones · Liberación Técnica',
  '/dashboard/erp/proyectos': 'Operaciones · Proyectos & Hitos',
  '/dashboard/erp/tesoreria': 'Finanzas · Tesorería & Cartera',
  '/dashboard/erp/gastos': 'Finanzas · Gastos de Campo',
  '/dashboard/erp/indicadores': 'Dirección · KPIs & SGC',
  '/dashboard/erp/cronograma-global': 'Planeación · Cronograma & Renovaciones',
  '/dashboard/erp/simulador-aseguramiento': 'Comercial · Simulador 5 Años',
};

export function getBreadcrumbLabel(pathname = '') {
  if (EXACT_BREADCRUMBS[pathname]) return EXACT_BREADCRUMBS[pathname];
  if (pathname.startsWith('/dashboard/inventario/')) return 'Hoja de Vida de Instrumento';
  return 'Tablero General';
}

export function getDefaultLandingRoute(user, isSuperAdmin = false) {
  if (isSuperAdmin) return '/dashboard';
  const rol = user?.rol;
  if (rol === 'mjm_gerente') return '/dashboard/erp/gerencia';
  if (rol === 'mjm_admin') return '/dashboard/erp/ordenes';
  if (rol === 'mjm_asistente') return '/dashboard/erp/comercial';
  if (rol === 'mjm_apoyo') return '/dashboard/erp/laboratorio';
  if (rol === 'mjm_contadora') return '/dashboard/erp/tesoreria';
  return '/dashboard';
}

export function getErpNavItems({ rol, isSuperAdmin = false, isSuplenteGerenteActivo = false }) {
  return ERP_NAV_CONFIG.filter((item) => {
    if (isSuperAdmin) return true;
    if (item.roles.includes(rol)) return true;
    if (item.allowSuplente && rol === 'mjm_admin' && isSuplenteGerenteActivo) return true;
    return false;
  });
}

export function getErpWorkspaceGroups(authOpts) {
  const allowed = getErpNavItems(authOpts);
  return ERP_WORKSPACES.map((ws) => {
    const tabs = allowed.filter((item) => item.workspace === ws.key);
    return { ...ws, tabs, defaultPath: tabs[0]?.path || null };
  }).filter((ws) => ws.tabs.length > 0);
}

export function getWorkspaceByPathname(pathname = '', authOpts = {}) {
  const groups = getErpWorkspaceGroups(authOpts);
  return groups.find((ws) => ws.tabs.some((t) => pathname === t.path || pathname.startsWith(`${t.path}/`))) || null;
}

const ROLE_BADGES = {
  mjm_gerente: { label: 'Gerente MJM', cls: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' },
  mjm_admin: { label: 'Admin MJM', cls: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30' },
  mjm_asistente: { label: 'Asistente MJM', cls: 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30' },
  mjm_apoyo: { label: 'Apoyo Lab MJM', cls: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30' },
  mjm_contadora: { label: 'Contadora MJM', cls: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' },
};

export function getRoleBadgeInfo(rol) {
  return ROLE_BADGES[rol] || null;
}
