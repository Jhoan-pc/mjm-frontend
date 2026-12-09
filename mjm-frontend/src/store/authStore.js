import { create } from 'zustand';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import mjmLogo from '../assets/logo_final_2.0.png';
import { useInventoryStore } from './inventoryStore';

// 🏢 HELPER: Resolver Tenant Principal para Administradores de MJM
export const resolveDefaultMjmTenant = (tenantsList = []) => {
  const found = 
    tenantsList.find(t => t.id === 'deltapruebas-sandbox') ||
    tenantsList.find(t => (t.nombre_empresa || '').toLowerCase().includes('mjm')) ||
    tenantsList.find(t => (t.id || '').toLowerCase().includes('mjm'));

  if (found) {
    return {
      ...found,
      nombre_empresa: 'Asesorías Integrales MJM',
      color_institucional_principal: '#234c74',
      color_institucional_secundario: '#f7931b',
      logo_url: found.logo_url || mjmLogo
    };
  }

  return tenantsList[0] || {
    id: 'deltapruebas-sandbox',
    nombre_empresa: 'Asesorías Integrales MJM',
    color_institucional_principal: '#234c74',
    color_institucional_secundario: '#f7931b',
    logo_url: mjmLogo
  };
};

// 🏢 HELPER: Normalizar y priorizar lista de tenants para SuperAdmin
export const formatTenantsList = (tenantsList = []) => {
  const formatted = tenantsList.map((t) => {
    if (t.id === 'deltapruebas-sandbox') {
      return {
        ...t,
        nombre_empresa: 'Asesorías Integrales MJM',
        color_institucional_principal: '#234c74',
        color_institucional_secundario: '#f7931b',
        logo_url: t.logo_url || mjmLogo
      };
    }
    return t;
  });

  // Priorizar siempre MJM al principio del array (índice 0)
  formatted.sort((a, b) => {
    const isAMjm = a.id === 'deltapruebas-sandbox' || (a.nombre_empresa || '').toLowerCase().includes('mjm');
    const isBMjm = b.id === 'deltapruebas-sandbox' || (b.nombre_empresa || '').toLowerCase().includes('mjm');
    if (isAMjm && !isBMjm) return -1;
    if (!isAMjm && isBMjm) return 1;
    return 0;
  });

  return formatted;
};

