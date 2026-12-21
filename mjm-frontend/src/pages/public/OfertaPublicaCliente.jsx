import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileCheck2, Printer, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { fetchPublicOfferRemote, uploadPublicQuoteAcceptanceRemote } from '../../services/erpService';

const PAGO_LABELS = {
  anticipado: 'Anticipado',
  contado: 'Contado',
  contra_entrega: 'Contra entrega',
  credito_30: 'Crédito 30 días',
  credito_60: 'Crédito 60 días',
  hitos: 'Por hitos',
};

export default function OfertaPublicaCliente() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [oferta, setOferta] = useState(null);
  const [error, setError] = useState(null);
  const [firmante, setFirmante] = useState('');
  const [ocNum, setOcNum] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadOk, setUploadOk] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetchPublicOfferRemote(token);
        if (!active) return;
        if (!res?.found) {
          setError('Esta oferta no es válida o fue reemplazada por una versión más reciente.');
        } else {
          setOferta(res.oferta);
        }
      } catch (err) {
        if (active) setError(err?.message || 'No fue posible cargar la oferta.');
      } finally {
        if (active) setLoading(false);
      }
    };
    if (token) load();
    return () => {
      active = false;
    };
  }, [token]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setError('El archivo supera el máximo permitido de 7 MB.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await uploadPublicQuoteAcceptanceRemote({
        token,
        nombreFirmante: firmante,
        ordenCompraNum: ocNum,
        archivoBase64: base64,
        archivoNombre: file.name,
        contentType: file.type || 'application/pdf',
      });
      setUploadOk(res.aceptacionDocumentoUrl);
    } catch (err) {
      setError(err?.message || 'Error al subir la aceptación.');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm font-bold text-[#234c74]">Cargando oferta comercial...</div>;
  }

  if (error && !oferta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-2 shadow-sm">
          <AlertTriangle className="w-8 h-8 text-[#f7931b] mx-auto" />
          <h1 className="text-lg font-extrabold text-[#234c74]">Enlace no disponible</h1>
          <p className="text-xs text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-bold uppercase text-[#f7931b]">Asesorías Integrales MJM S.A.S. · NIT 901.428.256-5</p>
            <p className="text-[11px] text-slate-500">proyectos@asesoriasmjm.com · Tel. (601) 2217890 - (57) 3159253952 · Bogotá - Colombia</p>
            <h1 className="text-xl font-extrabold text-[#234c74]">Oferta Comercial {oferta.consecutivo} (v{oferta.versionActual})</h1>
            <p className="text-xs text-slate-500">Cliente: {oferta.clienteNombre} · Validez: {oferta.validezDias} días · Pago: {PAGO_LABELS[oferta.condicionesPago] || oferta.condicionesPago}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (token) {
                fetchPublicOfferRemote(token, 'descarga_pdf').catch((err) =>
                  console.warn('[OfertaPublica] No se pudo registrar descarga_pdf:', err?.message || err)
                );
              }
              window.print();
            }}
            className="print:hidden px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Imprimir / PDF
          </button>
        </div>

        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-left text-slate-500">
              <th className="py-2">Descripción</th>
              <th className="py-2 text-center">Cant.</th>
              <th className="py-2 text-right">Vr. Unitario</th>
              <th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(oferta.items || []).map((it, idx) => (
              <tr key={it.id || idx}>
                <td className="py-2.5 font-medium">{it.descripcion}</td>
                <td className="py-2.5 text-center">{it.cantidad}</td>
                <td className="py-2.5 text-right">${Number(it.precioUnitarioCOP || 0).toLocaleString('es-CO')}</td>
                <td className="py-2.5 text-right font-bold">${(Number(it.cantidad || 0) * Number(it.precioUnitarioCOP || 0)).toLocaleString('es-CO')}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t pt-4 space-y-1 text-xs text-right">
          <p>Subtotal: <b>${Number(oferta.subtotalCOP || 0).toLocaleString('es-CO')}</b></p>
          {oferta.valorDescuentoCOP > 0 && <p>Descuento: <b>-${Number(oferta.valorDescuentoCOP).toLocaleString('es-CO')}</b></p>}
          <p>IVA ({oferta.ivaPct}%): <b>${Number(oferta.ivaCOP || 0).toLocaleString('es-CO')}</b></p>
          <p className="text-base font-extrabold text-[#234c74]">Total COP: ${Number(oferta.totalCOP || 0).toLocaleString('es-CO')}</p>
          <p className="text-[11px] text-slate-500 pt-2 text-left">
            Pertenecemos al Régimen Simple de Tributación (RST), por tanto no procede la aplicación de retenciones en la fuente e ICA, de acuerdo al artículo 911 del Estatuto Tributario colombiano. Cuenta bancaria: ahorros Bancolombia N° 67400000507.
          </p>
        </div>

        {oferta.estado === 'enviada' && (
          <div className="print:hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-[#234c74]"><FileCheck2 className="w-4 h-4 text-[#f7931b]" /> Aceptación Formal / Orden de Compra</h2>
            {error && <p className="text-xs text-rose-600 font-bold">{error}</p>}
            {uploadOk || oferta.aceptacionDocumentoUrl ? (
              <p className="text-xs text-emerald-600 font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Documento de aceptación registrado correctamente.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={firmante} onChange={(e) => setFirmante(e.target.value)} placeholder="Nombre quien aprueba" className="px-3 py-2 text-xs rounded-xl border bg-white" />
                  <input value={ocNum} onChange={(e) => setOcNum(e.target.value)} placeholder="Número de Orden de Compra (opcional)" className="px-3 py-2 text-xs rounded-xl border bg-white" />
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-4 h-4" /> {uploading ? 'Subiendo...' : 'Subir OC o Aceptación (PDF/Imagen <= 7MB)'}
                  <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={handleFileChange} className="hidden" disabled={uploading} />
                </label>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
