import { useEffect, useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { supabase } from './supabase';
import EditarEstadoModal, { type ProspectoEditable } from './EditarEstadoModal';
import BanderaPais from './BanderaPais';
import { generarEnlaceLlamada, generarEnlaceWhatsApp } from './herramientasCRM';
import {
  ETAPAS_COMERCIALES,
  esClienteContratado,
  esUUIDValido,
  extraerFechaYYYYMMDD,
  formatearFechaCorta,
  limpiarNombreVisible,
  obtenerHoyLocalISO,
  obtenerNombreCortoAsesor,
  obtenerPaisLimpio,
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
type FiltroAgenda = 'todos' | CategoriaAgenda;
type ModoVista = 'lista' | 'calendario';

interface ItemAgenda {
  prospecto: ProspectoConActividades;
  fechaAgenda: string | null;
  horaAgenda: string | null;
  canal: string;
  accionTexto: string;
  ultimaActividad: ActividadRow | null;
  categoria: CategoriaAgenda;
  esSugerido: boolean;
}

const CANALES_AGENDA = ['Llamada', 'WhatsApp', 'Cita / Videollamada', 'Seguimiento'] as const;

const ACCIONES_RAPIDAS = [
  'Primer contacto',
  'Enviar información',
  'Confirmar interés',
  'Resolver dudas',
  'Enviar cotización',
  'Seguimiento de pago inicial',
] as const;

const MESES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const DIAS_SEMANA_CORTO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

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

function esEstadoActivoEnEmbudo(estado?: string | null): boolean {
  if (!estado) return false;
  if (estado === 'Finalizado') return true;
  return ETAPAS_COMERCIALES.some((etapa) => etapa.aliases.includes(estado));
}

function normalizarCanal(
  canalProspecto?: string | null,
  tipoActividad?: string | null
): string {
  const fuente = (canalProspecto || tipoActividad || '').toLowerCase();
  if (fuente.includes('whats')) return 'WhatsApp';
  if (fuente.includes('llam') || fuente.includes('tel')) return 'Llamada';
  if (fuente.includes('cita') || fuente.includes('video') || fuente.includes('reun')) {
    return 'Cita / Videollamada';
  }
  if (fuente.includes('seg')) return 'Seguimiento';
  return canalProspecto?.trim() || 'Llamada';
}

function formatearHora12(hora?: string | null): string {
  if (!hora) return 'Sin hora';
  const match = hora.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return hora;
  const h24 = Number(match[1]);
  const min = match[2];
  if (Number.isNaN(h24)) return hora;
  const sufijo = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${sufijo}`;
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
}

/* ==================== ICONOS SVG ==================== */

const IconoCalendario = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path strokeLinecap="round" d="M8 2.5v4M16 2.5v4M3 9.5h18" />
  </svg>
);

const IconoReloj = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
  </svg>
);

const IconoUsuario = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.118a7.5 7.5 0 0 1 15 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.5-1.632Z" />
  </svg>
);

const IconoObjetivo = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);

const IconoChevron = ({ abierto, className = 'w-4 h-4' }: { abierto: boolean; className?: string }) => (
  <svg
    className={`${className} transition-transform duration-200 ${abierto ? 'rotate-0' : '-rotate-90'}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
  </svg>
);

const IconoWhatsApp = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.3-1.65a11.86 11.86 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42Zm-8.46 18.33h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.85 9.85 0 0 1-1.52-5.27c0-5.46 4.45-9.91 9.92-9.91 2.65 0 5.14 1.03 7.01 2.91a9.85 9.85 0 0 1 2.9 7.01c0 5.47-4.45 9.88-9.92 9.88Zm5.44-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

const IconoTelefono = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z"
    />
  </svg>
);

const IconoLista = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
  </svg>
);