export const useAuthStore = create((set, get) => ({
  isAuthenticated: false,
  user: null,
  tenant: null,
  allTenants: [],
  loading: true,
  isSuperAdmin: false,
  isDarkMode: false,
  isDemoMode: false,
  _extraCleanups: [],

  registerCleanup: (fn) => {
    if (typeof fn !== 'function') return;
    set((state) => ({
      _extraCleanups: state._extraCleanups.includes(fn) ? state._extraCleanups : [...state._extraCleanups, fn]
    }));
  },

  setSuperAdmin: (val) => set({ isSuperAdmin: val }),
  setDemoMode: (val) => set({ isDemoMode: val }),
  toggleDarkMode: () => set((state) => ({ isDarkMode: !state.isDarkMode })),

  // 🔄 Cargar todos los tenants (exclusivo para SuperAdmin)
  fetchAllTenants: async () => {
    try {
      const snap = await getDocs(collection(db, 'tenants'));
      let rawList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      let list = formatTenantsList(rawList);

      // Garantizar que sandboxdemo aparezca en la lista del SuperAdmin
      if (!list.some(t => t.id === 'sandboxdemo')) {
        list.push({
          id: 'sandboxdemo',
          nombre_empresa: 'MJM Demo Sandbox (Vitrina)',
          nit: 'NIT-DEMO-2026',
          color_institucional_principal: '#234c74',
          color_institucional_secundario: '#f7931b',
          logo_url: mjmLogo,
          suscripcion_activa: true,
          is_sandbox: true
        });
      }

      set({ allTenants: list });
      return list;
    } catch (err) {
      console.warn("Aviso al cargar lista completa de tenants:", err.message);
      return [];
    }
  },

  // 🔀 Alternar de Tenant en caliente (SuperAdmin Switcher)
  switchTenant: async (newTenant) => {
    // 🛡️ Aislamiento Multi-Tenant: Cancelar suscripciones activas y purgar inventario
    try {
      useInventoryStore.getState().clearAllSubscriptions?.();
      (get()._extraCleanups || []).forEach((fn) => {
        try {
          fn();
        } catch (cleanupErr) {
          console.warn('Aviso al limpiar suscripción auxiliar en switchTenant:', cleanupErr?.message || cleanupErr);
        }
      });
    } catch (err) {
      console.warn('Aviso al limpiar suscripciones en switchTenant:', err?.message || err);
    }
    useInventoryStore.getState().resetInventoryState?.() ||
      useInventoryStore.setState({ instruments: [], activities: [], loading: true });

    const tenantId = typeof newTenant === 'string' ? newTenant : newTenant?.id;
    const { allTenants } = get();
    let selected = typeof newTenant === 'object' && newTenant !== null && newTenant.id
      ? newTenant
      : allTenants.find((t) => t.id === tenantId);

    if (!selected && tenantId) {
      try {
        const snap = await getDoc(doc(db, 'tenants', tenantId));
        if (snap.exists()) {
          selected = { id: snap.id, ...snap.data() };
        }
      } catch (err) {
        console.error("Error al buscar tenant para switch:", err);
      }
    }

    if (selected) {
      set({ tenant: selected });

      // Actualizar sesión persistida si es sesión local
      const mockSession = localStorage.getItem('mjm_mock_session');
      if (mockSession) {
        try {
          const parsed = JSON.parse(mockSession);
          parsed.tenant = selected;
          localStorage.setItem('mjm_mock_session', JSON.stringify(parsed));
        } catch (_) {}
      }

      // Actualizar variables CSS de marca
      const root = document.documentElement;
      if (selected.color_institucional_principal) {
        root.style.setProperty('--primary', selected.color_institucional_principal);
      }
      if (selected.color_institucional_secundario) {
        root.style.setProperty('--secondary', selected.color_institucional_secundario);
      }
    }
  },

  // 🛡️ Inicialización de sesión y escucha de Firebase en tiempo real
  initializeAuth: () => {
    return onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userDoc = await getDoc(doc(db, 'usuarios', firebaseUser.uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            const isSuper =
              userData.rol === 'superadmin' ||
              userData.rol === 'sys_admin' ||
              userData.isSuperAdmin === true ||
              firebaseUser.email === 'admin@mjm.com' ||
              firebaseUser.email === 'proyectos@asesoriasmjm.com';

            let tenantData = null;
            let allTenantsList = [];

            if (isSuper) {
              try {
                const snap = await getDocs(collection(db, 'tenants'));
                allTenantsList = formatTenantsList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
              } catch (_) {}
            }

            if (userData.tenantId) {
              const tenantDoc = await getDoc(doc(db, 'tenants', userData.tenantId));
              if (tenantDoc.exists()) {
                tenantData = { id: tenantDoc.id, ...tenantDoc.data() };
              }
            }

            if (!tenantData && allTenantsList.length > 0) {
              tenantData = isSuper ? resolveDefaultMjmTenant(allTenantsList) : allTenantsList[0];
            }

            set({
              isAuthenticated: true,
              user: { id: firebaseUser.uid, ...userData },
              tenant: tenantData || resolveDefaultMjmTenant(allTenantsList),
              allTenants: allTenantsList,
              isSuperAdmin: isSuper,
              isDemoMode: false,
              loading: false,
            });
            return;
          }
        } catch (error) {
          console.warn("Fallo lectura de usuario en Firestore. Cerrando sesión por seguridad:", error);
        }

        // Fail-closed: usuario autenticado sin perfil válido en 'usuarios' no accede
        try {
          await signOut(auth);
        } catch (signOutErr) {
          console.warn('Aviso al cerrar sesión en fallback fail-closed:', signOutErr?.message || signOutErr);
        }
        set({
          isAuthenticated: false,
          user: null,
          tenant: null,
          allTenants: [],
          isSuperAdmin: false,
          isDemoMode: false,
          loading: false,
        });
      } else {
        // Sesión local únicamente permitida para Demo Sandbox
        const mockSession = localStorage.getItem('mjm_mock_session');
        if (mockSession) {
          try {
            const session = JSON.parse(mockSession);
            const isDemo = Boolean(
              session.isDemoMode ||
              session.user?.rol === 'demo' ||
              session.user?.id === 'sandbox-guest-001' ||
              session.user?.id === 'sandbox-dev-001' ||
              session.tenant?.id === 'sandboxdemo'
            );

            if (isDemo) {
              set({
                isAuthenticated: true,
                user: session.user,
                tenant: session.tenant,
                allTenants: [],
                isSuperAdmin: false,
                isDemoMode: true,
                loading: false,
              });
              return;
            }

            // Purgar sesiones locales no-demo heredadas
            localStorage.removeItem('mjm_mock_session');
          } catch (_) {
            localStorage.removeItem('mjm_mock_session');
          }
        }

        set({
          isAuthenticated: false,
          user: null,
          tenant: null,
          allTenants: [],
          isSuperAdmin: false,
          isDemoMode: false,
          loading: false,
        });
      }
    });
  },

  // 🔑 Inicio de sesión
  login: async (email, password) => {
    try {
      const cleanEmail = (email || '').trim().toLowerCase();

      // ─── 1. ACCESO DEMO SANDBOX ───
      if (cleanEmail === 'prueba@prueba.com' && password === 'mjmmetrologia') {
        return await get().loginDemo();
      }

      // ─── 2. AUTENTICACIÓN REAL FIREBASE CLOUD IDENTITY ───
      localStorage.removeItem('mjm_mock_session');
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const userDoc = await getDoc(doc(db, 'usuarios', cred.user.uid));

      if (!userDoc.exists()) {
        await signOut(auth);
        throw new Error('Tu cuenta no tiene un perfil asignado en MJM Metrología. Contacta al administrador.');
      }

      const userData = userDoc.data();
      const isSuper =
        userData.rol === 'superadmin' ||
        userData.rol === 'sys_admin' ||
        userData.isSuperAdmin === true;

      let tenantData = null;
      let allTenants = [];

      if (isSuper) {
        try {
          const snap = await getDocs(collection(db, 'tenants'));
          allTenants = formatTenantsList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } catch (_) {}
      }

      if (userData.tenantId) {
        const tenantDoc = await getDoc(doc(db, 'tenants', userData.tenantId));
        if (tenantDoc.exists()) {
          tenantData = { id: tenantDoc.id, ...tenantDoc.data() };
          if (tenantData.suscripcion_activa === false && !isSuper) {
            await signOut(auth);
            throw new Error('Esta cuenta corporativa se encuentra suspendida por vencimiento de suscripción. Comuníquese con Asesorías Integrales MJM.');
          }
        }
      }

      if (!tenantData && allTenants.length > 0) {
        tenantData = isSuper ? resolveDefaultMjmTenant(allTenants) : allTenants[0];
      }

      set({
        isAuthenticated: true,
        user: { id: cred.user.uid, ...userData },
        tenant: tenantData || resolveDefaultMjmTenant(allTenants),
        allTenants,
        isSuperAdmin: isSuper,
        isDemoMode: false,
        loading: false
      });
      return true;
    } catch (error) {
      console.error("Firebase Login Error:", error);
      throw error;
    }
  },

  // 🚀 Acceso Directo Modo Demo (Landing Page & Pruebas Efímeras)
  loginDemo: async () => {
    try {
      const tenantData = {
        id: 'sandboxdemo',
        nombre_empresa: 'MJM Demo Sandbox (Vitrina Comercial)',
        nit: 'NIT-DEMO-2026',
        logo_url: 'https://firebasestorage.googleapis.com/v0/b/mjm-core-bd.firebasestorage.app/o/Logo%20final%20sin%20fondo.png?alt=media&token=34da8b1b-994a-4a37-8f3a-0fcbe1ab9eaf',
        color_institucional_principal: '#234c74',
        color_institucional_secundario: '#f7931b',
        suscripcion_activa: true,
        is_sandbox: true
      };

      const demoUser = {
        id: 'sandbox-guest-001',
        email: 'invitado@demometrologia.com',
        nombre: 'Visitante Demo',
        rol: 'demo'
      };

      const session = {
        user: demoUser,
        tenant: tenantData,
        allTenants: [],
        isDemoMode: true,
        isSuperAdmin: false
      };

      localStorage.setItem('mjm_mock_session', JSON.stringify(session));
      set({
        isAuthenticated: true,
        user: demoUser,
        tenant: tenantData,
        allTenants: [],
        isDemoMode: true,
        isSuperAdmin: false,
        loading: false
      });

      // Inyectar colores corporativos
      const root = document.documentElement;
      root.style.setProperty('--primary', tenantData.color_institucional_principal);
      root.style.setProperty('--secondary', tenantData.color_institucional_secundario);

      return true;
    } catch (err) {
      console.error("Error en loginDemo:", err);
      throw err;
    }
  },

  // 🚪 Cerrar Sesión (Destruye datos efímeros para siempre)
  logout: async () => {
    localStorage.removeItem('mjm_mock_session');
    localStorage.removeItem('mjm_demo_unlocked');
    sessionStorage.removeItem('mjm_demo_unlocked');

    // 🧹 Limpiar y cancelar todas las suscripciones activas a Firestore
    try {
      useInventoryStore.getState().clearAllSubscriptions?.();
      (get()._extraCleanups || []).forEach((fn) => {
        try {
          fn();
        } catch (cleanupErr) {
          console.warn('Aviso al limpiar suscripción auxiliar en logout:', cleanupErr?.message || cleanupErr);
        }
      });
    } catch (err) {
      console.warn('Aviso al limpiar suscripciones en logout:', err?.message || err);
    }

    // 🧹 Purgar inmediatamente la memoria efímera del Sandbox
    try {
      useInventoryStore.getState().resetDemoData();
    } catch (_) {}

    set({
      isAuthenticated: false,
      user: null,
      tenant: null,
      allTenants: [],
      isDemoMode: false,
      isSuperAdmin: false,
      loading: false
    });
    try {
      await signOut(auth);
    } catch (_) {}
  }
}));
