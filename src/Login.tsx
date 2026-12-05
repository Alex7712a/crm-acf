import { useState, type FormEvent } from 'react';
import { supabase } from './supabase';

// Claves de acceso por rol
const CODIGO_VENDEDOR = 'ACF-V26#K9M4X';
const CODIGO_ADMIN = 'ACF-ADM#8Q3R9Z';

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
    setEsRegistro(!esRegistro);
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
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4 sm:p-8 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-96 bg-[#00006a]/5 transform -skew-y-6 -translate-y-24 pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full bg-[#fa0101]/5 blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md relative mt-16 z-10">
        <div className="bg-white pt-20 pb-10 px-6 sm:px-8 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)] rounded-3xl border border-gray-200 relative">
          {/* Logo oficial flotante */}
          <div className="absolute -top-16 left-1/2 transform -translate-x-1/2">
            <div className="w-32 h-32 bg-white rounded-full flex items-center justify-center shadow-2xl border-4 border-white ring-4 ring-gray-100 overflow-hidden group">
              <img
                src="/LOGO_ACF1.jpg"
                alt="Logo Amor Cruzando Fronteras"
                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
              />
            </div>
          </div>

          <div className="text-center mb-6">
            <h2 className="text-3xl font-black text-[#00006a] tracking-tight">
              Amor Cruzando <br /> Fronteras
            </h2>
            <p className="mt-2 text-[#00006a]/70 font-bold text-xs tracking-widest uppercase">
              {esRegistro ? 'Registro de Nuevo Usuario' : 'Plataforma CRM de Gestión'}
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
                  <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                    Código de empresa
                  </label>
                  <input
                    type="text"
                    value={codigoAcceso}
                    onChange={(e) => setCodigoAcceso(e.target.value)}
                    required
                    autoComplete="off"
                    className="block w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-bold uppercase tracking-wider bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
                    placeholder="Clave proporcionada por ACF"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(e.target.value)}
                    required
                    autoComplete="name"
                    className="block w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-medium bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
                    placeholder="Ej. María López"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                    Teléfono
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={lada}
                      onChange={(e) => setLada(e.target.value)}
                      className="px-3 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-bold bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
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
                      className="flex-1 min-w-0 px-4 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-medium bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
                      placeholder="10 dígitos"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete={esRegistro ? 'off' : 'email'}
                className="block w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-medium bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
                placeholder="correo@amorcruzandofronteras.com"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-[#00006a] mb-1.5">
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
                  className="block w-full pl-4 pr-11 py-3 border-2 border-gray-200 rounded-xl text-[#00006a] font-black tracking-widest bg-gray-50 hover:bg-gray-100 focus:bg-white focus:outline-none focus:border-[#00006a] transition-colors shadow-inner"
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

            <div className="pt-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center py-4 px-4 border-2 border-[#fa0101] rounded-xl shadow-[0_8px_20px_-6px_rgba(250,1,1,0.5)] text-sm font-black text-white bg-[#fa0101] hover:bg-white hover:text-[#fa0101] focus:outline-none transition-all duration-300 transform hover:-translate-y-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading
                  ? 'Procesando...'
                  : esRegistro
                  ? 'Crear cuenta y entrar'
                  : 'Ingresar al sistema'}
              </button>
            </div>
          </form>

          <div className="mt-6 pt-5 border-t border-gray-100 text-center">
            <p className="text-xs text-gray-500 font-medium">
              {esRegistro ? '¿Ya tienes una cuenta?' : '¿Aún no tienes cuenta?'}{' '}
              <button
                type="button"
                onClick={cambiarModo}
                className="font-bold text-[#00006a] hover:text-[#fa0101] transition-colors underline underline-offset-4 cursor-pointer"
              >
                {esRegistro ? 'Inicia sesión aquí' : 'Regístrate aquí'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}