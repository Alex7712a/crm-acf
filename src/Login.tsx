import { useState, type FormEvent } from 'react';
import { supabase } from './supabase';

// Claves de acceso por rol
const CODIGO_VENDEDOR = 'ACF2026';
const CODIGO_ADMIN = 'ACFADMIN2026';

function traducirErrorAuth(mensaje: string): string {
  const texto = mensaje.toLowerCase();
  if (texto.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos. Verifica tus datos e intenta nuevamente.';
  }
  if (texto.includes('user already registered')) {
    return 'Este correo ya está registrado. Inicia sesión con tu cuenta.';
  }
  if (texto.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada o spam.';
  }
  if (texto.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (texto.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Espera un momento antes de volver a intentar.';
  }
  return mensaje;
}

export default function Login() {
  const [esRegistro, setEsRegistro] = useState(false);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [lada, setLada] = useState('+52');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [codigoAcceso, setCodigoAcceso] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const cambiarModo = () => {
    setEsRegistro((prev) => !prev);
    setNombreCompleto('');
    setLada('+52');
    setTelefono('');
    setEmail('');
    setPassword('');
    setMostrarPassword(false);
    setCodigoAcceso('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (esRegistro) {
        const codigoLimpio = codigoAcceso.trim().toUpperCase();
        let rolAsignado = '';

        if (codigoLimpio === CODIGO_ADMIN) {
          rolAsignado = 'admin';
        } else if (codigoLimpio === CODIGO_VENDEDOR) {
          rolAsignado = 'vendedor';
        } else {
          setErrorMsg('Código de empresa incorrecto. Solicítalo a un administrador.');
          setLoading(false);
          return;
        }

        const nombreLimpio = nombreCompleto.trim();
        const correoLimpio = email.trim().toLowerCase();
        const telefonoCompleto = `${lada} ${telefono.trim()}`;

        const { data, error } = await supabase.auth.signUp({
          email: correoLimpio,
          password,
          options: {
            data: {
              nombre_completo: nombreLimpio,
              nombre: nombreLimpio,
              telefono: telefonoCompleto,
              rol: rolAsignado,
            },
          },
        });

        if (error) throw error;

        if (data.user && data.session) {
          const { error: perfilError } = await supabase.from('perfiles').upsert(
            {
              id: data.user.id,
              nombre_completo: nombreLimpio,
              email: correoLimpio,
              telefono: telefonoCompleto,
              rol: rolAsignado,
            },
            { onConflict: 'id' }
          );

          if (perfilError) {
            console.warn('Aviso al sincronizar perfil:', perfilError.message);
          }
        } else if (data.user && !data.session) {
          setInfoMsg(
            'Cuenta creada correctamente. Revisa tu correo para confirmar el acceso y después inicia sesión.'
          );
          setEsRegistro(false);
          setPassword('');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) throw error;
      }
    } catch (error: unknown) {
      const mensajeOriginal =
        error instanceof Error ? error.message : 'Ocurrió un error al procesar la solicitud.';
      setErrorMsg(traducirErrorAuth(mensajeOriginal));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4 py-8 sm:p-8 relative overflow-hidden">
      {/* Fondos geométricos sutiles con identidad ACF */}
      <div className="absolute top-0 left-0 w-full h-96 bg-[#00006a]/[0.04] transform -skew-y-6 -translate-y-24 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full bg-[#fa0101]/[0.05] blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        <div className="bg-white rounded-3xl shadow-[0_20px_50px_-15px_rgba(0,0,106,0.18)] border border-slate-200/90 overflow-hidden">
          {/* Franja corporativa delgada en la parte superior de la tarjeta */}
          <div className="h-1.5 w-full flex">
            <div className="flex-1 bg-[#00006a]" />
            <div className="w-24 bg-[#fa0101]" />
          </div>

          <div className="px-6 sm:px-8 pt-7 pb-8">
            {/* Logo oficial centrado */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-white p-1 shadow-md border border-slate-100 overflow-hidden mb-4">
                <img
                  src="/LOGO_ACF1.jpg"
                  alt="Logo Amor Cruzando Fronteras"
                  className="w-full h-full object-contain"
                />
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
                {esRegistro ? 'Crear cuenta de equipo' : 'Portal CRM Corporativo'}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 font-medium">
                {esRegistro
                  ? 'Ingresa tus datos y el código proporcionado por ACF'
                  : 'Inicia sesión para gestionar tus prospectos y trámites'}
              </p>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-[#fa0101] text-xs font-bold text-center">
                {errorMsg}
              </div>
            )}

            {infoMsg && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold text-center">
                {infoMsg}
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit} autoComplete="off">
              {esRegistro && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-[#00006a] mb-1.5 uppercase tracking-wide">
                      Código de empresa
                    </label>
                    <input
                      type="text"
                      value={codigoAcceso}
                      onChange={(e) => setCodigoAcceso(e.target.value)}
                      required
                      autoComplete="off"
                      className="block w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm text-[#00006a] font-bold uppercase tracking-wider bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] transition-all"
                      placeholder="Clave proporcionada por ACF"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#00006a] mb-1.5 uppercase tracking-wide">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      value={nombreCompleto}
                      onChange={(e) => setNombreCompleto(e.target.value)}
                      required
                      autoComplete="name"
                      className="block w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] transition-all"
                      placeholder="Ej. María López"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#00006a] mb-1.5 uppercase tracking-wide">
                      Teléfono / WhatsApp
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={lada}
                        onChange={(e) => setLada(e.target.value)}
                        className="px-3 py-2.5 border border-slate-300 rounded-xl text-xs sm:text-sm text-[#00006a] font-bold bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00006a]"
                      >
                        <option value="+52">MX +52</option>
                        <option value="+1">US +1</option>
                      </select>
                      <input
                        type="tel"
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value.replace(/[^0-9\s-]/g, ''))}
                        required
                        minLength={10}
                        maxLength={14}
                        autoComplete="tel-national"
                        className="flex-1 min-w-0 px-4 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] transition-all"
                        placeholder="10 dígitos"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1.5 uppercase tracking-wide">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete={esRegistro ? 'off' : 'email'}
                  className="block w-full px-4 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] transition-all"
                  placeholder="correo@amorcruzandofronteras.com"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1.5 uppercase tracking-wide">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={mostrarPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete={esRegistro ? 'new-password' : 'current-password'}
                    className="block w-full pl-4 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] transition-all"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarPassword((prev) => !prev)}
                    aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#00006a] p-1 cursor-pointer"
                  >
                    {mostrarPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-5 0-9.27-3.11-11-7 1.02-2.29 2.77-4.2 4.95-5.38M9.88 9.88a3 3 0 104.24 4.24M6.1 6.1L3 3m18 18l-3.1-3.1M17.94 17.94A10.07 10.07 0 0023 12c-1.73-3.89-6-7-11-7-1.17 0-2.3.2-3.36.56"
                        />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex justify-center items-center py-3.5 px-4 rounded-xl text-sm font-black text-white bg-[#fa0101] hover:bg-red-700 shadow-md shadow-red-600/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading
                    ? 'Procesando...'
                    : esRegistro
                    ? 'Crear cuenta y entrar'
                    : 'Ingresar al sistema'}
                </button>
              </div>
            </form>

            {/* Enlace inferior limpio para cambiar entre Inicio de sesión y Registro */}
            <div className="mt-6 pt-5 border-t border-slate-100 text-center space-y-2">
              <p className="text-xs sm:text-sm text-slate-600">
                {esRegistro ? '¿Ya tienes una cuenta?' : '¿Aún no tienes cuenta?'}{' '}
                <button
                  type="button"
                  onClick={cambiarModo}
                  className="font-bold text-[#00006a] hover:text-[#fa0101] transition-colors underline underline-offset-4 cursor-pointer"
                >
                  {esRegistro ? 'Inicia sesión aquí' : 'Regístrate aquí'}
                </button>
              </p>
              <p className="text-[11px] text-slate-400">
                Acceso exclusivo para personal autorizado de Amor Cruzando Fronteras
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}