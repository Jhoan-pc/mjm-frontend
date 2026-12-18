import { create } from 'zustand';
import { 
  collection, 
  addDoc, 
  getDocs, 
  updateDoc, 
  setDoc,
  doc, 
  getDoc,
  query, 
  where, 
  onSnapshot,
  serverTimestamp,
  deleteDoc
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuthStore } from './authStore';
import { buildExpectedActivities, calculateMetrologicalCheck } from '../utils/metrologyCore';

export { buildExpectedActivities };

const isCanonicalDemoMode = () => {
  const { isDemoMode, isSuperAdmin, user, tenant } = useAuthStore.getState();
  return Boolean(
    isDemoMode ||
    (!isSuperAdmin && (
      user?.rol === 'demo' ||
      user?.id === 'sandbox-guest-001' ||
      user?.id === 'sandbox-dev-001' ||
      tenant?.id === 'sandboxdemo'
    ))
  );
};

// Sincronización real con Firestore (solo para SuperAdmin o Clientes reales)
const syncActivitiesInFirestore = async (tenantId, instrumentId, instrumentData) => {
  let existingActivities = [];
  try {
    const q = query(
      collection(db, 'activities'),
      where('tenantId', '==', tenantId),
      where('instrumentId', '==', instrumentId)
    );
    const snap = await getDocs(q);
    existingActivities = snap.docs
      .filter(docSnap => docSnap.data().estado === 'todo')
      .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }));
  } catch (err) {
    console.error("Error al obtener actividades previas:", err);
    return;
  }

  const expectedActivities = buildExpectedActivities(tenantId, instrumentId, instrumentData);

  try {
    const promises = [];
    for (const expected of expectedActivities) {
      const matchIndex = existingActivities.findIndex(act => 
        act.tipo === expected.tipo && act.fechaProgramada === expected.fechaProgramada
      );

      if (matchIndex >= 0) {
        const actId = existingActivities[matchIndex].id;
        const updatePayload = {
          instrumentNombre: expected.instrumentNombre,
          codigoMJM: expected.codigoMJM,
          priority: expected.priority
        };
        if (expected.planta_id !== undefined) {
          updatePayload.planta_id = expected.planta_id;
        }
        if (expected.es_simulado !== undefined) {
          updatePayload.es_simulado = expected.es_simulado;
        }
        promises.push(updateDoc(doc(db, 'activities', actId), updatePayload));
        existingActivities.splice(matchIndex, 1);
      } else {
        promises.push(addDoc(collection(db, 'activities'), {
          ...expected,
          createdAt: new Date().toISOString()
        }));
      }
    }

    for (const leftover of existingActivities) {
      promises.push(deleteDoc(doc(db, 'activities', leftover.id)));
    }

    await Promise.all(promises);
  } catch (err) {
    console.error("Error al sincronizar actividades en Firestore:", err);
  }
};

// ─── HELPERS DE CAPA EFÍMERA (SESSION-SCOPED SANDBOX) ──────────────────────
const getEphemeralCustomInstruments = () => {
  try {
    return JSON.parse(sessionStorage.getItem('mjm_demo_custom_instruments') || '[]');
  } catch (_) {
    return [];
  }
};

const getEphemeralCustomActivities = () => {
  try {
    return JSON.parse(sessionStorage.getItem('mjm_demo_custom_activities') || '[]');
  } catch (_) {
    return [];
  }
};

const getEphemeralInstUpdates = () => {
  try {
    return JSON.parse(sessionStorage.getItem('mjm_demo_inst_updates') || '{}');
  } catch (_) {
    return {};
  }
};

const getEphemeralActUpdates = () => {
  try {
    return JSON.parse(sessionStorage.getItem('mjm_demo_act_updates') || '{}');
  } catch (_) {
    return {};
  }
};

