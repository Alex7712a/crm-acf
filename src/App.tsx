import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import Dashboard from './Dashboard';
import Login from './Login';

function App() {
  const [session, setSession] = useState<any>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [cargandoSesion, setCargandoSesion] = useState(true);
  const [verificandoPerfil, setVerificandoPerfil] = useState(false);
  const [cuentaInhabilitada, setCuentaInhabilitada] = useState(false);

  const verificarPerfilUsuario = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('perfiles')
        .select('rol, activo')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Error buscando el perfil:', error);
        return;
      }

      if (data && data.activo === false) {
        setCuentaInhabilitada(true);
        setUserRole(null);
        setSession(null);
        await supabase.auth.signOut();
        return;
      }

      setCuentaInhabilitada(false);
      if (data) {
        setUserRole(data.rol);
      }
    } catch (err) {
      console.error('Error inesperado al verificar perfil:', err);
    }
  };

  useEffect(() => {
    let montado = true;

    const inicializarSesion = async () => {
      const {
        data: { session: sesionInicial },
      } = await supabase.auth.getSession();

      if (!montado) return;

      if (sesionInicial?.user?.id) {
        setSession(sesionInicial);
        await verificarPerfilUsuario(sesionInicial.user.id);
      } else {
        setSession(null);
        setUserRole(null);
      }

      if (montado) setCargandoSesion(false);
    };

    void inicializarSesion();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nuevaSesion) => {
      if (!montado) return;

      if (nuevaSesion?.user?.id) {
        setSession(nuevaSesion);
        setVerificandoPerfil(true);
        void verificarPerfilUsuario(nuevaSesion.user.id).finally(() => {
          if (montado) setVerificandoPerfil(false);
        });
      } else {
        setSession(null);
        setUserRole(null);
        setVerificandoPerfil(false);
      }
    });

    return () => {
      montado = false;
      subscription.unsubscribe();
    };
  }, []);

  if (cargandoSesion || verificandoPerfil) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-[#00006a] font-bold">
        Cargando sistema...
      </div>
    );
  }

  if (cuentaInhabilitada) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-red-50 border border-red-200 text-[#fa0101] flex items-center justify-center">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
              />
            </svg>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-[#00006a]">Acceso inhabilitado</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tu cuenta fue inhabilitada por un administrador del sistema. Si necesitas recuperar el
              acceso, comunícate con la dirección de Amor Cruzando Fronteras.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCuentaInhabilitada(false)}
            className="w-full bg-[#00006a] hover:bg-[#00004d] text-white py-3 px-4 rounded-xl text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            Volver al inicio de sesión
          </button>
        </div>
      </div>
    );
  }

  if (session) {
    return <Dashboard session={session} userRole={userRole} />;
  }

  return <Login />;
}

export default App;