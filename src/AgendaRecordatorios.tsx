import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { supabase } from './supabase';
import EditarEstadoModal, { type ProspectoEditable } from './EditarEstadoModal';
import BanderaPais from './BanderaPais';
import { generarEnlaceLlamada, generarEnlaceWhatsApp } from './herramientasCRM';
import {
  ETAPAS_COMERCIALES,
  calcularValorPotencial,
  esClienteContratado,
  esUUIDValido,
  extraerFechaYYYYMMDD,
  formatearFechaCorta,
  formatearMonedaUSD,
  limpiarNombreVisible,
  obtenerConfigEtapa,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerResumenPago,
  obtenerSolicitantesActivos,
  type ProspectoCRM,
} from './tiposCRM';

interface Props {
  onAbrirProspecto: (prospecto: any) => void;
}

interface ActividadRow {
  id: string;
  fecha_interaccion: string;
  tipo_interaccion: string;
  detalles: string;
  proximo_recontacto?: string | null;
  hora_recontacto?: string | null;
  resultado?: string | null;
  created_at?: string | null;
}

interface ProspectoConActividades extends ProspectoEditable {
  vendedor_id?: string | null;
  vendedor_nombre?: string | null;
  fecha_agenda?: string | null;
  proximo_seguimiento?: string | null;
  proxima_accion?: string | null;
  canal_proximo_seguimiento?: string | null;
  tipo_paquete?: string | null;
  tipo_modelo?: string | null;
  expediente_completo?: boolean | null;
  estado_contratacion?: string | null;
  valor_potencial?: number | null;
  pagos_confirmados?: number | null;
  familiar_nombre?: string | null;
  familiar_pais?: string | null;
  familiar_estado?: string | null;
  familiares_detalle?: ProspectoCRM['familiares_detalle'];
  created_at?: string | null;
  ultimo_contacto?: string | null;
  actividades?: ActividadRow[];
}

type CategoriaAgenda = 'vencidos' | 'hoy' | 'proximos' | 'completados';
type FiltroAgenda = 'pendientes' | 'todos' | CategoriaAgenda;

interface ItemAgenda {
  prospecto: ProspectoConActividades;
  fechaAgenda: string | null;
  horaAgenda: string | null;
  ultimaActividad: ActividadRow | null;
  categoria: CategoriaAgenda;
  esSugerido: boolean;
}

function sumarDiasISO(fechaBase: string, dias: number): string {
  const soloFecha = extraerFechaYYYYMMDD(fechaBase) || obtenerHoyLocalISO();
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

function obtenerEtiquetaServicio(tramite?: string | null): string {
  if (!tramite || tramite === 'Por confirmar') return 'Visa de Turista';
  if (tramite === 'Ambas') return 'Visa de Turista y Pasaporte';
  return tramite;
}

function obtenerEtiquetaEtapa(estado?: string | null): string {
  if (!estado) return '1. Prospecto asignado';
  if (estado === 'Finalizado') return 'Trámite finalizado';
  if (estado === 'No_Interesado') return 'No interesado';
  return obtenerConfigEtapa(estado).titulo;
}

function esEstadoActivoEnEmbudo(estado?: string | null): boolean {
  if (!estado) return false;
  if (estado === 'Finalizado') return true;
  return ETAPAS_COMERCIALES.some((etapa) => etapa.aliases.includes(estado));
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
}

const IconoCalendario = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path strokeLinecap="round" d="M8 2.5v4M16 2.5v4M3 9.5h18" />
  </svg>
);

const IconoGrupo = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
    />
  </svg>
);

const IconoBolsaDinero = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 5.5 7.5 3h9L15 5.5m-6 0h6m-6 0C6.2 7.4 4.5 10.6 4.5 14c0 3.8 2.8 6.5 7.5 6.5s7.5-2.7 7.5-6.5c0-3.4-1.7-6.6-4.5-8.5"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 10v7m2-5.5c0-.8-.9-1.5-2-1.5s-2 .7-2 1.5.9 1.3 2 1.5 2 .7 2 1.5-.9 1.5-2 1.5-2-.7-2-1.5"
    />
  </svg>
);

