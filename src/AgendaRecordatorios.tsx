import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { supabase } from './supabase';
import EditarEstadoModal, { type ProspectoEditable } from './EditarEstadoModal';
import { generarEnlaceWhatsApp } from './herramientasCRM';

interface Props {
  onAbrirProspecto: (prospecto: any) => void;
}

interface ActividadRow {
  id: string;
  fecha_interaccion: string;
  tipo_interaccion: string;
  detalles: string;
  proximo_recontacto?: string | null;
  created_at?: string | null;
}

interface ProspectoConActividades extends ProspectoEditable {
  vendedor_id?: string | null;
  fecha_agenda?: string | null;
  created_at?: string | null;
  actividades?: ActividadRow[];
}

type CategoriaAgenda = 'vencidos' | 'hoy' | 'proximos' | 'completados';

interface ItemAgenda {
  prospecto: ProspectoConActividades;
  fechaAgenda: string | null;
  ultimaActividad: ActividadRow | null;
  categoria: CategoriaAgenda;
  esSugerido: boolean;
}

const ESTADOS_ACTIVOS = [
  'Nuevos',
  'Contactos / Informes',
  'Asesoria',
  'Asesoría / Documentos',
  'Primer_Pago',
  'Seguimiento',
  'Cita_Cierre',
  'Finalizado',
];

