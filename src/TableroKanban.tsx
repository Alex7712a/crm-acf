import { useEffect, useState, type DragEvent, type MouseEvent } from 'react';
import { supabase } from './supabase';
import NuevoProspectoModal from './NuevoProspectoModal';
import DetalleProspecto from './DetalleProspecto';
import BanderaPais from './BanderaPais';
import { generarEnlaceLlamada, generarEnlaceWhatsApp } from './herramientasCRM';
import {
  ETAPAS_COMERCIALES,
  clasificarUrgencia,
  esClienteContratado,
  estiloPrioridad,
  extraerFechaYYYYMMDD,
  formatearFechaCorta,
  formatearMonedaUSD,
  limpiarNombreVisible,
  normalizarEtapaId,
  obtenerConfigEtapa,
  obtenerHoyLocalISO,
  obtenerNombreCortoAsesor,
  obtenerPaisLimpio,
  obtenerResumenPago,
  obtenerSaludoHorario,
  type CategoriaUrgencia,
  type ProspectoCRM,
  type ResumenHitosPago,
} from './tiposCRM';

interface TableroKanbanProps {
  nombreAsesor?: string;
  esAdminProp?: boolean;
  prospectoInicial?: ProspectoCRM | null;
  onLimpiarProspectoInicial?: () => void;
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

function IconoWhatsApp({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.87 11.87 0 005.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 01-5.03-1.38l-.36-.21-3.73.98.99-3.64-.24-.37a9.85 9.85 0 01-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.84 9.84 0 012.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
    </svg>
  );
}

function IconoTelefono({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
      />
    </svg>
  );
}

function IconoOjo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
      />
    </svg>
  );
}

function IconoGrupo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
      />
    </svg>
  );
}

