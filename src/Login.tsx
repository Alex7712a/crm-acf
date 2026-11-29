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

  const cambiarModo = (irARegistro: boolean) => {
    setEsRegistro(irARegistro);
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

        // Respaldo directo en tabla perfiles si la sesión queda activa al instante
        if (data.user && data.session) {
          await supabase
            .from('perfiles')
            .upsert(
              {
                id: data.user.id,
                nombre_completo: nombreLimpio,
                email: correoLimpio,
                telefono: telefonoCompleto,
                rol: rolAsignado,
              },
              { onConflict: 'id' }
            )
            .then(({ error: perfilError }) => {
              if (perfilError) {
                console.warn('Aviso al sincronizar perfil:', perfilError.message);
              }
            });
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
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-4 py-8 sm:p-8 relative overflow-hidden">
      {/* Detalles decorativos sutiles con identidad ACF */}
      <div className="absolute top-0 left-0 w-full h-56 bg-[#00006a] pointer-events-none" />
      <div className="absolute top-56 left-0 w-full h-1.5 bg-[#fa0101] pointer-events-none" />

      <div className="w-full max-w-md relative z-10 mt-8 sm:mt-10">
        <div className="bg-white pt-16 sm:pt-20 pb-7 sm:pb-8 px-5 sm:px-8 shadow-xl rounded-2xl sm:rounded-3xl border border-slate-200 relative">
          {/* Logo flotante */}
          <div className="absolute -top-12 sm:-top-14 left-1/2 -translate-x-1/2">
            <div className="w-24 h-24 sm:w-28 sm:h-28 bg-white rounded-full flex items-center justify-center shadow-lg border-4 border-white ring-2 ring-[#00006a]/15 overflow-hidden">
              <img
                src="/Feliz_ACF.jpeg"
                alt="Amor Cruzando Fronteras"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Título corporativo */}
          <div className="text-center mb-5">
            <h1 className="text-2xl sm:text-3xl font-black text-[#00006a] tracking-tight leading-tight">
              Amor Cruzando Fronteras
            </h1>
            <p className="mt-1.5 text-slate-500 font-bold text-[11px] sm:text-xs tracking-widest uppercase">
              Plataforma CRM de Gestión
            </p>
          </div>

          {/* Selector claro: Iniciar sesión / Registrarse */}
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl mb-5 border border-slate-200/80">
            <button
              type="button"
              onClick={() => cambiarModo(false)}
              className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                !esRegistro
                  ? 'bg-[#00006a] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => cambiarModo(true)}
              className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                esRegistro
                  ? 'bg-[#00006a] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              Registrar cuenta
            </button>
          </div>

          {/* Alertas */}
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

          {/* Formulario */}
          <form className="space-y-3.5" onSubmit={handleSubmit} autoComplete="off">
            {esRegistro && (
              <>
                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1">
                    Código de empresa
                  </label>
                  <input
                    type="text"
                    value={codigoAcceso}
                    onChange={(e) => setCodigoAcceso(e.target.value)}
                    required
                    autoComplete="off"
                    className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-[#00006a] font-bold uppercase tracking-wider bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] transition-colors"
                    placeholder="Clave proporcionada por ACF"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1">
                    Nombre completo
                  </label>
                  <input
                    type="text"
                    value={nombreCompleto}
                    onChange={(e) => setNombreCompleto(e.target.value)}
                    required
                    autoComplete="name"
                    className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] transition-colors"
                    placeholder="Ej. María López"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1">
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
                      className="flex-1 min-w-0 px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] transition-colors"
                      placeholder="10 dígitos"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-[#00006a] mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete={esRegistro ? 'off' : 'email'}
                className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] transition-colors"
                placeholder="correo@amorcruzandofronteras.com"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#00006a] mb-1">Contraseña</label>
              <div className="relative">
                <input
                  type={mostrarPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete={esRegistro ? 'new-password' : 'current-password'}
                  className="block w-full pl-3.5 pr-11 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] transition-colors"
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
                className="w-full flex justify-center items-center py-3 px-4 rounded-xl text-sm font-black text-white bg-[#fa0101] hover:bg-red-700 shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading
                  ? 'Procesando...'
                  : esRegistro
                  ? 'Crear cuenta y entrar'
                  : 'Ingresar al sistema'}
              </button>
            </div>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-400">
            Acceso exclusivo para personal autorizado de Amor Cruzando Fronteras
          </p>
        </div>
      </div>
    </div>
  );
}