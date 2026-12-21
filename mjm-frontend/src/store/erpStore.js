import { create } from 'zustand';
import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import { DEFAULT_ERP_PARAMETROS } from '../utils/erpCore';
import { useAuthStore } from './authStore';

const MJM_TENANT_ID = 'mjm-interno';

/**
 * Store reactivo del ERP MJM (Fase 2).
 * Suscripciones lazy por rol; todas las bajas se registran en authStore._extraCleanups
 * para cerrarse limpiamente al hacer logout.
 */
export const useErpStore = create((set, get) => ({
  parametros: { ...DEFAULT_ERP_PARAMETROS },
  clientes: [],
  oportunidades: [],
  catalogo: [],
  cotizaciones: [],
  ordenes: [],
  excepciones: [],
  movimientosCaja: [],
  proveedores: [],
  remisiones: [],
  inventarioLab: [],
  equiposOs: [],
  mantenimientos: [],
  temperaturaLab: [],
  movimientosInv: [],
  hitosOs: [],
  patronesMjm: [],
  gastosCampo: [],
  lotesSiigo: [],
  ofertaEventos: [],
  loading: false,
  error: null,
  _unsubs: [],

  clearErpSubscriptions: () => {
    const unsubs = get()._unsubs || [];
    unsubs.forEach((u) => {
      try {
        u();
      } catch (err) {
        console.warn('[erpStore] Error cerrando suscripción:', err?.message || err);
      }
    });
    set({
      _unsubs: [],
      clientes: [],
      oportunidades: [],
      catalogo: [],
      cotizaciones: [],
      ordenes: [],
      excepciones: [],
      movimientosCaja: [],
      proveedores: [],
      remisiones: [],
      inventarioLab: [],
      equiposOs: [],
      mantenimientos: [],
      temperaturaLab: [],
      movimientosInv: [],
      hitosOs: [],
      patronesMjm: [],
      gastosCampo: [],
      lotesSiigo: [],
      ofertaEventos: [],
      loading: false,
    });
  },

  subscribeErpCore: ({ rol, uid = null, isSuperAdmin = false }) => {
    get().clearErpSubscriptions();
    const unsubs = [];
    set({ loading: true, error: null });

    const listenCol = (colName, stateKey, orderField = 'updatedAt') => {
      const colRef = collection(db, 'tenants', MJM_TENANT_ID, colName);
      const q = orderField ? query(colRef, orderBy(orderField, 'desc')) : colRef;
      const u = onSnapshot(
        q,
        (snap) => {
          set({ [stateKey]: snap.docs.map((d) => ({ id: d.id, ...d.data() })), loading: false });
        },
        (err) => {
          console.warn(`[erpStore] Error escuchando ${colName}:`, err?.message || err);
          set({ loading: false });
        }
      );
      unsubs.push(u);
    };

    // Parámetros configurables
    unsubs.push(
      onSnapshot(
        doc(db, 'tenants', MJM_TENANT_ID, 'erp_config', 'parametros'),
        (snap) => {
          if (snap.exists()) {
            set({ parametros: { ...DEFAULT_ERP_PARAMETROS, ...snap.data() } });
          }
        },
        (err) => console.warn('[erpStore] Error escuchando parametros:', err?.message || err)
      )
    );

    listenCol('erp_clientes', 'clientes');
    listenCol('erp_oportunidades', 'oportunidades');
    listenCol('erp_catalogo_servicios', 'catalogo');
    listenCol('erp_ordenes_servicio', 'ordenes');
    listenCol('erp_excepciones', 'excepciones');
    listenCol('erp_proveedores', 'proveedores', null);
    listenCol('erp_remisiones_logisticas', 'remisiones');
    listenCol('erp_inventario_lab', 'inventarioLab', null);
    listenCol('erp_equipos_os', 'equiposOs', null);
    listenCol('erp_mantenimientos', 'mantenimientos', null);
    listenCol('erp_temperatura_lab', 'temperaturaLab', null);
    listenCol('erp_movimientos_inventario', 'movimientosInv', 'createdAt');
    listenCol('erp_hitos_os', 'hitosOs', null);
    listenCol('inventario_metrologico', 'patronesMjm', null);

    if (isSuperAdmin || ['mjm_gerente', 'mjm_admin', 'mjm_contadora'].includes(rol)) {
      listenCol('erp_cotizaciones', 'cotizaciones');
      listenCol('erp_movimientos_caja', 'movimientosCaja', null);
      listenCol('erp_gastos_campo', 'gastosCampo');
      listenCol('erp_lotes_siigo', 'lotesSiigo', 'createdAt');
      listenCol('erp_oferta_eventos', 'ofertaEventos', 'createdAt');
    } else if (uid) {
      const qGastos = query(
        collection(db, 'tenants', MJM_TENANT_ID, 'erp_gastos_campo'),
        where('registradoPorUid', '==', uid)
      );
      unsubs.push(
        onSnapshot(
          qGastos,
          (snap) => set({ gastosCampo: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }),
          (err) => console.warn('[erpStore] Error escuchando gastos:', err?.message || err)
        )
      );
    }

    set({ _unsubs: unsubs });
    const registerCleanup = useAuthStore.getState().registerCleanup;
    if (registerCleanup) {
      registerCleanup(get().clearErpSubscriptions);
    }
  },
}));
