import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ClipboardCheck, Download, Lock, AlertTriangle } from 'lucide-react';
import { getPublicOsStatusRemote } from '../../services/erpService';
import ErpStatusBadge from '../../components/erp/ErpStatusBadge';

const LINEA_LABELS = {
  calibracion: 'Calibración',
  verificacion: 'Verificación',
  mantenimiento: 'Mantenimiento',
  asesoria_consultoria: 'Asesoría y Consultoría',
  planes_aseguramiento: 'Planes de Aseguramiento',
  capacitacion: 'Capacitación',
  software_saas: 'Software SaaS',
  suministros_industriales: 'Suministros Industriales',
};

export default function EstadoPublicoOS() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [os, setOs] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await getPublicOsStatusRemote(token);
        if (!active) return;
        if (!res?.found) {
          setError('Orden de servicio no encontrada o enlace inválido.');
        } else {
          setOs(res.os);
        }
      } catch (err) {
        if (active) setError(err?.message || 'Error consultando el estado.');
      } finally {
        if (active) setLoading(false);
      }
    };
    if (token) load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-bold text-[#234c74]">Consultando estado de servicio...</div>;
  }

  if (error || !os) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md bg-white border rounded-2xl p-6 text-center space-y-2 shadow-sm">
          <AlertTriangle className="w-8 h-8 text-[#f7931b] mx-auto" />
          <h1 className="text-lg font-extrabold text-[#234c74]">Enlace no disponible</h1>
          <p className="text-xs text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-6 shadow-sm space-y-5">
        <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-[#f7931b]">Asesorías Integrales MJM S.A.S.</p>
            <h1 className="font-space text-xl font-extrabold text-[#234c74]">Orden de Servicio {os.consecutivoOS}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{os.clienteNombre} · {LINEA_LABELS[os.lineaNegocio] || os.lineaNegocio} · Compromiso: {os.fechaCompromiso}</p>
          </div>
          <ClipboardCheck className="w-7 h-7 text-[#234c74]" />
        </div>

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
          <span className="flex items-center gap-2">Estado actual: <ErpStatusBadge status={os.estado} /></span>
          {os.requierePagoPrevioEntrega && os.estadoPago !== 'pagado_total' && (
            <span className="flex items-center gap-1 text-amber-600 font-semibold">
              <Lock className="w-3.5 h-3.5" /> Descarga sujeta a pago confirmado
            </span>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="font-space text-sm font-bold text-[#234c74]">Equipos / Entregables</h2>
          {(os.equipos || []).map((eq) => (
            <div key={eq.id} className="p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-900">{eq.equipo}</p>
                <div className="flex items-center gap-2 mt-0.5 text-slate-500">
                  <span>Serial: {eq.serial || '—'}</span>
                  <ErpStatusBadge status={eq.estadoEquipo || 'en_proceso'} />
                </div>
              </div>
              {os.puedeDescargar && eq.certificadoUrl ? (
                <a href={eq.certificadoUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-[#234c74] text-white font-semibold flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> Certificado
                </a>
              ) : (
                <span className="text-[11px] text-slate-400">No disponible</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
