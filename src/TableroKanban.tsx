import { useEffect, useState, type MouseEvent } from 'react';
import { supabase } from './supabase';
import NuevoProspectoModal from './NuevoProspectoModal';
import { type ProspectoEditable } from './EditarEstadoModal';
import DetalleProspecto from './DetalleProspecto';
import { generarEnlaceWhatsApp } from './herramientasCRM';

interface TableroKanbanProps {
  nombreAsesor?: string;
}

interface ProspectoConDuenio extends ProspectoEditable {
  vendedor_id?: string | null;
}

interface PerfilBasico {
  id: string;
  nombre_completo?: string | null;
  nombre?: string | null;
  email?: string | null;
}

interface ActividadFecha {
  prospecto_id: string;
  proximo_recontacto: string | null;
}

const COLUMNAS = [
  {
    id: 'Nuevos',
    aliases: ['Nuevos', 'Contactos / Informes'],
    titulo: '1. Contactos / Informes',
    corto: 'Contactos',
    colorBorde: 'border-t-[#00006a]',
  },
  {
    id: 'Asesoria',
    aliases: ['Asesoria', 'Asesoría / Documentos'],
    titulo: '2. Asesoría / Documentos',
    corto: 'Asesoría',
    colorBorde: 'border-t-amber-500',
  },
  {
    id: 'Primer_Pago',
    aliases: ['Primer_Pago'],
    titulo: '3. Prospectos (Primer Pago)',
    corto: 'Primer Pago',
    colorBorde: 'border-t-emerald-600',
  },
  {
    id: 'Seguimiento',
    aliases: ['Seguimiento'],
    titulo: '4. Seguimiento General',
    corto: 'Seguimiento',
    colorBorde: 'border-t-[#00006a]/70',
  },
  {
    id: 'Cita_Cierre',
    aliases: ['Cita_Cierre'],
    titulo: '5. Cita de Cierre',
    corto: 'Cita Cierre',
    colorBorde: 'border-t-[#fa0101]',
  },
];

