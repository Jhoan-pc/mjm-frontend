import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { getWorkspaceByPathname } from '../../utils/erpNav';

/**
 * Barra horizontal de sub-tabs del Workspace activo en /dashboard/erp/*.
 */
export default function ErpWorkspaceTabs() {
  const location = useLocation();
  const { user, isSuperAdmin, isSuplenteGerenteActivo } = useAuthStore();

  const workspace = getWorkspaceByPathname(location.pathname, {
    rol: user?.rol,
    isSuperAdmin,
    isSuplenteGerenteActivo,
  });

  if (!workspace || workspace.tabs.length <= 1) return null;

  return (
    <div className="print:hidden border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto pb-px">
      {workspace.tabs.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.path}
          className={({ isActive }) =>
            `px-3.5 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
              isActive
                ? 'border-[#234c74] dark:border-[#f7931b] text-[#234c74] dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </div>
  );
}
