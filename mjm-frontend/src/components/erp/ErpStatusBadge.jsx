import React from 'react';

const STATUS_MAP = {
  // CRM / Leads
  captada: { label: 'Captada', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  prospecto: { label: 'Prospecto', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  contactado: { label: 'Contactado', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  calificada: { label: 'Calificada', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
  calificado: { label: 'Calificado', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
  cotizada: { label: 'Cotizada', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  ganada: { label: 'Ganada', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  ganado: { label: 'Ganado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  perdida: { label: 'Perdida', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  perdido: { label: 'Perdido', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  // Cotizaciones
  borrador: { label: 'Borrador', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  pendiente_aprobacion: { label: 'Pend. Aprobación', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  enviada: { label: 'Enviada', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  en_negociacion: { label: 'En negociación', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  aprobada: { label: 'Aprobada', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  aceptada: { label: 'Aceptada', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  rechazada: { label: 'Rechazada', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  cancelada: { label: 'Cancelada', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  vencida: { label: 'Vencida', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300' },
  // Órdenes de Servicio FSM
  '1_apertura': { label: '1 · Apertura', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  '2_programada': { label: '2 · Programada', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  '2_en_espera_ingreso': { label: '2 · Espera ingreso', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  '3_en_ejecucion': { label: '3 · En ejecución', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  '4_pendiente_liberacion': { label: '4 · Pend. Liberación', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
  '4_lista_para_liberar': { label: '4 · Lista p/ liberar', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
  '5_liberada': { label: '5 · Liberada', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  '6_entregada_cerrada': { label: '6 · Entregada', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300' },
  '6_entregada': { label: '6 · Entregada', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300' },
  bloqueada_excepcion: { label: 'Bloqueada', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  // Genéricos / Tesorería / Hitos / Gastos
  pendiente: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  en_ejecucion: { label: 'En ejecución', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  en_curso: { label: 'En curso', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  aprobado_cliente: { label: 'Aprobado cliente', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  facturado: { label: 'Facturado', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
  proyectado: { label: 'Proyectado', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  vencido: { label: 'Vencido', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  registrado: { label: 'Registrado', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  aprobado: { label: 'Aprobado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  rechazado: { label: 'Rechazado', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
  exportado_siigo: { label: 'Exportado Siigo', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300' },
  abierta: { label: 'Abierta', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  resuelta: { label: 'Resuelta', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  completado: { label: 'Completado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  cerrado: { label: 'Cerrado', cls: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200' },
  pagado: { label: 'Pagado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  parcial: { label: 'Parcial', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  activo: { label: 'Activo', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  inactivo: { label: 'Inactivo', cls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

/**
 * Badge semántico humano en español para cualquier estado `snake_case` del ERP.
 */
export default function ErpStatusBadge({ status, labelOverride, className = '' }) {
  const key = String(status || '').trim();
  const entry = STATUS_MAP[key] || {
    label: key ? key.replace(/_/g, ' ') : 'Sin estado',
    cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-tight whitespace-nowrap ${entry.cls} ${className}`}
    >
      {labelOverride || entry.label}
    </span>
  );
}
