import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { getDefaultLandingRoute } from '../utils/erpNav';

/**
 * Guarda de ruta por rol interno ERP MJM (SPEC_FASE_2 §5.1).
 * SuperAdmin siempre pasa; mjm_admin con suplencia activa pasa donde allowSuplenteGerente=true.
 */
export default function RoleRoute({ allowedRoles = [], allowSuplenteGerente = false, children }) {
  const user = useAuthStore((state) => state.user);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const isSuplenteGerenteActivo = useAuthStore((state) => state.isSuplenteGerenteActivo);

  const rol = user?.rol;
  const authorized =
    isSuperAdmin ||
    allowedRoles.includes(rol) ||
    (allowSuplenteGerente && rol === 'mjm_admin' && isSuplenteGerenteActivo);

  if (!authorized) {
    return <Navigate to={getDefaultLandingRoute(user, isSuperAdmin)} replace />;
  }

  return children;
}
