import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import TableroKanban from './TableroKanban';
import AgendaRecordatorios from './AgendaRecordatorios';
import HistorialExcel from './HistorialExcel';
import DashboardIndicadores from './DashboardIndicadores';
import type { ProspectoCRM } from './tiposCRM';

const CLAVE_VENDEDOR = 'ACF-V26#K9M4X';
const CLAVE_ADMIN = 'ACF-ADM#8Q3R9Z';

interface DashboardProps {
  session: any;
  userRole?: string | null;
}

interface PerfilUsuario {
  id: string;
  rol: string;
  activo?: boolean | null;
  nombre_completo?: string;
  nombre?: string;
  email?: string;
  correo?: string;
  telefono?: string;
}

type Vista = 'kanban' | 'agenda' | 'indicadores' | 'excel';

function obtenerIniciales(nombre: string): string {
  const limpio = nombre.trim();
  if (!limpio) return 'AC';
  const partes = limpio.split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ''}${partes[1][0] || ''}`.toUpperCase();
}

function Dashboard({ session, userRole }: DashboardProps) {
  const [vistaActiva, setVistaActiva] = useState<Vista>('kanban');
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [nombreUsuario, setNombreUsuario] = useState<string>('');
  const [prospectoDesdeAgenda, setProspectoDesdeAgenda] = useState<ProspectoCRM | null>(null);

  const [isAjustesOpen, setIsAjustesOpen] = useState(false);
  const [mostrarClaves, setMostrarClaves] = useState(false);
  const [usuarios, setUsuarios] = useState<PerfilUsuario[]>([]);
  const [cargandoUsuarios, setCargandoUsuarios] = useState(false);
  const [actualizandoId, setActualizandoId] = useState<string | null>(null);
  const [actualizandoEstadoId, setActualizandoEstadoId] = useState<string | null>(null);
  const [errorAjustes, setErrorAjustes] = useState<string | null>(null);
  const [codigoCopiado, setCodigoCopiado] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    const cargarNombrePerfil = async () => {
      const meta = session?.user?.user_metadata || {};
      const nombreDesdeMeta =
        meta.nombre_completo || meta.nombre || meta.full_name || meta.name || '';

      if (nombreDesdeMeta && activo) {
        setNombreUsuario(nombreDesdeMeta);
      }

      if (!session?.user?.id) return;

      const { data } = await supabase
        .from('perfiles')
        .select('nombre_completo, nombre')
        .eq('id', session.user.id)
        .maybeSingle();

      if (!activo) return;

      const nombreDesdeTabla = data?.nombre_completo || data?.nombre || '';
      if (nombreDesdeTabla) {
        setNombreUsuario(nombreDesdeTabla);
      } else if (!nombreDesdeMeta) {
        setNombreUsuario(session?.user?.email || 'Usuario ACF');
      }
    };

    void cargarNombrePerfil();

    return () => {
      activo = false;
    };
  }, [session?.user?.id, session?.user?.email, session?.user?.user_metadata]);

  const nombreMostrar = nombreUsuario || session?.user?.email || 'Usuario ACF';
  const inicialesUsuario = obtenerIniciales(nombreMostrar);

  const handleLogout = async () => {
    setMenuMovilAbierto(false);
    await supabase.auth.signOut();
  };

  const cambiarVista = (vista: Vista) => {
    setVistaActiva(vista);
    setMenuMovilAbierto(false);
  };

  const cargarUsuarios = async () => {
    try {
      setCargandoUsuarios(true);
      setErrorAjustes(null);
      const { data, error } = await supabase.from('perfiles').select('*');

      if (error) throw error;
      setUsuarios(data || []);
    } catch (error) {
      console.error('Error al cargar usuarios:', error);
      setErrorAjustes('No se pudo cargar la lista de usuarios. Revisa los permisos en Supabase.');
    } finally {
      setCargandoUsuarios(false);
    }
  };

  const abrirAjustes = () => {
    setMenuMovilAbierto(false);
    setMostrarClaves(false);
    setIsAjustesOpen(true);
    void cargarUsuarios();
  };

  const cambiarRolUsuario = async (usuarioId: string, rolActual: string) => {
    const nuevoRol = rolActual === 'admin' ? 'vendedor' : 'admin';
    try {
      setActualizandoId(usuarioId);
      setErrorAjustes(null);

      const { data, error } = await supabase
        .from('perfiles')
        .update({ rol: nuevoRol })
        .eq('id', usuarioId)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        setErrorAjustes(
          'Supabase bloqueó el cambio por políticas RLS. Ejecuta el permiso de administrador en el SQL Editor.'
        );
        return;
      }

      setUsuarios((prev) =>
        prev.map((u) => (u.id === usuarioId ? { ...u, rol: nuevoRol } : u))
      );
    } catch (error) {
      console.error('Error al actualizar rol:', error);
      setErrorAjustes('Hubo un error al cambiar el rol del usuario.');
    } finally {
      setActualizandoId(null);
    }
  };

  const cambiarEstadoUsuario = async (
    usuarioId: string,
    activoActual: boolean,
    nombrePersona: string
  ) => {
    if (userRole !== 'admin' || usuarioId === session?.user?.id) return;

    const nuevoEstado = !activoActual;
    const mensajeConfirmacion = nuevoEstado
      ? `¿Deseas reactivar el acceso de ${nombrePersona} al CRM?`
      : `¿Deseas inhabilitar a ${nombrePersona}? Ya no podrá ingresar al sistema, pero se conservará su historial de prospectos y ventas.`;

    if (!window.confirm(mensajeConfirmacion)) return;

    try {
      setActualizandoEstadoId(usuarioId);
      setErrorAjustes(null);

      const { data, error } = await supabase
        .from('perfiles')
        .update({ activo: nuevoEstado })
        .eq('id', usuarioId)
        .select();

      if (error) throw error;

      if (!data || data.length === 0) {
        setErrorAjustes(
          'Supabase bloqueó la actualización por políticas RLS. Verifica el permiso de actualización para administradores.'
        );
        return;
      }

      setUsuarios((prev) =>
        prev.map((u) => (u.id === usuarioId ? { ...u, activo: nuevoEstado } : u))
      );
    } catch (error) {
      console.error('Error al actualizar estado del usuario:', error);
      setErrorAjustes(
        'No se pudo cambiar el estado del usuario. Verifica que la columna "activo" exista en la tabla perfiles.'
      );
    } finally {
      setActualizandoEstadoId(null);
    }
  };

  const copiarCodigo = (codigo: string) => {
    void navigator.clipboard.writeText(codigo);
    setCodigoCopiado(codigo);
    setTimeout(() => setCodigoCopiado(null), 2000);
  };

  const usuariosOrdenados = [...usuarios].sort((a, b) => {
    const activoA = a.activo !== false ? 1 : 0;
    const activoB = b.activo !== false ? 1 : 0;
    if (activoA !== activoB) return activoB - activoA;
    const nombreA = (a.nombre_completo || a.nombre || '').toLowerCase();
    const nombreB = (b.nombre_completo || b.nombre || '').toLowerCase();
    return nombreA.localeCompare(nombreB);
  });

  const totalActivos = usuarios.filter((u) => u.activo !== false).length;
  const totalInhabilitados = usuarios.length - totalActivos;

  const itemsNavegacion: {
    id: Vista;
    label: string;
    shortLabel: string;
    activeClass: string;
    icon: ReactNode;
  }[] = [
    {
      id: 'kanban',
      label: 'Prospectos y Ventas',
      shortLabel: 'Prospectos',
      activeClass: 'bg-white text-[#00006a] shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <rect x="3" y="4" width="5" height="16" rx="1.5" />
          <rect x="10" y="4" width="5" height="11" rx="1.5" />
          <rect x="17" y="4" width="4" height="14" rx="1.5" />
        </svg>
      ),
    },
    {
      id: 'agenda',
      label: 'Agenda y Recordatorios',
      shortLabel: 'Agenda',
      activeClass: 'bg-[#fa0101] text-white shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      id: 'indicadores',
      label: 'Dashboard',
      shortLabel: 'Dashboard',
      activeClass: 'bg-white text-[#00006a] shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M4 19h16M7 15l4-4 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      id: 'excel',
      label: 'Base Histórica',
      shortLabel: 'Histórico',
      activeClass: 'bg-white text-[#00006a] shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path
            d="M4 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V6z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
    },
  ];

  const vistaActualObj = itemsNavegacion.find((item) => item.id === vistaActiva);

  return (
    <div className="min-h-screen bg-[#f4f7fb] flex flex-col overflow-x-hidden">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#000054] via-[#00006a] to-[#020878] text-white shadow-lg">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-3">
          {/* Izquierda: Logo oficial ACF destacado + Marca */}
          <button
            type="button"
            onClick={() => cambiarVista('kanban')}
            className="flex items-center gap-3 min-w-0 text-left group cursor-pointer shrink-0"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-white rounded-full overflow-hidden border-2 border-white ring-2 ring-white/25 shadow-md shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <img
                src="/LOGO_ACF1.jpg"
                alt="Logo Amor Cruzando Fronteras"
                className="w-full h-full object-cover scale-110"
              />
            </div>
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-black tracking-tight text-white">
                  CRM
                </span>
                <span className="bg-[#fa0101] text-white text-[11px] sm:text-xs font-black tracking-wider px-2 py-0.5 rounded-md shadow-xs">
                  ACF
                </span>
              </div>
              <p className="text-[11px] text-blue-200/90 font-medium hidden sm:block truncate mt-0.5">
                Amor Cruzando Fronteras
              </p>
              <p className="text-[11px] text-blue-200 font-medium sm:hidden truncate mt-0.5">
                {vistaActualObj?.label}
              </p>
            </div>
          </button>

          {/* Centro: Navegación Laptop y Desktop */}
          <nav className="hidden lg:flex items-center gap-1 bg-white/[0.09] backdrop-blur-xs p-1 rounded-2xl border border-white/15">
            {itemsNavegacion.map((item) => {
              const activo = vistaActiva === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => cambiarVista(item.id)}
                  className={`flex items-center gap-1.5 xl:gap-2 px-3 xl:px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    activo
                      ? item.activeClass
                      : 'text-blue-100/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span className="hidden xl:inline">{item.label}</span>
                  <span className="xl:hidden">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          {/* Derecha: Ajustes + Perfil + Salir (Laptop y Desktop) */}
          <div className="hidden lg:flex items-center gap-2.5 xl:gap-3 shrink-0">
            {userRole === 'admin' && (
              <button
                type="button"
                onClick={abrirAjustes}
                title="Equipo y Ajustes"
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-xl text-xs font-bold border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span className="hidden xl:inline">Equipo y Ajustes</span>
                <span className="xl:hidden">Ajustes</span>
              </button>
            )}

            <div
              className="flex items-center gap-2.5 bg-white/[0.08] border border-white/15 rounded-xl px-2.5 py-1.5"
              title={session?.user?.email || ''}
            >
              <span className="w-8 h-8 rounded-lg bg-white/15 border border-white/20 text-white text-xs font-black flex items-center justify-center shrink-0">
                {inicialesUsuario}
              </span>
              <div className="flex flex-col text-left leading-tight">
                <span className="text-xs font-bold text-white max-w-[130px] xl:max-w-[175px] truncate">
                  {nombreMostrar}
                </span>
                <span
                  className={`text-[10px] font-bold mt-0.5 ${
                    userRole === 'admin' ? 'text-red-300' : 'text-blue-200'
                  }`}
                >
                  {userRole === 'admin' ? 'Administrador' : 'Vendedor'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 bg-[#fa0101] hover:bg-red-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5a2 2 0 012 2v1"
                />
              </svg>
              <span>Salir</span>
            </button>
          </div>

          {/* Botones Móvil y Tablet */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            {userRole === 'admin' && (
              <button
                type="button"
                onClick={abrirAjustes}
                aria-label="Equipo y Ajustes"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuMovilAbierto((prev) => !prev)}
              aria-label="Abrir menú de navegación"
              aria-expanded={menuMovilAbierto}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
            >
              {menuMovilAbierto ? (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Línea de acento inferior de marca */}
        <div className="h-[3px] w-full bg-gradient-to-r from-[#fa0101] via-blue-400/50 to-[#fa0101]" />

        {/* Menú desplegable móvil */}
        {menuMovilAbierto && (
          <div className="lg:hidden bg-[#000055] border-t border-white/10 px-4 sm:px-6 pt-3 pb-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2 bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-white/15 text-white text-xs font-black flex items-center justify-center shrink-0">
                  {inicialesUsuario}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-black text-white truncate">{nombreMostrar}</p>
                  {nombreMostrar !== session?.user?.email && (
                    <p className="text-[11px] text-blue-200/80 truncate">{session?.user?.email}</p>
                  )}
                </div>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                  userRole === 'admin' ? 'bg-[#fa0101] text-white' : 'bg-white/20 text-white'
                }`}
              >
                {userRole === 'admin' ? 'Administrador' : 'Vendedor'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {itemsNavegacion.map((item) => {
                const activo = vistaActiva === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => cambiarVista(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      activo ? item.activeClass : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {activo && <span className="w-2 h-2 rounded-full bg-current opacity-80" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/10 flex gap-2">
              {userRole === 'admin' && (
                <button
                  type="button"
                  onClick={abrirAjustes}
                  className="flex-1 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white py-2.5 rounded-xl text-xs font-bold border border-white/15 cursor-pointer"
                >
                  <span>Equipo y Ajustes</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 flex items-center justify-center gap-2 bg-[#fa0101] hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
              >
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {menuMovilAbierto && (
        <div
          onClick={() => setMenuMovilAbierto(false)}
          className="fixed inset-0 top-[75px] bg-slate-900/40 z-30 lg:hidden"
        />
      )}

      <main className="flex-1 flex flex-col">
        <div className="flex-1">
          {vistaActiva === 'kanban' && (
            <TableroKanban
              nombreAsesor={nombreMostrar}
              esAdminProp={userRole ? userRole === 'admin' : undefined}
              prospectoInicial={prospectoDesdeAgenda}
              onLimpiarProspectoInicial={() => setProspectoDesdeAgenda(null)}
            />
          )}
          {vistaActiva === 'agenda' && (
            <AgendaRecordatorios
              onAbrirProspecto={(prospecto) => {
                setProspectoDesdeAgenda(prospecto);
                setVistaActiva('kanban');
              }}
            />
          )}
          {vistaActiva === 'indicadores' && (
            <DashboardIndicadores onIrAgenda={() => setVistaActiva('agenda')} />
          )}
          {vistaActiva === 'excel' && (
            <HistorialExcel onVolver={() => setVistaActiva('kanban')} />
          )}
        </div>
      </main>

      {/* Modal de Equipo y Ajustes (Solo Administradores) */}
      {userRole === 'admin' && isAjustesOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200">
            <div className="bg-[#00006a] text-white px-5 sm:px-6 py-4 flex justify-between items-center">
              <div>
                <h2 className="text-base sm:text-lg font-black">Equipo y Ajustes del Sistema</h2>
                <p className="text-xs text-blue-200">
                  Gestión de integrantes, roles, acceso y claves ACF
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAjustesOpen(false)}
                className="text-blue-200 hover:text-white text-xl font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">
                    Claves de Registro para Nuevo Personal
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMostrarClaves((prev) => !prev)}
                    className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
                  >
                    {mostrarClaves ? 'Ocultar claves' : 'Mostrar claves'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-[#00006a]/[0.04] border border-[#00006a]/20 rounded-xl p-3.5 flex justify-between items-center gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#00006a]">Perfil Vendedor</p>
                      <p className="text-sm font-black font-mono text-[#00006a] tracking-wider mt-0.5 truncate">
                        {mostrarClaves ? CLAVE_VENDEDOR : '•••••••••••••'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copiarCodigo(CLAVE_VENDEDOR)}
                      className="bg-white text-[#00006a] border border-[#00006a]/25 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-[#00006a]/10 cursor-pointer shrink-0"
                    >
                      {codigoCopiado === CLAVE_VENDEDOR ? '✓ Copiado' : 'Copiar'}
                    </button>
                  </div>

                  <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex justify-between items-center gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-red-900">Perfil Administrador</p>
                      <p className="text-sm font-black font-mono text-[#fa0101] tracking-wider mt-0.5 truncate">
                        {mostrarClaves ? CLAVE_ADMIN : '••••••••••••••'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copiarCodigo(CLAVE_ADMIN)}
                      className="bg-white text-[#fa0101] border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 cursor-pointer shrink-0"
                    >
                      {codigoCopiado === CLAVE_ADMIN ? '✓ Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">
                      Integrantes Registrados ({usuarios.length})
                    </h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {totalActivos} activos
                    </span>
                    {totalInhabilitados > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                        {totalInhabilitados} inhabilitado{totalInhabilitados === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void cargarUsuarios()}
                    className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
                  >
                    ↻ Actualizar lista
                  </button>
                </div>

                {errorAjustes && (
                  <div className="mb-3 p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-xl">
                    {errorAjustes}
                  </div>
                )}

                {cargandoUsuarios ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00006a]"></div>
                  </div>
                ) : usuariosOrdenados.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                    No se encontraron integrantes registrados.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {usuariosOrdenados.map((u) => {
                      const esMiCuenta = u.id === session?.user?.id;
                      const estaActivo = u.activo !== false;
                      const nombreLista = u.nombre_completo || u.nombre || 'Usuario ACF';
                      const correoMostrar =
                        u.email ||
                        u.correo ||
                        (esMiCuenta ? session?.user?.email : u.id.slice(0, 8) + '...');

                      return (
                        <div
                          key={u.id}
                          className={`p-3.5 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 transition-colors ${
                            estaActivo ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/90 opacity-75'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-full font-black text-xs flex items-center justify-center shrink-0 ${
                                estaActivo
                                  ? 'bg-[#00006a]/10 text-[#00006a]'
                                  : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {obtenerIniciales(nombreLista)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-800 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`truncate ${
                                    !estaActivo ? 'line-through text-slate-500' : ''
                                  }`}
                                >
                                  {nombreLista}
                                </span>
                                {esMiCuenta && (
                                  <span className="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-bold shrink-0">
                                    Tú
                                  </span>
                                )}
                                {!estaActivo && (
                                  <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-bold shrink-0">
                                    Inhabilitado
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {correoMostrar} {u.telefono ? `• ${u.telefono}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                u.rol === 'admin'
                                  ? 'bg-red-100 text-[#fa0101]'
                                  : 'bg-[#00006a]/10 text-[#00006a]'
                              }`}
                            >
                              {u.rol === 'admin' ? 'Administrador' : 'Vendedor'}
                            </span>

                            <button
                              type="button"
                              disabled={esMiCuenta || !estaActivo || actualizandoId === u.id}
                              onClick={() => void cambiarRolUsuario(u.id, u.rol)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                esMiCuenta || !estaActivo
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-[#00006a] hover:text-white hover:border-[#00006a] cursor-pointer'
                              }`}
                            >
                              {actualizandoId === u.id
                                ? 'Guardando...'
                                : u.rol === 'admin'
                                ? 'Cambiar a Vendedor'
                                : 'Hacer Admin'}
                            </button>

                            <button
                              type="button"
                              disabled={esMiCuenta || actualizandoEstadoId === u.id}
                              onClick={() =>
                                void cambiarEstadoUsuario(u.id, estaActivo, nombreLista)
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                esMiCuenta
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                  : estaActivo
                                  ? 'bg-white text-[#fa0101] border-red-200 hover:bg-[#fa0101] hover:text-white hover:border-[#fa0101] cursor-pointer'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 cursor-pointer'
                              }`}
                            >
                              {actualizandoEstadoId === u.id
                                ? 'Guardando...'
                                : estaActivo
                                ? 'Inhabilitar'
                                : 'Reactivar'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setIsAjustesOpen(false)}
                className="bg-[#00006a] text-white px-5 py-2 rounded-xl text-sm font-bold hover:bg-[#00004d] transition-colors cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;