export default function AgendaRecordatorios({ onAbrirProspecto }: Props) {
  const [recordatorios, setRecordatorios] = useState<ItemAgenda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [filtro, setFiltro] = useState<FiltroAgenda>('todos');
  const [modoVista, setModoVista] = useState<ModoVista>('lista');
  const [busqueda, setBusqueda] = useState('');
  const [filtroAsesor, setFiltroAsesor] = useState('todos');
  const [filtroCanal, setFiltroCanal] = useState('todos');

  const [rolUsuario, setRolUsuario] = useState<string | null>(null);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);
  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');
  const [alcanceInicializado, setAlcanceInicializado] = useState(false);

  // Acordeones plegables: Completados cerrado por defecto para evitar scroll
  const [seccionesAbiertas, setSeccionesAbiertas] = useState<Record<CategoriaAgenda, boolean>>({
    vencidos: true,
    hoy: true,
    proximos: true,
    completados: false,
  });

  // Modal de Registrar resultado (EditarEstadoModal)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoEditable | null>(null);
  const [iniciandoId, setIniciandoId] = useState<string | null>(null);

  // Reprogramación inline
  const [reprogramandoId, setReprogramandoId] = useState<string | null>(null);
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevaHora, setNuevaHora] = useState('17:00');
  const [nuevoCanal, setNuevoCanal] = useState('Llamada');
  const [notaReprogramacion, setNotaReprogramacion] = useState('');
  const [guardandoReprogramacion, setGuardandoReprogramacion] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  // Modal "+ Programar seguimiento"
  const [modalProgramarAbierto, setModalProgramarAbierto] = useState(false);
  const [progProspectoId, setProgProspectoId] = useState('');
  const [progFecha, setProgFecha] = useState(obtenerHoyLocalISO());
  const [progHora, setProgHora] = useState('17:00');
  const [progCanal, setProgCanal] = useState('Llamada');
  const [progAccion, setProgAccion] = useState('Primer contacto');
  const [guardandoProgramacion, setGuardandoProgramacion] = useState(false);

  // Estado del calendario mensual
  const hoyISO = obtenerHoyLocalISO();
  const [mesCalendario, setMesCalendario] = useState(() => {
    const ahora = new Date();
    return { anio: ahora.getFullYear(), mes: ahora.getMonth() };
  });
  const [diaCalendarioSeleccionado, setDiaCalendarioSeleccionado] = useState<string>(hoyISO);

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
      if (!alcanceInicializado) {
        setAlcanceVista(esAdminActual ? 'todos' : 'mios');
        setAlcanceInicializado(true);
      }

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
        const canalDetectado = normalizarCanal(
          p.canal_proximo_seguimiento,
          ultimaActividad?.tipo_interaccion
        );

        const construirAccion = (esCompletado: boolean, sugerido: boolean): string => {
          if (esCompletado) {
            return (
              ultimaActividad?.detalles?.trim() ||
              p.proxima_accion?.trim() ||
              'Seguimiento atendido'
            );
          }
          if (p.proxima_accion && p.proxima_accion.trim()) {
            return p.proxima_accion.trim();
          }
          if (ultimaActividad?.detalles && ultimaActividad.detalles.trim()) {
            return ultimaActividad.detalles.trim();
          }
          return sugerido ? 'Recontactar (14 días sin actividad)' : 'Seguimiento comercial';
        };

        if (p.estado === 'Finalizado') {
          listaAgenda.push({
            prospecto: p,
            fechaAgenda: extraerFechaYYYYMMDD(
              ultimaActividad?.fecha_interaccion || p.ultimo_contacto
            ),
            horaAgenda: null,
            canal: canalDetectado,
            accionTexto: construirAccion(true, false),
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
            canal: canalDetectado,
            accionTexto: construirAccion(true, false),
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
            canal: canalDetectado,
            accionTexto: construirAccion(true, false),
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
          canal: canalDetectado,
          accionTexto: construirAccion(false, esSugerido),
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
        if (tA !== tB) return a.categoria === 'completados' ? tB - tA : tA - tB;
        return (a.horaAgenda || '99:99').localeCompare(b.horaAgenda || '99:99');
      });

      setRecordatorios(listaAgenda);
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

  const seleccionarFiltro = (nuevo: FiltroAgenda) => {
    setFiltro(nuevo);
    if (nuevo !== 'todos') {
      setSeccionesAbiertas((prev) => ({ ...prev, [nuevo]: true }));
    }
  };

  const toggleSeccion = (cat: CategoriaAgenda) => {
    setSeccionesAbiertas((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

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
    const hoy = obtenerHoyLocalISO();
    const fechaBase =
      item.fechaAgenda && item.fechaAgenda >= hoy ? item.fechaAgenda : hoy;
    setReprogramandoId(item.prospecto.id);
    setNuevaFecha(fechaBase);
    setNuevaHora(item.horaAgenda || '17:00');
    setNuevoCanal(item.canal || 'Llamada');
    setNotaReprogramacion(item.prospecto.proxima_accion || '');
  };

  const guardarReprogramacion = async (e: FormEvent, prospecto: ProspectoConActividades) => {
    e.preventDefault();
    setErrorAccion(null);

    const hoy = obtenerHoyLocalISO();
    if (!nuevaFecha) {
      setErrorAccion('Selecciona la nueva fecha para reprogramar el seguimiento.');
      return;
    }
    if (nuevaFecha < hoy) {
      setErrorAccion('La nueva fecha de seguimiento no puede ser anterior al día de hoy.');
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
          nuevaHora ? ` a las ${formatearHora12(nuevaHora)}` : ''
        }.`;

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: prospecto.id,
        tipo_interaccion: nuevoCanal || 'Seguimiento',
        fecha_interaccion: hoy,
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
          canal_proximo_seguimiento: nuevoCanal || 'Llamada',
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

  const abrirModalProgramar = () => {
    setErrorAccion(null);
    const candidatos = recordatoriosPorAlcance.filter((item) => {
      const esCliente = esClienteContratado(item.prospecto as unknown as ProspectoCRM);
      return esAdmin || !esCliente;
    });
    setProgProspectoId(candidatos[0]?.prospecto.id || '');
    setProgFecha(obtenerHoyLocalISO());
    setProgHora('17:00');
    setProgCanal('Llamada');
    setProgAccion('Primer contacto');
    setModalProgramarAbierto(true);
  };

  const guardarNuevoSeguimiento = async (e: FormEvent) => {
    e.preventDefault();
    setErrorAccion(null);

    const hoy = obtenerHoyLocalISO();
    if (!progProspectoId) {
      setErrorAccion('Selecciona un prospecto para programar el seguimiento.');
      return;
    }
    if (!progFecha || progFecha < hoy) {
      setErrorAccion('La fecha del seguimiento debe ser hoy o una fecha posterior.');
      return;
    }

    const objetivo = recordatorios.find((r) => r.prospecto.id === progProspectoId);
    if (!objetivo) return;

    setGuardandoProgramacion(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uidSesion = session?.user?.id;
      const registradorUuid = esUUIDValido(uidSesion)
        ? uidSesion.trim()
        : esUUIDValido(objetivo.prospecto.vendedor_id)
        ? objetivo.prospecto.vendedor_id.trim()
        : null;

      const accionFinal = progAccion.trim() || 'Seguimiento comercial';

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: objetivo.prospecto.id,
        tipo_interaccion: progCanal || 'Llamada',
        fecha_interaccion: hoy,
        detalles: accionFinal,
        proximo_recontacto: progFecha,
        hora_recontacto: progHora || null,
      };

      if (registradorUuid) {
        payloadActividad.registrado_por = registradorUuid;
      }

      const { error } = await supabase.from('actividades').insert([payloadActividad]);
      if (error) throw error;

      const { error: errorProspecto } = await supabase
        .from('prospectos')
        .update({
          proximo_seguimiento: `${progFecha}T${progHora || '10:00'}:00`,
          proxima_accion: accionFinal,
          canal_proximo_seguimiento: progCanal || 'Llamada',
        })
        .eq('id', objetivo.prospecto.id);

      if (errorProspecto) throw errorProspecto;

      setModalProgramarAbierto(false);
      await obtenerAgenda();
    } catch (error: unknown) {
      console.error('Error programando seguimiento:', error);
      setErrorAccion(`No se pudo programar el seguimiento: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoProgramacion(false);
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

  // Alcance (Mis prospectos vs Todo el equipo)
  const countMios = recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId).length;
  const countEquipo = recordatorios.length;

  const recordatoriosPorAlcance = useMemo(
    () =>
      esAdmin && alcanceVista === 'todos'
        ? recordatorios
        : recordatorios.filter((r) => r.prospecto.vendedor_id === usuarioActualId),
    [esAdmin, alcanceVista, recordatorios, usuarioActualId]
  );

  // Listas dinámicas para filtros de asesor y canal
  const asesoresDisponibles = useMemo(() => {
    const mapa = new Map<string, string>();
    recordatoriosPorAlcance.forEach((r) => {
      const nombre = obtenerNombreCortoAsesor(r.prospecto.vendedor_nombre);
      if (nombre && nombre !== 'Equipo ACF') {
        mapa.set(nombre, nombre);
      }
    });
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b));
  }, [recordatoriosPorAlcance]);

  const canalesDisponibles = useMemo(() => {
    const set = new Set<string>(['Llamada', 'WhatsApp']);
    recordatoriosPorAlcance.forEach((r) => {
      if (r.canal) set.add(r.canal);
    });
    return Array.from(set);
  }, [recordatoriosPorAlcance]);

  // Filtros secundarios (búsqueda, asesor, canal)
  const termino = busqueda.trim().toLowerCase();
  const baseFiltrada = useMemo(() => {
    return recordatoriosPorAlcance.filter((item) => {
      if (filtroAsesor !== 'todos') {
        const asesorCorto = obtenerNombreCortoAsesor(item.prospecto.vendedor_nombre);
        if (asesorCorto !== filtroAsesor) return false;
      }
      if (filtroCanal !== 'todos' && item.canal !== filtroCanal) {
        return false;
      }
      if (!termino) return true;

      const nombreLimpio = limpiarNombreVisible(item.prospecto.nombre_cliente).toLowerCase();
      const telefono = (item.prospecto.telefono || '').toLowerCase();
      const accion = item.accionTexto.toLowerCase();
      const asesor = (item.prospecto.vendedor_nombre || '').toLowerCase();
      const pais = obtenerPaisLimpio(item.prospecto as unknown as ProspectoCRM).toLowerCase();

      return (
        nombreLimpio.includes(termino) ||
        telefono.includes(termino) ||
        accion.includes(termino) ||
        asesor.includes(termino) ||
        pais.includes(termino)
      );
    });
  }, [recordatoriosPorAlcance, filtroAsesor, filtroCanal, termino]);

  // Conteos para KPIs y pestañas
  const countVencidos = baseFiltrada.filter((r) => r.categoria === 'vencidos').length;
  const countHoy = baseFiltrada.filter((r) => r.categoria === 'hoy').length;
  const countProximos = baseFiltrada.filter((r) => r.categoria === 'proximos').length;
  const countCompletados = baseFiltrada.filter((r) => r.categoria === 'completados').length;
  const countTodos = baseFiltrada.length;

  const gruposAgenda = useMemo(
    () => [
      {
        id: 'vencidos' as const,
        titulo: 'Vencidos',
        items: baseFiltrada.filter((r) => r.categoria === 'vencidos'),
        headerClase: 'bg-red-50/90 hover:bg-red-100/70 text-[#fa0101] border-red-100',
        bordeRow: 'border-l-[#fa0101]',
        badgeTexto: 'Vencido',
        badgeClase: 'bg-red-50 text-[#fa0101] border-red-200',
      },
      {
        id: 'hoy' as const,
        titulo: 'Para hoy',
        items: baseFiltrada.filter((r) => r.categoria === 'hoy'),
        headerClase: 'bg-emerald-50/90 hover:bg-emerald-100/70 text-emerald-700 border-emerald-100',
        bordeRow: 'border-l-emerald-600',
        badgeTexto: 'Para hoy',
        badgeClase: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      },
      {
        id: 'proximos' as const,
        titulo: 'Próximos',
        items: baseFiltrada.filter((r) => r.categoria === 'proximos'),
        headerClase: 'bg-blue-50/90 hover:bg-blue-100/70 text-[#00006a] border-blue-100',
        bordeRow: 'border-l-[#00006a]',
        badgeTexto: 'Próximo',
        badgeClase: 'bg-blue-50 text-[#00006a] border-blue-200',
      },
      {
        id: 'completados' as const,
        titulo: 'Completados',
        items: baseFiltrada.filter((r) => r.categoria === 'completados'),
        headerClase: 'bg-teal-50/90 hover:bg-teal-100/70 text-teal-700 border-teal-100',
        bordeRow: 'border-l-teal-600',
        badgeTexto: 'Completado',
        badgeClase: 'bg-teal-50 text-teal-700 border-teal-200',
      },
    ],
    [baseFiltrada]
  );

  const gruposVisibles =
    filtro === 'todos' ? gruposAgenda : gruposAgenda.filter((g) => g.id === filtro);

  const itemsVisiblesCalendario = useMemo(() => {
    return filtro === 'todos'
      ? baseFiltrada
      : baseFiltrada.filter((r) => r.categoria === filtro);
  }, [baseFiltrada, filtro]);

  const mapaCalendario = useMemo(() => {
    const mapa = new Map<string, ItemAgenda[]>();
    itemsVisiblesCalendario.forEach((item) => {
      if (!item.fechaAgenda) return;
      const lista = mapa.get(item.fechaAgenda) || [];
      lista.push(item);
      mapa.set(item.fechaAgenda, lista);
    });
    return mapa;
  }, [itemsVisiblesCalendario]);

  const celdasCalendario = useMemo(() => {
    const primerDia = new Date(mesCalendario.anio, mesCalendario.mes, 1);
    const diasEnMes = new Date(mesCalendario.anio, mesCalendario.mes + 1, 0).getDate();
    // Lunes = 0 ... Domingo = 6
    const offsetInicio = (primerDia.getDay() + 6) % 7;

    const celdas: Array<{ fechaISO: string | null; dia: number | null }> = [];
    for (let i = 0; i < offsetInicio; i++) {
      celdas.push({ fechaISO: null, dia: null });
    }
    for (let d = 1; d <= diasEnMes; d++) {
      const mStr = String(mesCalendario.mes + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      celdas.push({
        fechaISO: `${mesCalendario.anio}-${mStr}-${dStr}`,
        dia: d,
      });
    }
    return celdas;
  }, [mesCalendario]);

  const candidatosProgramar = useMemo(() => {
    return recordatoriosPorAlcance.filter((item) => {
      const esCliente = esClienteContratado(item.prospecto as unknown as ProspectoCRM);
      return esAdmin || !esCliente;
    });
  }, [recordatoriosPorAlcance, esAdmin]);

  const cambiarMes = (delta: number) => {
    setMesCalendario((prev) => {
      const fecha = new Date(prev.anio, prev.mes + delta, 1);
      return { anio: fecha.getFullYear(), mes: fecha.getMonth() };
    });
  };

  const renderFilaCompacta = (
    item: ItemAgenda,
    bordeRow: string,
    badgeTexto: string,
    badgeClase: string
  ) => {
    const p = item.prospecto;
    const pCRM = p as unknown as ProspectoCRM;
    const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
    const primerNombre = nombreLimpio.split(/\s+/)[0] || nombreLimpio;
    const paisLimpio = obtenerPaisLimpio(pCRM);
    const servicioLimpio = obtenerEtiquetaServicio(p.tipo_tramite);
    const asesorCorto = obtenerNombreCortoAsesor(p.vendedor_nombre);
    const esCliente = esClienteContratado(pCRM);
    const estaActivo = esEstadoActivoEnEmbudo(p.estado);
    const estaReprogramando = reprogramandoId === p.id;
    const soloLecturaVendedor = !esAdmin && esCliente;

    const mensajeWA =
      `👋 Hola ${primerNombre}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Nos ponemos en contacto para dar seguimiento al trámite de *${servicioLimpio}* y confirmar si tiene alguna duda o desea coordinar el siguiente paso. 📋\n\n` +
      `🤝 Quedamos a sus órdenes.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`;

    const linkWhatsApp = generarEnlaceWhatsApp(p.telefono, mensajeWA, p.nacionalidad);
    const linkLlamada = generarEnlaceLlamada(p.telefono);

    return (
      <div
        key={p.id}
        className={`bg-white rounded-xl border border-slate-200/90 border-l-4 ${bordeRow} shadow-2xs hover:shadow-sm transition-all`}
      >
        <div className="px-3.5 py-2.5 flex flex-col xl:flex-row xl:items-center gap-2.5 xl:gap-3">
          {/* 1. Cliente + País */}
          <div className="min-w-0 xl:w-[205px] shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onAbrirProspecto(p)}
                className="font-black text-sm text-slate-900 hover:text-[#00006a] truncate text-left cursor-pointer"
                title={nombreLimpio}
              >
                {nombreLimpio}
              </button>
              {esCliente && (
                <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Cliente
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
              {paisLimpio !== 'Por confirmar' ? (
                <BanderaPais
                  pais={paisLimpio}
                  tamano="sm"
                  mostrarNombre
                  className="text-[11px] font-medium text-slate-500"
                />
              ) : (
                <span>País por confirmar</span>
              )}
            </div>
          </div>

          {/* 2. Metadatos en línea (Asesor, Fecha, Hora, Canal, Próxima acción) */}
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-x-4 gap-y-1.5 flex-1 min-w-0 text-xs text-slate-600">
            <span
              className="inline-flex items-center gap-1.5 xl:w-[115px] shrink-0 truncate font-medium text-slate-700"
              title={`Asesor: ${p.vendedor_nombre || 'Equipo ACF'}`}
            >
              <IconoUsuario className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{asesorCorto}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 xl:w-[105px] shrink-0 font-medium text-slate-700 tabular-nums">
              <IconoCalendario className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{item.fechaAgenda ? formatearFechaCorta(item.fechaAgenda) : 'Sin fecha'}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 xl:w-[88px] shrink-0 text-slate-600 tabular-nums">
              <IconoReloj className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{formatearHora12(item.horaAgenda)}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 xl:w-[95px] shrink-0 font-medium text-slate-700">
              {item.canal === 'WhatsApp' ? (
                <IconoWhatsApp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <IconoTelefono className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
              <span className="truncate">{item.canal}</span>
            </span>

            <span
              className="inline-flex items-center gap-1.5 flex-1 min-w-[140px] text-slate-700 font-medium"
              title={item.accionTexto}
            >
              <IconoObjetivo className="w-3.5 h-3.5 text-[#00006a]/60 shrink-0" />
              <span className="truncate">{item.accionTexto}</span>
              {item.esSugerido && (
                <span className="shrink-0 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                  Sugerido
                </span>
              )}
            </span>
          </div>

          {/* 3. Estado + Acciones rápidas */}
          <div className="flex flex-wrap items-center gap-2 xl:shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-100">
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${badgeClase}`}
            >
              {badgeTexto}
            </span>

            <div className="flex items-center gap-1.5">
              {linkWhatsApp ? (
                <a
                  href={linkWhatsApp}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`WhatsApp a ${nombreLimpio}`}
                  aria-label="Enviar WhatsApp"
                  className="w-8 h-8 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200/80 flex items-center justify-center transition-colors shrink-0"
                >
                  <IconoWhatsApp className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="w-8 h-8 rounded-full bg-slate-50 text-slate-300 border border-slate-200 flex items-center justify-center shrink-0">
                  <IconoWhatsApp className="w-3.5 h-3.5" />
                </span>
              )}

              {linkLlamada ? (
                <a
                  href={linkLlamada}
                  title={`Llamar a ${p.telefono || nombreLimpio}`}
                  aria-label="Llamar por teléfono"
                  className="w-8 h-8 rounded-full bg-slate-50 hover:bg-[#00006a]/10 text-[#00006a] border border-slate-200 flex items-center justify-center transition-colors shrink-0"
                >
                  <IconoTelefono className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="w-8 h-8 rounded-full bg-slate-50 text-slate-300 border border-slate-200 flex items-center justify-center shrink-0">
                  <IconoTelefono className="w-3.5 h-3.5" />
                </span>
              )}
            </div>

            {!soloLecturaVendedor && (
              <button
                type="button"
                onClick={() => abrirBitacora(p)}
                className="inline-flex items-center justify-center bg-[#00006a] hover:bg-[#00004d] text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              >
                Registrar resultado
              </button>
            )}

            {item.categoria !== 'completados' && !soloLecturaVendedor && (
              <button
                type="button"
                onClick={(e) => abrirReprogramador(e, item)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  estaReprogramando
                    ? 'bg-red-50 text-[#fa0101] border-red-200'
                    : 'bg-white hover:bg-slate-50 text-[#00006a] border-slate-200'
                }`}
              >
                <IconoCalendario className="w-3.5 h-3.5" />
                <span>{estaReprogramando ? 'Cancelar' : 'Reprogramar'}</span>
              </button>
            )}

            {!estaActivo && item.categoria !== 'completados' && !soloLecturaVendedor ? (
              <button
                type="button"
                disabled={iniciandoId === p.id}
                onClick={(e) => void iniciarEnSeguimiento(e, p)}
                className="inline-flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {iniciandoId === p.id ? 'Iniciando...' : 'Iniciar seguimiento'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAbrirProspecto(p)}
                className="ml-auto xl:ml-0 text-xs font-bold text-[#00006a] hover:text-[#fa0101] px-1.5 py-1 whitespace-nowrap cursor-pointer"
              >
                Ver expediente →
              </button>
            )}
          </div>
        </div>

        {/* Formulario inline de reprogramación */}
        {estaReprogramando && (
          <form
            onSubmit={(e) => void guardarReprogramacion(e, p)}
            className="mx-3.5 mb-3 bg-[#00006a]/[0.03] border border-[#00006a]/15 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-[#00006a] mb-1">
                Nueva fecha
              </label>
              <input
                type="date"
                required
                min={hoyISO}
                value={nuevaFecha}
                onChange={(e) => setNuevaFecha(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#00006a]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#00006a] mb-1">Hora</label>
              <input
                type="time"
                value={nuevaHora}
                onChange={(e) => setNuevaHora(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#00006a]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#00006a] mb-1">Canal</label>
              <select
                value={nuevoCanal}
                onChange={(e) => setNuevoCanal(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                {CANALES_AGENDA.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Próxima acción
              </label>
              <input
                type="text"
                value={notaReprogramacion}
                onChange={(e) => setNotaReprogramacion(e.target.value)}
                placeholder="Ej. Confirmar interés..."
                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={guardandoReprogramacion}
              className="w-full bg-[#fa0101] hover:bg-red-700 text-white py-2 px-3 rounded-lg text-xs font-bold shadow-2xs cursor-pointer disabled:opacity-60"
            >
              {guardandoReprogramacion ? 'Guardando...' : 'Guardar nueva fecha'}
            </button>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="p-3 sm:p-5 w-full flex flex-col flex-1 bg-[#f8fafc] max-w-[1560px] mx-auto space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-4">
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
            {esAdmin && (
              <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAlcanceVista('mios');
                    setFiltroAsesor('todos');
                  }}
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
              className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#00006a] border border-slate-200 hover:border-[#00006a]/40 px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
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
          <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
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

        {/* 4 Tarjetas KPI compactas */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => seleccionarFiltro(filtro === 'vencidos' ? 'todos' : 'vencidos')}
            className={`text-left bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 border-l-4 border-l-[#fa0101] shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'vencidos' ? 'ring-2 ring-[#fa0101]/25 bg-red-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#fa0101] uppercase tracking-wide">
                  Vencidos
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Seguimientos atrasados
                </p>
              </div>
              <div className="w-7 h-7 rounded-lg bg-red-50 text-[#fa0101] flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-2 tabular-nums">
              {countVencidos}
            </p>
          </button>

          <button
            type="button"
            onClick={() => seleccionarFiltro(filtro === 'hoy' ? 'todos' : 'hoy')}
            className={`text-left bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 border-l-4 border-l-emerald-600 shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'hoy' ? 'ring-2 ring-emerald-500/25 bg-emerald-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-emerald-700 uppercase tracking-wide">
                  Para hoy
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Actividades del día
                </p>
              </div>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <IconoCalendario className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-2 tabular-nums">
              {countHoy}
            </p>
          </button>

          <button
            type="button"
            onClick={() => seleccionarFiltro(filtro === 'proximos' ? 'todos' : 'proximos')}
            className={`text-left bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 border-l-4 border-l-[#00006a] shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'proximos' ? 'ring-2 ring-[#00006a]/20 bg-[#00006a]/[0.03]' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#00006a] uppercase tracking-wide">
                  Próximos
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Pendientes siguientes
                </p>
              </div>
              <div className="w-7 h-7 rounded-lg bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
                <IconoReloj className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-2 tabular-nums">
              {countProximos}
            </p>
          </button>

          <button
            type="button"
            onClick={() => seleccionarFiltro(filtro === 'completados' ? 'todos' : 'completados')}
            className={`text-left bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200 border-l-4 border-l-teal-600 shadow-2xs hover:shadow-sm transition-all cursor-pointer ${
              filtro === 'completados' ? 'ring-2 ring-teal-500/25 bg-teal-50/30' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-teal-700 uppercase tracking-wide">
                  Completados
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
                  Seguimientos atendidos
                </p>
              </div>
              <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-teal-700 mt-2 tabular-nums">
              {countCompletados}
            </p>
          </button>
        </div>

        {/* Fila 1 de controles: Pestañas de estado + Selector Lista/Calendario */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1">
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {(
              [
                { id: 'todos', label: `Todos (${countTodos})` },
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
                  onClick={() => seleccionarFiltro(tab.id)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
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

          <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setModoVista('lista')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                modoVista === 'lista'
                  ? 'bg-[#00006a] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              <IconoLista className="w-3.5 h-3.5" />
              <span>Lista</span>
            </button>
            <button
              type="button"
              onClick={() => setModoVista('calendario')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                modoVista === 'calendario'
                  ? 'bg-[#00006a] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-[#00006a]'
              }`}
            >
              <IconoCalendario className="w-3.5 h-3.5" />
              <span>Calendario</span>
            </button>
          </div>
        </div>

        {/* Fila 2 de controles: Buscador + Asesores + Canales + Programar seguimiento */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 max-w-3xl">
            <div className="relative">
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m21 21-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
                />
              </svg>
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar prospecto..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              />
            </div>

            <select
              value={filtroAsesor}
              onChange={(e) => setFiltroAsesor(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#00006a]"
            >
              <option value="todos">Todos los asesores</option>
              {asesoresDisponibles.map((asesor) => (
                <option key={asesor} value={asesor}>
                  {asesor}
                </option>
              ))}
            </select>

            <select
              value={filtroCanal}
              onChange={(e) => setFiltroCanal(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#00006a]"
            >
              <option value="todos">Todos los canales</option>
              {canalesDisponibles.map((canal) => (
                <option key={canal} value={canal}>
                  {canal}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={abrirModalProgramar}
            disabled={candidatosProgramar.length === 0}
            className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <span className="text-sm leading-none">+</span>
            <span>Programar seguimiento</span>
          </button>
        </div>

        {/* Contenido principal */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              Seguimientos programados
            </h2>
            {(termino || filtroAsesor !== 'todos' || filtroCanal !== 'todos') && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda('');
                  setFiltroAsesor('todos');
                  setFiltroCanal('todos');
                }}
                className="text-xs font-bold text-[#fa0101] hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {cargando ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm font-semibold">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#00006a]" />
              <span>Sincronizando agenda con Supabase...</span>
            </div>
          ) : modoVista === 'lista' ? (
            countTodos === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center space-y-1.5 bg-slate-50/60">
                <p className="text-slate-600 text-sm font-bold">
                  No se encontraron seguimientos con los filtros seleccionados.
                </p>
                <p className="text-xs text-slate-500">
                  Prueba cambiando el filtro o programa un nuevo seguimiento.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {gruposVisibles.map((grupo) => {
                  // Si estamos en "Todos" y un grupo está vacío, no ocupa espacio innecesario
                  if (filtro === 'todos' && grupo.items.length === 0) return null;

                  const abierto =
                    filtro !== 'todos' ? true : seccionesAbiertas[grupo.id];

                  return (
                    <section key={grupo.id} className="space-y-2">
                      <button
                        type="button"
                        onClick={() => toggleSeccion(grupo.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-black transition-colors cursor-pointer ${grupo.headerClase}`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <IconoChevron abierto={abierto} className="w-4 h-4" />
                          <span>
                            {grupo.titulo} ({grupo.items.length})
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold opacity-75">
                          {abierto ? 'Ocultar' : 'Desplegar'}
                        </span>
                      </button>

                      {abierto && (
                        <div className="space-y-2">
                          {grupo.items.length === 0 ? (
                            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-4 py-3 font-medium">
                              No hay seguimientos en {grupo.titulo.toLowerCase()}.
                            </div>
                          ) : (
                            grupo.items.map((item) =>
                              renderFilaCompacta(
                                item,
                                grupo.bordeRow,
                                grupo.badgeTexto,
                                grupo.badgeClase
                              )
                            )
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )
          ) : (
            /* ==================== VISTA CALENDARIO ==================== */
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="xl:col-span-2 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-black text-[#00006a]">
                    {MESES_ES[mesCalendario.mes]} {mesCalendario.anio}
                  </h3>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cambiarMes(-1)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const ahora = new Date();
                        setMesCalendario({ anio: ahora.getFullYear(), mes: ahora.getMonth() });
                        setDiaCalendarioSeleccionado(hoyISO);
                      }}
                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-[#00006a] cursor-pointer"
                    >
                      Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => cambiarMes(1)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      →
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-black text-slate-500 uppercase">
                  {DIAS_SEMANA_CORTO.map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {celdasCalendario.map((celda, idx) => {
                    if (!celda.fechaISO || !celda.dia) {
                      return <div key={`empty-${idx}`} className="min-h-[76px] rounded-xl bg-slate-50/60" />;
                    }

                    const eventosDia = mapaCalendario.get(celda.fechaISO) || [];
                    const esHoy = celda.fechaISO === hoyISO;
                    const esSeleccionado = celda.fechaISO === diaCalendarioSeleccionado;

                    return (
                      <button
                        key={celda.fechaISO}
                        type="button"
                        onClick={() => setDiaCalendarioSeleccionado(celda.fechaISO!)}
                        className={`min-h-[76px] p-1.5 rounded-xl border text-left flex flex-col gap-1 transition-all cursor-pointer ${
                          esSeleccionado
                            ? 'border-[#00006a] bg-[#00006a]/[0.04] ring-1 ring-[#00006a]'
                            : esHoy
                            ? 'border-emerald-400 bg-emerald-50/40'
                            : 'border-slate-200/80 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className={`text-xs font-black tabular-nums ${
                              esHoy
                                ? 'text-emerald-700'
                                : esSeleccionado
                                ? 'text-[#00006a]'
                                : 'text-slate-700'
                            }`}
                          >
                            {celda.dia}
                          </span>
                          {eventosDia.length > 0 && (
                            <span className="text-[10px] font-black px-1.5 rounded-full bg-[#00006a] text-white">
                              {eventosDia.length}
                            </span>
                          )}
                        </div>

                        <div className="space-y-0.5 w-full overflow-hidden">
                          {eventosDia.slice(0, 2).map((ev) => {
                            const colorPill =
                              ev.categoria === 'vencidos'
                                ? 'bg-red-100 text-[#fa0101]'
                                : ev.categoria === 'hoy'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ev.categoria === 'completados'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-blue-100 text-[#00006a]';

                            return (
                              <div
                                key={ev.prospecto.id}
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded truncate ${colorPill}`}
                              >
                                {limpiarNombreVisible(ev.prospecto.nombre_cliente)}
                              </div>
                            );
                          })}
                          {eventosDia.length > 2 && (
                            <div className="text-[10px] font-bold text-slate-400 px-1">
                              +{eventosDia.length - 2} más
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Panel derecho: detalles del día seleccionado */}
              <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-bold uppercase text-slate-500">
                      Actividades del día
                    </p>
                    <h4 className="text-sm font-black text-[#00006a]">
                      {formatearFechaCorta(diaCalendarioSeleccionado)}
                    </h4>
                  </div>
                  <span className="text-xs font-black px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[#00006a]">
                    {(mapaCalendario.get(diaCalendarioSeleccionado) || []).length}
                  </span>
                </div>

                {(mapaCalendario.get(diaCalendarioSeleccionado) || []).length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Sin seguimientos programados para esta fecha.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(mapaCalendario.get(diaCalendarioSeleccionado) || []).map((ev) => {
                      const nombre = limpiarNombreVisible(ev.prospecto.nombre_cliente);
                      const esCliente = esClienteContratado(
                        ev.prospecto as unknown as ProspectoCRM
                      );
                      const soloLectura = !esAdmin && esCliente;
                      return (
                        <div
                          key={ev.prospecto.id}
                          className="bg-white border border-slate-200 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-900 truncate">{nombre}</p>
                              <p className="text-[11px] text-slate-500">
                                {formatearHora12(ev.horaAgenda)} · {ev.canal}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onAbrirProspecto(ev.prospecto)}
                              className="text-[11px] font-bold text-[#00006a] hover:text-[#fa0101] shrink-0 cursor-pointer"
                            >
                              Ver →
                            </button>
                          </div>
                          <p className="text-xs text-slate-700 font-medium">{ev.accionTexto}</p>
                          {!soloLectura && (
                            <button
                              type="button"
                              onClick={() => abrirBitacora(ev.prospecto)}
                              className="w-full bg-[#00006a] hover:bg-[#00004d] text-white py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Registrar resultado
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pie informativo */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5 text-[11px] text-slate-400 font-medium">
          <IconoReloj className="w-3.5 h-3.5" />
          <span>Horario del equipo: hora local sincronizada en CRM ACF</span>
        </div>
      </div>

      {/* Modal: + Programar seguimiento */}
      {modalProgramarAbierto && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="bg-[#00006a] text-white px-5 py-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-black">Programar seguimiento</h3>
                <p className="text-xs text-blue-200">
                  Agenda la próxima fecha, hora y canal de contacto.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalProgramarAbierto(false)}
                className="text-blue-200 hover:text-white text-lg font-bold px-2 py-0.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={(e) => void guardarNuevoSeguimiento(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1.5">
                  Prospecto / Cliente
                </label>
                <select
                  required
                  value={progProspectoId}
                  onChange={(e) => setProgProspectoId(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#00006a]"
                >
                  <option value="">Seleccionar prospecto...</option>
                  {candidatosProgramar.map((item) => (
                    <option key={item.prospecto.id} value={item.prospecto.id}>
                      {limpiarNombreVisible(item.prospecto.nombre_cliente)} (
                      {obtenerNombreCortoAsesor(item.prospecto.vendedor_nombre)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1.5">Fecha</label>
                  <input
                    type="date"
                    required
                    min={hoyISO}
                    value={progFecha}
                    onChange={(e) => setProgFecha(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1.5">Hora</label>
                  <input
                    type="time"
                    value={progHora}
                    onChange={(e) => setProgHora(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#00006a] mb-1.5">Canal</label>
                  <select
                    value={progCanal}
                    onChange={(e) => setProgCanal(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800"
                  >
                    {CANALES_AGENDA.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1.5">
                  Próxima acción
                </label>
                <input
                  type="text"
                  required
                  value={progAccion}
                  onChange={(e) => setProgAccion(e.target.value)}
                  placeholder="Ej. Confirmar interés o resolver dudas"
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-800"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {ACCIONES_RAPIDAS.map((accion) => (
                    <button
                      key={accion}
                      type="button"
                      onClick={() => setProgAccion(accion)}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-[#00006a]/10 text-slate-700 hover:text-[#00006a] transition-colors cursor-pointer"
                    >
                      {accion}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalProgramarAbierto(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoProgramacion}
                  className="px-5 py-2 rounded-xl bg-[#fa0101] hover:bg-red-700 text-white text-xs font-bold shadow-2xs cursor-pointer disabled:opacity-60"
                >
                  {guardandoProgramacion ? 'Guardando...' : 'Guardar seguimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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