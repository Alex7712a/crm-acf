import { useState } from 'react';
import { supabase } from './supabase';
import TableroKanban from './TableroKanban';
import AgendaRecordatorios from './AgendaRecordatorios';
import HistorialExcel from './HistorialExcel';
import DashboardIndicadores from './DashboardIndicadores';

interface DashboardProps {
  session: any;
  userRole?: string | null;
}

interface PerfilUsuario {
  id: string;
  rol: string;
  nombre_completo?: string;
  nombre?: string;
  email?: string;
  correo?: string;
  telefono?: string;
}

type Vista = 'kanban' | 'agenda' | 'indicadores' | 'excel';

function Dashboard({ session, userRole }: DashboardProps) {
  const [vistaActiva, setVistaActiva] = useState<Vista>('kanban');
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  // Estados para la ventana de Ajustes del Sistema
  const [isAjustesOpen, setIsAjustesOpen] = useState(false);
  const [usuarios, setUsuarios] = useState<PerfilUsuario[]>([]);
  const [cargandoUsuarios, setCargandoUsuarios] = useState(false);
  const [actualizandoId, setActualizandoId] = useState<string | null>(null);
  const [errorAjustes, setErrorAjustes] = useState<string | null>(null);
  const [codigoCopiado, setCodigoCopiado] = useState<string | null>(null);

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
      const { data, error } = await supabase
        .from('perfiles')
        .select('*');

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
    setIsAjustesOpen(true);
    cargarUsuarios();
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
        setErrorAjustes('Supabase bloqueó el cambio por políticas RLS. Ejecuta el permiso de administrador en el SQL Editor.');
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

  const copiarCodigo = (codigo: string) => {
    navigator.clipboard.writeText(codigo);
    setCodigoCopiado(codigo);
    setTimeout(() => setCodigoCopiado(null), 2000);
  };

  const itemsNavegacion: {
    id: Vista;
    label: string;
    labelCorto: string;
    activeClass: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'kanban',
      label: 'Flujo Comercial',
      labelCorto: 'Kanban',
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
      labelCorto: 'Agenda',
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
      labelCorto: 'Indicadores',
      activeClass: 'bg-indigo-500 text-white shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M4 19h16M7 15l4-4 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    {
      id: 'excel',
      label: 'Base Histórica',
      labelCorto: 'Historial',
      activeClass: 'bg-emerald-600 text-white shadow-sm',
      icon: (
        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M4 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V6z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
  ];

  const vistaActualObj = itemsNavegacion.find((item) => item.id === vistaActiva);

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      {/* ==========================================
          BARRA SUPERIOR CORPORATIVA (RESPONSIVA)
          ========================================== */}
      <header className="sticky top-0 z-40 bg-[#00006a] text-white shadow-md border-b border-white/10">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Izquierda: Logo + Nombre */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white rounded-full overflow-hidden border-2 border-white/90 shadow-sm shrink-0">
              <img src="/Feliz_ACF.jpeg" alt="Logo ACF" className="w-full h-full object-cover" />
            </div>
            <div className="leading-tight truncate">
              <h1 className="text-base sm:text-lg font-black tracking-wide flex items-center gap-1">
                <span>CRM</span>
                <span className="text-[#fa0101]">ACF</span>
              </h1>
              <p className="text-[11px] text-blue-200/80 hidden sm:block truncate">
                Amor Cruzando Fronteras
              </p>
              {/* En celular muestra en qué sección estás */}
              <p className="text-[11px] text-blue-200 sm:hidden truncate">
                {vistaActualObj?.label}
              </p>
            </div>
          </div>

          {/* Centro: Menú Desktop */}
          <nav className="hidden lg:flex items-center gap-1 bg-white/10 p-1 rounded-xl border border-white/10">
            {itemsNavegacion.map((item) => {
              const activo = vistaActiva === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => cambiarVista(item.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activo
                      ? item.activeClass
                      : 'text-blue-100 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Derecha: Usuario + Acciones (Desktop) */}
          <div className="hidden lg:flex items-center gap-3">
            {userRole === 'admin' && (
              <button
                onClick={abrirAjustes}
                title="Ajustes del Sistema"
                className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg text-xs font-bold border border-white/15 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span>Ajustes</span>
              </button>
            )}

            <div className="flex flex-col text-right border-l border-white/15 pl-3">
              <span className="text-xs font-semibold text-white max-w-[180px] truncate">
                {session?.user?.email}
              </span>
              <span
                className={`text-[10px] font-bold mt-0.5 px-2 py-0.5 rounded-full inline-block w-max self-end ${
                  userRole === 'admin'
                    ? 'bg-[#fa0101] text-white'
                    : 'bg-blue-400 text-[#00006a]'
                }`}
              >
                {userRole === 'admin' ? 'Administrador' : 'Vendedor'}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 bg-[#fa0101] hover:bg-red-700 text-white px-3.5 py-2 rounded-lg text-xs font-bold transition-colors shadow-sm cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5a2 2 0 012 2v1" />
              </svg>
              <span>Salir</span>
            </button>
          </div>

          {/* Botón Menú Hamburguesa (Móvil y Tablet) */}
          <div className="flex lg:hidden items-center gap-2">
            {userRole === 'admin' && (
              <button
                onClick={abrirAjustes}
                aria-label="Ajustes del Sistema"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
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
              onClick={() => setMenuMovilAbierto((prev) => !prev)}
              aria-label="Abrir menú de navegación"
              aria-expanded={menuMovilAbierto}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer"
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

        {/* ==========================================
            MENÚ DESPLEGABLE MÓVIL
            ========================================== */}
        {menuMovilAbierto && (
          <div className="lg:hidden bg-[#000055] border-t border-white/10 px-4 pt-3 pb-4 shadow-xl space-y-3">
            {/* Tarjeta de usuario */}
            <div className="flex items-center justify-between gap-2 bg-white/10 rounded-xl px-3.5 py-2.5 border border-white/10">
              <div className="min-w-0">
                <p className="text-[11px] text-blue-200/80">Sesión activa</p>
                <p className="text-xs font-bold text-white truncate">
                  {session?.user?.email}
                </p>
              </div>
              <span
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                  userRole === 'admin'
                    ? 'bg-[#fa0101] text-white'
                    : 'bg-blue-400 text-[#00006a]'
                }`}
              >
                {userRole === 'admin' ? 'Administrador' : 'Vendedor'}
              </span>
            </div>

            {/* Navegación móvil */}
            <div className="grid grid-cols-1 gap-1.5">
              {itemsNavegacion.map((item) => {
                const activo = vistaActiva === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => cambiarVista(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      activo
                        ? item.activeClass
                        : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    {activo && (
                      <span className="w-2 h-2 rounded-full bg-current opacity-80" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Acciones inferiores móvil */}
            <div className="pt-2 border-t border-white/10 flex gap-2">
              {userRole === 'admin' && (
                <button
                  onClick={abrirAjustes}
                  className="flex-1 flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white py-2.5 rounded-xl text-xs font-bold border border-white/15 cursor-pointer"
                >
                  <span>Ajustes</span>
                </button>
              )}
              <button
                onClick={handleLogout}
                className="flex-1 flex items-center justify-center gap-2 bg-[#fa0101] hover:bg-red-700 text-white py-2.5 rounded-xl text-xs font-bold shadow-sm cursor-pointer"
              >
                <span>Cerrar Sesión</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Fondo semitransparente para cerrar menú móvil al tocar fuera */}
      {menuMovilAbierto && (
        <div
          onClick={() => setMenuMovilAbierto(false)}
          className="fixed inset-0 top-16 bg-slate-900/40 z-30 lg:hidden"
        />
      )}

      {/* ==========================================
          CONTENEDOR PRINCIPAL DEL SISTEMA
          ========================================== */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          {vistaActiva === 'kanban' && <TableroKanban />}
          {vistaActiva === 'agenda' && (
            <AgendaRecordatorios
              onAbrirProspecto={() => {
                setVistaActiva('kanban');
              }}
            />
          )}
          {vistaActiva === 'indicadores' && <DashboardIndicadores />}
          {vistaActiva === 'excel' && (
            <HistorialExcel onVolver={() => setVistaActiva('kanban')} />
          )}
        </div>
      </main>

      {/* ==========================================
          MODAL DE AJUSTES DEL SISTEMA (SOLO ADMIN)
          ========================================== */}
      {isAjustesOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200">
            {/* Encabezado */}
            <div className="bg-[#00006a] text-white px-5 sm:px-6 py-4 flex justify-between items-center">
              <div>
                <h2 className="text-base sm:text-lg font-black">Ajustes del Sistema</h2>
                <p className="text-xs text-blue-200">
                  Gestión de equipo, roles y claves de acceso ACF
                </p>
              </div>
              <button
                onClick={() => setIsAjustesOpen(false)}
                className="text-blue-200 hover:text-white text-xl font-bold px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {/* Claves de registro */}
              <div>
                <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3">
                  Claves de Registro para Nuevo Personal
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex justify-between items-center">
                    <div>
                      <p className="text-xs font-bold text-blue-900">Perfil Vendedor</p>
                      <p className="text-base font-black text-[#00006a] tracking-widest">ACF2026</p>
                    </div>
                    <button
                      onClick={() => copiarCodigo('ACF2026')}
                      className="bg-white text-[#00006a] border border-blue-200 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-100 cursor-pointer"
                    >
                      {codigoCopiado === 'ACF2026' ? '✓ Copiado' : 'Copiar'}
                    </button>
                  </div>

                  <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex justify-between items-center">
                    <div>
                      <p className="text-xs font-bold text-red-900">Perfil Administrador</p>
                      <p className="text-base font-black text-[#fa0101] tracking-widest">ACFADMIN2026</p>
                    </div>
                    <button
                      onClick={() => copiarCodigo('ACFADMIN2026')}
                      className="bg-white text-[#fa0101] border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold hover:bg-red-100 cursor-pointer"
                    >
                      {codigoCopiado === 'ACFADMIN2026' ? '✓ Copiado' : 'Copiar'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Gestión de usuarios */}
              <div>
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">
                    Usuarios Registrados ({usuarios.length})
                  </h3>
                  <button
                    onClick={cargarUsuarios}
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
                ) : usuarios.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                    No se encontraron usuarios registrados.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {usuarios.map((u) => {
                      const esMiCuenta = u.id === session?.user?.id;
                      const nombreMostrar = u.nombre_completo || u.nombre || 'Usuario ACF';
                      const correoMostrar =
                        u.email ||
                        u.correo ||
                        (esMiCuenta ? session?.user?.email : u.id.slice(0, 8) + '...');

                      return (
                        <div
                          key={u.id}
                          className="p-3.5 bg-white flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
                              <span className="truncate">{nombreMostrar}</span>
                              {esMiCuenta && (
                                <span className="text-[10px] bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-bold shrink-0">
                                  Tú
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {correoMostrar} {u.telefono ? `• ${u.telefono}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3">
                            <span
                              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                u.rol === 'admin'
                                  ? 'bg-red-100 text-[#fa0101]'
                                  : 'bg-blue-100 text-[#00006a]'
                              }`}
                            >
                              {u.rol === 'admin' ? 'Administrador' : 'Vendedor'}
                            </span>

                            <button
                              disabled={esMiCuenta || actualizandoId === u.id}
                              onClick={() => cambiarRolUsuario(u.id, u.rol)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                esMiCuenta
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
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Pie del modal */}
            <div className="px-5 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setIsAjustesOpen(false)}
                className="bg-[#00006a] text-white px-5 py-2 rounded-xl text-sm font-bold hover:bg-blue-900 transition-colors cursor-pointer"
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