import React from 'react';
import { Building } from 'lucide-react';
import { MJM_INTERNAL_TENANT_ID } from '../../utils/erpCore';

/**
 * Conmutador de Tenant Shadow para mandos internos MJM (mjm_gerente / mjm_admin).
 */
export default function ShadowTenantSwitcher({
  isSuperAdmin,
  user,
  tenant,
  shadowTenants,
  onSwitch,
}) {
  if (
    isSuperAdmin ||
    user?.tenantId !== MJM_INTERNAL_TENANT_ID ||
    !['mjm_gerente', 'mjm_admin'].includes(user?.rol)
  ) {
    return null;
  }

  return (
    <div className="flex items-center gap-1.5 bg-[var(--background)] px-2.5 py-1 rounded-lg border border-[var(--outline-color)] shadow-sm">
      <Building size={12} className="text-[#f7931b] shrink-0" />
      <select
        value={tenant?.id || MJM_INTERNAL_TENANT_ID}
        onChange={(e) => onSwitch(e.target.value)}
        className="bg-[var(--background)] text-[11px] font-bold text-[var(--text-main)] outline-none cursor-pointer pr-1 max-w-[130px] sm:max-w-[180px] truncate"
      >
        <option value={MJM_INTERNAL_TENANT_ID} className="bg-white dark:bg-[#070C18] text-slate-900 dark:text-white">
          MJM Interno (ERP)
        </option>
        {(shadowTenants || []).map((t) => (
          <option key={t.id} value={t.id} className="bg-white dark:bg-[#070C18] text-slate-900 dark:text-white">
            {t.nombre_empresa} (Gestión MJM)
          </option>
        ))}
      </select>
    </div>
  );
}
