import React, { useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../config/firebase';
import { useAuthStore } from '../store/authStore';
import { getDefaultLandingRoute } from '../utils/erpNav';
import { useNavigate, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Mail, 
  Lock, 
  ArrowRight, 
  Eye, 
  EyeOff, 
  Loader2,
  ChevronRight,
  Lightbulb,
  AlertCircle,
  ArrowLeft,
  Sparkles
} from 'lucide-react';
import mjmLogo from '../assets/logo_final_2.0.png';
import heroImage from '../assets/metrology_bg_real.jpg';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resetMsg, setResetMsg] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResetMsg('');
    try {
      await login(email, password);
      const { user, isSuperAdmin } = useAuthStore.getState();
      navigate(getDefaultLandingRoute(user, isSuperAdmin));
    } catch (err) {
      console.error('Login error:', err);
      const isCustomDomainMsg = err?.message && !String(err.message).includes('Firebase:');
      setError(
        isCustomDomainMsg
          ? err.message
          : 'Credenciales inválidas o error de autenticación. Por favor verifique sus datos.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = (email || '').trim().toLowerCase();
    setError('');
    setResetMsg('');
    if (!cleanEmail) {
      setError('Ingrese primero su correo corporativo para enviar el enlace de recuperación.');
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setResetMsg(`Se envió un enlace de restablecimiento a ${cleanEmail}. Revise su bandeja de entrada o spam.`);
    } catch (err) {
      console.error('Password reset error:', err);
      setError('No fue posible enviar el correo de recuperación. Verifique el correo ingresado.');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex w-full bg-slate-50 font-sans selection:bg-[#f7931b]/20">
      
      {/* --- LADO IZQUIERDO: HERO VISUAL (Oculto en móvil) --- */}
      <section className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-[#070C18]">
        {/* Capa de imagen con overlay tonal */}
        <div className="absolute inset-0 z-0">
           <img 
            src={heroImage} 
            alt="MJM Metrology AI" 
            className="w-full h-full object-cover opacity-40 filter contrast-125"
           />
           <div className="absolute inset-0 bg-gradient-to-br from-[#234c74]/90 via-[#0B1326]/95 to-[#070C18] mix-blend-multiply" />
        </div>

        {/* Contenido Hero */}
        <div className="relative z-10 flex flex-col justify-between p-16 w-full">
           {/* Logo / Brand */}
           <Link to="/" title="Ir al sitio web" className="flex items-center gap-4 animate-in fade-in slide-in-from-left duration-700 group cursor-pointer">
              <img src={mjmLogo} alt="MJM Logo" className="w-14 h-14 object-contain rounded-xl shadow-lg border border-white/10 bg-white p-1 group-hover:scale-105 transition-transform" />
              <div className="flex flex-col">
                 <h2 className="text-white font-space font-bold text-2xl tracking-tight leading-none">MJM</h2>
                 <p className="text-[#f7931b] text-[9px] font-mono font-semibold uppercase tracking-[0.3em] mt-1">Metrología Industrial</p>
              </div>
           </Link>

           {/* Copy Comercial Industrial */}
           <div className="max-w-lg animate-in fade-in slide-in-from-bottom duration-1000 delay-300">
              <h2 className="text-4xl xl:text-5xl font-extrabold font-space text-white mb-6 tracking-tight leading-[1.15]">
                Control y Aseguramiento <br /> 
                <span className="text-[#f7931b]">Metrológico</span>
              </h2>
              <p className="text-base text-slate-300 leading-relaxed font-normal">
                Gestión digital de activos, confirmación metrológica y trazabilidad bajo estándares internacionales ISO 10012 e ISO/IEC 17025.
              </p>
           </div>

           {/* Footer Izquierdo Simplificado */}
           <div className="text-[10px] font-mono text-slate-400 uppercase tracking-[0.3em]">
              Asesorías Integrales MJM S.A.S.
           </div>
        </div>
      </section>

      {/* --- LADO DERECHO: FORMULARIO DE ACCESO --- */}
      <section className="w-full lg:w-1/2 flex flex-col items-center justify-center p-8 md:p-14 relative bg-white lg:bg-slate-50">
        
        {/* Botón Superior Destacado para Regresar a la Landing Page */}
        <div className="absolute top-6 right-6 lg:top-8 lg:right-10 z-20">
           <Link 
             to="/" 
             className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-mjm-navy text-xs font-semibold shadow-sm hover:shadow transition-all group"
           >
              <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform text-slate-400 group-hover:text-mjm-navy" />
              <span>Regresar a la Landing Page</span>
           </Link>
        </div>

        <div className="w-full max-w-md bg-white lg:p-10 lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-xl lg:shadow-slate-200/50 animate-in fade-in duration-500">
           {/* Encabezado del Formulario */}
           <header className="mb-8">
              <div className="flex items-center justify-between gap-2 mb-3">
                 <span className="px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-mono font-medium rounded-md uppercase tracking-wider">
                    ISO 10012:2026 Ready
                 </span>
                 <Link 
                   to="/" 
                   className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-mjm-navy font-medium transition-colors group"
                 >
                    <ArrowLeft size={13} className="group-hover:-translate-x-0.5 transition-transform text-slate-400 group-hover:text-mjm-navy" />
                    <span>Volver a Inicio</span>
                 </Link>
              </div>
              <h1 className="text-2xl font-bold font-space text-slate-900 tracking-tight">
                Iniciar Sesión
              </h1>
              <p className="text-xs text-slate-500 mt-1 font-normal">
                Ingrese sus credenciales corporativas para acceder al panel de control.
              </p>
           </header>

           {/* Formulario */}
           <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1.5">
                 <label className="text-xs font-semibold text-slate-700">Correo corporativo</label>
                 <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-mjm-navy transition-colors">
                       <Mail size={16} />
                    </div>
                    <input 
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nombre@empresa.com"
                      required
                      className="w-full h-11 pl-10 pr-4 bg-white border border-slate-300 rounded-lg outline-none focus:border-mjm-navy focus:ring-2 focus:ring-mjm-navy/15 transition-all text-sm text-slate-900 placeholder:text-slate-400 font-medium"
                    />
                 </div>
              </div>

              <div className="space-y-1.5">
                 <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-700">Contraseña</label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      disabled={resetLoading}
                      className="text-xs text-slate-500 hover:text-mjm-navy font-medium hover:underline transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {resetLoading ? 'Enviando...' : '¿Olvidó su contraseña?'}
                    </button>
                 </div>
                 <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-mjm-navy transition-colors">
                       <Lock size={16} />
                    </div>
                    <input 
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full h-11 pl-10 pr-10 bg-white border border-slate-300 rounded-lg outline-none focus:border-mjm-navy focus:ring-2 focus:ring-mjm-navy/15 transition-all text-sm text-slate-900 placeholder:text-slate-400 font-medium"
                    />
                    <button 
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                      tabIndex={-1}
                    >
                       {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                 </div>
              </div>

              {resetMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium rounded-lg flex items-center gap-2">
                   <ShieldCheck size={15} className="shrink-0 text-emerald-600" /> {resetMsg}
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg flex items-center gap-2">
                   <AlertCircle size={15} className="shrink-0 text-red-600" /> {error}
                </div>
              )}

              <button 
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-mjm-navy hover:bg-[#1b3d5d] text-white font-semibold text-xs uppercase tracking-wider rounded-lg shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : (
                  <>
                    Ingresar a la Plataforma <ArrowRight size={15} />
                  </>
                )}
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-slate-200"></div>
                <span className="flex-shrink mx-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">O</span>
                <div className="flex-grow border-t border-slate-200"></div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  try {
                    await useAuthStore.getState().loginDemo();
                    navigate('/dashboard');
                  } catch (_) {
                    setError('No se pudo iniciar el modo demo.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full h-11 bg-orange-50 hover:bg-orange-100 text-[#f7931b] border border-[#f7931b]/30 font-bold text-xs uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
              >
                <Sparkles size={15} /> Explorar como Visitante Demo
              </button>
           </form>

            <div className="mt-8 text-center border-t border-slate-100 pt-6">
               <p className="text-xs text-slate-500">
                 ¿Requiere asistencia técnica o soporte? 
                 <a 
                   href="https://wa.me/573159253952?text=Hola%20MJM,%20requiero%20asistencia%20t%C3%A9cnica%20o%20soporte%20para%20el%20acceso%20a%20la%20plataforma." 
                   target="_blank" 
                   rel="noopener noreferrer" 
                   className="text-mjm-navy font-semibold ml-1.5 hover:underline text-mjm-orange"
                 >
                   Contactar a Soporte MJM
                 </a>
               </p>
            </div>
        </div>

        <footer className="absolute bottom-6 w-full px-12 flex justify-between items-center text-[10px] text-slate-400">
           <div className="flex items-center gap-3">
              <span>Plataforma Metrológica v2.4</span>
              <span className="opacity-40">·</span>
              <Link to="/" className="text-slate-500 hover:text-mjm-navy font-medium transition-colors">← Ir al Sitio Web</Link>
           </div>
           <div className="flex gap-4">
              <button type="button" onClick={() => alert('Asesorías Integrales MJM S.A.S. protege los datos bajo ISO/IEC 27001 y Ley 1581 de 2012.')} className="hover:text-slate-600 transition-colors">Privacidad</button>
              <button type="button" onClick={() => alert('Uso autorizado únicamente para personal y clientes con suscripción vigente de MJM Metrología.')} className="hover:text-slate-600 transition-colors">Términos de Servicio</button>
           </div>
        </footer>
      </section>
    </div>
  );
}
