import { useEffect, useState, type MouseEvent } from 'react';
import { supabase } from './supabase';
import NuevoProspectoModal from './NuevoProspectoModal';
import DetalleProspecto from './DetalleProspecto';
import { generarEnlaceLlamada, generarEnlaceWhatsApp } from './herramientasCRM';
import {
  ETAPAS_COMERCIALES,
  calcularValorPotencial,
  clasificarUrgencia,
  esClienteContratado,
  estiloPrioridad,
  extraerFechaYYYYMMDD,
  formatearFechaCorta,
  formatearMonedaUSD,
  normalizarEtapaId,
  obtenerConfigEtapa,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerSolicitantesActivos,
  type CategoriaUrgencia,
  type ProspectoCRM,
} from './tiposCRM';

interface TableroKanbanProps {
  nombreAsesor?: string;
}

interface PerfilBasico {
  id: string;
  nombre_completo?: string | null;
  nombre?: string | null;
  email?: string | null;
  rol?: string | null;
}

interface ActividadResumen {
  prospecto_id: string;
  fecha_interaccion: string | null;
  proximo_recontacto: string | null;
}

function BanderaMini({ pais }: { pais: string }) {
  if (pais === 'México') {
    return (
      <span
        className="inline-flex w-4 h-3 rounded-[2px] overflow-hidden border border-slate-200 shrink-0"
        title="México"
      >
        <span className="w-1/3 h-full bg-emerald-700" />
        <span className="w-1/3 h-full bg-white" />
        <span className="w-1/3 h-full bg-red-600" />
      </span>
    );
  }
  if (pais === 'Guatemala') {
    return (
      <span
        className="inline-flex w-4 h-3 rounded-[2px] overflow-hidden border border-slate-200 shrink-0"
        title="Guatemala"
      >
        <span className="w-1/3 h-full bg-sky-500" />
        <span className="w-1/3 h-full bg-white" />
        <span className="w-1/3 h-full bg-sky-500" />
      </span>
    );
  }
  return (
    <span className="inline-block w-2 h-2 rounded-full bg-slate-300 shrink-0" title="Por confirmar" />
  );
}

function etiquetaPago(p: ProspectoCRM): { texto: string; clase: string } {
  if (p.estatus_pago === 'Liquidado') {
    return { texto: 'Trámite liquidado', clase: 'text-emerald-700' };
  }
  if (esClienteContratado(p)) {
    return { texto: 'Pago inicial confirmado', clase: 'text-emerald-700' };
  }
  return { texto: 'Pago pendiente', clase: 'text-slate-700' };
}