// ─── ZUSTAND STORE ─────────────────────────────────────────────────────────
export const useInventoryStore = create((set, get) => ({
  instruments: [],
  activities: [],
  loading: false,
  activeSubscriptions: { instruments: null, activities: null },

  // 🧹 Limpieza de toda la capa efímera al cerrar sesión
  resetDemoData: () => {
    sessionStorage.removeItem('mjm_demo_custom_instruments');
    sessionStorage.removeItem('mjm_demo_custom_activities');
    sessionStorage.removeItem('mjm_demo_inst_updates');
    sessionStorage.removeItem('mjm_demo_act_updates');
    set({ instruments: [], activities: [], loading: false });
  },

  // 🧹 Purga de estado de inventario para alternancia segura de tenant (evita sangrado visual)
  resetInventoryState: () => {
    set({ instruments: [], activities: [], loading: true });
  },

  // 🧹 Cancelar y limpiar todas las suscripciones activas a Firestore
  clearAllSubscriptions: () => {
    const { activeSubscriptions } = get();
    if (activeSubscriptions?.instruments) {
      try {
        activeSubscriptions.instruments();
      } catch (_) {}
    }
    if (activeSubscriptions?.activities) {
      try {
        activeSubscriptions.activities();
      } catch (_) {}
    }
    set({
      activeSubscriptions: { instruments: null, activities: null },
      instruments: [],
      activities: [],
      loading: false
    });
  },

  // ─── CARGAR INSTRUMENTOS ───
  loadInstruments: (tenantId) => {
    const { activeSubscriptions } = get();
    if (activeSubscriptions?.instruments) {
      try {
        activeSubscriptions.instruments();
      } catch (_) {}
    }

    set({ loading: true });
    const targetTenantId = tenantId || 'sandboxdemo';
    const isDemo = isCanonicalDemoMode();

    const q = query(collection(db, 'tenants', targetTenantId, 'inventario_metrologico'));
    
    const unsub = onSnapshot(q, 
      (snapshot) => {
        let docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Si estamos en Modo Demo, fusionar con la memoria efímera de sesión
        if (isDemo) {
          const customInsts = getEphemeralCustomInstruments();
          const instUpdates = getEphemeralInstUpdates();

          // Aplicar actualizaciones locales
          docs = docs.map(item => instUpdates[item.id] ? { ...item, ...instUpdates[item.id] } : item);

          // Agregar equipos creados en esta sesión
          docs = [...customInsts, ...docs];
        }

        set({ instruments: docs, loading: false });
      },
      (error) => {
        console.warn("Aviso: Error de lectura en Firestore, usando respaldo en memoria:", error.message);
        set({ loading: false });
      }
    );

    set(state => ({
      activeSubscriptions: {
        ...state.activeSubscriptions,
        instruments: unsub
      }
    }));

    return unsub;
  },

  // ─── OBTENER INSTRUMENTO INDIVIDUAL (HOJA DE VIDA) ───
  getInstrumentFromFirestore: async (id) => {
    // 1. Primero revisar en la memoria reactiva local (vital para equipos efímeros del demo)
    const local = get().instruments.find(i => i.id === id);
    if (local) return local;

    // 2. Si no está en memoria, consultar Firestore
    const tenantId = useAuthStore.getState().tenant?.id || 'sandboxdemo';
    try {
      const docRef = doc(db, 'tenants', tenantId, 'inventario_metrologico', id);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const instUpdates = getEphemeralInstUpdates();
        const data = { id: docSnap.id, ...docSnap.data() };
        return instUpdates[id] ? { ...data, ...instUpdates[id] } : data;
      }
    } catch (e) {
      console.error("Error al obtener instrumento desde Firestore:", e);
    }
    return null;
  },

  // ─── AGREGAR INSTRUMENTO ───
  addInstrument: async (tenantIdOrData, instrumentData) => {
    let tenantId;
    let data;
    if (typeof tenantIdOrData === 'string') {
      tenantId = tenantIdOrData;
      data = instrumentData || {};
    } else {
      data = tenantIdOrData || {};
      tenantId = data.tenantId || useAuthStore.getState().tenant?.id || 'sandboxdemo';
    }

    const isDemo = isCanonicalDemoMode();

    // ⚡ MODO DEMO EFÍMERO: Guardar en memoria de sesión, NO escribir en Firestore
    if (isDemo) {
      const localId = `demo_inst_${Date.now()}`;
      const newInst = {
        id: localId,
        tenantId: 'sandboxdemo',
        ...data,
        tolerancia_proceso: Number(data.tolerancia_proceso) || 0,
        riesgo_operativo: data.riesgo_operativo || 'Media',
        intervalo_confirmacion: Number(data.intervalo_confirmacion) || 12,
        createdAt: new Date().toISOString(),
        lastStatus: 'Activo',
        isEphemeral: true
      };

      // Generar sus 5 años de actividades metrológicas en memoria
      const generatedActs = buildExpectedActivities('sandboxdemo', localId, newInst).map((act, idx) => ({
        id: `demo_act_${Date.now()}_${idx}`,
        ...act,
        createdAt: new Date().toISOString(),
        isEphemeral: true
      }));

      // Guardar en sessionStorage para sobrevivir navegaciones entre páginas
      try {
        const currentCustomInsts = getEphemeralCustomInstruments();
        sessionStorage.setItem('mjm_demo_custom_instruments', JSON.stringify([newInst, ...currentCustomInsts]));

        const currentCustomActs = getEphemeralCustomActivities();
        sessionStorage.setItem('mjm_demo_custom_activities', JSON.stringify([...generatedActs, ...currentCustomActs]));
      } catch (_) {}

      // Actualizar estado Zustand de inmediato
      set(state => ({
        instruments: [newInst, ...state.instruments],
        activities: [...generatedActs, ...state.activities]
      }));

      return localId;
    }

    // 🏢 MODO REAL (SuperAdmin MJM o Cliente): Guardar permanentemente en Firestore
    try {
      const docRef = await addDoc(collection(db, 'tenants', tenantId, 'inventario_metrologico'), {
        ...data,
        tolerancia_proceso: Number(data.tolerancia_proceso) || 0,
        riesgo_operativo: data.riesgo_operativo || 'Baja',
        intervalo_confirmacion: Number(data.intervalo_confirmacion) || 12,
        createdAt: serverTimestamp(),
        lastStatus: 'Activo'
      });

      await syncActivitiesInFirestore(tenantId, docRef.id, data);
      return docRef.id;
    } catch (e) {
      console.error("Error al agregar instrumento en Firestore:", e);
    }
  },

  // ─── CARGAR ACTIVIDADES (KANBAN & CRONOGRAMA) ───
  loadActivities: (tenantId) => {
    const { activeSubscriptions } = get();
    if (activeSubscriptions?.activities) {
      try {
        activeSubscriptions.activities();
      } catch (_) {}
    }

    const targetTenantId = tenantId || 'sandboxdemo';
    const isDemo = isCanonicalDemoMode();

    const q = query(
      collection(db, 'activities'), 
      where('tenantId', '==', targetTenantId)
    );
    
    const unsub = onSnapshot(q, 
      (snapshot) => {
        let docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        // Si estamos en Modo Demo, fusionar con las actividades de sesión
        if (isDemo) {
          const customActs = getEphemeralCustomActivities();
          const actUpdates = getEphemeralActUpdates();

          docs = docs.map(act => actUpdates[act.id] ? { ...act, ...actUpdates[act.id] } : act);
          docs = [...customActs, ...docs];
        }

        set({ activities: docs });
      },
      (error) => {
        console.warn("Aviso: Error al cargar actividades en tiempo real:", error.message);
      }
    );

    set(state => ({
      activeSubscriptions: {
        ...state.activeSubscriptions,
        activities: unsub
      }
    }));

    return unsub;
  },

  // ─── AGREGAR ACTIVIDAD MANUAL ───
  addActivity: async (activityData) => {
    const isDemo = isCanonicalDemoMode();
    const targetTenantId = activityData.tenantId || useAuthStore.getState().tenant?.id || 'sandboxdemo';

    if (isDemo) {
      const localAct = {
        id: `demo_act_${Date.now()}`,
        ...activityData,
        tenantId: 'sandboxdemo',
        estado: activityData.estado || 'todo',
        createdAt: new Date().toISOString(),
        isEphemeral: true
      };

      try {
        const customActs = getEphemeralCustomActivities();
        sessionStorage.setItem('mjm_demo_custom_activities', JSON.stringify([localAct, ...customActs]));
      } catch (_) {}

      set(state => ({ activities: [localAct, ...state.activities] }));
      return;
    }

    try {
      await addDoc(collection(db, 'activities'), {
        ...activityData,
        tenantId: targetTenantId,
        estado: activityData.estado || 'todo',
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.error("Error adding activity: ", e);
    }
  },

  // ─── ACTUALIZAR ESTADO DE ACTIVIDAD (EJECUCIÓN METROLÓGICA) ───
  updateActivityStatus: async (activityId, status, extraFields = null) => {
    const isDemo = isCanonicalDemoMode();
    const prevActivities = get().activities;
    const prevInstruments = get().instruments;
    const updateData = { estado: status };
    if (extraFields) {
      // Filtrar y omitir campos undefined para proteger la integridad de Firestore
      for (const [key, val] of Object.entries(extraFields)) {
        if (val !== undefined) {
          updateData[key] = val;
        }
      }
    }
    if (status === 'done') {
      updateData.finishedAt = new Date().toISOString();
    }
    
    const activity = get().activities.find(a => a.id === activityId);
    const instrumentId = activity?.instrumentId || updateData.instrumentId;
    const activeTenant = useAuthStore.getState().tenant?.id;
    const tenantId = activity?.tenantId || activeTenant || 'deltapruebas-sandbox';
    
    let newLog = null;
    if (status === 'done' && instrumentId) {
      const rawTipo = activity?.tipo || updateData.tipo || '';
      const isMaint = rawTipo.toLowerCase().includes('mantenimiento');
      const isCalific = rawTipo.toLowerCase().includes('calificaci');
      const rawCosto = Number(updateData.costo_real);
      const safeCostoReal = Number.isFinite(rawCosto) && rawCosto >= 0 ? rawCosto : 0;
      const resolvedSubtipo = isMaint
        ? (updateData.subtipo_mantenimiento === 'Correctivo' || rawTipo.toLowerCase().includes('correctiv')
            ? 'Correctivo'
            : 'Preventivo')
        : null;
      
      const declaracion = isMaint 
        ? (updateData.estado_operativo === 'No Operativo' ? 'No Conforme' : 'Conforme')
        : (updateData.declaracion_conformidad || updateData.conformidad_metrologica || 'Conforme');

      newLog = {
        fecha: updateData.fecha_ejecucion || new Date().toISOString().split('T')[0],
        tipo: isMaint ? 'Mantenimiento' : (rawTipo || (isCalific ? 'Calificación' : 'Calibración')),
        ...(resolvedSubtipo ? { subtipo_mantenimiento: resolvedSubtipo } : {}),
        costo_real: safeCostoReal,
        laboratorio: updateData.laboratorio_ejecutor || updateData.laboratorio || updateData.proveedor_ejecutor || (isMaint ? 'Taller Interno' : 'Laboratorio Metrológico MJM'),
        proveedor: updateData.laboratorio_ejecutor || updateData.laboratorio || updateData.proveedor_ejecutor || (isMaint ? 'Taller Interno' : 'Laboratorio Metrológico MJM'),
        certificado: updateData.certificado || updateData.certificado_numero || updateData.reporte_ot || (updateData.certificado_url ? 'SOPORTE-REGISTRADO' : (isMaint ? 'OT-INT-001' : 'CERT-INT-001')),
        certificado_url: updateData.certificado_url || null,
        declaracion_conformidad: declaracion,
        conformidad_metrologica: declaracion,
        estado_operativo: updateData.estado_operativo || (declaracion === 'Conforme' ? 'Operativo' : 'No Conforme'),
        descripcion_trabajos: updateData.descripcion_trabajos || null,
        reporte_ot: updateData.reporte_ot || null,
        error: isMaint ? null : (updateData.error_encontrado !== undefined && updateData.error_encontrado !== null ? updateData.error_encontrado : 0.00),
        incertidumbre: isMaint ? null : (updateData.incertidumbre_medicion !== undefined && updateData.incertidumbre_medicion !== null 
          ? updateData.incertidumbre_medicion 
          : (updateData.incertidumbre !== undefined && updateData.incertidumbre !== null ? updateData.incertidumbre : 0.00)),
        patron_referencia: isMaint ? null : (updateData.patron_referencia || null)
      };
    }
    
    // 🚀 ACTUALIZACIÓN LOCAL OPTIMISTA INMEDIATA (Zustand)
    // Garantiza que la interfaz responda al instante en la UI sin esperar roundtrips
    set(state => {
      const updatedActivities = state.activities.map(act => 
        act.id === activityId ? { ...act, ...updateData } : act
      );
      
      let updatedInstruments = state.instruments;
      if (newLog && instrumentId) {
        updatedInstruments = state.instruments.map(inst => {
          if (inst.id === instrumentId) {
            const currentHistorial = inst.historial || [];
            const newStatus = (newLog.declaracion_conformidad === 'Conforme' || newLog.conformidad_metrologica === 'Conforme') ? 'Activo' : 'No Conforme';
            return {
              ...inst,
              historial: [newLog, ...currentHistorial],
              lastStatus: newStatus,
              estado: newStatus
            };
          }
          return inst;
        });
      }
      
      return {
        activities: updatedActivities,
        instruments: updatedInstruments
      };
    });

    // ⚡ MODO DEMO EFÍMERO: Guardar ejecución en sesión
    if (isDemo) {
      try {
        const actUpdates = getEphemeralActUpdates();
        actUpdates[activityId] = { ...(actUpdates[activityId] || {}), ...updateData };
        sessionStorage.setItem('mjm_demo_act_updates', JSON.stringify(actUpdates));

        if (newLog && instrumentId) {
          const instUpdates = getEphemeralInstUpdates();
          const existingInst = get().instruments.find(i => i.id === instrumentId);
          const currentHistorial = existingInst?.historial || [];
          instUpdates[instrumentId] = {
            ...(instUpdates[instrumentId] || {}),
            historial: [newLog, ...currentHistorial],
            lastStatus: newLog.declaracion_conformidad === 'Conforme' ? 'Activo' : 'No Conforme'
          };
          sessionStorage.setItem('mjm_demo_inst_updates', JSON.stringify(instUpdates));
        }
      } catch (_) {}
      return;
    }

    // 🏢 MODO REAL: Actualizar permanentemente en Firestore
    try {
      // Limpiar estrictamente cualquier campo undefined de updateData antes de enviar a Firestore
      const cleanUpdateData = Object.fromEntries(
        Object.entries(updateData).filter(([_, v]) => v !== undefined)
      );

      const actRef = doc(db, 'activities', activityId);
      await updateDoc(actRef, cleanUpdateData);
      
      if (newLog && instrumentId) {
        const cleanNewLog = Object.fromEntries(
          Object.entries(newLog).filter(([_, v]) => v !== undefined)
        );

        let targetTenant = tenantId;
        let instRef = doc(db, 'tenants', targetTenant, 'inventario_metrologico', instrumentId);
        let instSnap = await getDoc(instRef);

        // Si no existe bajo tenantId original, consultar el tenant activo
        if (!instSnap.exists() && activeTenant && activeTenant !== targetTenant) {
          targetTenant = activeTenant;
          instRef = doc(db, 'tenants', targetTenant, 'inventario_metrologico', instrumentId);
          instSnap = await getDoc(instRef);
        }

        if (instSnap.exists()) {
          const currentHistorial = instSnap.data().historial || [];
          const newStatus = (cleanNewLog.declaracion_conformidad === 'Conforme' || cleanNewLog.conformidad_metrologica === 'Conforme') ? 'Activo' : 'No Conforme';
          await updateDoc(instRef, {
            historial: [cleanNewLog, ...currentHistorial],
            lastStatus: newStatus,
            estado: newStatus
          });
        }
      }
    } catch (e) {
      console.warn("Aviso al actualizar en Firestore:", e.message);
      set({ activities: prevActivities, instruments: prevInstruments });
      throw e;
    }
  },

  // ─── ACTUALIZAR INSTRUMENTO ───
  updateInstrument: async (tenantId, instrumentId, data) => {
    const isDemo = isCanonicalDemoMode();

    if (isDemo) {
      try {
        const instUpdates = getEphemeralInstUpdates();
        instUpdates[instrumentId] = { ...(instUpdates[instrumentId] || {}), ...data };
        sessionStorage.setItem('mjm_demo_inst_updates', JSON.stringify(instUpdates));
      } catch (_) {}

      set(state => ({
        instruments: state.instruments.map(inst => 
          inst.id === instrumentId ? { ...inst, ...data } : inst
        )
      }));
      return true;
    }

    set({ loading: true });
    try {
      const docRef = doc(db, 'tenants', tenantId, 'inventario_metrologico', instrumentId);
      await updateDoc(docRef, {
        ...data,
        updatedAt: serverTimestamp()
      });
      
      set(state => ({
        instruments: state.instruments.map(inst => 
          inst.id === instrumentId ? { ...inst, ...data } : inst
        ),
        loading: false
      }));

      if (
        data.rutinas ||
        data.nombre ||
        data.codigoMJM ||
        data.codigo ||
        data.riesgo_operativo ||
        data.planta_id !== undefined ||
        data.es_simulado !== undefined
      ) {
        const fullInst = await get().getInstrumentFromFirestore(instrumentId);
        if (fullInst) {
          await syncActivitiesInFirestore(tenantId, instrumentId, fullInst);
        }
      }
      
      return true;
    } catch (error) {
      console.error("Error updating instrument:", error);
      set({ loading: false });
      return false;
    }
  },

  // ─── REGISTRAR COMPROBACIÓN METROLÓGICA EN PLANTA (ISO 10012) ───
  recordPlantCheck: async ({
    tenantId,
    instrumentId,
    patronReferencia,
    patronCertificado,
    valorPatron,
    valorLeido,
    unidadMedida,
    temperatura,
    humedad,
    responsable,
    notas
  }) => {
    const activeTenantId = tenantId || useAuthStore.getState().tenant?.id || 'sandboxdemo';
    const inst = get().instruments.find(i => i.id === instrumentId);
    const tol = Number(inst?.tolerancia_proceso) || 0.05;
    const { vPatron, vLeido, errorVal, consumoPct, declaracion } = calculateMetrologicalCheck({
      valorLeido,
      valorPatron,
      tolerancia: tol
    });
    const today = new Date().toISOString().split('T')[0];

    const newCheckLog = {
      fecha: today,
      fecha_ejecucion: today,
      tipo: 'Verificación',
      patron_referencia: patronReferencia || 'Patrón de Planta Cal-Ref',
      certificado: patronCertificado || 'Trazable INM',
      valor_patron: vPatron,
      valor_leido: vLeido,
      error: errorVal,
      error_encontrado: errorVal,
      tolerancia: tol,
      consumo_mpe: consumoPct,
      unidad: unidadMedida || inst?.unidad_medida || 'mm',
      temperatura: temperatura || null,
      humedad: humedad || null,
      declaracion_conformidad: declaracion,
      conformidad_metrologica: declaracion,
      responsable: responsable || 'Metrólogo de Planta',
      notas: notas || 'Comprobación metrológica en piso',
      createdAt: new Date().toISOString()
    };

    // 1. Si existe una actividad pendiente de Verificación para este equipo, cerrarla
    const pendingVerifAct = get().activities.find(
      a => a.instrumentId === instrumentId && a.tipo === 'Verificación' && a.estado === 'todo'
    );

    if (pendingVerifAct) {
      await get().updateActivityStatus(pendingVerifAct.id, 'done', {
        ...newCheckLog,
        laboratorio_ejecutor: 'INTERNO (MJM PLANTA)'
      });
    } else {
      // Si no había actividad programada previa, registrarla como realizada
      await get().addActivity({
        tenantId: activeTenantId,
        instrumentId,
        instrumentNombre: inst?.nombre || 'Instrumento',
        codigoMJM: inst?.codigoMJM || inst?.codigo || '',
        tipo: 'Verificación',
        estado: 'done',
        fechaProgramada: today,
        fechaRealizacion: today,
        ...newCheckLog,
        laboratorio_ejecutor: 'INTERNO (MJM PLANTA)'
      });

      // Actualizar el historial del instrumento
      const currentHistorial = inst?.historial || [];
      const newStatus = declaracion === 'Conforme' ? (inst?.estado === 'Vencido' ? 'Activo' : (inst?.estado || 'Activo')) : 'No Conforme';

      await get().updateInstrument(activeTenantId, instrumentId, {
        historial: [newCheckLog, ...currentHistorial],
        lastStatus: newStatus,
        estado: newStatus,
        lastVerificationAt: today
      });
    }

    return {
      success: true,
      errorVal,
      consumoPct,
      declaracion,
      newCheckLog
    };
  }
}));
