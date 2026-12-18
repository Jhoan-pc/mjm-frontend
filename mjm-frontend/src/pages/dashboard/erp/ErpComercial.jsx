import React, { useMemo, useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Search,
  Building2,
  UserCheck,
  UserX,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import ModuleProcessGuide from '../../../components/erp/ModuleProcessGuide';
import ProcessTooltip from '../../../components/erp/ProcessTooltip';
import { ERP_MODULE_GUIDES, ERP_TOOLTIPS } from '../../../utils/erpGuides';
import { calculateDianDV, cleanTaxId, normalizeWhatsappE164 } from '../../../utils/erpCore';
import {
  activateShadowTenantToSaas,
  createOportunidad,
  createShadowTenantRemote,
  provisionErpUserRemote,
  revokeUserSessionRemote,
  saveClienteErp,
  transitionOportunidadRemote,
} from '../../../services/erpService';

const LINEAS = [
  'calibracion',
  'verificacion',
  'mantenimiento',
  'asesoria_consultoria',
  'planes_aseguramiento',
  'capacitacion',
  'software_saas',
  'suministros_industriales',
];

const EMPTY_CLIENTE = {
  razonSocial: '',
  siglas: '',
  nit: '',
  contactoPrincipal: '',
  email: '',
  whatsappE164: '',
  ciudad: 'Bogotá',
  direccionFacturacion: '',
  regimenTributario: 'Responsable de IVA',
  responsabilidadFiscal: 'O-13',
  correoFacturacion: '',
  tipoRelacion: 'prospecto',
  clientTenantId: '',
  desactivarAvisoAutomatico: false,
};

export default function ErpComercial() {
  const { user, isSuperAdmin, isSuplenteGerenteActivo, shadowTenants, loadShadowTenants } = useAuthStore();
  const { clientes, oportunidades } = useErpBootstrap();
  const [tab, setTab] = useState('oportunidades');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const [opForm, setOpForm] = useState({
    clienteId: '',
    lineaNegocio: 'calibracion',
    origen: 'correo',
    valorEstimadoCOP: 0,
    fechaProximaAccion: new Date().toISOString().slice(0, 10),
    notas: '',
  });
  const [cliForm, setCliForm] = useState(EMPTY_CLIENTE);
  const [editingClienteId, setEditingClienteId] = useState(null);
  const [shadowForm, setShadowForm] = useState({ slug: '', nombreEmpresa: '', nit: '' });
  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({
    nombre: '',
    email: '',
    password: '',
    rol: 'mjm_asistente',
    competenciasMagnitudes: '',
    fechaExpiracionAcceso: '',
  });

  const esGerenteOSuper = isSuperAdmin || user?.rol === 'mjm_gerente';
  const esMando = esGerenteOSuper || user?.rol === 'mjm_admin';
  const qNorm = normalizeSearchText(search);

  const loadInternalStaff = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'usuarios'), where('tenantId', '==', 'mjm-interno')));
      setStaffList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      notify('err', err?.message || 'No fue posible cargar la lista de colaboradores.');
    }
  };

  useEffect(() => {
    if (tab === 'accesos' && esMando) loadInternalStaff();
  }, [tab, esMando]);

  const filteredOps = useMemo(() => {
    return (oportunidades || []).filter((o) =>
      !qNorm || normalizeSearchText(`${o.clienteNombre} ${o.lineaNegocio} ${o.estado} ${o.origen}`).includes(qNorm)
    );
  }, [oportunidades, qNorm]);

  const filteredClientes = useMemo(() => {
    return (clientes || []).filter((c) =>
      !qNorm || normalizeSearchText(`${c.razonSocial} ${c.nit} ${c.contactoPrincipal} ${c.ciudad}`).includes(qNorm)
    );
  }, [clientes, qNorm]);

  const nitCheck = useMemo(() => {
    const clean = cleanTaxId(cliForm.nit);
    const digits = clean.replace(/\D/g, '');
    return digits.length >= 6 ? calculateDianDV(digits.slice(0, 9)) : null;
  }, [cliForm.nit]);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const handleCreateOp = async (e) => {
    e.preventDefault();
    const cli = clientes.find((c) => c.id === opForm.clienteId);
    if (!cli) return notify('err', 'Selecciona un cliente primero.');
    setBusy(true);
    try {
      await createOportunidad({ ...opForm, clienteNombre: cli.razonSocial }, user.id);
      setOpForm({ ...opForm, valorEstimadoCOP: 0, notas: '' });
      notify('ok', 'Oportunidad captada registrada.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionOp = async (op, destino) => {
    let payload = {};
    if (destino === 'perdida') {
      const motivo = window.prompt('Motivo de cierre como perdida:');
      if (!motivo?.trim()) return;
      payload.motivoCierrePerdida = motivo.trim();
    }
    setBusy(true);
    try {
      await transitionOportunidadRemote({
        oportunidad: op,
        destino,
        rol: user.rol,
        isSuperAdmin,
        isSuplenteGerenteActivo,
        payload,
      });
      notify('ok', `Oportunidad actualizada a ${destino}.`);
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCliente = async (e) => {
    e.preventDefault();
    if (!cliForm.razonSocial.trim()) return notify('err', 'Razón social obligatoria.');
    if (cliForm.whatsappE164 && !normalizeWhatsappE164(cliForm.whatsappE164).valid) {
      return notify('err', 'WhatsApp inválido. Usa formato +573001234567.');
    }
    setBusy(true);
    try {
      await saveClienteErp(cliForm, editingClienteId);
      setCliForm(EMPTY_CLIENTE);
      setEditingClienteId(null);
      notify('ok', 'Cliente ERP guardado.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateShadow = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await createShadowTenantRemote(shadowForm);
      setShadowForm({ slug: '', nombreEmpresa: '', nit: '' });
      await loadShadowTenants?.();
      notify('ok', 'Shadow Tenant creado en gestión interna.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleProvisionStaff = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const expMs = staffForm.fechaExpiracionAcceso ? Date.parse(staffForm.fechaExpiracionAcceso) : null;
      await provisionErpUserRemote({
        nombre: staffForm.nombre.trim(),
        email: staffForm.email.trim(),
        password: staffForm.password,
        rol: staffForm.rol,
        tenantId: 'mjm-interno',
        activo: true,
        fechaExpiracionAcceso: Number.isFinite(expMs) ? expMs : null,
        competenciasMagnitudes: staffForm.competenciasMagnitudes
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setStaffForm({ nombre: '', email: '', password: '', rol: 'mjm_asistente', competenciasMagnitudes: '', fechaExpiracionAcceso: '' });
      await loadInternalStaff();
      notify('ok', 'Colaborador aprovisionado con Custom Claims.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeStaff = async (uid) => {
    if (!window.confirm('¿Revocar acceso e invalidar sesión activa de este usuario?')) return;
    setBusy(true);
    try {
      await revokeUserSessionRemote(uid);
      await loadInternalStaff();
      notify('ok', 'Sesión y acceso revocados.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b] flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">M1 · Comercial, Clientes & Accesos</h1>
              <ProcessTooltip {...ERP_TOOLTIPS.perfilFiscalDian} />
            </div>
            <p className="text-xs text-slate-500">Embudo comercial, perfil fiscal DIAN, Shadow Tenants y usuarios internos MJM.</p>
          </div>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, NIT, estado..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'oportunidades', label: `Oportunidades (${oportunidades.length})` },
          { id: 'clientes', label: `Clientes ERP (${clientes.length})` },
          ...(esMando ? [{ id: 'accesos', label: 'Shadow Tenants & Staff MJM' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors ${tab === t.id ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'oportunidades' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleCreateOp} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 h-fit">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><Plus className="w-4 h-4 text-[#f7931b]" /> Nueva Oportunidad</h2>
            <select value={opForm.clienteId} onChange={(e) => setOpForm({ ...opForm, clienteId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required>
              <option value="">Seleccionar cliente ERP...</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
            </select>
            <select value={opForm.lineaNegocio} onChange={(e) => setOpForm({ ...opForm, lineaNegocio: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
              {LINEAS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={opForm.origen} onChange={(e) => setOpForm({ ...opForm, origen: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                {['correo', 'whatsapp', 'llamada', 'chatbot', 'aniversario_postventa'].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
              <input type="date" value={opForm.fechaProximaAccion} onChange={(e) => setOpForm({ ...opForm, fechaProximaAccion: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            </div>
            <input type="number" min="0" value={opForm.valorEstimadoCOP} onChange={(e) => setOpForm({ ...opForm, valorEstimadoCOP: Number(e.target.value) })} placeholder="Valor estimado COP" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            <button disabled={busy} className="w-full py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold hover:opacity-95">Registrar Captación</button>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {filteredOps.map((op) => (
              <div key={op.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">{op.clienteNombre}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#234c74]/10 text-[#234c74] dark:text-[#f7931b]">{op.estado}</span>
                  </div>
                  <p className="text-xs text-slate-500">{op.lineaNegocio} · Origen: {op.origen} · Próxima acción: {op.fechaProximaAccion} · ${Number(op.valorEstimadoCOP || 0).toLocaleString('es-CO')}</p>
                </div>
                {esMando && (
                  <div className="flex flex-wrap gap-1.5">
                    {op.estado === 'captada' && (
                      <button onClick={() => handleTransitionOp(op, 'calificada')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1">
                        Calificar <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {['captada', 'calificada', 'cotizada'].includes(op.estado) && (
                      <button onClick={() => handleTransitionOp(op, 'perdida')} className="px-2.5 py-1 rounded-lg bg-rose-600/10 text-rose-600 text-[11px] font-bold">
                        Perdida
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            {filteredOps.length === 0 && <p className="text-xs text-slate-500 p-4">Sin oportunidades registradas.</p>}
          </div>
        </div>
      )}

      {tab === 'clientes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleSaveCliente} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-extrabold">{editingClienteId ? 'Editar Cliente ERP' : 'Nuevo Cliente ERP'}</h2>
            <input value={cliForm.razonSocial} onChange={(e) => setCliForm({ ...cliForm, razonSocial: e.target.value })} placeholder="Razón Social *" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
            <div className="grid grid-cols-2 gap-2">
              <input value={cliForm.nit} onChange={(e) => setCliForm({ ...cliForm, nit: e.target.value })} placeholder="NIT (ej. 900123456-7)" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <div className="text-[11px] flex items-center text-slate-500 px-2">DV DIAN: {nitCheck ?? '—'}</div>
            </div>
            <input value={cliForm.contactoPrincipal} onChange={(e) => setCliForm({ ...cliForm, contactoPrincipal: e.target.value })} placeholder="Contacto principal" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input value={cliForm.email} onChange={(e) => setCliForm({ ...cliForm, email: e.target.value })} placeholder="Email comercial" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input value={cliForm.whatsappE164} onChange={(e) => setCliForm({ ...cliForm, whatsappE164: e.target.value })} placeholder="+573001234567" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            </div>
            <p className="text-[11px] font-bold text-[#234c74] dark:text-[#f7931b] pt-1">Perfil Fiscal DIAN (obligatorio para Siigo)</p>
            <input value={cliForm.direccionFacturacion} onChange={(e) => setCliForm({ ...cliForm, direccionFacturacion: e.target.value })} placeholder="Dirección facturación" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input value={cliForm.regimenTributario} onChange={(e) => setCliForm({ ...cliForm, regimenTributario: e.target.value })} placeholder="Régimen" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <input value={cliForm.responsabilidadFiscal} onChange={(e) => setCliForm({ ...cliForm, responsabilidadFiscal: e.target.value })} placeholder="Resp. (O-13)" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            </div>
            <input value={cliForm.correoFacturacion} onChange={(e) => setCliForm({ ...cliForm, correoFacturacion: e.target.value })} placeholder="Correo facturación DIAN" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
            <select value={cliForm.clientTenantId || ''} onChange={(e) => setCliForm({ ...cliForm, clientTenantId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
              <option value="">Sin Shadow Tenant vinculado</option>
              {(shadowTenants || []).map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa} ({t.id})</option>)}
            </select>
            <div className="flex gap-2">
              <button disabled={busy} className="flex-1 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Guardar Cliente</button>
              {editingClienteId && <button type="button" onClick={() => { setEditingClienteId(null); setCliForm(EMPTY_CLIENTE); }} className="px-3 py-2 rounded-xl border text-xs">Cancelar</button>}
            </div>
          </form>

          <div className="lg:col-span-2 space-y-2">
            {filteredClientes.map((c) => (
              <div key={c.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">{c.razonSocial}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${c.perfilFiscalCompleto ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>
                      {c.perfilFiscalCompleto ? 'Fiscal OK' : 'Fiscal Incompleto'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">NIT: {c.nit || '—'} · {c.email || '—'} · {c.whatsappE164 || '—'} {c.clientTenantId ? `· Tenant: ${c.clientTenantId}` : ''}</p>
                </div>
                <button onClick={() => { setEditingClienteId(c.id); setCliForm({ ...EMPTY_CLIENTE, ...c }); }} className="px-3 py-1.5 rounded-lg border text-xs font-bold">Editar</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'accesos' && esMando && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><Building2 className="w-4 h-4 text-[#f7931b]" /> Shadow Tenants (`gestion_interna_mjm`)</h2>
            <form onSubmit={handleCreateShadow} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={shadowForm.slug} onChange={(e) => setShadowForm({ ...shadowForm, slug: e.target.value })} placeholder="slug-empresa" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
              <input value={shadowForm.nombreEmpresa} onChange={(e) => setShadowForm({ ...shadowForm, nombreEmpresa: e.target.value })} placeholder="Nombre empresa" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
              <button disabled={busy} className="px-3 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Crear Shadow</button>
            </form>
            <div className="space-y-2">
              {(shadowTenants || []).map((t) => (
                <div key={t.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <span className="font-bold">{t.nombre_empresa}</span> <span className="text-slate-400">({t.id})</span>
                  </div>
                  {esGerenteOSuper && (
                    <button
                      onClick={() => activateShadowTenantToSaas(t.id).then(() => loadShadowTenants?.())}
                      className="px-2.5 py-1 rounded-lg bg-[#f7931b]/15 text-[#f7931b] font-bold flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" /> Activar SaaS
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
            <h2 className="text-sm font-extrabold flex items-center gap-2"><UserCheck className="w-4 h-4 text-[#234c74]" /> Staff Interno (`mjm-interno`)</h2>
            <form onSubmit={handleProvisionStaff} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={staffForm.nombre} onChange={(e) => setStaffForm({ ...staffForm, nombre: e.target.value })} placeholder="Nombre completo" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
              <input type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="Correo MJM" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
              <input type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} placeholder="Contraseña (>=6)" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" required />
              <select value={staffForm.rol} onChange={(e) => setStaffForm({ ...staffForm, rol: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent">
                {esGerenteOSuper && <option value="mjm_admin">mjm_admin</option>}
                <option value="mjm_asistente">mjm_asistente</option>
                <option value="mjm_apoyo">mjm_apoyo</option>
                <option value="mjm_contadora">mjm_contadora</option>
              </select>
              <input value={staffForm.competenciasMagnitudes} onChange={(e) => setStaffForm({ ...staffForm, competenciasMagnitudes: e.target.value })} placeholder="Competencias (Masa, Presión)" className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-transparent" />
              <button disabled={busy} className="px-3 py-2 rounded-xl bg-[#234c74] text-white text-xs font-bold">Aprovisionar</button>
            </form>
            <div className="space-y-1.5">
              {staffList.map((u) => (
                <div key={u.id} className="flex items-center justify-between p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                  <div>
                    <span className="font-bold">{u.nombre}</span> · <span className="text-slate-500">{u.rol}</span> · <span className={u.activo !== false ? 'text-emerald-600' : 'text-rose-500'}>{u.activo !== false ? 'Activo' : 'Revocado'}</span>
                  </div>
                  {u.id !== user.id && u.activo !== false && (
                    <button onClick={() => handleRevokeStaff(u.id)} className="px-2 py-1 rounded-lg bg-rose-500/10 text-rose-600 font-bold flex items-center gap-1">
                      <UserX className="w-3 h-3" /> Revocar
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ModuleProcessGuide guide={ERP_MODULE_GUIDES.comercial} />
    </div>
  );
}