function obtenerHoyLocalISO(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function obtenerEtiquetaEtapa(estado?: string | null): string {
  const col = COLUMNAS.find((c) => c.aliases.includes(estado || ''));
  if (col) return col.titulo;
  if (estado === 'En Pausa / Agenda') return 'En Pausa / Agenda';
  if (estado === 'No_Interesado') return 'No Interesado';
  return estado || '1. Contactos / Informes';
}

export default function TableroKanban({ nombreAsesor }: TableroKanbanProps) {
  const [prospectos, setProspectos] = useState<ProspectoConDuenio[]>([]);
  const [mapaAsesores, setMapaAsesores] = useState<Record<string, string>>({});
  const [fechasSeguimiento, setFechasSeguimiento] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoConDuenio | null>(
    null
  );
  const [rolUsuario, setRolUsuario] = useState<string | null>(null);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);

  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');
  const [modoVisual, setModoVisual] = useState<'tarjetas' | 'seguimiento'>('tarjetas');
  const [busqueda, setBusqueda] = useState('');
  const [filtroSeguimiento, setFiltroSeguimiento] = useState<
    'todos' | 'vencidos' | 'hoy' | 'proximos'
  >('todos');
  const [etapaMovil, setEtapaMovil] = useState<string>('Todas');

  const cargarDatosPrincipales = async () => {
    try {
      setCargando(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      setUsuarioActualId(uid);

      let rolDetectado: string | null = null;
      if (uid) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        rolDetectado = perfil?.rol || 'vendedor';
        setRolUsuario(rolDetectado);
      }

      // Los vendedores solo consultan sus propios prospectos; el admin puede alternar entre propios y equipo
      let consultaProspectos = supabase
        .from('prospectos')
        .select('*')
        .order('created_at', { ascending: false });

      if (rolDetectado !== 'admin' && uid) {
        consultaProspectos = consultaProspectos.eq('vendedor_id', uid);
      }

      const [resProspectos, resActividades, resPerfiles] = await Promise.all([
        consultaProspectos,
        supabase
          .from('actividades')
          .select('prospecto_id, proximo_recontacto')
          .not('proximo_recontacto', 'is', null)
          .order('fecha_interaccion', { ascending: false }),
        supabase.from('perfiles').select('id, nombre_completo, nombre, email'),
      ]);

      if (resProspectos.error) throw resProspectos.error;
      if (resProspectos.data) {
        const lista = resProspectos.data as ProspectoConDuenio[];
        setProspectos(lista);
        setProspectoSeleccionado((actual) =>
          actual ? lista.find((item) => item.id === actual.id) || null : null
        );
      }

      if (resActividades.data) {
        const mapa: Record<string, string> = {};
        (resActividades.data as ActividadFecha[]).forEach((act) => {
          if (act.prospecto_id && act.proximo_recontacto && !mapa[act.prospecto_id]) {
            mapa[act.prospecto_id] = act.proximo_recontacto;
          }
        });
        setFechasSeguimiento(mapa);
      }

      if (resPerfiles.data) {
        const diccionario: Record<string, string> = {};
        (resPerfiles.data as PerfilBasico[]).forEach((u) => {
          const nombreReal = u.nombre_completo || u.nombre || u.email || '';
          if (u.id && nombreReal) {
            diccionario[u.id] = nombreReal;
          }
        });
        setMapaAsesores(diccionario);
      }
    } catch (error) {
      console.error('Error al cargar datos:', error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDatosPrincipales();
  }, []);

  const obtenerNombreResponsable = (p: ProspectoConDuenio): string => {
    if (p.vendedor_id && mapaAsesores[p.vendedor_id]) {
      return mapaAsesores[p.vendedor_id];
    }
    if (p.vendedor_id && p.vendedor_id === usuarioActualId && nombreAsesor) {
      return nombreAsesor;
    }
    if (p.vendedor_nombre) {
      return p.vendedor_nombre;
    }
    return 'Equipo ACF';
  };

  const eliminarProspecto = async (e: MouseEvent, id: string, nombre: string) => {
    e.stopPropagation();
    if (
      window.confirm(
        `¿Estás seguro de que deseas eliminar permanentemente a ${nombre}? Esta acción no se puede deshacer.`
      )
    ) {
      try {
        const { error } = await supabase.from('prospectos').delete().eq('id', id);
        if (error) throw error;
        void cargarDatosPrincipales();
      } catch (error) {
        console.error('Error al eliminar:', error);
        alert('Hubo un error al eliminar el registro.');
      }
    }
  };

  const hoyISO = obtenerHoyLocalISO();

  const prospectosActivosBase = prospectos.filter(
    (p) => p.estado !== 'Finalizado' && p.estado !== 'No_Interesado'
  );

  const countMios = prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId).length;
  const countEquipo = prospectosActivosBase.length;

  const prospectosActivos =
    rolUsuario === 'admin' && alcanceVista === 'todos'
      ? prospectosActivosBase
      : prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId);

  const clasificarSeguimiento = (id: string): 'vencidos' | 'hoy' | 'proximos' | null => {
    const fecha = fechasSeguimiento[id];
    if (!fecha) return null;
    if (fecha < hoyISO) return 'vencidos';
    if (fecha === hoyISO) return 'hoy';
    return 'proximos';
  };

  const countVencidos = prospectosActivos.filter(
    (p) => clasificarSeguimiento(p.id) === 'vencidos'
  ).length;
  const countHoy = prospectosActivos.filter((p) => clasificarSeguimiento(p.id) === 'hoy').length;
  const countProximos = prospectosActivos.filter(
    (p) => clasificarSeguimiento(p.id) === 'proximos'
  ).length;

  const termino = busqueda.trim().toLowerCase();
  const prospectosFiltrados = prospectosActivos.filter((p) => {
    if (filtroSeguimiento !== 'todos' && clasificarSeguimiento(p.id) !== filtroSeguimiento) {
      return false;
    }
    if (!termino) return true;
    const responsable = obtenerNombreResponsable(p).toLowerCase();
    return (
      (p.nombre_cliente || '').toLowerCase().includes(termino) ||
      (p.telefono || '').toLowerCase().includes(termino) ||
      (p.tipo_tramite || '').toLowerCase().includes(termino) ||
      (p.nacionalidad || '').toLowerCase().includes(termino) ||
      responsable.includes(termino)
    );
  });

  if (cargando) {
    return (
      <div className="flex-1 flex justify-center items-center h-[70vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#00006a]"></div>
      </div>
    );
  }

  if (prospectoSeleccionado) {
    return (
      <DetalleProspecto
        prospecto={prospectoSeleccionado}
        nombreAsesor={nombreAsesor}
        onVolver={() => setProspectoSeleccionado(null)}
        onActualizado={() => void cargarDatosPrincipales()}
      />
    );
  }

  return (
    <div className="p-3 sm:p-6 flex flex-col min-h-full bg-[#f8fafc] max-w-[1600px] mx-auto w-full space-y-4 sm:space-y-5">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
            Prospectos y Ventas
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Organiza a las personas interesadas, sus seguimientos y cotizaciones de ACF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector Tarjetas / Seguimiento */}
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setModoVisual('tarjetas')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                modoVisual === 'tarjetas'
                  ? 'bg-[#00006a] text-white'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              Tarjetas
            </button>
            <button
              type="button"
              onClick={() => setModoVisual('seguimiento')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                modoVisual === 'seguimiento'
                  ? 'bg-[#00006a] text-white'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              Seguimiento
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex-1 sm:flex-none inline-flex items-center justify-center bg-[#fa0101] hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
          >
            + Nuevo prospecto
          </button>
        </div>
      </div>

      {/* Contenedor blanco principal */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 sm:p-6 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              {rolUsuario === 'admin' && alcanceVista === 'todos'
                ? `Prospectos del equipo (${prospectosFiltrados.length})`
                : `Mis prospectos (${prospectosFiltrados.length})`}
            </h3>
            {filtroSeguimiento !== 'todos' && (
              <button
                type="button"
                onClick={() => setFiltroSeguimiento('todos')}
                className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
              >
                Mostrar todos los activos
              </button>
            )}
          </div>

          {/* Selector exclusivo de Administrador: Mis prospectos / Todo el equipo */}
          {rolUsuario === 'admin' && (
            <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setAlcanceVista('mios')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  alcanceVista === 'mios'
                    ? 'bg-[#00006a] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Mis prospectos ({countMios})
              </button>
              <button
                type="button"
                onClick={() => setAlcanceVista('todos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  alcanceVista === 'todos'
                    ? 'bg-[#00006a] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Todo el equipo ({countEquipo})
              </button>
            </div>
          )}
        </div>

        {/* 3 Tarjetas KPI con subtítulos claros */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3.5">
          <button
            type="button"
            onClick={() =>
              setFiltroSeguimiento((prev) => (prev === 'vencidos' ? 'todos' : 'vencidos'))
            }
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroSeguimiento === 'vencidos'
                ? 'bg-red-50 border-[#fa0101] ring-2 ring-[#fa0101]/20'
                : 'bg-red-50/60 border-red-200/80 hover:border-[#fa0101]/60'
            }`}
          >
            <p className="text-[11px] sm:text-sm font-bold text-[#fa0101]">Vencidos</p>
            <p className="text-[10px] sm:text-xs text-red-700/70 hidden sm:block">
              Seguimientos atrasados
            </p>
            <p className="text-xl sm:text-3xl font-black text-[#fa0101] mt-0.5 sm:mt-1">
              {countVencidos}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroSeguimiento((prev) => (prev === 'hoy' ? 'todos' : 'hoy'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroSeguimiento === 'hoy'
                ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20'
                : 'bg-emerald-50/60 border-emerald-200/80 hover:border-emerald-500/60'
            }`}
          >
            <p className="text-[11px] sm:text-sm font-bold text-emerald-700">Para hoy</p>
            <p className="text-[10px] sm:text-xs text-emerald-700/70 hidden sm:block">
              Contactar hoy
            </p>
            <p className="text-xl sm:text-3xl font-black text-emerald-700 mt-0.5 sm:mt-1">
              {countHoy}
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltroSeguimiento((prev) => (prev === 'proximos' ? 'todos' : 'proximos'))
            }
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroSeguimiento === 'proximos'
                ? 'bg-[#00006a]/[0.08] border-[#00006a] ring-2 ring-[#00006a]/15'
                : 'bg-[#00006a]/[0.03] border-[#00006a]/15 hover:border-[#00006a]/50'
            }`}
          >
            <p className="text-[11px] sm:text-sm font-bold text-[#00006a]">Próximos</p>
            <p className="text-[10px] sm:text-xs text-[#00006a]/70 hidden sm:block">
              Llamadas programadas
            </p>
            <p className="text-xl sm:text-3xl font-black text-[#00006a] mt-0.5 sm:mt-1">
              {countProximos}
            </p>
          </button>
        </div>

        {/* Buscador */}
        <div className="relative w-full sm:max-w-md">
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder={
              rolUsuario === 'admin' && alcanceVista === 'todos'
                ? 'Buscar por cliente, WhatsApp, servicio o asesor...'
                : 'Buscar por nombre, WhatsApp o servicio...'
            }
            className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* MODO 1: CUADRÍCULA DE TARJETAS */}
        {modoVisual === 'tarjetas' ? (
          prospectosFiltrados.length === 0 ? (
            <div className="border-2 border-dashed border-slate-200 rounded-2xl py-12 text-center text-sm text-slate-400 px-4">
              {alcanceVista === 'mios' && !busqueda && filtroSeguimiento === 'todos'
                ? 'Aún no tienes prospectos registrados. Presiona "+ Nuevo prospecto" para agregar el primero.'
                : 'No se encontraron prospectos con el filtro actual.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5 sm:gap-4">
              {prospectosFiltrados.map((prospecto) => {
                const linkWhatsApp = generarEnlaceWhatsApp(
                  prospecto.telefono,
                  `Hola ${prospecto.nombre_cliente}, te saludamos de Amor Cruzando Fronteras respecto a tu trámite de ${prospecto.tipo_tramite || 'asesoría migratoria'}.`,
                  prospecto.nacionalidad
                );
                const estadoSeg = clasificarSeguimiento(prospecto.id);
                const responsable = obtenerNombreResponsable(prospecto);

                return (
                  <div
                    key={prospecto.id}
                    onClick={() => setProspectoSeleccionado(prospecto)}
                    className="bg-white border border-slate-200 hover:border-[#00006a]/60 rounded-2xl p-4 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3 group"
                  >
                    <div className="space-y-2.5">
                      {/* Encabezado superior: Quién lo atiende + botón eliminar (solo admin) */}
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <span
                          className="inline-flex items-center gap-1.5 bg-[#00006a]/[0.07] text-[#00006a] px-2.5 py-1 rounded-lg text-[11px] font-bold min-w-0"
                          title={`Atendido por ${responsable}`}
                        >
                          <svg
                            className="w-3.5 h-3.5 shrink-0"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.2}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                            />
                          </svg>
                          <span className="truncate">{responsable}</span>
                        </span>

                        {rolUsuario === 'admin' && (
                          <button
                            type="button"
                            onClick={(e) =>
                              void eliminarProspecto(e, prospecto.id, prospecto.nombre_cliente)
                            }
                            className="text-slate-300 hover:text-[#fa0101] transition-colors cursor-pointer p-1 shrink-0"
                            title="Eliminar prospecto"
                            aria-label="Eliminar prospecto"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        )}
                      </div>

                      <h4 className="font-black text-base text-slate-900 group-hover:text-[#00006a] transition-colors leading-snug break-words">
                        {prospecto.nombre_cliente}
                      </h4>

                      {linkWhatsApp ? (
                        <a
                          href={linkWhatsApp}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
                          title="Abrir chat en WhatsApp"
                        >
                          <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.87 11.87 0 005.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 01-5.03-1.38l-.36-.21-3.73.98.99-3.64-.24-.37a9.85 9.85 0 01-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.84 9.84 0 012.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                          </svg>
                          <span>{prospecto.telefono}</span>
                        </a>
                      ) : (
                        <p className="text-xs text-slate-400">Sin WhatsApp</p>
                      )}

                      <div className="space-y-1.5 text-xs text-slate-700 pt-1">
                        <p className="flex items-start gap-2">
                          <span className="font-bold text-slate-400 shrink-0">Trámite:</span>
                          <span className="font-semibold text-slate-800">
                            {prospecto.tipo_tramite || 'General'}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <span className="font-bold text-slate-400 shrink-0">Etapa:</span>
                          <span className="font-semibold text-[#00006a]">
                            {obtenerEtiquetaEtapa(prospecto.estado)}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="font-bold text-slate-400 shrink-0">Pago:</span>
                          <span
                            className={`font-bold ${
                              prospecto.estatus_pago === 'Liquidado'
                                ? 'text-emerald-700'
                                : prospecto.estatus_pago === 'Abono_Inicial'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {prospecto.estatus_pago === 'Liquidado'
                              ? 'Liquidado'
                              : prospecto.estatus_pago === 'Abono_Inicial'
                              ? 'Abono Inicial'
                              : 'Pendiente'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#00006a] group-hover:text-[#fa0101] transition-colors">
                        Ver detalles →
                      </span>

                      {estadoSeg === 'vencidos' && (
                        <span className="text-[10px] font-bold bg-red-50 text-[#fa0101] border border-red-200 px-2 py-0.5 rounded-full">
                          Vencido
                        </span>
                      )}
                      {estadoSeg === 'hoy' && (
                        <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                          Hoy
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* MODO 2: VISTA DE SEGUIMIENTO POR ETAPAS */
          <div className="space-y-3">
            <div className="flex lg:hidden gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setEtapaMovil('Todas')}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  etapaMovil === 'Todas'
                    ? 'bg-[#00006a] text-white border-[#00006a]'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                Todas ({prospectosFiltrados.length})
              </button>
              {COLUMNAS.map((col) => {
                const count = prospectosFiltrados.filter((p) =>
                  col.aliases.includes(p.estado || '')
                ).length;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setEtapaMovil(col.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                      etapaMovil === col.id
                        ? 'bg-[#00006a] text-white border-[#00006a]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {col.corto} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory lg:snap-none">
              {COLUMNAS.map((columna) => {
                const ocultoEnMovil = etapaMovil !== 'Todas' && etapaMovil !== columna.id;
                const prospectosColumna = prospectosFiltrados.filter((p) =>
                  columna.aliases.includes(p.estado || '')
                );

                return (
                  <div
                    key={columna.id}
                    className={`${
                      ocultoEnMovil ? 'hidden lg:flex' : 'flex'
                    } bg-slate-50 rounded-2xl p-3 border border-slate-200 border-t-4 ${
                      columna.colorBorde
                    } flex-col snap-center ${
                      etapaMovil === columna.id
                        ? 'w-full min-w-full lg:min-w-[260px] lg:w-auto lg:flex-1'
                        : 'min-w-[84vw] sm:min-w-[290px] lg:min-w-[250px] lg:flex-1'
                    } min-h-[52vh] lg:h-[60vh]`}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200 pb-2.5 mb-3 px-1">
                      <h4 className="font-bold text-slate-700 text-xs sm:text-sm truncate pr-2">
                        {columna.titulo}
                      </h4>
                      <span className="bg-white text-[#00006a] border border-slate-200 px-2.5 py-0.5 rounded-full text-xs font-black shrink-0">
                        {prospectosColumna.length}
                      </span>
                    </div>

                    <div className="flex flex-col gap-3 flex-1 overflow-y-auto pr-0.5">
                      {prospectosColumna.length === 0 ? (
                        <div className="flex-1 min-h-[120px] border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center text-slate-400 text-xs bg-white/50">
                          Sin trámites
                        </div>
                      ) : (
                        prospectosColumna.map((prospecto) => {
                          const linkWhatsApp = generarEnlaceWhatsApp(
                            prospecto.telefono,
                            `Hola ${prospecto.nombre_cliente}, te saludamos de Amor Cruzando Fronteras respecto a tu trámite de ${prospecto.tipo_tramite || 'asesoría migratoria'}.`,
                            prospecto.nacionalidad
                          );
                          const responsable = obtenerNombreResponsable(prospecto);

                          return (
                            <div
                              key={prospecto.id}
                              onClick={() => setProspectoSeleccionado(prospecto)}
                              className="bg-white p-3.5 rounded-xl border border-slate-200 hover:border-[#00006a]/60 hover:shadow-sm transition-all cursor-pointer group space-y-2"
                            >
                              {/* Etiqueta superior con el responsable */}
                              <div className="inline-flex items-center gap-1.5 bg-[#00006a]/[0.07] text-[#00006a] px-2 py-0.5 rounded-md text-[10px] font-bold max-w-full">
                                <svg
                                  className="w-3 h-3 shrink-0"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={2.2}
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                                  />
                                </svg>
                                <span className="truncate">{responsable}</span>
                              </div>

                              <p className="font-bold text-sm text-[#00006a] group-hover:text-[#fa0101] transition-colors break-words">
                                {prospecto.nombre_cliente}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {prospecto.tipo_tramite || 'General'}
                              </p>
                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                                {linkWhatsApp ? (
                                  <a
                                    href={linkWhatsApp}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-[11px] font-bold text-emerald-700 hover:underline truncate"
                                  >
                                    WhatsApp: {prospecto.telefono}
                                  </a>
                                ) : (
                                  <span className="text-[11px] text-slate-400">Sin teléfono</span>
                                )}
                                <span className="text-[11px] font-bold text-[#00006a] shrink-0">
                                  Ver →
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <NuevoProspectoModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onGuardado={() => {
          setIsModalOpen(false);
          void cargarDatosPrincipales();
        }}
      />
    </div>
  );
}