function obtenerHoyLocalISO(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function sumarDiasISO(fechaBase: string, dias: number): string {
  const soloFecha = fechaBase.split('T')[0];
  const partes = soloFecha.split('-').map(Number);
  const base =
    partes.length === 3 && !partes.some(Number.isNaN)
      ? new Date(partes[0], partes[1] - 1, partes[2])
      : new Date();
  base.setDate(base.getDate() + dias);
  const anio = base.getFullYear();
  const mes = String(base.getMonth() + 1).padStart(2, '0');
  const dia = String(base.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function formatearFechaBonita(fechaISO?: string | null): string {
  if (!fechaISO) return 'Sin fecha';
  const soloFecha = fechaISO.split('T')[0];
  const partes = soloFecha.split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return fechaISO;
  const fecha = new Date(partes[0], partes[1] - 1, partes[2]);
  return fecha.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function AgendaRecordatorios({ onAbrirProspecto }: Props) {
  const [recordatorios, setRecordatorios] = useState<ItemAgenda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState<'todos' | CategoriaAgenda>('todos');
  const [rolUsuario, setRolUsuario] = useState<string | null>(null);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);
  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoEditable | null>(null);
  const [iniciandoId, setIniciandoId] = useState<string | null>(null);

  const [reprogramandoId, setReprogramandoId] = useState<string | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [notaReprogramacion, setNotaReprogramacion] = useState('');
  const [guardandoReprogramacion, setGuardandoReprogramacion] = useState(false);

  const obtenerAgenda = async () => {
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

    let consulta = supabase.from('prospectos').select('*, actividades(*)');
    if (rolDetectado !== 'admin' && uid) {
      consulta = consulta.eq('vendedor_id', uid);
    }

    const { data: prospectos, error } = await consulta;

    if (!error && prospectos) {
      const hoyStr = obtenerHoyLocalISO();
      const listaAgenda: ItemAgenda[] = [];

      (prospectos as ProspectoConActividades[]).forEach((p) => {
        if (p.estado === 'No_Interesado') return;

        const actividadesOrdenadas = Array.isArray(p.actividades)
          ? [...p.actividades].sort((a, b) => {
              const tA = new Date(a.created_at || a.fecha_interaccion || 0).getTime();
              const tB = new Date(b.created_at || b.fecha_interaccion || 0).getTime();
              return tB - tA;
            })
          : [];

        const ultimaActividad = actividadesOrdenadas[0] || null;

        if (p.estado === 'Finalizado') {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: ultimaActividad?.fecha_interaccion || null,
            ultimaActividad,
            categoria: 'completados',
            esSugerido: false,
          });
          return;
        }

        const tuvoProgramadoPrevio = actividadesOrdenadas.some((a) =>
          Boolean(a.proximo_recontacto)
        );
        if (ultimaActividad && !ultimaActividad.proximo_recontacto && tuvoProgramadoPrevio) {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: ultimaActividad.fecha_interaccion || null,
            ultimaActividad,
            categoria: 'completados',
            esSugerido: false,
          });
          return;
        }

        let fechaAgenda = ultimaActividad?.proximo_recontacto || p.fecha_agenda || null;
        let esSugerido = false;

        if (!fechaAgenda) {
          const base = ultimaActividad?.fecha_interaccion || p.created_at || hoyStr;
          fechaAgenda = sumarDiasISO(base, 14);
          esSugerido = true;
        }

        const fechaLimpia = fechaAgenda.split('T')[0];
        let categoria: CategoriaAgenda = 'proximos';
        if (fechaLimpia < hoyStr) {
          categoria = 'vencidos';
        } else if (fechaLimpia === hoyStr) {
          categoria = 'hoy';
        } else {
          categoria = 'proximos';
        }

        listaAgenda.push({
          prospecto: p,
          fechaAgenda: fechaLimpia,
          ultimaActividad,
          categoria,
          esSugerido,
        });
      });

      const prioridadOrden: Record<CategoriaAgenda, number> = {
        vencidos: 0,
        hoy: 1,
        proximos: 2,
        completados: 3,
      };

      listaAgenda.sort((a, b) => {
        if (prioridadOrden[a.categoria] !== prioridadOrden[b.categoria]) {
          return prioridadOrden[a.categoria] - prioridadOrden[b.categoria];
        }
        const tA = a.fechaAgenda ? new Date(a.fechaAgenda).getTime() : 0;
        const tB = b.fechaAgenda ? new Date(b.fechaAgenda).getTime() : 0;
        return a.categoria === 'completados' ? tB - tA : tA - tB;
      });

      setRecordatorios(listaAgenda);
    }

    setCargando(false);
  };

  useEffect(() => {
    void obtenerAgenda();
  }, []);

  const abrirBitacora = (prospecto: ProspectoEditable) => {
    setProspectoSeleccionado(prospecto);
    setIsEditModalOpen(true);
  };

  const abrirReprogramador = (e: MouseEvent, item: ItemAgenda) => {
    e.stopPropagation();
    if (reprogramandoId === item.prospecto.id) {
      setReprogramandoId(null);
      return;
    }
    setReprogramandoId(item.prospecto.id);
    setNuevaFecha(item.fechaAgenda || obtenerHoyLocalISO());
    setNotaReprogramacion('');
  };

  const guardarReprogramacion = async (e: FormEvent, prospecto: ProspectoConActividades) => {
    e.preventDefault();
    if (!nuevaFecha) {
      alert('Selecciona la nueva fecha para reprogramar el seguimiento.');
      return;
    }

    setGuardandoReprogramacion(true);
    try {
      const { error } = await supabase.from('actividades').insert([
        {
          prospecto_id: prospecto.id,
          tipo_interaccion: 'Seguimiento',
          fecha_interaccion: obtenerHoyLocalISO(),
          detalles:
            notaReprogramacion.trim() ||
            `Seguimiento reprogramado para el ${formatearFechaBonita(nuevaFecha)}.`,
          proximo_recontacto: nuevaFecha,
        },
      ]);

      if (error) throw error;

      setReprogramandoId(null);
      setNotaReprogramacion('');
      await obtenerAgenda();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Error desconocido';
      alert(`No se pudo reprogramar: ${msg}`);
    } finally {
      setGuardandoReprogramacion(false);
    }
  };

  const iniciarEnSeguimiento = async (e: MouseEvent, prospecto: ProspectoConActividades) => {
    e.stopPropagation();
    try {
      setIniciandoId(prospecto.id);
      const { error } = await supabase
        .from('prospectos')
        .update({ estado: 'Nuevos' })
        .eq('id', prospecto.id);

      if (error) throw error;
      onAbrirProspecto(prospecto);
    } catch (error) {
      console.error('Error al iniciar trámite en seguimiento:', error);
      alert('No se pudo activar el seguimiento. Revisa tu conexión con Supabase.');
    } finally {
      setIniciandoId(null);
    }
  };

  const countMios = recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId).length;
  const countEquipo = recordatorios.length;

  const recordatoriosPorAlcance =
    rolUsuario === 'admin' && alcanceVista === 'todos'
      ? recordatorios
      : recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId);

  const countVencidos = recordatoriosPorAlcance.filter((r) => r.categoria === 'vencidos').length;
  const countHoy = recordatoriosPorAlcance.filter((r) => r.categoria === 'hoy').length;
  const countProximos = recordatoriosPorAlcance.filter((r) => r.categoria === 'proximos').length;
  const countCompletados = recordatoriosPorAlcance.filter(
    (r) => r.categoria === 'completados'
  ).length;

  const recordatoriosFiltrados = recordatoriosPorAlcance.filter((item) => {
    if (filtro === 'todos') return true;
    return item.categoria === filtro;
  });

  return (
    <div className="p-3 sm:p-6 w-full flex flex-col flex-1 bg-[#f8fafc] max-w-[1500px] mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
              Agenda general
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Organiza tus seguimientos y actividades comerciales en ACF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rolUsuario === 'admin' && (
              <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1">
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

            <button
              type="button"
              onClick={() => void obtenerAgenda()}
              disabled={cargando}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-[#00006a] border border-slate-200 hover:border-[#00006a]/40 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>{cargando ? 'Actualizando...' : 'Actualizar'}</span>
            </button>
          </div>
        </div>

        {/* 4 Tarjetas KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setFiltro((prev) => (prev === 'vencidos' ? 'todos' : 'vencidos'))}
            className={`text-left bg-white rounded-2xl p-4 border border-slate-200 border-l-4 border-l-[#fa0101] shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'vencidos' ? 'ring-2 ring-[#fa0101]/25 bg-red-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] sm:text-xs font-black text-[#fa0101] uppercase tracking-wide">
                  Vencidos
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Seguimientos atrasados
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-red-50 text-[#fa0101] flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-3">{countVencidos}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltro((prev) => (prev === 'hoy' ? 'todos' : 'hoy'))}
            className={`text-left bg-white rounded-2xl p-4 border border-slate-200 border-l-4 border-l-emerald-600 shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'hoy' ? 'ring-2 ring-emerald-500/25 bg-emerald-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] sm:text-xs font-black text-emerald-700 uppercase tracking-wide">
                  Para hoy
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Actividades del día
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M16 3v4M8 3v4M3 10h18" strokeLinecap="round" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-3">{countHoy}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltro((prev) => (prev === 'proximos' ? 'todos' : 'proximos'))}
            className={`text-left bg-white rounded-2xl p-4 border border-slate-200 border-l-4 border-l-[#00006a] shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'proximos' ? 'ring-2 ring-[#00006a]/20 bg-[#00006a]/[0.03]' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] sm:text-xs font-black text-[#00006a] uppercase tracking-wide">
                  Próximos
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Pendientes siguientes
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-3">{countProximos}</p>
          </button>

          <button
            type="button"
            onClick={() => setFiltro((prev) => (prev === 'completados' ? 'todos' : 'completados'))}
            className={`text-left bg-white rounded-2xl p-4 border border-slate-200 border-l-4 border-l-teal-600 shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'completados' ? 'ring-2 ring-teal-500/25 bg-teal-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] sm:text-xs font-black text-teal-700 uppercase tracking-wide">
                  Completados
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Seguimientos atendidos
                </p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-teal-700 mt-3">{countCompletados}</p>
          </button>
        </div>

        {/* Pastillas de filtro */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {(
            [
              { id: 'todos', label: `Todos (${recordatoriosPorAlcance.length})` },
              { id: 'vencidos', label: `Vencidos (${countVencidos})` },
              { id: 'hoy', label: `Para hoy (${countHoy})` },
              { id: 'proximos', label: `Próximos (${countProximos})` },
              { id: 'completados', label: `Completados (${countCompletados})` },
            ] as const
          ).map((tab) => {
            const activo = filtro === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltro(tab.id)}
                className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  activo
                    ? 'bg-[#00006a] text-white border-[#00006a] shadow-2xs'
                    : 'bg-white text-[#00006a] border-slate-200 hover:border-[#00006a]/40'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Lista de seguimientos programados */}
        <div className="space-y-3 pt-1">
          <h2 className="text-base sm:text-lg font-black text-slate-900">
            Seguimientos programados
          </h2>

          {cargando ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm font-semibold">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#00006a]"></div>
              <span>Sincronizando agenda con Supabase...</span>
            </div>
          ) : recordatoriosFiltrados.length === 0 ? (
            <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm font-medium bg-slate-50/60">
              No hay seguimientos pendientes en esta sección. Todo está al corriente.
            </div>
          ) : (
            <div className="space-y-3.5">
              {recordatoriosFiltrados.map((item, idx) => {
                const p = item.prospecto;
                const estaActivo = ESTADOS_ACTIVOS.includes(p.estado || '');
                const estaReprogramando = reprogramandoId === p.id;

                const bordeColor =
                  item.categoria === 'vencidos'
                    ? 'border-l-[#fa0101]'
                    : item.categoria === 'hoy'
                    ? 'border-l-emerald-600'
                    : item.categoria === 'completados'
                    ? 'border-l-teal-600'
                    : 'border-l-[#00006a]';

                const etiquetaEstado =
                  item.categoria === 'vencidos'
                    ? { texto: 'Vencido', clase: 'bg-red-50 text-[#fa0101] border-red-200' }
                    : item.categoria === 'hoy'
                    ? { texto: 'Para hoy', clase: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                    : item.categoria === 'completados'
                    ? { texto: 'Completado', clase: 'bg-teal-50 text-teal-700 border-teal-200' }
                    : { texto: 'Próximo', clase: 'bg-[#00006a]/10 text-[#00006a] border-[#00006a]/20' };

                const linkWhatsApp = generarEnlaceWhatsApp(
                  p.telefono,
                  `Hola ${p.nombre_cliente}, te saludamos de Amor Cruzando Fronteras para dar seguimiento a tu trámite de ${p.tipo_tramite || 'asesoría migratoria'}.`,
                  p.nacionalidad
                );

                return (
                  <div
                    key={p.id || idx}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 ${bordeColor} shadow-2xs hover:shadow-md transition-all space-y-3.5`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-black text-base sm:text-lg text-slate-900 break-words">
                          {p.nombre_cliente}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {p.tipo_tramite || 'Trámite general'}
                          {p.estado ? ` • Etapa: ${p.estado}` : ''}
                          {rolUsuario === 'admin' && alcanceVista === 'todos' && p.vendedor_nombre
                            ? ` • Asesor: ${p.vendedor_nombre}`
                            : ''}
                        </p>
                      </div>

                      <span
                        className={`text-xs font-bold px-3 py-1 rounded-full border shrink-0 ${etiquetaEstado.clase}`}
                      >
                        {etiquetaEstado.texto}
                      </span>
                    </div>

                    <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 space-y-1">
                      <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                        {item.categoria === 'completados' ? 'Último registro' : 'Próxima acción'}
                      </p>
                      <p className="text-sm font-bold text-[#00006a]">
                        {item.ultimaActividad?.detalles ||
                          (item.esSugerido
                            ? 'Recontactar prospecto (seguimiento sugerido por inactividad de 14 días)'
                            : 'Dar seguimiento comercial al prospecto')}
                      </p>
                      {item.esSugerido && (
                        <p className="text-[11px] text-amber-700 font-semibold">
                          Sugerido automáticamente al cumplir 2 semanas sin actividad.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                          <svg className="w-4 h-4 text-[#00006a]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <rect x="3" y="5" width="18" height="16" rx="2" />
                            <path d="M16 3v4M8 3v4M3 10h18" strokeLinecap="round" />
                          </svg>
                          <span>{formatearFechaBonita(item.fechaAgenda)}</span>
                        </span>

                        {linkWhatsApp && (
                          <a
                            href={linkWhatsApp}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
                          >
                            <span>WhatsApp: {p.telefono}</span>
                          </a>
                        )}
                      </div>

                      <span className="text-[11px] font-bold text-slate-500">
                        {p.estatus_pago === 'Liquidado'
                          ? 'Liquidado'
                          : p.estatus_pago === 'Abono_Inicial'
                          ? 'Abono Inicial'
                          : 'Pago Pendiente'}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                      <button
                        type="button"
                        onClick={() => abrirBitacora(p)}
                        className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                      >
                        <span>Registrar resultado</span>
                      </button>

                      {item.categoria !== 'completados' && (
                        <button
                          type="button"
                          onClick={(e) => abrirReprogramador(e, item)}
                          className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#00006a]/5 text-[#00006a] border border-[#00006a]/25 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span>{estaReprogramando ? 'Cancelar' : 'Reprogramar'}</span>
                        </button>
                      )}

                      {!estaActivo && item.categoria !== 'completados' ? (
                        <button
                          type="button"
                          disabled={iniciandoId === p.id}
                          onClick={(e) => void iniciarEnSeguimiento(e, p)}
                          className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <span>
                            {iniciandoId === p.id ? 'Iniciando...' : 'Iniciar en Seguimiento'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAbrirProspecto(p)}
                          className="sm:ml-auto text-xs font-bold text-[#00006a] hover:text-[#fa0101] py-1.5 px-2 text-center cursor-pointer"
                        >
                          Ver en Prospectos →
                        </button>
                      )}
                    </div>

                    {estaReprogramando && (
                      <form
                        onSubmit={(e) => void guardarReprogramacion(e, p)}
                        className="bg-[#00006a]/[0.03] border border-[#00006a]/20 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-[11px] font-bold text-[#00006a] mb-1">
                            Nueva fecha
                          </label>
                          <input
                            type="date"
                            required
                            value={nuevaFecha}
                            onChange={(e) => setNuevaFecha(e.target.value)}
                            className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs font-bold text-[#00006a]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Motivo / Próxima acción (opcional)
                          </label>
                          <input
                            type="text"
                            value={notaReprogramacion}
                            onChange={(e) => setNotaReprogramacion(e.target.value)}
                            placeholder="Ej. Llamar después de quincena..."
                            className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={guardandoReprogramacion}
                          className="w-full bg-[#fa0101] hover:bg-red-700 text-white py-2 px-4 rounded-lg text-xs font-bold shadow-2xs cursor-pointer disabled:opacity-60"
                        >
                          {guardandoReprogramacion ? 'Guardando...' : 'Guardar nueva fecha'}
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <EditarEstadoModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        prospecto={prospectoSeleccionado}
        onActualizado={() => {
          setIsEditModalOpen(false);
          void obtenerAgenda();
        }}
      />
    </div>
  );
}