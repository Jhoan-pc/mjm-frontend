import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useErpStore } from '../store/erpStore';

/**
 * Garantiza suscripción única de `useErpStore` para el usuario autenticado en MJM ERP.
 */
export function useErpBootstrap() {
  const { user, isSuperAdmin } = useAuthStore();
  const erp = useErpStore();

  useEffect(() => {
    if (!user) return;
    if ((erp._unsubs || []).length === 0) {
      erp.subscribeErpCore({ rol: user.rol, uid: user.id, isSuperAdmin });
    }
  }, [user?.id, user?.rol, isSuperAdmin]);

  return erp;
}

/**
 * Normaliza texto para búsqueda insensible a tildes, mayúsculas y ñ.
 */
export function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}