function bannerUrgenciaTarjeta(urgencia: CategoriaUrgencia): {
  texto: string;
  clase: string;
} {
  switch (urgencia) {
    case 'vencido':
      return {
        texto: 'Vencido',
        clase: 'bg-red-50 text-[#fa0101] border-red-100',
      };
    case 'hoy':
      return {
        texto: 'Para hoy',
        clase: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      };
    case 'nuevo':
      return {
        texto: 'Nuevo',
        clase: 'bg-blue-50 text-[#00006a] border-blue-100',
      };
    case 'contratado':
      return {
        texto: 'Pago inicial confirmado',
        clase: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    default:
      return {
        texto: 'Próximo',
        clase: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function TableroKanban({ nombreAsesor }: TableroKanbanProps) {
  const [prospectos, setProspectos] = useState<ProspectoCRM[]>([]);
  const [mapaAsesores, setMapaAsesores] = useState<Record<string, string>>({});
  const [fechasSeguimiento, setFechasSeguimiento] = useState<Record<string, string>>({});
  const [fechasUltimoContacto, setFechasUltimoContacto] = useState<Record<string, string>>({});

  const [cargando, setCargando] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoCRM | null>(null);

  const [esAdmin, setEsAdmin] = useState(false);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);

  // Controles de vista y filtros
  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');
  const [modoVisual, setModoVisual] = useState<'tarjetas' | 'seguimiento' | 'tabla'>('tarjetas');
  const [filtroUrgencia, setFiltroUrgencia] = useState<'todos' | 'nuevo' | 'vencido' | 'hoy' | 'proximo'>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [filtroPais, setFiltroPais] = useState('Todos');
  const [filtroEtapa, setFiltroEtapa] = useState('Todas');
  const [filtroPrioridad, setFiltroPrioridad] = useState('Todas');
  const [filtroAsesor, setFiltroAsesor] = useState('Todos');
  const [etapaMovil, setEtapaMovil] = useState('Todas');

  // Tabla: selección y paginación
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [filasPorPagina, setFilasPorPagina] = useState(25);
  const [paginaActual, setPaginaActual] = useState(1);

  const cargarDatosPrincipales = async () => {
    try {
      setCargando(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      setUsuarioActualId(uid);

      let usuarioEsAdmin = false;
      if (uid) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        const rol = (perfil?.rol || '').toLowerCase();
        usuarioEsAdmin = rol === 'admin' || rol === 'administrador';
        setEsAdmin(usuarioEsAdmin);
      }

      let consultaProspectos = supabase
        .from('prospectos')
        .select('*')
        .order('created_at', { ascending: false });

      if (!usuarioEsAdmin && uid) {
        consultaProspectos = consultaProspectos.eq('vendedor_id', uid);
      }

      const [resProspectos, resActividades, resPerfiles] = await Promise.all([
        consultaProspectos,
        supabase
          .from('actividades')
          .select('prospecto_id, fecha_interaccion, proximo_recontacto')
          .order('fecha_interaccion', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.from('perfiles').select('id, nombre_completo, nombre, email, rol'),
      ]);

      if (resProspectos.error) throw resProspectos.error;
      if (resProspectos.data) {
        const lista = resProspectos.data as ProspectoCRM[];
        setProspectos(lista);
        setProspectoSeleccionado((actual) =>
          actual ? lista.find((item) => item.id === actual.id) || null : null
        );
      }

      if (resActividades.data) {
        const mapaSeg: Record<string, string> = {};
        const mapaUlt: Record<string, string> = {};
        (resActividades.data as ActividadResumen[]).forEach((act) => {
          if (!act.prospecto_id) return;
          if (act.proximo_recontacto && !mapaSeg[act.prospecto_id]) {
            mapaSeg[act.prospecto_id] = act.proximo_recontacto;
          }
          if (act.fecha_interaccion && !mapaUlt[act.prospecto_id]) {
            mapaUlt[act.prospecto_id] = act.fecha_interaccion;
          }
        });
        setFechasSeguimiento(mapaSeg);
        setFechasUltimoContacto(mapaUlt);
      }

      if (resPerfiles.data) {
        const diccionario: Record<string, string> = {};
        (resPerfiles.data as PerfilBasico[]).forEach((u) => {
          const nombreReal = (u.nombre_completo || u.nombre || u.email || '').trim();
          if (u.id && nombreReal) diccionario[u.id] = nombreReal;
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

  useEffect(() => {
    setPaginaActual(1);
  }, [busqueda, filtroPais, filtroEtapa, filtroPrioridad, filtroAsesor, filtroUrgencia, alcanceVista]);

  const obtenerNombreResponsable = (p: ProspectoCRM): string => {
    if (p.vendedor_id && mapaAsesores[p.vendedor_id]) return mapaAsesores[p.vendedor_id];
    if (p.vendedor_id && p.vendedor_id === usuarioActualId && nombreAsesor) return nombreAsesor;
    if (p.vendedor_nombre) return p.vendedor_nombre;
    return 'Equipo ACF';
  };

  const obtenerFechaSeg = (p: ProspectoCRM): string | null =>
    extraerFechaYYYYMMDD(p.proximo_seguimiento) || extraerFechaYYYYMMDD(fechasSeguimiento[p.id]);

  const obtenerFechaUlt = (p: ProspectoCRM): string | null =>
    extraerFechaYYYYMMDD(p.ultimo_contacto) || extraerFechaYYYYMMDD(fechasUltimoContacto[p.id]);

  const eliminarProspecto = async (e: MouseEvent, id: string, nombre: string) => {
    e.stopPropagation();
    if (
      !window.confirm(
        `¿Estás seguro de que deseas eliminar permanentemente a ${nombre}? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    try {
      const { error } = await supabase.from('prospectos').delete().eq('id', id);
      if (error) throw error;
      setSeleccionados((prev) => prev.filter((item) => item !== id));
      void cargarDatosPrincipales();
    } catch (error) {
      console.error('Error al eliminar:', error);
      alert('Hubo un error al eliminar el registro.');
    }
  };

  // Prospectos activos en el flujo comercial (excluye Finalizado y No_Interesado)
  const prospectosActivosBase = prospectos.filter(
    (p) => p.estado !== 'Finalizado' && p.estado !== 'No_Interesado'
  );

  const countMios = prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId).length;
  const countEquipo = prospectosActivosBase.length;

  const prospectosAlcance =
    esAdmin && alcanceVista === 'todos'
      ? prospectosActivosBase
      : prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId);

  // 4 Contadores KPI superiores
  const countNuevos = prospectosAlcance.filter(
    (p) => clasificarUrgencia(p, fechasSeguimiento[p.id]) === 'nuevo'
  ).length;
  const countVencidos = prospectosAlcance.filter(
    (p) => clasificarUrgencia(p, fechasSeguimiento[p.id]) === 'vencido'
  ).length;
  const countHoy = prospectosAlcance.filter(
    (p) => clasificarUrgencia(p, fechasSeguimiento[p.id]) === 'hoy'
  ).length;
  const countProximos = prospectosAlcance.filter(
    (p) => clasificarUrgencia(p, fechasSeguimiento[p.id]) === 'proximo'
  ).length;

  // Lista única de asesores para el filtro
  const asesoresDisponibles = Array.from(
    new Set(prospectosAlcance.map((p) => obtenerNombreResponsable(p)))
  ).sort((a, b) => a.localeCompare(b));

  const termino = busqueda.trim().toLowerCase();

  const prospectosFiltrados = prospectosAlcance.filter((p) => {
    const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
    if (filtroUrgencia !== 'todos' && urgencia !== filtroUrgencia) return false;

    const pais = obtenerPaisLimpio(p);
    if (filtroPais !== 'Todos' && pais !== filtroPais) return false;

    const etapaId = normalizarEtapaId(p.estado);
    if (filtroEtapa !== 'Todas' && etapaId !== filtroEtapa) return false;

    const prio = (p.prioridad || 'Por determinar').toLowerCase();
    if (filtroPrioridad !== 'Todas' && prio !== filtroPrioridad.toLowerCase()) return false;

    const responsable = obtenerNombreResponsable(p);
    if (filtroAsesor !== 'Todos' && responsable !== filtroAsesor) return false;

    if (!termino) return true;
    return (
      (p.nombre_cliente || '').toLowerCase().includes(termino) ||
      (p.telefono || '').toLowerCase().includes(termino) ||
      (p.tipo_tramite || '').toLowerCase().includes(termino) ||
      pais.toLowerCase().includes(termino) ||
      responsable.toLowerCase().includes(termino)
    );
  });

  // Paginación para vista Tabla
  const totalPaginas = Math.max(1, Math.ceil(prospectosFiltrados.length / filasPorPagina));
  const paginaSegura = Math.min(paginaActual, totalPaginas);
  const inicioIndice = (paginaSegura - 1) * filasPorPagina;
  const prospectosPaginados = prospectosFiltrados.slice(inicioIndice, inicioIndice + filasPorPagina);

  const todosSeleccionadosPagina =
    prospectosPaginados.length > 0 &&
    prospectosPaginados.every((p) => seleccionados.includes(p.id));

  const toggleSeleccionTodosPagina = () => {
    if (todosSeleccionadosPagina) {
      const idsPagina = new Set(prospectosPaginados.map((p) => p.id));
      setSeleccionados((prev) => prev.filter((id) => !idsPagina.has(id)));
    } else {
      const nuevos = Array.from(
        new Set([...seleccionados, ...prospectosPaginados.map((p) => p.id)])
      );
      setSeleccionados(nuevos);
    }
  };

  const toggleSeleccionFila = (id: string) => {
    setSeleccionados((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const exportarExcelCSV = () => {
    const fuente =
      seleccionados.length > 0
        ? prospectosFiltrados.filter((p) => seleccionados.includes(p.id))
        : prospectosFiltrados;

    if (fuente.length === 0) {
      alert('No hay prospectos para exportar.');
      return;
    }

    const encabezados = [
      'Prospecto',
      'Teléfono / WhatsApp',
      'País',
      'Servicio',
      'Solicitantes',
      'Valor potencial (USD)',
      'Asesor',
      'Etapa comercial',
      'Prioridad',
      'Pago',
      'Último contacto',
      'Próximo seguimiento',
    ];

    const escapar = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

    const filas = fuente.map((p) => {
      const activos = obtenerSolicitantesActivos(p).length;
      const valor = calcularValorPotencial(p);
      const etapa = obtenerConfigEtapa(p.estado).corto;
      const pago = etiquetaPago(p).texto;
      return [
        p.nombre_cliente,
        p.telefono || '',
        obtenerPaisLimpio(p),
        p.tipo_tramite || 'Por confirmar',
        activos || 0,
        valor,
        obtenerNombreResponsable(p),
        etapa,
        p.prioridad || 'Por determinar',
        pago,
        formatearFechaCorta(obtenerFechaUlt(p)),
        formatearFechaCorta(obtenerFechaSeg(p)),
      ]
        .map(escapar)
        .join(',');
    });

    const csv = `\uFEFF${[encabezados.map(escapar).join(','), ...filas].join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `Prospectos_ACF_${obtenerHoyLocalISO()}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  };

  const hayFiltrosActivos =
    filtroUrgencia !== 'todos' ||
    filtroPais !== 'Todos' ||
    filtroEtapa !== 'Todas' ||
    filtroPrioridad !== 'Todas' ||
    filtroAsesor !== 'Todos' ||
    Boolean(busqueda.trim());

  const limpiarFiltros = () => {
    setFiltroUrgencia('todos');
    setFiltroPais('Todos');
    setFiltroEtapa('Todas');
    setFiltroPrioridad('Todas');
    setFiltroAsesor('Todos');
    setBusqueda('');
  };

  if (cargando) {
    return (
      <div className="flex-1 flex justify-center items-center h-[70vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#00006a]" />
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
      {/* Encabezado principal */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
            Prospectos y Ventas
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Organiza a las personas interesadas, sus seguimientos y cotizaciones de ACF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Selector de 3 vistas: Tarjetas / Seguimiento / Tabla */}
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
            {(
              [
                { id: 'tarjetas', label: 'Tarjetas' },
                { id: 'seguimiento', label: 'Seguimiento' },
                { id: 'tabla', label: 'Tabla' },
              ] as const
            ).map((vista) => (
              <button
                key={vista.id}
                type="button"
                onClick={() => setModoVisual(vista.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  modoVisual === vista.id
                    ? 'bg-[#00006a] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                {vista.label}
              </button>
            ))}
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
        {/* Subtítulo + selector Mis prospectos / Todo el equipo */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              {esAdmin && alcanceVista === 'todos'
                ? `Todo el equipo (${prospectosFiltrados.length})`
                : `Mis prospectos (${prospectosFiltrados.length})`}
            </h3>
            {hayFiltrosActivos && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {esAdmin && (
            <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setAlcanceVista('mios')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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

        {/* 4 Tarjetas KPI de urgencia */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'nuevo' ? 'todos' : 'nuevo'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'nuevo'
                ? 'bg-blue-50 border-[#00006a] ring-2 ring-[#00006a]/15'
                : 'bg-blue-50/50 border-blue-200/70 hover:border-[#00006a]/50'
            }`}
          >
            <p className="text-xs sm:text-sm font-bold text-[#00006a]">Nuevos sin contactar</p>
            <p className="text-[11px] text-slate-500 hidden sm:block">Prospectos por contactar</p>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-1">{countNuevos}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'vencido' ? 'todos' : 'vencido'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'vencido'
                ? 'bg-red-50 border-[#fa0101] ring-2 ring-[#fa0101]/20'
                : 'bg-red-50/60 border-red-200/80 hover:border-[#fa0101]/60'
            }`}
          >
            <p className="text-xs sm:text-sm font-bold text-[#fa0101]">Vencidos</p>
            <p className="text-[11px] text-red-700/70 hidden sm:block">Seguimientos atrasados</p>
            <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-1">{countVencidos}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'hoy' ? 'todos' : 'hoy'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'hoy'
                ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20'
                : 'bg-emerald-50/60 border-emerald-200/80 hover:border-emerald-500/60'
            }`}
          >
            <p className="text-xs sm:text-sm font-bold text-emerald-700">Para hoy</p>
            <p className="text-[11px] text-emerald-700/70 hidden sm:block">Contactar hoy</p>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1">{countHoy}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'proximo' ? 'todos' : 'proximo'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3.5 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'proximo'
                ? 'bg-[#00006a]/[0.08] border-[#00006a] ring-2 ring-[#00006a]/15'
                : 'bg-slate-50 border-slate-200/90 hover:border-[#00006a]/40'
            }`}
          >
            <p className="text-xs sm:text-sm font-bold text-[#00006a]">Próximos</p>
            <p className="text-[11px] text-slate-500 hidden sm:block">Llamadas programadas</p>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-1">{countProximos}</p>
          </button>
        </div>

        {/* Barra de búsqueda y filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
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
              placeholder="Buscar por nombre, WhatsApp o servicio..."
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

          <select
            value={filtroPais}
            onChange={(e) => setFiltroPais(e.target.value)}
            className="lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
          >
            <option value="Todos">Todos los países</option>
            <option value="México">México</option>
            <option value="Guatemala">Guatemala</option>
            <option value="Por confirmar">Por confirmar</option>
          </select>

          <select
            value={filtroEtapa}
            onChange={(e) => setFiltroEtapa(e.target.value)}
            className="lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
          >
            <option value="Todas">Todas las etapas</option>
            {ETAPAS_COMERCIALES.map((etapa) => (
              <option key={etapa.id} value={etapa.id}>
                {etapa.titulo}
              </option>
            ))}
          </select>

          <select
            value={filtroPrioridad}
            onChange={(e) => setFiltroPrioridad(e.target.value)}
            className="lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
          >
            <option value="Todas">Prioridad</option>
            <option value="Alta">Alta</option>
            <option value="Media">Media</option>
            <option value="Baja">Baja</option>
            <option value="Por determinar">Por determinar</option>
          </select>

          <select
            value={filtroAsesor}
            onChange={(e) => setFiltroAsesor(e.target.value)}
            className="lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
          >
            <option value="Todos">Todos los asesores</option>
            {asesoresDisponibles.map((asesor) => (
              <option key={asesor} value={asesor}>
                {asesor}
              </option>
            ))}
          </select>
        </div>

        {/* ============================================================
            VISTA 1: TARJETAS
            ============================================================ */}
        {modoVisual === 'tarjetas' &&
          (prospectosFiltrados.length === 0 ? (
            <div className="border-2 border-dashed border-slate-200 rounded-2xl py-12 text-center text-sm text-slate-400 px-4">
              {!hayFiltrosActivos
                ? 'Aún no hay prospectos registrados. Presiona "+ Nuevo prospecto" para capturar el primero.'
                : 'No se encontraron prospectos con los filtros seleccionados.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {prospectosFiltrados.map((p) => {
                const responsable = obtenerNombreResponsable(p);
                const prio = estiloPrioridad(p.prioridad);
                const pais = obtenerPaisLimpio(p);
                const activos = obtenerSolicitantesActivos(p);
                const valor = calcularValorPotencial(p);
                const etapaConfig = obtenerConfigEtapa(p.estado);
                const pago = etiquetaPago(p);
                const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                const banner = bannerUrgenciaTarjeta(urgencia);
                const ultFecha = obtenerFechaUlt(p);
                const segFecha = obtenerFechaSeg(p);
                const linkWA = generarEnlaceWhatsApp(
                  p.telefono,
                  `Hola ${p.nombre_cliente}, te saludamos de Amor Cruzando Fronteras respecto a tu trámite migratorio.`,
                  p.nacionalidad
                );
                const linkTel = generarEnlaceLlamada(p.telefono);

                return (
                  <div
                    key={p.id}
                    onClick={() => setProspectoSeleccionado(p)}
                    className="bg-white border border-slate-200 hover:border-[#00006a]/60 rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5 group"
                  >
                    <div className="space-y-3">
                      {/* Fila superior: Asesor + Prioridad + Eliminar */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="inline-flex items-center gap-1.5 bg-[#00006a]/[0.07] text-[#00006a] px-2.5 py-1 rounded-lg text-xs font-bold max-w-[160px]">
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

                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${prio.clase}`}
                          >
                            Prioridad: {prio.etiqueta}
                          </span>
                        </div>

                        {esAdmin && (
                          <button
                            type="button"
                            onClick={(e) => void eliminarProspecto(e, p.id, p.nombre_cliente)}
                            className="text-slate-300 hover:text-[#fa0101] transition-colors cursor-pointer p-1 shrink-0"
                            title="Eliminar prospecto"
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

                      {/* Nombre y País/Servicio */}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-black text-lg text-slate-900 group-hover:text-[#00006a] transition-colors leading-snug break-words">
                            {p.nombre_cliente}
                          </h4>
                          {!p.expediente_completo && (
                            <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                              Incompleto
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600 mt-1">
                          <BanderaMini pais={pais} />
                          <span className="font-semibold">{pais}</span>
                          <span className="text-slate-300">|</span>
                          <span>{p.tipo_tramite || 'Por confirmar'}</span>
                        </div>
                      </div>

                      {/* Solicitantes y Valor potencial */}
                      <div className="flex items-center gap-3 text-xs font-bold text-slate-800 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                        <span>
                          {activos.length > 0
                            ? `${activos.length} ${activos.length === 1 ? 'solicitante' : 'solicitantes'}`
                            : 'Solicitantes por confirmar'}
                        </span>
                        <span className="text-slate-300">|</span>
                        <span className="text-[#00006a]">
                          {valor > 0 ? formatearMonedaUSD(valor) : 'Por determinar'}
                        </span>
                      </div>

                      {/* Etapa y Pago */}
                      <div className="space-y-1 text-xs">
                        <p className="text-slate-500">
                          Etapa:{' '}
                          <span className="font-bold text-slate-800">{etapaConfig.corto}</span>
                        </p>
                        <p className="text-slate-500">
                          Pago: <span className={`font-bold ${pago.clase}`}>{pago.texto}</span>
                        </p>
                      </div>

                      {/* Fechas */}
                      <div className="space-y-1 text-xs text-slate-500 pt-1 border-t border-slate-100">
                        <p>
                          Último contacto:{' '}
                          <span className="font-semibold text-slate-700">
                            {formatearFechaCorta(ultFecha)}
                          </span>
                        </p>
                        <p>
                          Próximo seguimiento:{' '}
                          <span
                            className={`font-bold ${
                              urgencia === 'vencido'
                                ? 'text-[#fa0101]'
                                : urgencia === 'hoy'
                                ? 'text-emerald-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {formatearFechaCorta(segFecha)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {/* Barra de estado */}
                      <div
                        className={`text-center py-1.5 px-3 rounded-xl text-xs font-black border ${banner.clase}`}
                      >
                        {banner.texto}
                      </div>

                      {/* Acciones inferiores */}
                      <div className="grid grid-cols-3 divide-x divide-slate-200 pt-1 text-xs font-bold">
                        {linkWA ? (
                          <a
                            href={linkWA}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-center gap-1.5 text-emerald-700 hover:text-emerald-800 py-1"
                          >
                            <span>WhatsApp</span>
                          </a>
                        ) : (
                          <span className="flex items-center justify-center text-slate-300 py-1">
                            WhatsApp
                          </span>
                        )}

                        {linkTel ? (
                          <a
                            href={linkTel}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-center gap-1.5 text-slate-700 hover:text-[#00006a] py-1"
                          >
                            <span>Llamar</span>
                          </a>
                        ) : (
                          <span className="flex items-center justify-center text-slate-300 py-1">
                            Llamar
                          </span>
                        )}

                        <span className="flex items-center justify-center text-[#00006a] group-hover:text-[#fa0101] py-1 transition-colors">
                          Ver detalles →
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

        {/* ============================================================
            VISTA 2: SEGUIMIENTO (EMBUDO DE 5 ETAPAS DEL VENDEDOR)
            ============================================================ */}
        {modoVisual === 'seguimiento' && (
          <div className="space-y-3">
            {/* Selector móvil de columnas */}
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
              {ETAPAS_COMERCIALES.map((col) => {
                const count = prospectosFiltrados.filter(
                  (p) => normalizarEtapaId(p.estado) === col.id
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

            <div className="flex gap-3.5 overflow-x-auto pb-4 snap-x snap-mandatory lg:snap-none">
              {ETAPAS_COMERCIALES.map((columna) => {
                const ocultoEnMovil = etapaMovil !== 'Todas' && etapaMovil !== columna.id;
                const tarjetas = prospectosFiltrados.filter(
                  (p) => normalizarEtapaId(p.estado) === columna.id
                );

                return (
                  <div
                    key={columna.id}
                    className={`${
                      ocultoEnMovil ? 'hidden lg:flex' : 'flex'
                    } bg-slate-50 rounded-2xl p-3 border border-slate-200 border-t-4 ${
                      columna.bordeColumna
                    } flex-col snap-center ${
                      etapaMovil === columna.id
                        ? 'w-full min-w-full lg:min-w-[260px] lg:w-auto lg:flex-1'
                        : 'min-w-[84vw] sm:min-w-[280px] lg:min-w-[240px] lg:flex-1'
                    } min-h-[54vh] lg:h-[64vh]`}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200 pb-2.5 mb-3 px-1">
                      <h4 className="font-black text-[#00006a] text-xs sm:text-sm truncate pr-2">
                        {columna.titulo}
                      </h4>
                      <span className="bg-white text-[#00006a] border border-slate-200 px-2.5 py-0.5 rounded-full text-xs font-black shrink-0">
                        {tarjetas.length}
                      </span>
                    </div>

                    <div className="flex flex-col gap-3 flex-1 overflow-y-auto pr-0.5">
                      {tarjetas.length === 0 ? (
                        <div className="flex-1 min-h-[120px] border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center text-slate-400 text-xs bg-white/50">
                          Sin prospectos
                        </div>
                      ) : (
                        tarjetas.map((p) => {
                          const responsable = obtenerNombreResponsable(p);
                          const prio = estiloPrioridad(p.prioridad);
                          const pais = obtenerPaisLimpio(p);
                          const activos = obtenerSolicitantesActivos(p);
                          const valor = calcularValorPotencial(p);
                          const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                          const segFecha = obtenerFechaSeg(p);
                          const linkWA = generarEnlaceWhatsApp(
                            p.telefono,
                            `Hola ${p.nombre_cliente}, te saludamos de Amor Cruzando Fronteras.`,
                            p.nacionalidad
                          );
                          const linkTel = generarEnlaceLlamada(p.telefono);

                          return (
                            <div
                              key={p.id}
                              onClick={() => setProspectoSeleccionado(p)}
                              className="bg-white p-3.5 rounded-xl border border-slate-200 hover:border-[#00006a]/60 hover:shadow-sm transition-all cursor-pointer group space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="inline-flex items-center gap-1 bg-[#00006a]/[0.07] text-[#00006a] px-2 py-0.5 rounded-md text-[10px] font-bold truncate max-w-[130px]">
                                  {responsable}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${prio.clase}`}
                                >
                                  {prio.etiqueta}
                                </span>
                              </div>

                              <div>
                                <p className="font-black text-sm text-slate-900 group-hover:text-[#00006a] transition-colors break-words">
                                  {p.nombre_cliente}
                                </p>
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-600 mt-1">
                                  <BanderaMini pais={pais} />
                                  <span>{pais}</span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5">
                                <span>
                                  {activos.length > 0
                                    ? `${activos.length} ${activos.length === 1 ? 'sol.' : 'sols.'}`
                                    : 'Por confirmar'}
                                </span>
                                <span className="text-[#00006a]">
                                  {valor > 0 ? formatearMonedaUSD(valor) : '—'}
                                </span>
                              </div>

                              {/* Estado / Acción siguiente */}
                              <div
                                className={`text-[11px] font-bold rounded-lg px-2.5 py-1.5 ${
                                  urgencia === 'vencido'
                                    ? 'bg-red-50 text-[#fa0101]'
                                    : urgencia === 'hoy'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : urgencia === 'contratado'
                                    ? 'bg-emerald-50 text-emerald-800'
                                    : 'bg-blue-50/70 text-[#00006a]'
                                }`}
                              >
                                {urgencia === 'vencido'
                                  ? `Vencido · ${formatearFechaCorta(segFecha)}`
                                  : urgencia === 'hoy'
                                  ? 'Para hoy'
                                  : urgencia === 'contratado'
                                  ? 'Pago inicial confirmado'
                                  : p.proxima_accion || 'Primer contacto'}
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-bold">
                                <div className="flex items-center gap-2">
                                  {linkWA && (
                                    <a
                                      href={linkWA}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-emerald-700 hover:underline"
                                      title="WhatsApp"
                                    >
                                      WA
                                    </a>
                                  )}
                                  {linkTel && (
                                    <a
                                      href={linkTel}
                                      onClick={(e) => e.stopPropagation()}
                                      className="text-slate-600 hover:text-[#00006a] hover:underline"
                                      title="Llamar"
                                    >
                                      Tel
                                    </a>
                                  )}
                                </div>
                                <span className="text-[#00006a] group-hover:text-[#fa0101]">
                                  Ver detalles →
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

        {/* ============================================================
            VISTA 3: TABLA EJECUTIVA + EXPORTAR EXCEL
            ============================================================ */}
        {modoVisual === 'tabla' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                {prospectosFiltrados.length}{' '}
                {prospectosFiltrados.length === 1
                  ? 'prospecto encontrado'
                  : 'prospectos encontrados'}
                {seleccionados.length > 0 && (
                  <span className="text-[#00006a] font-bold">
                    {' '}
                    ({seleccionados.length} seleccionado{seleccionados.length === 1 ? '' : 's'})
                  </span>
                )}
              </p>

              <button
                type="button"
                onClick={exportarExcelCSV}
                className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-300 text-[#00006a] px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
              >
                <span>Exportar Excel</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left border-collapse min-w-[960px]">
                <thead>
                  <tr className="bg-[#00006a] text-white text-xs font-bold">
                    <th className="py-3 px-3.5 w-10">
                      <input
                        type="checkbox"
                        checked={todosSeleccionadosPagina}
                        onChange={toggleSeleccionTodosPagina}
                        className="w-4 h-4 accent-[#fa0101] cursor-pointer"
                        aria-label="Seleccionar todos"
                      />
                    </th>
                    <th className="py-3 px-3">Prospecto</th>
                    <th className="py-3 px-3">País</th>
                    <th className="py-3 px-3">Solicitantes</th>
                    <th className="py-3 px-3">Valor potencial</th>
                    <th className="py-3 px-3">Asesor</th>
                    <th className="py-3 px-3">Etapa comercial</th>
                    <th className="py-3 px-3">Prioridad</th>
                    <th className="py-3 px-3">Seguimiento</th>
                    <th className="py-3 px-3 text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {prospectosPaginados.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400">
                        No hay prospectos que coincidan con el filtro actual.
                      </td>
                    </tr>
                  ) : (
                    prospectosPaginados.map((p) => {
                      const pais = obtenerPaisLimpio(p);
                      const activos = obtenerSolicitantesActivos(p);
                      const valor = calcularValorPotencial(p);
                      const responsable = obtenerNombreResponsable(p);
                      const etapaConfig = obtenerConfigEtapa(p.estado);
                      const prio = estiloPrioridad(p.prioridad);
                      const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                      const segFecha = obtenerFechaSeg(p);
                      const linkWA = generarEnlaceWhatsApp(
                        p.telefono,
                        `Hola ${p.nombre_cliente}, te saludamos de Amor Cruzando Fronteras.`,
                        p.nacionalidad
                      );
                      const linkTel = generarEnlaceLlamada(p.telefono);
                      const marcado = seleccionados.includes(p.id);

                      return (
                        <tr
                          key={p.id}
                          onClick={() => setProspectoSeleccionado(p)}
                          className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                        >
                          <td
                            className="py-3 px-3.5"
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => toggleSeleccionFila(p.id)}
                              className="w-4 h-4 accent-[#00006a] cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-bold text-slate-900">{p.nombre_cliente}</p>
                            {!p.expediente_completo && (
                              <span className="text-[10px] font-bold text-amber-700">
                                Expediente incompleto
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <BanderaMini pais={pais} />
                              <span>{pais}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-700">
                            {activos.length > 0 ? activos.length : '—'}
                          </td>
                          <td className="py-3 px-3 font-bold text-[#00006a]">
                            {valor > 0 ? formatearMonedaUSD(valor) : 'Por determinar'}
                          </td>
                          <td className="py-3 px-3">
                            <span className="inline-flex bg-[#00006a]/[0.07] text-[#00006a] px-2.5 py-1 rounded-lg text-xs font-bold">
                              {responsable}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold border ${etapaConfig.badgeClass}`}
                            >
                              {etapaConfig.corto}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold ${prio.clase}`}
                            >
                              {prio.etiqueta}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold ${
                                urgencia === 'vencido'
                                  ? 'bg-red-50 text-[#fa0101]'
                                  : urgencia === 'hoy'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : urgencia === 'contratado'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : urgencia === 'nuevo'
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-blue-50 text-[#00006a]'
                              }`}
                            >
                              {urgencia === 'vencido'
                                ? `Vencido · ${formatearFechaCorta(segFecha)}`
                                : urgencia === 'hoy'
                                ? 'Para hoy'
                                : urgencia === 'contratado'
                                ? 'Pago confirmado'
                                : urgencia === 'nuevo'
                                ? 'Sin contactar'
                                : formatearFechaCorta(segFecha)}
                            </span>
                          </td>
                          <td
                            className="py-3 px-3"
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <div className="flex items-center justify-center gap-2">
                              {linkWA && (
                                <a
                                  href={linkWA}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold"
                                  title="WhatsApp"
                                >
                                  WA
                                </a>
                              )}
                              {linkTel && (
                                <a
                                  href={linkTel}
                                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-bold"
                                  title="Llamar"
                                >
                                  Tel
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setProspectoSeleccionado(p)}
                                className="px-2 py-1 rounded-lg bg-[#00006a]/10 text-[#00006a] hover:bg-[#00006a] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                                title="Ver detalle"
                              >
                                Ver
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-600">
              <span>
                Mostrando{' '}
                {prospectosFiltrados.length === 0 ? 0 : inicioIndice + 1}–
                {Math.min(inicioIndice + filasPorPagina, prospectosFiltrados.length)} de{' '}
                {prospectosFiltrados.length} prospectos
              </span>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <span>Filas por página:</span>
                  <select
                    value={filasPorPagina}
                    onChange={(e) => {
                      setFilasPorPagina(Number(e.target.value));
                      setPaginaActual(1);
                    }}
                    className="border border-slate-200 bg-white rounded-lg px-2 py-1 text-xs font-bold text-[#00006a]"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={paginaSegura <= 1}
                    onClick={() => setPaginaActual((prev) => Math.max(1, prev - 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ‹
                  </button>
                  <span className="px-3 py-1 bg-[#00006a] text-white rounded-lg font-bold">
                    {paginaSegura}
                  </span>
                  <button
                    type="button"
                    disabled={paginaSegura >= totalPaginas}
                    onClick={() => setPaginaActual((prev) => Math.min(totalPaginas, prev + 1))}
                    className="px-2.5 py-1 border border-slate-200 rounded-lg font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ›
                  </button>
                </div>
              </div>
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