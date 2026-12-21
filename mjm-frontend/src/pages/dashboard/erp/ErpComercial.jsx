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
  TrendingUp,
  Briefcase,
  ShieldCheck,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import { useAuthStore } from '../../../store/authStore';
import { useErpBootstrap, normalizeSearchText } from '../../../hooks/useErpBootstrap';
import {
  ErpActionModal,
  ErpDataTable,
  ErpDrawer,
  ErpField,
  ErpPageHeader,
  ErpStatCard,
  ErpStatusBadge,
  ProcessTooltip,
} from '../../../components/erp';
import { ERP_TOOLTIPS } from '../../../utils/erpGuides';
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

const LINEAS_LABELS = {
  calibracion: 'Calibración',
  verificacion: 'Verificación',
  mantenimiento: 'Mantenimiento',
  asesoria_consultoria: 'Asesoría y Consultoría',
  planes_aseguramiento: 'Planes de Aseguramiento',
  capacitacion: 'Capacitación',
  software_saas: 'Software SaaS',
  suministros_industriales: 'Suministros Industriales',
};

const ORIGEN_LABELS = {
  correo: 'Correo',
  whatsapp: 'WhatsApp',
  llamada: 'Llamada',
  chatbot: 'Chatbot web',
  aniversario_postventa: 'Renovación anual',
};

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

  const [opDrawerOpen, setOpDrawerOpen] = useState(false);
  const [cliDrawerOpen, setCliDrawerOpen] = useState(false);
  const [staffDrawerOpen, setStaffDrawerOpen] = useState(false);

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

  const [lossModal, setLossModal] = useState({ open: false, op: null, motivo: '' });
  const [revokeModal, setRevokeModal] = useState({ open: false, staff: null });

  const esGerenteOSuper = isSuperAdmin || user?.rol === 'mjm_gerente';
  const esMando = esGerenteOSuper || user?.rol === 'mjm_admin';
  const qNorm = normalizeSearchText(search);

  const notify = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 5000);
  };

  const loadInternalStaff = async () => {
    try {
      const snap = await getDocs(query(collection(db, 'usuarios'), where('tenantId', '==', 'mjm-interno')));
      setStaffList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      notify('err', err?.message || 'No fue posible cargar colaboradores.');
    }
  };

  useEffect(() => {
    if (tab === 'accesos' && esMando) loadInternalStaff();
  }, [tab, esMando]);

  const filteredOps = useMemo(
    () => (oportunidades || []).filter((o) => !qNorm || normalizeSearchText(`${o.clienteNombre} ${o.lineaNegocio} ${o.estado} ${o.origen}`).includes(qNorm)),
    [oportunidades, qNorm]
  );

  const filteredClientes = useMemo(
    () => (clientes || []).filter((c) => !qNorm || normalizeSearchText(`${c.razonSocial} ${c.nit} ${c.contactoPrincipal} ${c.ciudad}`).includes(qNorm)),
    [clientes, qNorm]
  );

  const kpis = useMemo(() => {
    const activas = (oportunidades || []).filter((o) => ['captada', 'calificada', 'cotizada'].includes(o.estado));
    const pipeline = activas.reduce((acc, o) => acc + (Number(o.valorEstimadoCOP) || 0), 0);
    const fiscalesOk = (clientes || []).filter((c) => c.perfilFiscalCompleto).length;
    return { activas: activas.length, pipeline, fiscalesOk };
  }, [oportunidades, clientes]);

  const nitCheck = useMemo(() => {
    const digits = cleanTaxId(cliForm.nit).replace(/\D/g, '');
    return digits.length >= 6 ? calculateDianDV(digits.slice(0, 9)) : null;
  }, [cliForm.nit]);

  const handleCreateOp = async (e) => {
    e.preventDefault();
    const cli = clientes.find((c) => c.id === opForm.clienteId);
    if (!cli) return notify('err', 'Selecciona un cliente primero.');
    setBusy(true);
    try {
      await createOportunidad({ ...opForm, clienteNombre: cli.razonSocial }, user.id);
      setOpForm({ ...opForm, valorEstimadoCOP: 0, notas: '' });
      setOpDrawerOpen(false);
      notify('ok', 'Oportunidad registrada.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const executeTransitionOp = async (op, destino, payload = {}) => {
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
      setLossModal({ open: false, op: null, motivo: '' });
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
      setCliDrawerOpen(false);
      notify('ok', 'Cliente guardado.');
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
      notify('ok', 'Espacio de cliente creado.');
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
        competenciasMagnitudes: staffForm.competenciasMagnitudes.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setStaffForm({ nombre: '', email: '', password: '', rol: 'mjm_asistente', competenciasMagnitudes: '', fechaExpiracionAcceso: '' });
      setStaffDrawerOpen(false);
      await loadInternalStaff();
      notify('ok', 'Colaborador aprovisionado.');
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmRevokeStaff = async () => {
    if (!revokeModal.staff) return;
    setBusy(true);
    try {
      await revokeUserSessionRemote(revokeModal.staff.id);
      await loadInternalStaff();
      notify('ok', 'Acceso revocado.');
      setRevokeModal({ open: false, staff: null });
    } catch (err) {
      notify('err', err.message);
    } finally {
      setBusy(false);
    }
  };

  const primaryAction =
    tab === 'oportunidades' ? (
      <button onClick={() => setOpDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
        <Plus className="w-3.5 h-3.5" /> Nueva Oportunidad
      </button>
    ) : tab === 'clientes' ? (
      <button onClick={() => { setEditingClienteId(null); setCliForm(EMPTY_CLIENTE); setCliDrawerOpen(true); }} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
        <Plus className="w-3.5 h-3.5" /> Nuevo Cliente
      </button>
    ) : (
      <button onClick={() => setStaffDrawerOpen(true)} className="h-9 px-3.5 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold flex items-center gap-1.5">
        <Plus className="w-3.5 h-3.5" /> Nuevo Colaborador
      </button>
    );

  return (
    <div className="space-y-4">
      <ErpPageHeader
        icon={Users}
        title="Comercial & Clientes"
        guideKey="comercial"
        badge={<ProcessTooltip {...ERP_TOOLTIPS.perfilFiscalDian} />}
        actions={(
          <>
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente, NIT..." className="input-precision w-full pl-8" />
            </div>
            {primaryAction}
          </>
        )}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ErpStatCard label="Oportunidades Activas" value={kpis.activas} icon={Briefcase} tone="navy" />
        <ErpStatCard label="Pipeline Estimado" value={`$${kpis.pipeline.toLocaleString('es-CO')}`} icon={TrendingUp} tone="orange" />
        <ErpStatCard label="Perfil Fiscal Completo" value={`${kpis.fiscalesOk} / ${clientes.length}`} icon={ShieldCheck} tone="emerald" />
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 ${msg.type === 'ok' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'oportunidades', label: `Oportunidades (${oportunidades.length})` },
          { id: 'clientes', label: `Clientes (${clientes.length})` },
          ...(esMando ? [{ id: 'accesos', label: 'Accesos & Equipo' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${tab === t.id ? 'bg-[#234c74] text-white border-[#234c74]' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'oportunidades' && (
        <ErpDataTable
          rows={filteredOps}
          emptyIcon={Briefcase}
          emptyTitle="Sin oportunidades registradas"
          emptyDescription="Crea una nueva oportunidad para iniciar seguimiento comercial."
          emptyAction={<button onClick={() => setOpDrawerOpen(true)} className="btn-precision-secondary">+ Nueva Oportunidad</button>}
          columns={[
            { key: 'clienteNombre', label: 'Cliente', render: (o) => <span className="font-semibold text-slate-900 dark:text-slate-100">{o.clienteNombre}</span> },
            { key: 'lineaNegocio', label: 'Línea', render: (o) => LINEAS_LABELS[o.lineaNegocio] || o.lineaNegocio },
            { key: 'origen', label: 'Origen', render: (o) => ORIGEN_LABELS[o.origen] || o.origen },
            { key: 'estado', label: 'Estado', render: (o) => <ErpStatusBadge status={o.estado} /> },
            { key: 'fechaProximaAccion', label: 'Próxima acción', render: (o) => <span className="font-data text-slate-500">{o.fechaProximaAccion || '—'}</span> },
            { key: 'valorEstimadoCOP', label: 'Valor estimado', align: 'right', render: (o) => `$${Number(o.valorEstimadoCOP || 0).toLocaleString('es-CO')}` },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (op) => esMando ? (
                <div className="flex justify-end gap-1.5">
                  {op.estado === 'captada' && (
                    <button onClick={() => executeTransitionOp(op, 'calificada')} className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                      Calificar <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {['captada', 'calificada', 'cotizada'].includes(op.estado) && (
                    <button onClick={() => setLossModal({ open: true, op, motivo: '' })} className="px-2.5 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-[11px] font-semibold">
                      Perdida
                    </button>
                  )}
                </div>
              ) : null,
            },
          ]}
        />
      )}

      {tab === 'clientes' && (
        <ErpDataTable
          rows={filteredClientes}
          emptyIcon={Building2}
          emptyTitle="Sin clientes registrados"
          emptyDescription="Agrega tu primer cliente con su perfil fiscal DIAN."
          emptyAction={<button onClick={() => { setEditingClienteId(null); setCliForm(EMPTY_CLIENTE); setCliDrawerOpen(true); }} className="btn-precision-secondary">+ Nuevo Cliente</button>}
          columns={[
            { key: 'razonSocial', label: 'Razón Social', render: (c) => <span className="font-semibold text-slate-900 dark:text-slate-100">{c.razonSocial}</span> },
            { key: 'nit', label: 'NIT', render: (c) => <span className="font-data">{c.nit || '—'}</span> },
            { key: 'contactoPrincipal', label: 'Contacto', render: (c) => c.contactoPrincipal || '—' },
            { key: 'telefono', label: 'WhatsApp', render: (c) => <span className="font-data text-slate-500">{c.whatsappE164 || '—'}</span> },
            { key: 'fiscal', label: 'Perfil Fiscal', render: (c) => <ErpStatusBadge status={c.perfilFiscalCompleto ? 'activo' : 'pendiente'} labelOverride={c.perfilFiscalCompleto ? 'Completo' : 'Incompleto'} /> },
            {
              key: 'acciones',
              label: '',
              align: 'right',
              render: (c) => (
                <button onClick={() => { setEditingClienteId(c.id); setCliForm({ ...EMPTY_CLIENTE, ...c }); setCliDrawerOpen(true); }} className="btn-precision-secondary h-7 px-2.5 text-[11px]">
                  Editar
                </button>
              ),
            },
          ]}
        />
      )}

      {tab === 'accesos' && esMando && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="font-space text-sm font-bold flex items-center gap-2"><Building2 className="w-4 h-4 text-[#f7931b]" /> Empresas en Gestión Interna</h2>
            <form onSubmit={handleCreateShadow} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={shadowForm.slug} onChange={(e) => setShadowForm({ ...shadowForm, slug: e.target.value })} placeholder="slug-empresa" className="input-precision" required />
              <input value={shadowForm.nombreEmpresa} onChange={(e) => setShadowForm({ ...shadowForm, nombreEmpresa: e.target.value })} placeholder="Nombre empresa" className="input-precision" required />
              <button disabled={busy} className="h-9 px-3 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Crear Espacio</button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(shadowTenants || []).map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div><span className="font-semibold">{t.nombre_empresa}</span> <span className="text-slate-400">({t.id})</span></div>
                  {esGerenteOSuper && (
                    <button onClick={() => activateShadowTenantToSaas(t.id).then(() => loadShadowTenants?.()).catch((err) => notify('err', err.message))} className="px-2.5 py-1 rounded-md bg-[#f7931b]/15 text-[#f7931b] font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Activar SaaS
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h2 className="font-space text-sm font-bold flex items-center gap-2"><UserCheck className="w-4 h-4 text-[#234c74]" /> Colaboradores Internos</h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffList.map((u) => {
                const canRevoke =
                  u.id !== user.id &&
                  u.activo !== false &&
                  (esGerenteOSuper || ['mjm_asistente', 'mjm_apoyo', 'mjm_contadora'].includes(u.rol));
                return (
                  <div key={u.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{u.nombre}</span>
                      <span className="text-slate-500">{u.rol?.replace('mjm_', '')}</span>
                      <ErpStatusBadge status={u.activo !== false ? 'activo' : 'inactivo'} labelOverride={u.activo !== false ? 'Activo' : 'Revocado'} />
                    </div>
                    {canRevoke && (
                      <button onClick={() => setRevokeModal({ open: true, staff: u })} className="px-2 py-1 rounded-md bg-rose-500/10 text-rose-600 font-semibold flex items-center gap-1">
                        <UserX className="w-3 h-3" /> Revocar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ErpDrawer open={opDrawerOpen} onClose={() => setOpDrawerOpen(false)} title="Nueva Oportunidad" subtitle="Registra un requerimiento comercial para seguimiento">
        <form id="op-form" onSubmit={handleCreateOp} className="space-y-3">
          <ErpField label="Cliente" required>
            <select value={opForm.clienteId} onChange={(e) => setOpForm({ ...opForm, clienteId: e.target.value })} className="input-precision w-full" required>
              <option value="">Seleccionar cliente...</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
            </select>
          </ErpField>
          <ErpField label="Línea de Negocio">
            <select value={opForm.lineaNegocio} onChange={(e) => setOpForm({ ...opForm, lineaNegocio: e.target.value })} className="input-precision w-full">
              {Object.entries(LINEAS_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
            </select>
          </ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Canal de origen">
              <select value={opForm.origen} onChange={(e) => setOpForm({ ...opForm, origen: e.target.value })} className="input-precision w-full">
                {Object.entries(ORIGEN_LABELS).map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
              </select>
            </ErpField>
            <ErpField label="Próxima acción">
              <input type="date" value={opForm.fechaProximaAccion} onChange={(e) => setOpForm({ ...opForm, fechaProximaAccion: e.target.value })} className="input-precision w-full" />
            </ErpField>
          </div>
          <ErpField label="Valor estimado (COP)">
            <input type="number" min="0" value={opForm.valorEstimadoCOP} onChange={(e) => setOpForm({ ...opForm, valorEstimadoCOP: Number(e.target.value) })} className="input-precision w-full font-data" />
          </ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold">Guardar Oportunidad</button>
        </form>
      </ErpDrawer>

      <ErpDrawer open={cliDrawerOpen} onClose={() => setCliDrawerOpen(false)} title={editingClienteId ? 'Editar Cliente' : 'Nuevo Cliente'} subtitle="Datos comerciales y perfil fiscal DIAN">
        <form onSubmit={handleSaveCliente} className="space-y-3">
          <ErpField label="Razón Social" required>
            <input value={cliForm.razonSocial} onChange={(e) => setCliForm({ ...cliForm, razonSocial: e.target.value })} className="input-precision w-full" required />
          </ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="NIT" hint={`DV calculado: ${nitCheck ?? '—'}`}>
              <input value={cliForm.nit} onChange={(e) => setCliForm({ ...cliForm, nit: e.target.value })} placeholder="900123456-7" className="input-precision w-full font-data" />
            </ErpField>
            <ErpField label="Contacto Principal">
              <input value={cliForm.contactoPrincipal} onChange={(e) => setCliForm({ ...cliForm, contactoPrincipal: e.target.value })} className="input-precision w-full" />
            </ErpField>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Correo comercial">
              <input value={cliForm.email} onChange={(e) => setCliForm({ ...cliForm, email: e.target.value })} className="input-precision w-full" />
            </ErpField>
            <ErpField label="WhatsApp">
              <input value={cliForm.whatsappE164} onChange={(e) => setCliForm({ ...cliForm, whatsappE164: e.target.value })} placeholder="+573001234567" className="input-precision w-full font-data" />
            </ErpField>
          </div>
          <ErpField label="Dirección de Facturación">
            <input value={cliForm.direccionFacturacion} onChange={(e) => setCliForm({ ...cliForm, direccionFacturacion: e.target.value })} className="input-precision w-full" />
          </ErpField>
          <div className="grid grid-cols-2 gap-2">
            <ErpField label="Régimen Tributario">
              <input value={cliForm.regimenTributario} onChange={(e) => setCliForm({ ...cliForm, regimenTributario: e.target.value })} className="input-precision w-full" />
            </ErpField>
            <ErpField label="Responsabilidad Fiscal">
              <input value={cliForm.responsabilidadFiscal} onChange={(e) => setCliForm({ ...cliForm, responsabilidadFiscal: e.target.value })} className="input-precision w-full" />
            </ErpField>
          </div>
          <ErpField label="Correo Facturación DIAN">
            <input value={cliForm.correoFacturacion} onChange={(e) => setCliForm({ ...cliForm, correoFacturacion: e.target.value })} className="input-precision w-full" />
          </ErpField>
          <ErpField label="Espacio de Cliente Vinculado">
            <select value={cliForm.clientTenantId || ''} onChange={(e) => setCliForm({ ...cliForm, clientTenantId: e.target.value })} className="input-precision w-full">
              <option value="">Sin vinculación</option>
              {(shadowTenants || []).map((t) => <option key={t.id} value={t.id}>{t.nombre_empresa}</option>)}
            </select>
          </ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] hover:bg-[#1b3c5d] text-white text-xs font-semibold">Guardar Cliente</button>
        </form>
      </ErpDrawer>

      <ErpDrawer open={staffDrawerOpen} onClose={() => setStaffDrawerOpen(false)} title="Nuevo Colaborador" subtitle="Aprovisiona un usuario interno con permisos por rol">
        <form onSubmit={handleProvisionStaff} className="space-y-3">
          <ErpField label="Nombre completo" required><input value={staffForm.nombre} onChange={(e) => setStaffForm({ ...staffForm, nombre: e.target.value })} className="input-precision w-full" required /></ErpField>
          <ErpField label="Correo" required><input type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="input-precision w-full" required /></ErpField>
          <ErpField label="Contraseña inicial" required><input type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="input-precision w-full" required /></ErpField>
          <ErpField label="Rol">
            <select value={staffForm.rol} onChange={(e) => setStaffForm({ ...staffForm, rol: e.target.value })} className="input-precision w-full">
              {esGerenteOSuper && <option value="mjm_admin">Administrador</option>}
              <option value="mjm_asistente">Asistente</option>
              <option value="mjm_apoyo">Apoyo Técnico</option>
              <option value="mjm_contadora">Contadora</option>
            </select>
          </ErpField>
          <ErpField label="Competencias (opcional)"><input value={staffForm.competenciasMagnitudes} onChange={(e) => setStaffForm({ ...staffForm, competenciasMagnitudes: e.target.value })} placeholder="Masa, Presión" className="input-precision w-full" /></ErpField>
          <button disabled={busy} className="w-full h-9 rounded-lg bg-[#234c74] text-white text-xs font-semibold">Aprovisionar</button>
        </form>
      </ErpDrawer>

      <ErpActionModal
        open={lossModal.open}
        title="Cerrar Oportunidad como Perdida"
        subtitle={lossModal.op ? `Cliente: ${lossModal.op.clienteNombre}` : ''}
        confirmLabel="Confirmar Cierre"
        tone="danger"
        busy={busy}
        onClose={() => setLossModal({ open: false, op: null, motivo: '' })}
        onConfirm={() => {
          if (!lossModal.motivo.trim()) return notify('err', 'Debes indicar el motivo.');
          executeTransitionOp(lossModal.op, 'perdida', { motivoCierrePerdida: lossModal.motivo.trim() });
        }}
      >
        <ErpField label="Motivo de cierre" required>
          <textarea rows={3} value={lossModal.motivo} onChange={(e) => setLossModal((prev) => ({ ...prev, motivo: e.target.value }))} className="input-precision w-full h-auto py-2" />
        </ErpField>
      </ErpActionModal>

      <ErpActionModal
        open={revokeModal.open}
        title="Revocar Acceso"
        subtitle={revokeModal.staff ? `${revokeModal.staff.nombre}` : ''}
        confirmLabel="Revocar Sesión"
        tone="danger"
        busy={busy}
        onClose={() => setRevokeModal({ open: false, staff: null })}
        onConfirm={confirmRevokeStaff}
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">Se deshabilitará el acceso e invalidará la sesión activa de inmediato.</p>
      </ErpActionModal>
    </div>
  );
}
