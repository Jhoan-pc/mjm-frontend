import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '../config/firebase';
import { reportGembaError } from '../utils/gembaBlackBox';
import { useAuthStore } from '../store/authStore';

export default class GembaErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, traceCode: null };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    const { user, tenant } = useAuthStore.getState();
    const traceCode = reportGembaError(
      error,
      {
        severity: 'FATAL',
        source: 'CLIENT_BOUNDARY',
        routeOrComponent: typeof window !== 'undefined' ? window.location.pathname : 'app',
        tenantId: tenant?.id || user?.tenantId || null,
        userIdOrStation: user?.id || null,
        rol: user?.rol || null,
      },
      (rec) => addDoc(collection(db, 'system_telemetry_errors'), rec)
    );
    this.setState({ traceCode });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <AlertTriangle className="w-10 h-10 text-[#f7931b] mx-auto" />
          <h1 className="text-lg font-extrabold text-[#234c74]">Se produjo un fallo inesperado</h1>
          <p className="text-xs text-slate-600">
            El evento quedó registrado en la Caja Negra del sistema. Comparte este código con soporte:
          </p>
          <div className="py-2 px-4 rounded-xl bg-slate-100 font-mono text-sm font-extrabold text-[#234c74]">
            #{this.state.traceCode || 'GF-ERR'}
          </div>
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 rounded-xl bg-[#234c74] text-white text-xs font-bold flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Recargar aplicación
          </button>
        </div>
      </div>
    );
  }
}
