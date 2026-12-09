import { create } from 'zustand';
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  runTransaction
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuthStore } from './authStore';
import { normalizeBarcode, NON_LOANABLE_TOOL_STATES, NON_APT_INSTRUMENT_STATES } from '../utils/panolRules';

export const usePanolStore = create((set, get) => ({
  herramientas: [],
  funcionarios: [],
  prestamos: [],
  loading: false,
  _unsubs: [],

  clearAllSubscriptions: () => {
    const unsubs = get()._unsubs || [];
    unsubs.forEach((u) => {
      try {
        if (typeof u === 'function') u();
      } catch (err) {
        console.warn('Aviso al cancelar suscripción de pañol:', err?.message || err);
      }
    });
    set({
      herramientas: [],
      funcionarios: [],
      prestamos: [],
      loading: false,
      _unsubs: []
    });
  },

  subscribePanol: (tenantId) => {
    if (!tenantId) return () => {};

    get().clearAllSubscriptions();
    useAuthStore.getState().registerCleanup?.(get().clearAllSubscriptions);
    set({ loading: true });

    const unsubTools = onSnapshot(
      collection(db, 'tenants', tenantId, 'herramientas_mano'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
        set({ herramientas: list, loading: false });
      },
      (err) => {
        console.warn('Error en suscripción herramientas_mano:', err.message);
        set({ loading: false });
      }
    );

    const unsubOfficers = onSnapshot(
      collection(db, 'tenants', tenantId, 'funcionarios'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
        set({ funcionarios: list });
      },
      (err) => {
        console.warn('Error en suscripción funcionarios:', err.message);
      }
    );

    const unsubLoans = onSnapshot(
      collection(db, 'tenants', tenantId, 'prestamos'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => String(b.fecha_salida || '').localeCompare(String(a.fecha_salida || '')));
        set({ prestamos: list });
      },
      (err) => {
        console.warn('Error en suscripción prestamos:', err.message);
      }
    );

    set({ _unsubs: [unsubTools, unsubOfficers, unsubLoans] });
    return () => get().clearAllSubscriptions();
  },

  // ─── CRUD HERRAMIENTAS DE MANO ────────────────────────────────────
  addHerramienta: async (tenantId, data) => {
    const now = new Date().toISOString();
    const payload = {
      codigo_barras: normalizeBarcode(data.codigo_barras),
      nombre: (data.nombre || '').trim(),
      marca: (data.marca || '').trim(),
      planta_duena_id: data.planta_duena_id || 'planta-1',
      estado: data.estado || 'En Pañol',
      ubicacion_actual: (data.ubicacion_actual || `${data.planta_duena_id || 'planta-1'} - Pañol`).trim(),
      prestamo_activo_id: null,
      createdAt: now,
      updatedAt: now
    };
    if (data.valor_reposicion !== undefined && data.valor_reposicion !== '' && Number(data.valor_reposicion) >= 0) {
      payload.valor_reposicion = Math.round(Number(data.valor_reposicion));
    }
    if (data.es_simulado !== undefined) {
      payload.es_simulado = Boolean(data.es_simulado);
    }
    const ref = await addDoc(collection(db, 'tenants', tenantId, 'herramientas_mano'), payload);
    return ref.id;
  },

  updateHerramienta: async (tenantId, herramientaId, data) => {
    const payload = {
      ...data,
      updatedAt: new Date().toISOString()
    };
    if (payload.codigo_barras !== undefined) {
      payload.codigo_barras = normalizeBarcode(payload.codigo_barras);
    }
    if (payload.valor_reposicion === '' || payload.valor_reposicion === undefined) {
      delete payload.valor_reposicion;
    } else if (Number.isFinite(Number(payload.valor_reposicion))) {
      payload.valor_reposicion = Math.round(Number(payload.valor_reposicion));
    }
    await updateDoc(doc(db, 'tenants', tenantId, 'herramientas_mano', herramientaId), payload);
  },

  deleteHerramienta: async (tenantId, herramientaId) => {
    await deleteDoc(doc(db, 'tenants', tenantId, 'herramientas_mano', herramientaId));
  },

  // ─── CRUD FUNCIONARIOS ────────────────────────────────────────────
  addFuncionario: async (tenantId, data) => {
    const payload = {
      nombre: (data.nombre || '').trim(),
      grado_o_cargo: (data.grado_o_cargo || '').trim(),
      documento_o_codigo: normalizeBarcode(data.documento_o_codigo),
      planta_id: data.planta_id || 'planta-1',
      activo: data.activo !== false
    };
    if (data.es_simulado !== undefined) {
      payload.es_simulado = Boolean(data.es_simulado);
    }
    const ref = await addDoc(collection(db, 'tenants', tenantId, 'funcionarios'), payload);
    return ref.id;
  },

  updateFuncionario: async (tenantId, funcionarioId, data) => {
    const payload = { ...data };
    if (payload.documento_o_codigo !== undefined) {
      payload.documento_o_codigo = normalizeBarcode(payload.documento_o_codigo);
    }
    await updateDoc(doc(db, 'tenants', tenantId, 'funcionarios', funcionarioId), payload);
  },

  deleteFuncionario: async (tenantId, funcionarioId) => {
    await deleteDoc(doc(db, 'tenants', tenantId, 'funcionarios', funcionarioId));
  },

  // ─── PRÉSTAMO ATÓMICO (runTransaction + lock prestamo_activo_id) ──
  createLoan: async ({
    tenantId,
    tipo_activo,
    activo_id,
    activo_codigo,
    activo_nombre,
    modalidad,
    planta_origen_id,
    planta_destino_id,
    planta_destino_nombre,
    entregado_por,
    recibido_por_id,
    recibido_por_nombre,
    fecha_compromiso,
    override_supervisor,
    es_simulado
  }) => {
    const assetCollection = tipo_activo === 'instrumento' ? 'inventario_metrologico' : 'herramientas_mano';
    const activoRef = doc(db, 'tenants', tenantId, assetCollection, activo_id);
    const newLoanRef = doc(collection(db, 'tenants', tenantId, 'prestamos'));
    const nowIso = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      const activoSnap = await tx.get(activoRef);
      if (!activoSnap.exists()) {
        throw new Error('El activo seleccionado no existe en la base de datos.');
      }
      const activoData = activoSnap.data();
      if (activoData.prestamo_activo_id) {
        throw new Error('Bloqueo Poka-Yoke: el activo ya tiene un préstamo abierto en curso.');
      }
      if (tipo_activo === 'herramienta' && NON_LOANABLE_TOOL_STATES.includes(activoData.estado)) {
        throw new Error(`La herramienta no está disponible (estado: ${activoData.estado}).`);
      }
      if (
        tipo_activo === 'instrumento' &&
        !override_supervisor?.justificacion &&
        NON_APT_INSTRUMENT_STATES.includes(activoData.estado)
      ) {
        throw new Error(`Bloqueo Metrológico Duro: instrumento en estado "${activoData.estado}" requiere override de supervisor.`);
      }

      const nextLoanState = modalidad === 'traslado_planta' ? 'en_transito' : 'activo';
      const loanDoc = {
        tipo_activo,
        activo_id,
        activo_codigo: normalizeBarcode(activo_codigo),
        activo_nombre,
        modalidad,
        estado: nextLoanState,
        planta_origen_id: planta_origen_id || 'planta-1',
        entregado_por,
        recibido_por_id: recibido_por_id || '',
        recibido_por_nombre: recibido_por_nombre || '',
        fecha_salida: nowIso,
        fecha_compromiso
      };

      if (modalidad === 'traslado_planta' && planta_destino_id) {
        loanDoc.planta_destino_id = planta_destino_id;
      }
      if (override_supervisor && override_supervisor.justificacion) {
        loanDoc.override_supervisor = override_supervisor;
      }
      if (es_simulado !== undefined) {
        loanDoc.es_simulado = Boolean(es_simulado);
      }

      tx.set(newLoanRef, loanDoc);

      if (tipo_activo === 'herramienta') {
        const nextToolState = modalidad === 'traslado_planta' ? 'Prestada a Otra Planta' : 'Prestada a Técnico';
        const nextLocation =
          modalidad === 'traslado_planta'
            ? `${planta_destino_nombre || planta_destino_id} (En tránsito)`
            : `En poder de ${recibido_por_nombre}`;
        tx.update(activoRef, {
          prestamo_activo_id: newLoanRef.id,
          estado: nextToolState,
          ubicacion_actual: nextLocation,
          updatedAt: nowIso
        });
      } else {
        tx.update(activoRef, {
          prestamo_activo_id: newLoanRef.id,
          updatedAt: nowIso
        });
      }
    });

    return newLoanRef.id;
  },

  confirmPlantReceipt: async ({ tenantId, loanId, plantaDestinoNombre }) => {
    const loanRef = doc(db, 'tenants', tenantId, 'prestamos', loanId);
    const nowIso = new Date().toISOString();

    await runTransaction(db, async (tx) => {
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) {
        throw new Error('Registro de préstamo no encontrado.');
      }
      const loanData = loanSnap.data();
      if (loanData.estado !== 'en_transito') {
        throw new Error(`Solo se puede confirmar recepción de traslados en tránsito (estado actual: ${loanData.estado}).`);
      }

      tx.update(loanRef, {
        estado: 'recibido_otra_planta'
      });

      if (loanData.tipo_activo === 'herramienta' && loanData.activo_id) {
        const toolRef = doc(db, 'tenants', tenantId, 'herramientas_mano', loanData.activo_id);
        tx.update(toolRef, {
          ubicacion_actual: `${plantaDestinoNombre || loanData.planta_destino_id} (En préstamo)`,
          updatedAt: nowIso
        });
      }
    });
  },

  // ─── DEVOLUCIÓN ATÓMICA (libera prestamo_activo_id sin tocar override_supervisor) ─
  returnLoan: async ({ tenantId, loanId, plantas = [] }) => {
    const nowIso = new Date().toISOString();
    const loanRef = doc(db, 'tenants', tenantId, 'prestamos', loanId);

    await runTransaction(db, async (tx) => {
      const loanSnap = await tx.get(loanRef);
      if (!loanSnap.exists()) {
        throw new Error('Registro de préstamo no encontrado.');
      }
      const loanData = loanSnap.data();
      if (loanData.estado === 'devuelto') {
        throw new Error('Este préstamo ya fue devuelto.');
      }

      const assetCollection = loanData.tipo_activo === 'instrumento' ? 'inventario_metrologico' : 'herramientas_mano';
      const activoRef = doc(db, 'tenants', tenantId, assetCollection, loanData.activo_id);
      const activoSnap = await tx.get(activoRef);

      tx.update(loanRef, {
        estado: 'devuelto',
        fecha_devolucion_real: nowIso
      });

      if (activoSnap.exists()) {
        if (loanData.tipo_activo === 'herramienta') {
          const toolData = activoSnap.data();
          const ownerPlant = (plantas || []).find((p) => p.id === toolData.planta_duena_id);
          tx.update(activoRef, {
            prestamo_activo_id: null,
            estado: 'En Pañol',
            ubicacion_actual: `${ownerPlant?.nombre || toolData.planta_duena_id || 'Planta 1'} - Pañol`,
            updatedAt: nowIso
          });
        } else {
          tx.update(activoRef, {
            prestamo_activo_id: null,
            updatedAt: nowIso
          });
        }
      }
    });
  }
}));