function IconoBolsaDinero({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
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
}

function obtenerServicioLimpio(tramite?: string | null): string {
  if (!tramite || tramite === 'Por confirmar') return 'Por confirmar';
  if (tramite === 'Ambas') return 'Visa de Turista y Pasaporte';
  return tramite;
}

function construirMensajeWhatsAppTarjeta(p: ProspectoCRM): string {
  const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
  const primerNombre = nombreLimpio.split(/\s+/)[0] || nombreLimpio;
  const servicio =
    p.tipo_tramite === 'Ambas'
      ? 'trámite de Visa de Turista y Pasaporte'
      : 'trámite de Visa de Turista';

  if (esClienteContratado(p)) {
    return (
      `👋 Hola ${primerNombre}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Nos ponemos en contacto para dar seguimiento a su expediente activo de *${servicio}* y mantenerle al tanto de los siguientes pasos. 📋\n\n` +
      `🤝 Quedamos a sus órdenes.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`
    );
  }

  if (!p.expediente_completo) {
    return (
      `👋 Hola ${primerNombre}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Gracias por su interés en nuestro servicio de *${servicio}*. Con gusto le brindamos información sobre requisitos, acompañamiento y costos. 📋\n\n` +
      `📞 ¿Para cuántas personas sería el trámite o le gustaría coordinar una breve llamada?\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`
    );
  }

  const destinatario = p.tipo_modelo === 'familiar_usa' ? 'de su familia' : '';
  return (
    `👋 Hola ${primerNombre}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
    `Nos ponemos en contacto para dar seguimiento al *${servicio}*${
      destinatario ? ` ${destinatario}` : ''
    } y confirmar si tiene alguna duda o desea avanzar con el proceso. 📋\n\n` +
    `🤝 Quedamos atentos para apoyarle.\n\n` +
    `❤️ *Amor Cruzando Fronteras*\n` +
    `_Uniendo familias más allá de las fronteras._ ✈️`
  );
}

function BarraHitosPagoMini({ resumen }: { resumen: ResumenHitosPago }) {
  if (resumen.solicitantes <= 0 || resumen.total <= 0) return null;

  const puntoClase = (alcanzado: boolean) =>
    alcanzado
      ? 'bg-emerald-600 border-emerald-600 text-white'
      : 'bg-white border-slate-300 text-transparent';

  return (
    <div className="bg-slate-50/90 border border-slate-100 rounded-xl px-3 py-2.5 space-y-2">
      <div className="relative flex items-center justify-between pt-0.5">
        <div className="absolute left-2 right-2 top-1/2 -translate-y-1/2 h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
            style={{ width: `${resumen.porcentajeBarra}%` }}
          />
        </div>

        {[1, 2, 3].map((paso) => {
          const alcanzado = resumen.pasoAlcanzado >= paso;
          return (
            <span
              key={paso}
              className={`relative z-10 w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${puntoClase(
                alcanzado
              )}`}
            >
              {alcanzado && (
                <svg
                  className="w-2.5 h-2.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={3}
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              )}
            </span>
          );
        })}
      </div>

      <div className="grid grid-cols-3 text-[10px] sm:text-[11px] leading-tight tabular-nums">
        <div className="text-left">
          <p className="text-slate-400 font-semibold">Apartado</p>
          <p
            className={`font-black ${
              resumen.pasoAlcanzado >= 1 ? 'text-emerald-700' : 'text-slate-700'
            }`}
          >
            ${resumen.apartado.toLocaleString('en-US')}
          </p>
        </div>
        <div className="text-center">
          <p className="text-slate-400 font-semibold">Inicio</p>
          <p
            className={`font-black ${
              resumen.pasoAlcanzado >= 2 ? 'text-emerald-700' : 'text-slate-700'
            }`}
          >
            ${resumen.inicioTramite.toLocaleString('en-US')}
          </p>
        </div>
        <div className="text-right">
          <p className="text-slate-400 font-semibold">Total</p>
          <p
            className={`font-black ${
              resumen.pasoAlcanzado >= 3 ? 'text-emerald-700' : 'text-[#00006a]'
            }`}
          >
            ${resumen.total.toLocaleString('en-US')}
          </p>
        </div>
      </div>
    </div>
  );
}

function bordeUrgenciaTarjeta(urgencia: CategoriaUrgencia): string {
  switch (urgencia) {
    case 'vencido':
      return 'border-l-4 border-l-[#fa0101]';
    case 'hoy':
      return 'border-l-4 border-l-emerald-500';
    case 'contratado':
      return 'border-l-4 border-l-emerald-600';
    case 'nuevo':
      return 'border-l-4 border-l-[#00006a]';
    default:
      return 'border-l-4 border-l-slate-300';
  }
}

function bannerUrgenciaTarjeta(
  urgencia: CategoriaUrgencia,
  resumenPago: ResumenHitosPago
): { texto: string; clase: string } {
  if (urgencia === 'contratado') {
    return {
      texto: resumenPago.etiquetaEstado,
      clase: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  switch (urgencia) {
    case 'vencido':
      return {
        texto: 'Seguimiento vencido',
        clase: 'bg-red-50 text-[#fa0101] border-red-200/80',
      };
    case 'hoy':
      return {
        texto: 'Contactar hoy',
        clase: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      };
    case 'nuevo':
      return {
        texto: 'Nuevo sin contactar',
        clase: 'bg-blue-50 text-[#00006a] border-blue-200/80',
      };
    default:
      return {
        texto: 'Seguimiento programado',
        clase: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export default function TableroKanban({
  nombreAsesor,
  esAdminProp,
  prospectoInicial,
  onLimpiarProspectoInicial,
}: TableroKanbanProps) {
  const [prospectos, setProspectos] = useState<ProspectoCRM[]>([]);
  const [mapaAsesores, setMapaAsesores] = useState<Record<string, string>>({});
  const [fechasSeguimiento, setFechasSeguimiento] = useState<Record<string, string>>({});
  const [fechasUltimoContacto, setFechasUltimoContacto] = useState<Record<string, string>>({});

  const [cargando, setCargando] = useState(true);
  const [mensajeSistema, setMensajeSistema] = useState<{
    tipo: 'error' | 'exito';
    texto: string;
  } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoCRM | null>(
    prospectoInicial || null
  );

  // Estados para Drag & Drop en la vista Seguimiento
  const [arrastrandoId, setArrastrandoId] = useState<string | null>(null);
  const [columnaDestino, setColumnaDestino] = useState<string | null>(null);
  const [actualizandoEtapaId, setActualizandoEtapaId] = useState<string | null>(null);

  const [esAdminDetectado, setEsAdminDetectado] = useState<boolean>(esAdminProp ?? false);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);

  const [alcanceVista, setAlcanceVista] = useState<'mios' | 'todos'>('mios');
  const [modoVisual, setModoVisual] = useState<'tarjetas' | 'seguimiento' | 'tabla'>('tarjetas');
  const [filtroUrgencia, setFiltroUrgencia] = useState<
    'todos' | 'nuevo' | 'vencido' | 'hoy' | 'proximo'
  >('todos');
  const [busqueda, setBusqueda] = useState('');
  const [filtroPais, setFiltroPais] = useState('Todos');
  const [filtroEtapa, setFiltroEtapa] = useState('Todas');
  const [filtroPrioridad, setFiltroPrioridad] = useState('Todas');
  const [filtroAsesor, setFiltroAsesor] = useState('Todos');
  const [filtrosMovilAbiertos, setFiltrosMovilAbiertos] = useState(false);
  const [etapaMovil, setEtapaMovil] = useState('Todas');

  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [filasPorPagina, setFilasPorPagina] = useState(25);
  const [paginaActual, setPaginaActual] = useState(1);

  const esAdmin = esAdminProp !== undefined ? esAdminProp : esAdminDetectado;

  useEffect(() => {
    if (prospectoInicial) {
      setProspectoSeleccionado(prospectoInicial);
    }
  }, [prospectoInicial]);

  const cargarDatosPrincipales = async () => {
    try {
      setCargando(true);
      setMensajeSistema(null);
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      setUsuarioActualId(uid);

      let usuarioEsAdmin = esAdminProp ?? false;
      if (uid && esAdminProp === undefined) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        const rol = (perfil?.rol || '').toLowerCase();
        usuarioEsAdmin = rol.includes('admin');
        setEsAdminDetectado(usuarioEsAdmin);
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
          actual ? lista.find((item) => item.id === actual.id) || actual : null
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
      setMensajeSistema({
        tipo: 'error',
        texto: 'No se pudieron sincronizar los prospectos. Revisa tu conexión.',
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDatosPrincipales();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esAdminProp]);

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

  const obtenerEtapaEfectivaId = (p: ProspectoCRM): string => {
    if (esClienteContratado(p)) return 'Primer_Pago';
    return normalizarEtapaId(p.estado);
  };

  /* ==================== HANDLERS DRAG & DROP KANBAN ==================== */

  const handleDragStartTarjeta = (e: DragEvent<HTMLDivElement>, p: ProspectoCRM) => {
    if (!esAdmin && esClienteContratado(p)) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', p.id);
    e.dataTransfer.effectAllowed = 'move';
    setArrastrandoId(p.id);
  };

  const handleDragEndTarjeta = () => {
    setArrastrandoId(null);
    setColumnaDestino(null);
  };

  const handleDragOverColumna = (e: DragEvent<HTMLDivElement>, columnaId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (columnaDestino !== columnaId) {
      setColumnaDestino(columnaId);
    }
  };

  const handleDropEnColumna = async (e: DragEvent<HTMLDivElement>, nuevaEtapaId: string) => {
    e.preventDefault();
    const idProspecto = e.dataTransfer.getData('text/plain') || arrastrandoId;
    setArrastrandoId(null);
    setColumnaDestino(null);

    if (!idProspecto) return;
    const prospectoObj = prospectos.find((item) => item.id === idProspecto);
    if (!prospectoObj) return;

    const etapaActual = obtenerEtapaEfectivaId(prospectoObj);
    if (etapaActual === nuevaEtapaId) return;

    if (!esAdmin && esClienteContratado(prospectoObj)) {
      setMensajeSistema({
        tipo: 'error',
        texto: 'Solo un administrador puede cambiar de etapa un cliente con venta concretada.',
      });
      return;
    }

    if (
      etapaActual === 'Primer_Pago' &&
      nuevaEtapaId !== 'Primer_Pago' &&
      (Number(prospectoObj.pagos_confirmados) || 0) > 0
    ) {
      setMensajeSistema({
        tipo: 'error',
        texto: `${limpiarNombreVisible(
          prospectoObj.nombre_cliente
        )} ya tiene pagos confirmados registrados. Ajusta sus pagos en el expediente antes de regresarlo de etapa.`,
      });
      return;
    }

    const esVentaConcretada = nuevaEtapaId === 'Primer_Pago';
    const resumenPago = obtenerResumenPago(prospectoObj);
    const pagoInicialAuto =
      esVentaConcretada &&
      (Number(prospectoObj.pagos_confirmados) || 0) === 0 &&
      resumenPago.apartado > 0
        ? resumenPago.apartado
        : prospectoObj.pagos_confirmados;

    const payloadUpdate: Record<string, unknown> = { estado: nuevaEtapaId };
    if (esVentaConcretada) {
      payloadUpdate.estatus_pago = 'Abono_Inicial';
      payloadUpdate.estado_contratacion = 'Pago inicial confirmado';
      if (pagoInicialAuto !== prospectoObj.pagos_confirmados) {
        payloadUpdate.pagos_confirmados = pagoInicialAuto;
      }
    } else if (etapaActual === 'Primer_Pago') {
      payloadUpdate.estatus_pago = 'Pendiente';
      payloadUpdate.estado_contratacion = 'Pendiente de contratación';
    }

    const copiaAnterior = prospectos;
    setActualizandoEtapaId(prospectoObj.id);
    setMensajeSistema(null);

    setProspectos((prev) =>
      prev.map((item) =>
        item.id === prospectoObj.id
          ? {
              ...item,
              estado: nuevaEtapaId,
              estatus_pago: esVentaConcretada
                ? 'Abono_Inicial'
                : etapaActual === 'Primer_Pago'
                ? 'Pendiente'
                : item.estatus_pago,
              estado_contratacion: esVentaConcretada
                ? 'Pago inicial confirmado'
                : etapaActual === 'Primer_Pago'
                ? 'Pendiente de contratación'
                : item.estado_contratacion,
              pagos_confirmados: pagoInicialAuto,
            }
          : item
      )
    );

    try {
      const { error } = await supabase
        .from('prospectos')
        .update(payloadUpdate)
        .eq('id', prospectoObj.id);

      if (error) throw error;

      const configNueva = obtenerConfigEtapa(nuevaEtapaId);
      setMensajeSistema({
        tipo: 'exito',
        texto: `${limpiarNombreVisible(prospectoObj.nombre_cliente)} movido a "${
          configNueva.titulo
        }".`,
      });
    } catch (error) {
      console.error('Error moviendo prospecto de etapa:', error);
      setProspectos(copiaAnterior);
      setMensajeSistema({
        tipo: 'error',
        texto: 'No se pudo actualizar la etapa en Supabase. Intenta de nuevo.',
      });
    } finally {
      setActualizandoEtapaId(null);
    }
  };

  const eliminarProspecto = async (e: MouseEvent, id: string, nombre: string) => {
    e.stopPropagation();
    if (!esAdmin) return;
    if (
      !window.confirm(
        `¿Estás seguro de que deseas eliminar permanentemente a ${limpiarNombreVisible(
          nombre
        )}? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    try {
      setMensajeSistema(null);
      const { error } = await supabase.from('prospectos').delete().eq('id', id);
      if (error) throw error;
      setSeleccionados((prev) => prev.filter((item) => item !== id));
      await cargarDatosPrincipales();
      setMensajeSistema({
        tipo: 'exito',
        texto: `Expediente de ${limpiarNombreVisible(nombre)} eliminado correctamente.`,
      });
    } catch (error) {
      console.error('Error al eliminar:', error);
      setMensajeSistema({
        tipo: 'error',
        texto: 'Hubo un error al eliminar el registro.',
      });
    }
  };

  const prospectosActivosBase = prospectos.filter(
    (p) => p.estado !== 'Finalizado' && p.estado !== 'No_Interesado'
  );

  const countMios = prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId).length;
  const countEquipo = prospectosActivosBase.length;

  const prospectosAlcance =
    esAdmin && alcanceVista === 'todos'
      ? prospectosActivosBase
      : prospectosActivosBase.filter((p) => p.vendedor_id === usuarioActualId);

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

  const { saludo, franja } = obtenerSaludoHorario(nombreAsesor);
  const mensajeOperativo = (() => {
    const partes: string[] = [];
    if (countVencidos > 0) {
      partes.push(
        `${countVencidos} ${countVencidos === 1 ? 'seguimiento vencido' : 'seguimientos vencidos'}`
      );
    }
    if (countHoy > 0) {
      partes.push(`${countHoy} ${countHoy === 1 ? 'pendiente para hoy' : 'pendientes para hoy'}`);
    }
    if (countNuevos > 0) {
      partes.push(
        `${countNuevos} ${countNuevos === 1 ? 'nuevo sin contactar' : 'nuevos sin contactar'}`
      );
    }
    if (partes.length === 0) {
      return 'Tu agenda está al día hoy. Excelente ritmo comercial.';
    }
    return `Tienes ${partes.join(' y ')}. ¡Vamos a cerrar ventas!`;
  })();

  const asesoresDisponibles = Array.from(
    new Set(prospectosAlcance.map((p) => obtenerNombreResponsable(p)))
  ).sort((a, b) => a.localeCompare(b));

  const termino = busqueda.trim().toLowerCase();

  const prospectosFiltrados = prospectosAlcance.filter((p) => {
    const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
    if (filtroUrgencia !== 'todos' && urgencia !== filtroUrgencia) return false;

    const pais = obtenerPaisLimpio(p);
    if (filtroPais !== 'Todos' && pais !== filtroPais) return false;

    const etapaId = obtenerEtapaEfectivaId(p);
    if (filtroEtapa !== 'Todas' && etapaId !== filtroEtapa) return false;

    const prio = (p.prioridad || 'Por determinar').toLowerCase();
    if (filtroPrioridad !== 'Todas' && prio !== filtroPrioridad.toLowerCase()) return false;

    const responsable = obtenerNombreResponsable(p);
    if (esAdmin && filtroAsesor !== 'Todos' && responsable !== filtroAsesor) return false;

    if (!termino) return true;
    return (
      limpiarNombreVisible(p.nombre_cliente).toLowerCase().includes(termino) ||
      (p.nombre_cliente || '').toLowerCase().includes(termino) ||
      (p.telefono || '').toLowerCase().includes(termino) ||
      obtenerServicioLimpio(p.tipo_tramite).toLowerCase().includes(termino) ||
      pais.toLowerCase().includes(termino) ||
      responsable.toLowerCase().includes(termino)
    );
  });

  const numFiltrosSelect =
    (filtroPais !== 'Todos' ? 1 : 0) +
    (filtroEtapa !== 'Todas' ? 1 : 0) +
    (filtroPrioridad !== 'Todas' ? 1 : 0) +
    (esAdmin && filtroAsesor !== 'Todos' ? 1 : 0);

  const hayFiltrosActivos =
    filtroUrgencia !== 'todos' || numFiltrosSelect > 0 || Boolean(busqueda.trim());

  const limpiarFiltros = () => {
    setFiltroUrgencia('todos');
    setFiltroPais('Todos');
    setFiltroEtapa('Todas');
    setFiltroPrioridad('Todas');
    setFiltroAsesor('Todos');
    setBusqueda('');
  };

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
    if (!esAdmin) return;
    const fuente =
      seleccionados.length > 0
        ? prospectosFiltrados.filter((p) => seleccionados.includes(p.id))
        : prospectosFiltrados;

    if (fuente.length === 0) {
      setMensajeSistema({
        tipo: 'error',
        texto: 'No hay prospectos para exportar con los filtros actuales.',
      });
      return;
    }

    const encabezados = [
      'Prospecto',
      'Teléfono / WhatsApp',
      'País',
      'Servicio',
      'Solicitantes',
      'Apartado requerido (USD)',
      'Inicio trámite (USD)',
      'Valor total (USD)',
      'Pagado (USD)',
      'Asesor',
      'Etapa comercial',
      'Prioridad',
      'Estado de pago',
      'Último contacto',
      'Próximo seguimiento',
    ];

    const escapar = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

    const filas = fuente.map((p) => {
      const pago = obtenerResumenPago(p);
      const etapa = obtenerConfigEtapa(obtenerEtapaEfectivaId(p)).titulo;
      return [
        limpiarNombreVisible(p.nombre_cliente),
        p.telefono || '',
        obtenerPaisLimpio(p),
        obtenerServicioLimpio(p.tipo_tramite),
        pago.solicitantes,
        pago.apartado,
        pago.inicioTramite,
        pago.total,
        pago.pagado,
        obtenerNombreResponsable(p),
        etapa,
        p.prioridad || 'Por determinar',
        pago.etiquetaEstado,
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

  if (cargando && !prospectoSeleccionado) {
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
        esAdmin={esAdmin}
        onVolver={() => {
          setProspectoSeleccionado(null);
          onLimpiarProspectoInicial?.();
        }}
        onActualizado={() => void cargarDatosPrincipales()}
      />
    );
  }

  const fechaHoyTexto = (() => {
    const raw = new Date().toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  })();

  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5 lg:px-8 pb-10 flex flex-col min-h-full bg-[#f4f7fb] max-w-[1440px] mx-auto w-full space-y-4">
      {/* Encabezado ejecutivo con saludo dinámico + controles */}
      <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-[#00006a] shadow-xs px-4 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 border shadow-2xs ${
              franja === 'noche'
                ? 'bg-[#00006a]/10 text-[#00006a] border-[#00006a]/15'
                : 'bg-amber-50 text-amber-600 border-amber-200/80'
            }`}
          >
            {franja === 'noche' ? (
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
                />
              </svg>
            ) : (
              <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" />
                <path
                  strokeLinecap="round"
                  d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
                />
              </svg>
            )}
          </div>

          <div className="min-w-0 space-y-0.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {fechaHoyTexto}
            </p>
            <h2 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight leading-tight truncate">
              {saludo}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 font-medium leading-snug">
              {mensajeOperativo}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <div className="grid grid-cols-3 sm:inline-flex bg-slate-100 border border-slate-200/90 rounded-xl p-1">
            {(
              [
                {
                  id: 'tarjetas',
                  label: 'Tarjetas',
                  icon: (
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <rect x="3" y="4" width="7" height="7" rx="1.5" />
                      <rect x="14" y="4" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="6" rx="1.5" />
                      <rect x="14" y="14" width="7" height="6" rx="1.5" />
                    </svg>
                  ),
                },
                {
                  id: 'seguimiento',
                  label: 'Seguimiento',
                  icon: (
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <rect x="3" y="4" width="5" height="16" rx="1.2" />
                      <rect x="10" y="4" width="5" height="11" rx="1.2" />
                      <rect x="17" y="4" width="4" height="14" rx="1.2" />
                    </svg>
                  ),
                },
                {
                  id: 'tabla',
                  label: 'Tabla',
                  icon: (
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                  ),
                },
              ] as const
            ).map((vista) => (
              <button
                key={vista.id}
                type="button"
                onClick={() => setModoVisual(vista.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  modoVisual === vista.id
                    ? 'bg-[#00006a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                {vista.icon}
                <span>{vista.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 bg-[#fa0101] hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-xs font-black shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
            </svg>
            <span>Nuevo prospecto</span>
          </button>
        </div>
      </div>

      {/* Contenedor blanco principal */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-3.5 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 w-full">
        {mensajeSistema && (
          <div
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border flex items-center justify-between gap-2 ${
              mensajeSistema.tipo === 'exito'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-[#fa0101]'
            }`}
          >
            <span>{mensajeSistema.texto}</span>
            <button
              type="button"
              onClick={() => setMensajeSistema(null)}
              className="font-black px-1.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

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
                className="text-xs font-bold text-[#fa0101] hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {esAdmin && (
            <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1 self-start sm:self-auto w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setAlcanceVista('mios')}
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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

        {/* 4 Tarjetas KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'nuevo' ? 'todos' : 'nuevo'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'nuevo'
                ? 'bg-blue-50 border-[#00006a] ring-2 ring-[#00006a]/15'
                : 'bg-blue-50/50 border-blue-200/70 hover:border-[#00006a]/50'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#00006a]">Nuevos sin contactar</p>
                <p className="text-[11px] text-slate-500 hidden sm:block">Prospectos por contactar</p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-white/80 text-[#00006a] flex items-center justify-center shrink-0 border border-blue-100">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                  />
                </svg>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-1 tabular-nums">
              {countNuevos}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'vencido' ? 'todos' : 'vencido'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'vencido'
                ? 'bg-red-50 border-[#fa0101] ring-2 ring-[#fa0101]/20'
                : 'bg-red-50/60 border-red-200/80 hover:border-[#fa0101]/60'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#fa0101]">Vencidos</p>
                <p className="text-[11px] text-red-700/70 hidden sm:block">Seguimientos atrasados</p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-white/80 text-[#fa0101] flex items-center justify-center shrink-0 border border-red-100">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-1 tabular-nums">
              {countVencidos}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'hoy' ? 'todos' : 'hoy'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'hoy'
                ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-500/20'
                : 'bg-emerald-50/60 border-emerald-200/80 hover:border-emerald-500/60'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-bold text-emerald-700">Para hoy</p>
                <p className="text-[11px] text-emerald-700/70 hidden sm:block">Contactar hoy</p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-white/80 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-1 tabular-nums">
              {countHoy}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setFiltroUrgencia((prev) => (prev === 'proximo' ? 'todos' : 'proximo'))}
            className={`text-left rounded-xl sm:rounded-2xl p-3 sm:p-4 border transition-all cursor-pointer ${
              filtroUrgencia === 'proximo'
                ? 'bg-[#00006a]/[0.08] border-[#00006a] ring-2 ring-[#00006a]/15'
                : 'bg-slate-50 border-slate-200/90 hover:border-[#00006a]/40'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs sm:text-sm font-bold text-[#00006a]">Próximos</p>
                <p className="text-[11px] text-slate-500 hidden sm:block">Llamadas programadas</p>
              </div>
              <span className="w-8 h-8 rounded-xl bg-white/80 text-[#00006a] flex items-center justify-center shrink-0 border border-slate-200">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-1 tabular-nums">
              {countProximos}
            </p>
          </button>
        </div>

        {/* Barra de búsqueda + Filtros */}
        <div className="space-y-2.5">
          <div className="flex lg:grid lg:grid-cols-12 gap-2.5 items-center">
            <div className={`relative flex-1 ${esAdmin ? 'lg:col-span-4' : 'lg:col-span-6'}`}>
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

            <button
              type="button"
              onClick={() => setFiltrosMovilAbiertos((prev) => !prev)}
              className={`lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                filtrosMovilAbiertos || numFiltrosSelect > 0
                  ? 'bg-[#00006a] text-white border-[#00006a]'
                  : 'bg-white text-[#00006a] border-slate-200'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                />
              </svg>
              <span>Filtros{numFiltrosSelect > 0 ? ` (${numFiltrosSelect})` : ''}</span>
            </button>

            <select
              value={filtroPais}
              onChange={(e) => setFiltroPais(e.target.value)}
              className="hidden lg:block lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
            >
              <option value="Todos">Todos los países</option>
              <option value="México">México</option>
              <option value="Guatemala">Guatemala</option>
              <option value="Por confirmar">Por confirmar</option>
            </select>

            <select
              value={filtroEtapa}
              onChange={(e) => setFiltroEtapa(e.target.value)}
              className="hidden lg:block lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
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
              className="hidden lg:block lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
            >
              <option value="Todas">Prioridad</option>
              <option value="Alta">Alta</option>
              <option value="Media">Media</option>
              <option value="Baja">Baja</option>
              <option value="Por determinar">Por determinar</option>
            </select>

            {esAdmin && (
              <select
                value={filtroAsesor}
                onChange={(e) => setFiltroAsesor(e.target.value)}
                className="hidden lg:block lg:col-span-2 border border-slate-200 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm text-slate-700 font-medium focus:outline-none focus:border-[#00006a]"
              >
                <option value="Todos">Todos los asesores</option>
                {asesoresDisponibles.map((asesor) => (
                  <option key={asesor} value={asesor}>
                    {asesor}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filtrosMovilAbiertos && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3 lg:hidden">
              <select
                value={filtroPais}
                onChange={(e) => setFiltroPais(e.target.value)}
                className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="Todos">Todos los países</option>
                <option value="México">México</option>
                <option value="Guatemala">Guatemala</option>
                <option value="Por confirmar">Por confirmar</option>
              </select>

              <select
                value={filtroEtapa}
                onChange={(e) => setFiltroEtapa(e.target.value)}
                className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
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
                className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
              >
                <option value="Todas">Todas las prioridades</option>
                <option value="Alta">Prioridad: Alta</option>
                <option value="Media">Prioridad: Media</option>
                <option value="Baja">Prioridad: Baja</option>
                <option value="Por determinar">Por determinar</option>
              </select>

              {esAdmin && (
                <select
                  value={filtroAsesor}
                  onChange={(e) => setFiltroAsesor(e.target.value)}
                  className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
                >
                  <option value="Todos">Todos los asesores</option>
                  {asesoresDisponibles.map((asesor) => (
                    <option key={asesor} value={asesor}>
                      {asesor}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* ============================================================
            VISTA 1: TARJETAS
            ============================================================ */}
        {modoVisual === 'tarjetas' &&
          (prospectosFiltrados.length === 0 ? (
            <div className="border-2 border-dashed border-slate-200 rounded-2xl py-12 px-4 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#00006a]/[0.06] text-[#00006a] flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z"
                  />
                </svg>
              </div>
              <div className="space-y-1 max-w-sm">
                <p className="text-sm font-black text-slate-800">
                  {hayFiltrosActivos
                    ? 'Sin prospectos con este filtro'
                    : 'Aún no hay prospectos registrados'}
                </p>
                <p className="text-xs text-slate-500">
                  {hayFiltrosActivos
                    ? 'Prueba limpiar los filtros activos para volver a ver tu cartera completa.'
                    : 'Presiona "Nuevo prospecto" para capturar el primer contacto.'}
                </p>
              </div>
              {hayFiltrosActivos ? (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Mostrar todos mis prospectos
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="bg-[#fa0101] hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  + Nuevo prospecto
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {prospectosFiltrados.map((p) => {
                const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
                const responsableCorto = obtenerNombreCortoAsesor(obtenerNombreResponsable(p));
                const prio = estiloPrioridad(p.prioridad);
                const pais = obtenerPaisLimpio(p);
                const resumenPago = obtenerResumenPago(p);
                const etapaConfig = obtenerConfigEtapa(obtenerEtapaEfectivaId(p));
                const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                const banner = bannerUrgenciaTarjeta(urgencia, resumenPago);
                const ultFecha = obtenerFechaUlt(p);
                const segFecha = obtenerFechaSeg(p);
                const linkWA = generarEnlaceWhatsApp(
                  p.telefono,
                  construirMensajeWhatsAppTarjeta(p),
                  p.nacionalidad
                );
                const linkTel = generarEnlaceLlamada(p.telefono);

                return (
                  <div
                    key={p.id}
                    onClick={() => setProspectoSeleccionado(p)}
                    className={`bg-white border border-slate-200 hover:border-[#00006a]/60 ${bordeUrgenciaTarjeta(
                      urgencia
                    )} rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5 group`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 bg-[#00006a]/[0.07] text-[#00006a] px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap">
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
                            <span>{responsableCorto}</span>
                          </span>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${prio.clase}`}
                          >
                            {prio.etiqueta === 'Por determinar'
                              ? 'Prioridad: Pendiente'
                              : `Prioridad: ${prio.etiqueta}`}
                          </span>
                        </div>

                        {esAdmin && (
                          <button
                            type="button"
                            onClick={(e) => void eliminarProspecto(e, p.id, p.nombre_cliente)}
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

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-black text-base sm:text-lg text-slate-900 group-hover:text-[#00006a] transition-colors leading-snug break-words">
                            {nombreLimpio}
                          </h4>
                          {!p.expediente_completo && (
                            <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                              Incompleto
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-600 mt-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-md font-semibold text-slate-700">
                            <BanderaPais pais={pais} tamano="sm" mostrarNombre />
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="font-medium">{obtenerServicioLimpio(p.tipo_tramite)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs font-bold text-slate-800 bg-[#00006a]/[0.035] border border-[#00006a]/10 rounded-xl px-3 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          <IconoGrupo className="w-4 h-4 text-[#00006a] shrink-0" />
                          <span>
                            {resumenPago.solicitantes > 0
                              ? `${resumenPago.solicitantes} ${
                                  resumenPago.solicitantes === 1 ? 'solicitante' : 'solicitantes'
                                }`
                              : 'Solicitantes por confirmar'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#00006a] font-black tabular-nums">
                          <IconoBolsaDinero className="w-4 h-4 shrink-0" />
                          <span>
                            {resumenPago.total > 0
                              ? formatearMonedaUSD(resumenPago.total)
                              : 'Por determinar'}
                          </span>
                        </span>
                      </div>

                      <BarraHitosPagoMini resumen={resumenPago} />

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs pt-1 border-t border-slate-100">
                        <div>
                          <span className="text-slate-400 block text-[11px]">Etapa</span>
                          <span className="font-bold text-slate-800">{etapaConfig.corto}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Estado de pago</span>
                          <span className={`font-bold ${resumenPago.claseTexto}`}>
                            {resumenPago.etiquetaEstado}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Último contacto</span>
                          <span className="font-semibold text-slate-700">
                            {formatearFechaCorta(ultFecha)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[11px]">Próximo seguimiento</span>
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
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div
                        className={`text-center py-1.5 px-3 rounded-xl text-xs font-black border ${banner.clase}`}
                      >
                        {banner.texto}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1 text-xs font-bold">
                        {linkWA ? (
                          <a
                            href={linkWA}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 py-2.5 sm:py-2 rounded-xl transition-colors"
                          >
                            <IconoWhatsApp className="w-3.5 h-3.5 shrink-0" />
                            <span>WhatsApp</span>
                          </a>
                        ) : (
                          <span className="flex items-center justify-center gap-1.5 bg-slate-50 text-slate-300 py-2.5 sm:py-2 rounded-xl">
                            <IconoWhatsApp className="w-3.5 h-3.5 shrink-0" />
                            <span>WhatsApp</span>
                          </span>
                        )}

                        {linkTel ? (
                          <a
                            href={linkTel}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 sm:py-2 rounded-xl transition-colors"
                          >
                            <IconoTelefono className="w-3.5 h-3.5 shrink-0" />
                            <span>Llamar</span>
                          </a>
                        ) : (
                          <span className="flex items-center justify-center gap-1.5 bg-slate-50 text-slate-300 py-2.5 sm:py-2 rounded-xl">
                            <IconoTelefono className="w-3.5 h-3.5 shrink-0" />
                            <span>Llamar</span>
                          </span>
                        )}

                        <span className="flex items-center justify-center gap-1 bg-[#00006a]/[0.06] group-hover:bg-[#00006a] text-[#00006a] group-hover:text-white py-2.5 sm:py-2 rounded-xl transition-colors">
                          <span>Detalles →</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

        {/* ============================================================
            VISTA 2: SEGUIMIENTO (EMBUDO DE 6 ETAPAS CON DRAG & DROP)
            ============================================================ */}
        {modoVisual === 'seguimiento' && (
          <div className="space-y-3">
            <div className="hidden lg:flex items-center justify-between text-xs text-slate-500 px-1">
              <span>
                Arrastra y suelta las tarjetas entre columnas para actualizar su etapa comercial
                automáticamente.
              </span>
              {actualizandoEtapaId && (
                <span className="font-bold text-[#00006a]">Guardando cambio de etapa...</span>
              )}
            </div>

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
                  (p) => obtenerEtapaEfectivaId(p) === col.id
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
                    {col.paso}. {col.corto} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex gap-3.5 overflow-x-auto pb-4 snap-x snap-mandatory lg:snap-none">
              {ETAPAS_COMERCIALES.map((columna) => {
                const ocultoEnMovil = etapaMovil !== 'Todas' && etapaMovil !== columna.id;
                const tarjetas = prospectosFiltrados.filter(
                  (p) => obtenerEtapaEfectivaId(p) === columna.id
                );
                const esDestinoActivo = columnaDestino === columna.id && Boolean(arrastrandoId);

                return (
                  <div
                    key={columna.id}
                    onDragOver={(e) => handleDragOverColumna(e, columna.id)}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setColumnaDestino((prev) => (prev === columna.id ? null : prev));
                      }
                    }}
                    onDrop={(e) => void handleDropEnColumna(e, columna.id)}
                    className={`${
                      ocultoEnMovil ? 'hidden lg:flex' : 'flex'
                    } rounded-2xl p-3 border border-t-4 transition-all ${
                      columna.bordeColumna
                    } flex-col snap-center ${
                      esDestinoActivo
                        ? 'bg-blue-50/90 border-[#00006a] ring-2 ring-[#00006a]/25'
                        : 'bg-slate-50 border-slate-200'
                    } ${
                      etapaMovil === columna.id
                        ? 'w-full min-w-full lg:min-w-[240px] lg:w-auto lg:flex-1'
                        : 'min-w-[84vw] sm:min-w-[270px] lg:min-w-[225px] lg:flex-1'
                    } min-h-[54vh] lg:h-[62vh]`}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200 pb-2.5 mb-3 px-1">
                      <h4 className="font-black text-[#00006a] text-xs sm:text-sm truncate pr-2">
                        {columna.titulo}
                      </h4>
                      <span className="bg-white text-[#00006a] border border-slate-200 px-2.5 py-0.5 rounded-full text-xs font-black shrink-0 tabular-nums">
                        {tarjetas.length}
                      </span>
                    </div>

                    <div className="flex flex-col gap-3 flex-1 overflow-y-auto pr-0.5">
                      {tarjetas.length === 0 ? (
                        <div
                          className={`flex-1 min-h-[120px] border-2 border-dashed rounded-xl flex items-center justify-center text-xs font-semibold transition-colors ${
                            esDestinoActivo
                              ? 'border-[#00006a] text-[#00006a] bg-white/80'
                              : 'border-slate-200 text-slate-400 bg-white/50'
                          }`}
                        >
                          {esDestinoActivo ? 'Soltar aquí' : 'Sin prospectos'}
                        </div>
                      ) : (
                        tarjetas.map((p) => {
                          const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
                          const responsableCorto = obtenerNombreCortoAsesor(
                            obtenerNombreResponsable(p)
                          );
                          const prio = estiloPrioridad(p.prioridad);
                          const pais = obtenerPaisLimpio(p);
                          const resumenPago = obtenerResumenPago(p);
                          const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                          const segFecha = obtenerFechaSeg(p);
                          const linkWA = generarEnlaceWhatsApp(
                            p.telefono,
                            construirMensajeWhatsAppTarjeta(p),
                            p.nacionalidad
                          );
                          const linkTel = generarEnlaceLlamada(p.telefono);
                          const puedeArrastrar = esAdmin || !esClienteContratado(p);
                          const estaArrastrando = arrastrandoId === p.id;

                          return (
                            <div
                              key={p.id}
                              draggable={puedeArrastrar}
                              onDragStart={(e) => handleDragStartTarjeta(e, p)}
                              onDragEnd={handleDragEndTarjeta}
                              onClick={() => setProspectoSeleccionado(p)}
                              title={
                                puedeArrastrar
                                  ? 'Arrastra para mover de etapa o haz clic para abrir'
                                  : 'Cliente contratado (solo administrador puede mover)'
                              }
                              className={`bg-white p-3.5 rounded-xl border border-slate-200 hover:border-[#00006a]/60 hover:shadow-sm transition-all group space-y-2.5 select-none ${
                                puedeArrastrar
                                  ? 'cursor-grab active:cursor-grabbing'
                                  : 'cursor-pointer'
                              } ${
                                estaArrastrando
                                  ? 'opacity-45 scale-[0.98] ring-2 ring-[#00006a]/30'
                                  : ''
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="inline-flex items-center gap-1 bg-[#00006a]/[0.07] text-[#00006a] px-2 py-0.5 rounded-md text-[10px] font-bold truncate max-w-[130px]">
                                  {responsableCorto}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${prio.clase}`}
                                >
                                  {prio.etiqueta === 'Por determinar' ? 'Pendiente' : prio.etiqueta}
                                </span>
                              </div>

                              <div>
                                <p className="font-black text-sm text-slate-900 group-hover:text-[#00006a] transition-colors break-words">
                                  {nombreLimpio}
                                </p>
                                <div className="mt-1">
                                  <BanderaPais
                                    pais={pais}
                                    tamano="sm"
                                    mostrarNombre
                                    className="text-[11px] font-semibold text-slate-600"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <IconoGrupo className="w-3.5 h-3.5 text-[#00006a]" />
                                  <span>
                                    {resumenPago.solicitantes > 0
                                      ? `${resumenPago.solicitantes} ${
                                          resumenPago.solicitantes === 1 ? 'sol.' : 'sols.'
                                        }`
                                      : 'Por confirmar'}
                                  </span>
                                </span>
                                <span className="text-[#00006a] font-black">
                                  {resumenPago.total > 0 ? formatearMonedaUSD(resumenPago.total) : '—'}
                                </span>
                              </div>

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
                                  ? resumenPago.etiquetaEstado
                                  : p.proxima_accion || 'Primer contacto'}
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] font-bold">
                                <div className="flex items-center gap-1.5">
                                  {linkWA && (
                                    <a
                                      href={linkWA}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="w-7 h-7 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 flex items-center justify-center transition-colors"
                                      title="WhatsApp"
                                      aria-label="WhatsApp"
                                    >
                                      <IconoWhatsApp className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  {linkTel && (
                                    <a
                                      href={linkTel}
                                      onClick={(e) => e.stopPropagation()}
                                      className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors"
                                      title="Llamar"
                                      aria-label="Llamar"
                                    >
                                      <IconoTelefono className="w-3.5 h-3.5" />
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
            VISTA 3: TABLA EJECUTIVA
            ============================================================ */}
        {modoVisual === 'tabla' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                {prospectosFiltrados.length}{' '}
                {prospectosFiltrados.length === 1
                  ? 'prospecto encontrado'
                  : 'prospectos encontrados'}
                {esAdmin && seleccionados.length > 0 && (
                  <span className="text-[#00006a] font-bold">
                    {' '}
                    ({seleccionados.length} seleccionado{seleccionados.length === 1 ? '' : 's'})
                  </span>
                )}
              </p>

              {esAdmin && (
                <button
                  type="button"
                  onClick={exportarExcelCSV}
                  className="inline-flex items-center gap-2 bg-white hover:bg-slate-50 border border-slate-300 text-[#00006a] px-3.5 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                    />
                  </svg>
                  <span>Exportar Excel</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left border-collapse min-w-[960px]">
                <thead>
                  <tr className="bg-[#00006a] text-white text-xs font-bold whitespace-nowrap">
                    {esAdmin && (
                      <th className="py-3 px-3.5 w-10">
                        <input
                          type="checkbox"
                          checked={todosSeleccionadosPagina}
                          onChange={toggleSeleccionTodosPagina}
                          className="w-4 h-4 accent-[#fa0101] cursor-pointer"
                          aria-label="Seleccionar todos"
                        />
                      </th>
                    )}
                    <th className="py-3 px-3">Prospecto</th>
                    <th className="py-3 px-3">País</th>
                    <th className="py-3 px-3 text-center">Sols.</th>
                    <th className="py-3 px-3">Valor total</th>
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
                      <td colSpan={esAdmin ? 10 : 9} className="py-10 text-center">
                        <p className="text-slate-500 font-semibold mb-2">
                          No hay prospectos que coincidan con el filtro actual.
                        </p>
                        {hayFiltrosActivos && (
                          <button
                            type="button"
                            onClick={limpiarFiltros}
                            className="bg-[#00006a] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            Limpiar filtros
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    prospectosPaginados.map((p) => {
                      const nombreLimpio = limpiarNombreVisible(p.nombre_cliente);
                      const pais = obtenerPaisLimpio(p);
                      const resumenPago = obtenerResumenPago(p);
                      const responsableCorto = obtenerNombreCortoAsesor(
                        obtenerNombreResponsable(p)
                      );
                      const etapaConfig = obtenerConfigEtapa(obtenerEtapaEfectivaId(p));
                      const prio = estiloPrioridad(p.prioridad);
                      const urgencia = clasificarUrgencia(p, fechasSeguimiento[p.id]);
                      const segFecha = obtenerFechaSeg(p);
                      const linkWA = generarEnlaceWhatsApp(
                        p.telefono,
                        construirMensajeWhatsAppTarjeta(p),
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
                          {esAdmin && (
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
                          )}
                          <td className="py-3 px-3">
                            <p className="font-bold text-slate-900 whitespace-nowrap">
                              {nombreLimpio}
                            </p>
                            {!p.expediente_completo && (
                              <span className="text-[10px] font-bold text-amber-700 whitespace-nowrap">
                                Expediente incompleto
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <BanderaPais
                              pais={pais}
                              tamano="sm"
                              mostrarNombre
                              className="text-xs font-semibold text-slate-700"
                            />
                          </td>
                          <td className="py-3 px-3 font-bold text-slate-700 text-center whitespace-nowrap tabular-nums">
                            {resumenPago.solicitantes > 0 ? resumenPago.solicitantes : '—'}
                          </td>
                          <td className="py-3 px-3 font-bold text-[#00006a] whitespace-nowrap tabular-nums">
                            {resumenPago.total > 0
                              ? formatearMonedaUSD(resumenPago.total)
                              : 'Por determinar'}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex bg-[#00006a]/[0.07] text-[#00006a] px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap">
                              {responsableCorto}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold border whitespace-nowrap ${etapaConfig.badgeClass}`}
                            >
                              {etapaConfig.corto}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${prio.clase}`}
                            >
                              {prio.etiqueta === 'Por determinar' ? 'Pendiente' : prio.etiqueta}
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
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
                                ? resumenPago.etiquetaEstado
                                : urgencia === 'nuevo'
                                ? 'Sin contactar'
                                : formatearFechaCorta(segFecha)}
                            </span>
                          </td>
                          <td
                            className="py-3 px-3 whitespace-nowrap"
                            onClick={(e) => {
                              e.stopPropagation();
                            }}
                          >
                            <div className="flex items-center justify-center gap-1.5">
                              {linkWA && (
                                <a
                                  href={linkWA}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center justify-center transition-colors"
                                  title="Enviar WhatsApp"
                                  aria-label="Enviar WhatsApp"
                                >
                                  <IconoWhatsApp className="w-4 h-4" />
                                </a>
                              )}
                              {linkTel && (
                                <a
                                  href={linkTel}
                                  className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center transition-colors"
                                  title="Llamar"
                                  aria-label="Llamar"
                                >
                                  <IconoTelefono className="w-4 h-4" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => setProspectoSeleccionado(p)}
                                className="w-8 h-8 rounded-lg bg-[#00006a]/10 text-[#00006a] hover:bg-[#00006a] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                title="Ver expediente"
                                aria-label="Ver expediente"
                              >
                                <IconoOjo className="w-4 h-4" />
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

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-600">
              <span className="tabular-nums">
                Mostrando {prospectosFiltrados.length === 0 ? 0 : inicioIndice + 1}–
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
                  <span className="px-3 py-1 bg-[#00006a] text-white rounded-lg font-bold tabular-nums">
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