const IconoWhatsApp = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.3-1.65a11.86 11.86 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42Zm-8.46 18.33h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.85 9.85 0 0 1-1.52-5.27c0-5.46 4.45-9.91 9.92-9.91 2.65 0 5.14 1.03 7.01 2.91a9.85 9.85 0 0 1 2.9 7.01c0 5.47-4.45 9.88-9.92 9.88Zm5.44-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

const IconoTelefono = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z"
    />
  </svg>
);

export default function AgendaRecordatorios({ onAbrirProspecto }: Props) {
  const [recordatorios, setRecordatorios] = useState<ItemAgenda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroAgenda>('todos');
  const [filtroInicialAplicado, setFiltroInicialAplicado] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [rolUsuario, setRolUsuario] = useState<string | null>(null);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);
  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoEditable | null>(null);
  const [iniciandoId, setIniciandoId] = useState<string | null>(null);

  const [reprogramandoId, setReprogramandoId] = useState<string | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevaHora, setNuevaHora] = useState('17:00');
  const [notaReprogramacion, setNotaReprogramacion] = useState('');
  const [guardandoReprogramacion, setGuardandoReprogramacion] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const esAdmin = (rolUsuario || '').toLowerCase().includes('admin');

  const obtenerAgenda = async () => {
    setCargando(true);
    setErrorCarga(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      setUsuarioActualId(uid);

      let rolDetectado = 'vendedor';
      if (uid) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        rolDetectado = perfil?.rol || 'vendedor';
        setRolUsuario(rolDetectado);
      }

      const esAdminActual = rolDetectado.toLowerCase().includes('admin');
      let consulta = supabase.from('prospectos').select('*, actividades(*)');
      if (!esAdminActual && uid) {
        consulta = consulta.eq('vendedor_id', uid);
      }

      const { data: prospectos, error } = await consulta;
      if (error) throw error;

      const hoyStr = obtenerHoyLocalISO();
      const listaAgenda: ItemAgenda[] = [];

      ((prospectos || []) as ProspectoConActividades[]).forEach((p) => {
        if (p.estado === 'No_Interesado') return;

        const prospectoCRM = p as unknown as ProspectoCRM;
        const actividadesOrdenadas = Array.isArray(p.actividades)
          ? [...p.actividades].sort((a, b) => {
              const tA = new Date(a.created_at || a.fecha_interaccion || 0).getTime();
              const tB = new Date(b.created_at || b.fecha_interaccion || 0).getTime();
              return tB - tA;
            })
          : [];

        const ultimaActividad = actividadesOrdenadas[0] || null;
        const yaEsCliente = esClienteContratado(prospectoCRM);

        if (p.estado === 'Finalizado') {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: extraerFechaYYYYMMDD(ultimaActividad?.fecha_interaccion || p.ultimo_contacto),
            horaAgenda: null,
            ultimaActividad,
            categoria: 'completados',
            esSugerido: false,
          });
          return;
        }

        const tuvoProgramadoPrevio = actividadesOrdenadas.some((a) =>
          Boolean(a.proximo_recontacto)
        );
        const ultimaSinRecontacto =
          Boolean(ultimaActividad) && !ultimaActividad?.proximo_recontacto;

        if (
          (ultimaSinRecontacto && tuvoProgramadoPrevio) ||
          (yaEsCliente && !ultimaActividad?.proximo_recontacto && !p.proximo_seguimiento)
        ) {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: extraerFechaYYYYMMDD(
              ultimaActividad?.fecha_interaccion || p.ultimo_contacto
            ),
            horaAgenda: null,
            ultimaActividad,
            categoria: 'completados',
            esSugerido: false,
          });
          return;
        }

        const fechaExplicita =
          extraerFechaYYYYMMDD(ultimaActividad?.proximo_recontacto) ||
          extraerFechaYYYYMMDD(p.proximo_seguimiento) ||
          extraerFechaYYYYMMDD(p.fecha_agenda);

        if (yaEsCliente && !fechaExplicita) {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: extraerFechaYYYYMMDD(
              ultimaActividad?.fecha_interaccion || p.ultimo_contacto
            ),
            horaAgenda: null,
            ultimaActividad,
            categoria: 'completados',
            esSugerido: false,
          });
          return;
        }

        let fechaAgenda = fechaExplicita;
        let esSugerido = false;

        if (!fechaAgenda) {
          const base =
            ultimaActividad?.fecha_interaccion || p.ultimo_contacto || p.created_at || hoyStr;
          fechaAgenda = sumarDiasISO(base, 14);
          esSugerido = true;
        }

        let horaAgenda = ultimaActividad?.hora_recontacto || null;
        if (!horaAgenda && p.proximo_seguimiento && p.proximo_seguimiento.includes('T')) {
          const matchHora = p.proximo_seguimiento.match(/T(\d{2}:\d{2})/);
          if (matchHora) horaAgenda = matchHora[1];
        }

        let categoria: CategoriaAgenda = 'proximos';
        if (fechaAgenda < hoyStr) {
          categoria = 'vencidos';
        } else if (fechaAgenda === hoyStr) {
          categoria = 'hoy';
        } else {
          categoria = 'proximos';
        }

        listaAgenda.push({
          prospecto: p,
          fechaAgenda,
          horaAgenda,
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

      if (!filtroInicialAplicado) {
        const mios = uid
          ? listaAgenda.filter((r) => r.prospecto.vendedor_id === uid)
          : listaAgenda;
        const tienePendientes = mios.some((r) => r.categoria !== 'completados');
        setFiltro(tienePendientes ? 'pendientes' : 'todos');
        setFiltroInicialAplicado(true);
      }
    } catch (error: unknown) {
      console.error('Error al cargar agenda:', error);
      setErrorCarga(`No se pudo cargar la agenda: ${obtenerMensajeError(error)}`);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void obtenerAgenda();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const abrirBitacora = (prospecto: ProspectoEditable) => {
    setErrorAccion(null);
    setProspectoSeleccionado(prospecto);
    setIsEditModalOpen(true);
  };

  const abrirReprogramador = (e: MouseEvent, item: ItemAgenda) => {
    e.stopPropagation();
    setErrorAccion(null);
    if (reprogramandoId === item.prospecto.id) {
      setReprogramandoId(null);
      return;
    }
    setReprogramandoId(item.prospecto.id);
    setNuevaFecha(item.fechaAgenda || obtenerHoyLocalISO());
    setNuevaHora(item.horaAgenda || '17:00');
    setNotaReprogramacion('');
  };

  const guardarReprogramacion = async (e: FormEvent, prospecto: ProspectoConActividades) => {
    e.preventDefault();
    setErrorAccion(null);

    if (!nuevaFecha) {
      setErrorAccion('Selecciona la nueva fecha para reprogramar el seguimiento.');
      return;
    }

    setGuardandoReprogramacion(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uidSesion = session?.user?.id;
      const registradorUuid = esUUIDValido(uidSesion)
        ? uidSesion.trim()
        : esUUIDValido(prospecto.vendedor_id)
        ? prospecto.vendedor_id.trim()
        : null;

      const detalleTexto =
        notaReprogramacion.trim() ||
        `Seguimiento reprogramado para el ${formatearFechaCorta(nuevaFecha)}${
          nuevaHora ? ` a las ${nuevaHora}` : ''
        }.`;

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: prospecto.id,
        tipo_interaccion: 'Seguimiento',
        fecha_interaccion: obtenerHoyLocalISO(),
        detalles: detalleTexto,
        proximo_recontacto: nuevaFecha,
        hora_recontacto: nuevaHora || null,
      };

      if (registradorUuid) {
        payloadActividad.registrado_por = registradorUuid;
      }

      const { error } = await supabase.from('actividades').insert([payloadActividad]);
      if (error) throw error;

      const { error: errorProspecto } = await supabase
        .from('prospectos')
        .update({
          proximo_seguimiento: `${nuevaFecha}T${nuevaHora || '10:00'}:00`,
          proxima_accion: notaReprogramacion.trim() || 'Llamada de seguimiento',
        })
        .eq('id', prospecto.id);

      if (errorProspecto) throw errorProspecto;

      setReprogramandoId(null);
      setNotaReprogramacion('');
      await obtenerAgenda();
    } catch (error: unknown) {
      console.error('Error al reprogramar seguimiento:', error);
      setErrorAccion(`No se pudo reprogramar: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoReprogramacion(false);
    }
  };

  const iniciarEnSeguimiento = async (e: MouseEvent, prospecto: ProspectoConActividades) => {
    e.stopPropagation();
    setErrorAccion(null);
    try {
      setIniciandoId(prospecto.id);
      const { error } = await supabase
        .from('prospectos')
        .update({ estado: 'Nuevos' })
        .eq('id', prospecto.id);

      if (error) throw error;
      onAbrirProspecto(prospecto);
    } catch (error: unknown) {
      console.error('Error al iniciar trámite en seguimiento:', error);
      setErrorAccion(`No se pudo activar el seguimiento: ${obtenerMensajeError(error)}`);
    } finally {
      setIniciandoId(null);
    }
  };

  const countMios = recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId).length;
  const countEquipo = recordatorios.length;

  const recordatoriosPorAlcance =
    esAdmin && alcanceVista === 'todos'
      ? recordatorios
      : recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId);

  const countVencidos = recordatoriosPorAlcance.filter((r) => r.categoria === 'vencidos').length;
  const countHoy = recordatoriosPorAlcance.filter((r) => r.categoria === 'hoy').length;
  const countProximos = recordatoriosPorAlcance.filter((r) => r.categoria === 'proximos').length;
  const countCompletados = recordatoriosPorAlcance.filter(
    (r) => r.categoria === 'completados'
  ).length;
  const countPendientes = countVencidos + countHoy + countProximos;

  const termino = busqueda.trim().toLowerCase();
  const recordatoriosFiltrados = recordatoriosPorAlcance.filter((item) => {
    const pasaCategoria =
      filtro === 'todos'
        ? true
        : filtro === 'pendientes'
        ? item.categoria !== 'completados'
        : item.categoria === filtro;

    if (!pasaCategoria) return false;
    if (!termino) return true;

    const nombreLimpio = limpiarNombreVisible(item.prospecto.nombre_cliente).toLowerCase();
    const telefono = (item.prospecto.telefono || '').toLowerCase();
    const detalle = (item.ultimaActividad?.detalles || '').toLowerCase();
    const asesor = (item.prospecto.vendedor_nombre || '').toLowerCase();

    return (
      nombreLimpio.includes(termino) ||
      telefono.includes(termino) ||
      detalle.includes(termino) ||
      asesor.includes(termino)
    );
  });

  return (
    <div className="p-3 sm:p-6 w-full flex flex-col flex-1 bg-[#f8fafc] max-w-[1500px] mx-auto space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
              <IconoCalendario className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
                Agenda general
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Organiza tus seguimientos y actividades comerciales en ACF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esAdmin && (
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

        {(errorCarga || errorAccion) && (
          <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
            <span>{errorCarga || errorAccion}</span>
            <button
              type="button"
              onClick={() => {
                setErrorCarga(null);
                setErrorAccion(null);
              }}
              className="text-xs font-black px-2 py-0.5 rounded hover:bg-red-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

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
            <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-3 tabular-nums">
              {countVencidos}
            </p>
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
                <IconoCalendario className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-3 tabular-nums">
              {countHoy}
            </p>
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
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-3 tabular-nums">
              {countProximos}
            </p>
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
            <p className="text-2xl sm:text-3xl font-black text-teal-700 mt-3 tabular-nums">
              {countCompletados}
            </p>
          </button>
        </div>

        {/* Pastillas de filtro + Buscador */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {(
              [
                { id: 'pendientes', label: `Pendientes (${countPendientes})` },
                { id: 'vencidos', label: `Vencidos (${countVencidos})` },
                { id: 'hoy', label: `Para hoy (${countHoy})` },
                { id: 'proximos', label: `Próximos (${countProximos})` },
                { id: 'completados', label: `Completados (${countCompletados})` },
                { id: 'todos', label: `Todos (${recordatoriosPorAlcance.length})` },
              ] as const
            ).map((tab) => {
              const activo = filtro === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFiltro(tab.id)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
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

          <div className="relative w-full md:w-72 shrink-0">
            <svg
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z" />
            </svg>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente, teléfono o nota..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
            />
          </div>
        </div>

        {/* Lista de seguimientos programados */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Seguimientos programados
            </h2>
            <span className="text-xs font-semibold text-slate-500">
              Mostrando {recordatoriosFiltrados.length} de {recordatoriosPorAlcance.length}
            </span>
          </div>

          {cargando ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm font-semibold">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#00006a]" />
              <span>Sincronizando agenda con Supabase...</span>
            </div>
          ) : recordatoriosFiltrados.length === 0 ? (
            <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-2 bg-slate-50/60">
              <p className="text-slate-600 text-sm font-bold">
                {termino
                  ? 'No se encontraron seguimientos con esa búsqueda.'
                  : 'No hay seguimientos en esta sección. Todo está al corriente.'}
              </p>
              {filtro === 'pendientes' && countCompletados > 0 && !termino && (
                <button
                  type="button"
                  onClick={() => setFiltro('completados')}
                  className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
                >
                  Ver {countCompletados} seguimiento(s) completado(s) →
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {recordatoriosFiltrados.map((item, idx) => {
                const p = item.prospecto;
                const pCRM = p as unknown as ProspectoCRM;
                const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
                const primerNombre = nombreLimpio.split(/\s+/)[0] || nombreLimpio;
                const paisLimpio = obtenerPaisLimpio(pCRM);
                const servicioLimpio = obtenerEtiquetaServicio(p.tipo_tramite);
                const etapaLimpia = obtenerEtiquetaEtapa(p.estado);
                const solicitantesCount = obtenerSolicitantesActivos(pCRM).length;
                const valorPotencial = calcularValorPotencial(pCRM);
                const resumenPago = obtenerResumenPago(pCRM);
                const esCliente = esClienteContratado(pCRM);
                const estaActivo = esEstadoActivoEnEmbudo(p.estado);
                const estaReprogramando = reprogramandoId === p.id;
                const soloLecturaVendedor = !esAdmin && esCliente;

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

                const mensajeWA =
                  `👋 Hola ${primerNombre}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
                  `Nos ponemos en contacto para dar seguimiento al trámite de *${servicioLimpio}* y confirmar si tiene alguna duda o desea coordinar el siguiente paso. 📋\n\n` +
                  `🤝 Quedamos a sus órdenes.\n\n` +
                  `❤️ *Amor Cruzando Fronteras*\n` +
                  `_Uniendo familias más allá de las fronteras._ ✈️`;

                const linkWhatsApp = generarEnlaceWhatsApp(
                  p.telefono,
                  mensajeWA,
                  p.nacionalidad
                );
                const linkLlamada = generarEnlaceLlamada(p.telefono);

                return (
                  <div
                    key={p.id || idx}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 ${bordeColor} shadow-2xs hover:shadow-md transition-all space-y-3.5`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-base sm:text-lg text-slate-900 break-words">
                            {nombreLimpio}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border ${
                              esCliente
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-[#00006a]/10 text-[#00006a] border-[#00006a]/20'
                            }`}
                          >
                            {esCliente ? 'Cliente' : 'Prospecto'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">{servicioLimpio}</span>
                          <span className="text-slate-300">|</span>
                          <span className="font-medium text-slate-600">{etapaLimpia}</span>
                          {paisLimpio !== 'Por confirmar' && (
                            <>
                              <span className="text-slate-300">|</span>
                              <BanderaPais
                                pais={paisLimpio}
                                tamano="sm"
                                mostrarNombre
                                className="font-semibold text-slate-700"
                              />
                            </>
                          )}
                          {solicitantesCount > 0 && (
                            <>
                              <span className="text-slate-300">|</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                                <IconoGrupo className="w-3.5 h-3.5 text-[#00006a]" />
                                <span>
                                  {solicitantesCount}{' '}
                                  {solicitantesCount === 1 ? 'solicitante' : 'solicitantes'}
                                </span>
                              </span>
                            </>
                          )}
                          {valorPotencial > 0 && (
                            <>
                              <span className="text-slate-300">|</span>
                              <span className="inline-flex items-center gap-1 font-black text-[#00006a] tabular-nums">
                                <IconoBolsaDinero className="w-3.5 h-3.5" />
                                <span>{formatearMonedaUSD(valorPotencial)}</span>
                              </span>
                            </>
                          )}
                          {esAdmin && alcanceVista === 'todos' && p.vendedor_nombre && (
                            <>
                              <span className="text-slate-300">|</span>
                              <span className="font-semibold text-[#00006a]">
                                Asesor: {p.vendedor_nombre}
                              </span>
                            </>
                          )}
                        </div>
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
                          p.proxima_accion ||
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
                          <IconoCalendario className="w-4 h-4 text-[#00006a]" />
                          <span>
                            {item.fechaAgenda ? formatearFechaCorta(item.fechaAgenda) : 'Sin fecha'}
                            {item.horaAgenda ? ` · ${item.horaAgenda}` : ''}
                          </span>
                        </span>

                        {p.telefono && (
                          <span className="font-semibold text-slate-600 tabular-nums">
                            {p.telefono}
                          </span>
                        )}
                      </div>

                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 ${resumenPago.claseTexto}`}
                      >
                        {resumenPago.etiquetaEstado}
                      </span>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                      {!soloLecturaVendedor && (
                        <button
                          type="button"
                          onClick={() => abrirBitacora(p)}
                          className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                        >
                          <span>Registrar resultado</span>
                        </button>
                      )}

                      {item.categoria !== 'completados' && !soloLecturaVendedor && (
                        <button
                          type="button"
                          onClick={(e) => abrirReprogramador(e, item)}
                          className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#00006a]/5 text-[#00006a] border border-[#00006a]/25 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          <span>{estaReprogramando ? 'Cancelar' : 'Reprogramar'}</span>
                        </button>
                      )}

                      {linkWhatsApp && (
                        <a
                          href={linkWhatsApp}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors"
                        >
                          <IconoWhatsApp />
                          <span>WhatsApp</span>
                        </a>
                      )}

                      {linkLlamada && (
                        <a
                          href={linkLlamada}
                          className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
                        >
                          <IconoTelefono className="w-3.5 h-3.5 text-[#00006a]" />
                          <span>Llamar</span>
                        </a>
                      )}

                      {!estaActivo && item.categoria !== 'completados' && !soloLecturaVendedor ? (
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
                          Ver expediente →
                        </button>
                      )}
                    </div>

                    {estaReprogramando && (
                      <form
                        onSubmit={(e) => void guardarReprogramacion(e, p)}
                        className="bg-[#00006a]/[0.03] border border-[#00006a]/20 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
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
                          <label className="block text-[11px] font-bold text-[#00006a] mb-1">
                            Hora
                          </label>
                          <input
                            type="time"
                            value={nuevaHora}
                            onChange={(e) => setNuevaHora(e.target.value)}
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