import { useEffect, useState, type ReactNode, type SyntheticEvent } from 'react';
import { supabase } from './supabase';
import CompletarExpedienteModal from './CompletarExpedienteModal';
import BanderaPais from './BanderaPais';
import {
  abrirVistaPreviaPDF,
  descargarCotizacionPDF,
  generarEnlaceLlamada,
  generarEnlaceWhatsApp,
} from './herramientasCRM';
import {
  CATALOGO_SERVICIOS_ACF,
  DEPARTAMENTOS_GUATEMALA,
  ESTADOS_EEUU,
  ESTADOS_MEXICO,
  ETAPAS_COMERCIALES,
  OBJECIONES_PRINCIPALES,
  TARIFAS_ACF,
  calcularValorPotencial,
  clasificarUrgencia,
  esClienteContratado,
  estiloPrioridad,
  extraerFechaYYYYMMDD,
  formatearFechaCorta,
  formatearFechaHora,
  formatearMonedaUSD,
  limpiarNombreVisible,
  normalizarEstadoEEUU,
  normalizarEtapaId,
  obtenerConfigEtapa,
  obtenerFamiliaresDeProspecto,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerResumenPago,
  serializarFamiliaresTexto,
  type CotizacionGuardada,
  type FamiliarDetalle,
  type ProspectoCRM,
} from './tiposCRM';

interface Actividad {
  id: string;
  fecha_interaccion: string;
  tipo_interaccion: string;
  detalles: string;
  proximo_recontacto?: string | null;
  hora_recontacto?: string | null;
  resultado?: string | null;
  objecion_principal?: string | null;
  registrado_por?: string | null;
  canal_siguiente?: string | null;
  created_at?: string | null;
}

interface Props {
  prospecto: ProspectoCRM;
  nombreAsesor?: string;
  esAdmin?: boolean;
  onVolver: () => void;
  onActualizado: () => void;
}

const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUUIDValido(valor?: string | null): valor is string {
  return typeof valor === 'string' && REGEX_UUID.test(valor.trim());
}

function esPaqueteMenores(paqueteFam?: string | null): boolean {
  const p = (paqueteFam || '').toLowerCase();
  return p.includes('básico') || p.includes('basico') || p.includes('menor');
}

function esMenorDe55(edad?: string | null, paqueteFam?: string | null): boolean {
  const edadNum = Number(edad);
  if (edad && !Number.isNaN(edadNum) && edadNum > 0) {
    return edadNum < 55;
  }
  return esPaqueteMenores(paqueteFam);
}

function obtenerPrecioBaseFamiliar(f: FamiliarDetalle): number {
  if (esMenorDe55(f.edad, f.paquete)) {
    const val = Number(f.precio_usd);
    if (!Number.isNaN(val) && val > 0) return val;
    return TARIFAS_ACF.PRECIO_PAQUETE_BASICO;
  }
  return TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
}

function formatearUSDConDecimales(monto: number): string {
  return `$${monto.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USD`;
}

function badgeResultadoActividad(resultado?: string | null): string {
  const r = (resultado || '').toLowerCase();
  if (r.includes('cotiz')) return 'bg-blue-50 text-[#00006a] border-blue-200';
  if (
    r.includes('contact') ||
    r.includes('asesor') ||
    r.includes('interes') ||
    r.includes('pago')
  ) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (r.includes('no interes')) return 'bg-red-50 text-[#fa0101] border-red-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function IconoSeccion({ children }: { children: ReactNode }) {
  return (
    <span className="w-7 h-7 rounded-lg bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
      {children}
    </span>
  );
}

const IconoUsuarioSolido = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2.25c-4.2 0-7.75 2.18-7.75 4.88 0 .62.5 1.12 1.12 1.12h13.26c.62 0 1.12-.5 1.12-1.12 0-2.7-3.55-4.88-7.75-4.88Z" />
  </svg>
);

const IconoPortafolioSolido = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M9.5 4A2.5 2.5 0 0 0 7 6.5V7H5a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3v-8a3 3 0 0 0-3-3h-2v-.5A2.5 2.5 0 0 0 14.5 4h-5ZM9 6.5a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5V7H9v-.5Zm-.25 4.25a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 .75-.75Zm6.5 0a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-1.5 0v-3a.75.75 0 0 1 .75-.75Z"
    />
  </svg>
);

const IconoGraficaBarras = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="13" width="4" height="7" rx="1.2" />
    <rect x="10" y="9" width="4" height="11" rx="1.2" />
    <rect x="16" y="4.5" width="4" height="15.5" rx="1.2" />
  </svg>
);

const IconoCalendario = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path strokeLinecap="round" d="M8 2.5v4M16 2.5v4M3 9.5h18" />
  </svg>
);

const IconoGrupoPersonas = ({ className = 'w-4 h-4' }: { className?: string }) => (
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

const IconoBolsaDinero = ({ className = 'w-4 h-4' }: { className?: string }) => (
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

const IconoWhatsApp = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.3-1.65a11.86 11.86 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42Zm-8.46 18.33h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.85 9.85 0 0 1-1.52-5.27c0-5.46 4.45-9.91 9.92-9.91 2.65 0 5.14 1.03 7.01 2.91a9.85 9.85 0 0 1 2.9 7.01c0 5.47-4.45 9.88-9.92 9.88Zm5.44-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
  </svg>
);

const IconoTelefono = ({ className = 'w-4 h-4' }: { className?: string }) => (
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
      d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z"
    />
  </svg>
);

const IconoEditar = ({ className = 'w-4 h-4' }: { className?: string }) => (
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
      d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z"
    />
  </svg>
);

const IconoReloj = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5v4.75l3 1.75" />
  </svg>
);

const IconoDocumento = ({ className = 'w-4 h-4' }: { className?: string }) => (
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
      d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
    />
  </svg>
);

const IconoOjo = ({ className = 'w-4 h-4' }: { className?: string }) => (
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
      d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
    />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
  </svg>
);

const IconoDescargar = ({ className = 'w-4 h-4' }: { className?: string }) => (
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
      d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
    />
  </svg>
);

export default function DetalleProspecto({
  prospecto,
  nombreAsesor,
  esAdmin = true,
  onVolver,
  onActualizado,
}: Props) {
  const [pestana, setPestana] = useState<'general' | 'familiares' | 'historial' | 'ventas'>(
    'general'
  );
  const [datosLocales, setDatosLocales] = useState<ProspectoCRM>(prospecto);
  const [modalExpedienteAbierto, setModalExpedienteAbierto] = useState(false);
  const [telefonoCopiado, setTelefonoCopiado] = useState(false);

  const [etapa, setEtapa] = useState(
    esClienteContratado(prospecto) ? 'Primer_Pago' : normalizarEtapaId(prospecto.estado)
  );
  const [resultadoAcercamiento, setResultadoAcercamiento] = useState('Sin contactar');
  const [prioridad, setPrioridad] = useState(prospecto.prioridad || 'Por determinar');
  const [objecion, setObjecion] = useState(prospecto.objecion_principal || 'Por determinar');
  const [guardandoAvance, setGuardandoAvance] = useState(false);
  const [mensajeAvance, setMensajeAvance] = useState<{
    tipo: 'exito' | 'error';
    texto: string;
  } | null>(null);

  // Formulario de familiares (con precio editable y opción de pasaporte para menores de 55)
  const [mostrandoFormFamiliar, setMostrandoFormFamiliar] = useState(false);
  const [familiarEditandoId, setFamiliarEditandoId] = useState<string | null>(null);
  const [famParentesco, setFamParentesco] = useState('Mamá');
  const [famNombres, setFamNombres] = useState('');
  const [famApellidos, setFamApellidos] = useState('');
  const [famPais, setFamPais] = useState<'México' | 'Guatemala'>('México');
  const [famEstado, setFamEstado] = useState(ESTADOS_MEXICO[0]);
  const [famEdad, setFamEdad] = useState('');
  const [famDestino, setFamDestino] = useState(normalizarEstadoEEUU(prospecto.titular_estado_eeuu));
  const [famVisaAntes, setFamVisaAntes] = useState('Por confirmar');
  const [famPasaporte, setFamPasaporte] = useState('Por confirmar');
  const [famEstadoEeuuAntes, setFamEstadoEeuuAntes] = useState('Por confirmar');
  const [famAcompanamiento, setFamAcompanamiento] = useState('Por confirmar');
  const [famPaquete, setFamPaquete] = useState('Completo');
  const [famPrecioUsd, setFamPrecioUsd] = useState<string>(
    String(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO)
  );
  const [famIncluirPasaporte, setFamIncluirPasaporte] = useState(false);
  const [guardandoFamiliar, setGuardandoFamiliar] = useState(false);

  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [cargandoActividades, setCargandoActividades] = useState(true);
  const [mostrandoFormActividad, setMostrandoFormActividad] = useState(false);
  const [filtroTipoAct, setFiltroTipoAct] = useState('Todas');
  const [filtroResAct, setFiltroResAct] = useState('Todos');
  const [ordenAct, setOrdenAct] = useState<'recientes' | 'antiguas'>('recientes');

  const [actCanal, setActCanal] = useState('Llamada');
  const [actResultado, setActResultado] = useState('Contactado');
  const [actObjecion, setActObjecion] = useState('Por determinar');
  const [actDetalles, setActDetalles] = useState('');
  const [actProximaAccion, setActProximaAccion] = useState('Llamada de seguimiento');
  const [actFechaSeg, setActFechaSeg] = useState('');
  const [actHoraSeg, setActHoraSeg] = useState('17:00');
  const [actCanalSig, setActCanalSig] = useState('Llamada');
  const [guardandoActividad, setGuardandoActividad] = useState(false);

  // Cotización
  const [tipoCotizacion, setTipoCotizacion] = useState<'unico' | 'varios'>('unico');
  const [servicioSeleccionado, setServicioSeleccionado] = useState<string>(
    CATALOGO_SERVICIOS_ACF[0].nombre
  );
  const [precioUnicoMenores, setPrecioUnicoMenores] = useState<string>(
    String(TARIFAS_ACF.PRECIO_PAQUETE_BASICO)
  );
  const [incluirPasaporteUnico, setIncluirPasaporteUnico] = useState(false);
  const [serviciosPorSolicitante, setServiciosPorSolicitante] = useState<Record<string, string>>(
    {}
  );
  const [preciosEditablesCot, setPreciosEditablesCot] = useState<Record<string, number>>({});
  const [incluirPasaportePorSol, setIncluirPasaportePorSol] = useState<Record<string, boolean>>({});
  const [idsIncluidos, setIdsIncluidos] = useState<string[]>([]);
  const [estadoContratacion, setEstadoContratacion] = useState(
    prospecto.estado_contratacion || 'Pendiente de contratación'
  );
  const [pagosConfirmadosInput, setPagosConfirmadosInput] = useState('0');
  const [mostrandoHistorialCot, setMostrandoHistorialCot] = useState(false);
  const [guardandoCotizacion, setGuardandoCotizacion] = useState(false);
  const [mensajeCotizacion, setMensajeCotizacion] = useState<{
    tipo: 'exito' | 'error';
    texto: string;
  } | null>(null);
  const [procesandoPDF, setProcesandoPDF] = useState<'descarga' | 'preview' | null>(null);

  const obtenerUuidRegistrador = async (): Promise<string | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uidSesion = session?.user?.id;
    if (esUUIDValido(uidSesion)) return uidSesion.trim();
    const vendId = datosLocales.vendedor_id;
    if (esUUIDValido(vendId)) return vendId.trim();
    return null;
  };

  const cargarBitacora = async (idProspecto: string) => {
    try {
      setCargandoActividades(true);
      const { data } = await supabase
        .from('actividades')
        .select('*')
        .eq('prospecto_id', idProspecto)
        .order('fecha_interaccion', { ascending: false })
        .order('created_at', { ascending: false });
      if (data) setActividades(data as Actividad[]);
    } finally {
      setCargandoActividades(false);
    }
  };

  useEffect(() => {
    setDatosLocales(prospecto);
    const etapaIni = esClienteContratado(prospecto)
      ? 'Primer_Pago'
      : prospecto.estado === 'No_Interesado'
      ? 'No_Interesado'
      : normalizarEtapaId(prospecto.estado);
    setEtapa(etapaIni);
    setPrioridad(prospecto.prioridad || 'Por determinar');
    setObjecion(prospecto.objecion_principal || 'Por determinar');
    setFamDestino(normalizarEstadoEEUU(prospecto.titular_estado_eeuu));

    const pagoIni = obtenerResumenPago(prospecto);
    setEstadoContratacion(
      prospecto.estado_contratacion ||
        (pagoIni.pagado > 0 ? 'Pago inicial confirmado' : 'Pendiente de contratación')
    );
    setPagosConfirmadosInput(String(pagoIni.pagado));
    setMensajeAvance(null);
    setMensajeCotizacion(null);

    const fams = obtenerFamiliaresDeProspecto(prospecto);
    const activosIds = fams
      .filter((f) => f.estado_contratacion !== 'No continúa')
      .map((f) => f.id);
    setIdsIncluidos(activosIds);

    const mapaServ: Record<string, string> = {};
    const mapaPrecios: Record<string, number> = {};
    const mapaPasaporte: Record<string, boolean> = {};

    fams.forEach((f) => {
      const menor = esMenorDe55(f.edad, f.paquete);
      mapaServ[f.id] = menor
        ? CATALOGO_SERVICIOS_ACF[1].nombre
        : CATALOGO_SERVICIOS_ACF[0].nombre;
      mapaPrecios[f.id] = obtenerPrecioBaseFamiliar(f);
      mapaPasaporte[f.id] = menor
        ? Boolean(f.incluir_pasaporte || f.servicio === 'Ambas')
        : true;
    });
    setServiciosPorSolicitante(mapaServ);
    setPreciosEditablesCot(mapaPrecios);
    setIncluirPasaportePorSol(mapaPasaporte);

    const esMenoresGlobal = esPaqueteMenores(prospecto.tipo_paquete);
    setServicioSeleccionado(
      esMenoresGlobal ? CATALOGO_SERVICIOS_ACF[1].nombre : CATALOGO_SERVICIOS_ACF[0].nombre
    );

    const primerMenor = fams.find((f) => esMenorDe55(f.edad, f.paquete));
    setPrecioUnicoMenores(
      String(
        primerMenor ? obtenerPrecioBaseFamiliar(primerMenor) : TARIFAS_ACF.PRECIO_PAQUETE_BASICO
      )
    );
    setIncluirPasaporteUnico(
      Boolean(
        primerMenor
          ? primerMenor.incluir_pasaporte || primerMenor.servicio === 'Ambas'
          : prospecto.tipo_tramite === 'Ambas'
      )
    );

    void cargarBitacora(prospecto.id);
  }, [prospecto]);

  const nombreTitularLimpio = limpiarNombreVisible(datosLocales.nombre_cliente);
  const primerNombreTitular = nombreTitularLimpio.split(/\s+/)[0] || nombreTitularLimpio;
  const estadoEeuuNormalizado = normalizarEstadoEEUU(datosLocales.titular_estado_eeuu);
  const familiares = obtenerFamiliaresDeProspecto(datosLocales);
  const familiaresActivos = familiares.filter((f) => f.estado_contratacion !== 'No continúa');
  const paisPrincipal = obtenerPaisLimpio(datosLocales);
  const esCliente = esClienteContratado(datosLocales);
  const soloLecturaVendedor = !esAdmin && esCliente;
  const prioEstilo = estiloPrioridad(datosLocales.prioridad);
  const etapaEfectivaId = esCliente ? 'Primer_Pago' : normalizarEtapaId(datosLocales.estado);
  const etapaActualConfig = obtenerConfigEtapa(etapaEfectivaId);
  const valorPotencial = calcularValorPotencial(datosLocales);
  const resumenPagoActual = obtenerResumenPago(datosLocales);

  const ultimaActividad = actividades[0] || null;
  const fechaUltimoContacto =
    datosLocales.ultimo_contacto || ultimaActividad?.fecha_interaccion || null;
  const actividadConSeguimiento = actividades.find((a) => Boolean(a.proximo_recontacto)) || null;
  const fechaProximoSeg =
    datosLocales.proximo_seguimiento || actividadConSeguimiento?.proximo_recontacto || null;
  const horaProximoSeg = actividadConSeguimiento?.hora_recontacto || null;
  const urgenciaActual = clasificarUrgencia(datosLocales, fechaProximoSeg);

  const textoServicioWA =
    datosLocales.tipo_tramite === 'Ambas'
      ? 'trámite de Visa de Turista y Pasaporte'
      : 'trámite de Visa de Turista';

  const cuerpoWADirecto = esCliente
    ? `Nos ponemos en contacto para dar seguimiento a su expediente activo de *${textoServicioWA}* y mantenerle al tanto de los siguientes pasos de su proceso. 📋\n\n` +
      `💬 Si tiene alguna duda o desea compartirnos algún dato adicional, puede respondernos por este medio.`
    : !datosLocales.expediente_completo
    ? `Gracias por su interés en nuestro servicio de *${textoServicioWA}*. 📋\n\n` +
      `Con gusto le brindamos toda la información sobre requisitos, acompañamiento y costos. ¿Para cuántas personas sería el trámite o le gustaría agendar una breve llamada? 📞`
    : datosLocales.tipo_modelo === 'familiar_usa'
    ? `Nos ponemos en contacto para dar seguimiento al *${textoServicioWA}* de su familia y confirmar si tiene alguna duda sobre el proceso, requisitos o pasos para iniciar. 📋\n\n` +
      `📅 ¿Le gustaría que coordinemos una breve llamada o le enviemos su cotización por este medio?`
    : `Nos ponemos en contacto para dar seguimiento a su *${textoServicioWA}* y confirmar si tiene alguna duda sobre el proceso, requisitos o pasos para iniciar. 📋\n\n` +
      `📅 ¿Le gustaría que coordinemos una breve llamada o le enviemos su cotización por este medio?`;

  const mensajeWADirecto =
    `👋 Hola ${primerNombreTitular}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
    `${cuerpoWADirecto}\n\n` +
    `🤝 Estamos a sus órdenes para acompañarle durante este proceso.\n\n` +
    `❤️ *Amor Cruzando Fronteras*\n` +
    `_Uniendo familias más allá de las fronteras._ ✈️`;

  const linkWADirecto = generarEnlaceWhatsApp(
    datosLocales.telefono,
    mensajeWADirecto,
    datosLocales.nacionalidad
  );
  const linkLlamada = generarEnlaceLlamada(datosLocales.telefono);

  const copiarTelefono = () => {
    if (!datosLocales.telefono) return;
    void navigator.clipboard.writeText(datosLocales.telefono);
    setTelefonoCopiado(true);
    setTimeout(() => setTelefonoCopiado(false), 2000);
  };

  const catalogoActual =
    CATALOGO_SERVICIOS_ACF.find((c) => c.nombre === servicioSeleccionado) ||
    CATALOGO_SERVICIOS_ACF[0];
  const servicioUnicoEsMenores = catalogoActual.paquete === 'Menores55';

  const solicitantesCotizados = familiaresActivos.filter((f) => idsIncluidos.includes(f.id));
  const listaCotizados =
    solicitantesCotizados.length > 0 ? solicitantesCotizados : familiaresActivos;
  const numCotizados = listaCotizados.length;

  const esPrecioEditableEnCotizacion = (f: FamiliarDetalle): boolean => {
    if (tipoCotizacion === 'unico') {
      return servicioUnicoEsMenores || esMenorDe55(f.edad, f.paquete);
    }
    const nombreServ = serviciosPorSolicitante[f.id] || CATALOGO_SERVICIOS_ACF[0].nombre;
    const cat =
      CATALOGO_SERVICIOS_ACF.find((c) => c.nombre === nombreServ) || CATALOGO_SERVICIOS_ACF[0];
    return cat.paquete === 'Menores55';
  };

  const incluyePasaporteSolicitante = (f: FamiliarDetalle): boolean => {
    if (!esPrecioEditableEnCotizacion(f)) return true; // Adultos 55+ siempre incluye pasaporte si no tiene
    if (incluirPasaportePorSol[f.id] !== undefined) return incluirPasaportePorSol[f.id];
    return tipoCotizacion === 'unico'
      ? incluirPasaporteUnico
      : Boolean(f.incluir_pasaporte || f.servicio === 'Ambas');
  };

  const obtenerPrecioSolicitante = (f: FamiliarDetalle): number => {
    if (esPrecioEditableEnCotizacion(f)) {
      const custom = preciosEditablesCot[f.id];
      if (custom !== undefined && !Number.isNaN(custom)) return Math.max(0, custom);
      return tipoCotizacion === 'unico' && servicioUnicoEsMenores
        ? Math.max(0, Number(precioUnicoMenores) || 0)
        : obtenerPrecioBaseFamiliar(f);
    }
    return TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;
  };

  const handleCambioServicioUnico = (nuevoNombre: string) => {
    setServicioSeleccionado(nuevoNombre);
    const esMenores = nuevoNombre === CATALOGO_SERVICIOS_ACF[1].nombre;
    if (esMenores) {
      const montoBase = Math.max(0, Number(precioUnicoMenores) || TARIFAS_ACF.PRECIO_PAQUETE_BASICO);
      const nuevosPrecios: Record<string, number> = { ...preciosEditablesCot };
      familiares.forEach((f) => {
        if (
          nuevosPrecios[f.id] === undefined ||
          nuevosPrecios[f.id] === TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO
        ) {
          nuevosPrecios[f.id] = montoBase;
        }
      });
      setPreciosEditablesCot(nuevosPrecios);
    }
  };

  const handleCambioPrecioUnicoMenores = (valorStr: string) => {
    setPrecioUnicoMenores(valorStr);
    const num = Math.max(0, Number(valorStr) || 0);
    setPreciosEditablesCot((prev) => {
      const next = { ...prev };
      familiares.forEach((f) => {
        if (esPrecioEditableEnCotizacion(f)) {
          next[f.id] = num;
        }
      });
      return next;
    });
  };

  const handleTogglePasaporteUnico = (checked: boolean) => {
    setIncluirPasaporteUnico(checked);
    setIncluirPasaportePorSol((prev) => {
      const next = { ...prev };
      familiares.forEach((f) => {
        if (esPrecioEditableEnCotizacion(f)) {
          next[f.id] = checked;
        }
      });
      return next;
    });
  };

  const valorPropuestaUSD = listaCotizados.reduce(
    (acum, f) => acum + obtenerPrecioSolicitante(f),
    0
  );
  const pagoInicialRequeridoUSD = numCotizados * TARIFAS_ACF.PAGO_INICIAL_POR_PERSONA;
  const montoGestionRequeridoUSD = numCotizados * TARIFAS_ACF.MONTO_GESTION_POR_PERSONA;
  const pagosConfirmadosNum = Math.max(0, Number(pagosConfirmadosInput) || 0);
  const saldoPendienteUSD = Math.max(0, valorPropuestaUSD - pagosConfirmadosNum);
  const comisionPotencialUSD = numCotizados * TARIFAS_ACF.COMISION_POR_PERSONA;

  const resumenTrackerCotizacion = obtenerResumenPago(
    datosLocales,
    pagosConfirmadosNum,
    numCotizados,
    valorPropuestaUSD
  );

  const referenciaPDF = `ACF-${datosLocales.id.slice(0, 6).toUpperCase()}`;
  const historialCotizaciones: CotizacionGuardada[] = Array.isArray(datosLocales.cotizaciones)
    ? datosLocales.cotizaciones
    : [];
  const estadoCotizacionBadge =
    historialCotizaciones.length > 0 ? historialCotizaciones[0].estado : 'Borrador';

  const hayPreciosPersonalizados = listaCotizados.some((f) => esPrecioEditableEnCotizacion(f));

  const personasParaPDF =
    listaCotizados.length > 0
      ? listaCotizados.map((f) => {
          const nombre = limpiarNombreVisible(`${f.nombres} ${f.apellidos}`.trim());
          const base = `${f.parentesco}: ${nombre}`;
          const monto = obtenerPrecioSolicitante(f);
          const esEditable = esPrecioEditableEnCotizacion(f);
          const conPasaporte = incluyePasaporteSolicitante(f);
          const etiquetaPasaporte = esEditable
            ? conPasaporte
              ? ' · Incluye pasaporte'
              : ' · Solo visa'
            : ' · Pasaporte incluido si no tiene';

          if (tipoCotizacion === 'varios' || hayPreciosPersonalizados) {
            const etiquetaPaquete = esEditable ? 'Menores de 55' : 'Adultos 55+';
            return `${base} — ${etiquetaPaquete}${etiquetaPasaporte} (${formatearMonedaUSD(
              monto
            )})`;
          }
          return base;
        })
      : [nombreTitularLimpio];

  const servicioResumenPDF =
    tipoCotizacion === 'varios'
      ? 'Paquete completo · Cotización por solicitante'
      : servicioUnicoEsMenores
      ? `Paquete completo · Menores de 55${
          incluirPasaporteUnico ? ' (incluye pasaporte si no tiene)' : ' (solo visa)'
        }`
      : 'Paquete completo · Adultos 55+ (pasaporte incluido si no tiene)';

  const datosPDF = {
    idReferencia: referenciaPDF,
    nombreCliente: nombreTitularLimpio,
    telefono: datosLocales.telefono,
    servicio: servicioResumenPDF,
    personasIncluidas: personasParaPDF,
    precioPorPersona:
      numCotizados > 0 ? valorPropuestaUSD / numCotizados : catalogoActual.precio,
    pagoInicial: pagoInicialRequeridoUSD,
    montoGestion: montoGestionRequeridoUSD,
    pagosConfirmados: pagosConfirmadosNum,
    condiciones:
      'Adultos 55+: $2,200 USD por persona (pasaporte incluido si no tiene). Menores de 55: tarifa personalizada (pasaporte opcional si aún no cuenta con él). $150 para apartar y $600 para iniciar trámite por persona. Liquidación: una semana antes de la cita consular.',
    asesor: nombreAsesor || datosLocales.vendedor_nombre || 'Equipo ACF',
  };

  const etiquetaSolicitantesWA =
    numCotizados > 0
      ? ` (${numCotizados} ${numCotizados === 1 ? 'solicitante' : 'solicitantes'})`
      : '';

  const linkWACotizacion = generarEnlaceWhatsApp(
    datosLocales.telefono,
    `👋 Hola, le saludamos de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Hemos preparado su cotización correspondiente al servicio de *${servicioResumenPDF}*${etiquetaSolicitantesWA}. 👥\n\n` +
      `💰 *Total de servicios:* ${formatearUSDConDecimales(valorPropuestaUSD)}\n` +
      `💵 *Pago inicial / apartado:* ${formatearUSDConDecimales(pagoInicialRequeridoUSD)}\n` +
      `📋 *Inicio de trámite:* ${formatearUSDConDecimales(montoGestionRequeridoUSD)}\n\n` +
      `📄 *Referencia:* ${referenciaPDF}\n\n` +
      `📎 Enseguida le compartiremos el documento PDF con todos los detalles de su cotización.\n\n` +
      `🤝 Estamos a sus órdenes para resolver sus dudas y acompañarle durante este proceso.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`,
    datosLocales.nacionalidad
  );

  const cambiarEtapaRapida = async (nuevaEtapaId: string) => {
    if (soloLecturaVendedor) return;
    setEtapa(nuevaEtapaId);
    setMensajeAvance(null);
    setGuardandoAvance(true);
    try {
      const esVentaConcretada = nuevaEtapaId === 'Primer_Pago';
      const payload: Record<string, unknown> = { estado: nuevaEtapaId };

      if (esVentaConcretada) {
        payload.estatus_pago = 'Abono_Inicial';
        payload.estado_contratacion = 'Pago inicial confirmado';
        if ((Number(datosLocales.pagos_confirmados) || 0) === 0 && pagoInicialRequeridoUSD > 0) {
          payload.pagos_confirmados = pagoInicialRequeridoUSD;
        }
      }

      const { error } = await supabase.from('prospectos').update(payload).eq('id', datosLocales.id);
      if (error) throw error;

      const pagoActualizado =
        esVentaConcretada &&
        (Number(datosLocales.pagos_confirmados) || 0) === 0 &&
        pagoInicialRequeridoUSD > 0
          ? pagoInicialRequeridoUSD
          : datosLocales.pagos_confirmados;

      setDatosLocales((prev) => ({
        ...prev,
        estado: nuevaEtapaId,
        estatus_pago: esVentaConcretada ? 'Abono_Inicial' : prev.estatus_pago,
        estado_contratacion: esVentaConcretada
          ? 'Pago inicial confirmado'
          : prev.estado_contratacion,
        pagos_confirmados: pagoActualizado,
      }));
      if (esVentaConcretada && pagoActualizado) {
        setPagosConfirmadosInput(String(pagoActualizado));
      }

      onActualizado();
      setMensajeAvance({
        tipo: 'exito',
        texto: `Etapa actualizada a "${obtenerConfigEtapa(nuevaEtapaId).titulo}".`,
      });
    } catch (error: unknown) {
      setMensajeAvance({
        tipo: 'error',
        texto: `No se pudo cambiar la etapa: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setGuardandoAvance(false);
    }
  };

  const guardarAvanceComercial = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (soloLecturaVendedor) return;
    setMensajeAvance(null);
    setGuardandoAvance(true);

    try {
      const esVentaConcretada = etapa === 'Primer_Pago';
      const payload: Record<string, unknown> = {
        estado: etapa,
        prioridad,
        objecion_principal: objecion,
      };

      if (esVentaConcretada) {
        payload.estatus_pago = 'Abono_Inicial';
        payload.estado_contratacion = 'Pago inicial confirmado';
        if ((Number(datosLocales.pagos_confirmados) || 0) === 0 && pagoInicialRequeridoUSD > 0) {
          payload.pagos_confirmados = pagoInicialRequeridoUSD;
        }
      }

      const { error } = await supabase
        .from('prospectos')
        .update(payload)
        .eq('id', datosLocales.id);
      if (error) throw error;

      if (resultadoAcercamiento !== 'Sin contactar') {
        const registradorUuid = await obtenerUuidRegistrador();
        const payloadAct: Record<string, unknown> = {
          prospecto_id: datosLocales.id,
          tipo_interaccion: 'Actualización comercial',
          fecha_interaccion: obtenerHoyLocalISO(),
          detalles: `Etapa actualizada a ${
            etapa === 'No_Interesado' ? 'No interesado' : obtenerConfigEtapa(etapa).titulo
          }. Prioridad: ${prioridad}.`,
          resultado: resultadoAcercamiento,
          objecion_principal: objecion !== 'Por determinar' ? objecion : null,
        };
        if (registradorUuid) {
          payloadAct.registrado_por = registradorUuid;
        }
        const { error: actErr } = await supabase.from('actividades').insert([payloadAct]);
        if (actErr) throw actErr;
      }

      const pagoActualizado =
        esVentaConcretada &&
        (Number(datosLocales.pagos_confirmados) || 0) === 0 &&
        pagoInicialRequeridoUSD > 0
          ? pagoInicialRequeridoUSD
          : datosLocales.pagos_confirmados;

      setDatosLocales((prev) => ({
        ...prev,
        estado: etapa,
        prioridad,
        objecion_principal: objecion,
        estatus_pago: esVentaConcretada ? 'Abono_Inicial' : prev.estatus_pago,
        estado_contratacion: esVentaConcretada
          ? 'Pago inicial confirmado'
          : prev.estado_contratacion,
        pagos_confirmados: pagoActualizado,
      }));
      if (esVentaConcretada && pagoActualizado) {
        setPagosConfirmadosInput(String(pagoActualizado));
      }

      await cargarBitacora(datosLocales.id);
      onActualizado();
      setMensajeAvance({
        tipo: 'exito',
        texto: esVentaConcretada
          ? '¡Venta concretada! El prospecto pasó a Cliente con pago inicial confirmado.'
          : 'Avance comercial guardado correctamente.',
      });
    } catch (error: unknown) {
      setMensajeAvance({
        tipo: 'error',
        texto: `Error al guardar: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setGuardandoAvance(false);
    }
  };

  const abrirNuevoFamiliar = () => {
    if (soloLecturaVendedor) return;
    setFamiliarEditandoId(null);
    setFamParentesco('Mamá');
    setFamNombres('');
    setFamApellidos('');
    const paisDef: 'México' | 'Guatemala' = paisPrincipal === 'Guatemala' ? 'Guatemala' : 'México';
    setFamPais(paisDef);
    setFamEstado(paisDef === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA[0] : ESTADOS_MEXICO[0]);
    setFamEdad('');
    setFamDestino(estadoEeuuNormalizado);
    setFamVisaAntes('Por confirmar');
    setFamPasaporte('Por confirmar');
    setFamEstadoEeuuAntes('Por confirmar');
    setFamAcompanamiento('Por confirmar');
    setFamPaquete('Completo');
    setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO));
    setFamIncluirPasaporte(false);
    setMostrandoFormFamiliar(true);
  };

  const abrirEditarFamiliar = (f: FamiliarDetalle) => {
    if (soloLecturaVendedor) return;
    const menor = esMenorDe55(f.edad, f.paquete);
    setFamiliarEditandoId(f.id);
    setFamParentesco(f.parentesco || 'Familiar');
    setFamNombres(limpiarNombreVisible(f.nombres));
    setFamApellidos(limpiarNombreVisible(f.apellidos));
    setFamPais(f.pais === 'Guatemala' ? 'Guatemala' : 'México');
    setFamEstado(f.estado || ESTADOS_MEXICO[0]);
    setFamEdad(f.edad || '');
    setFamDestino(normalizarEstadoEEUU(f.destino_eeuu) || estadoEeuuNormalizado);
    setFamVisaAntes(f.solicito_visa_antes || 'Por confirmar');
    setFamPasaporte(f.cuenta_pasaporte || 'Por confirmar');
    setFamEstadoEeuuAntes(f.estado_en_eeuu_antes || 'Por confirmar');
    setFamAcompanamiento(f.acompanamiento_especial || 'Por confirmar');
    setFamPaquete(menor ? 'Menores55' : 'Completo');
    setFamPrecioUsd(String(obtenerPrecioBaseFamiliar(f)));
    setFamIncluirPasaporte(menor ? Boolean(f.incluir_pasaporte || f.servicio === 'Ambas') : true);
    setMostrandoFormFamiliar(true);
  };

  const handleCambioEdadFormFam = (valorEdad: string) => {
    setFamEdad(valorEdad);
    const edadNum = Number(valorEdad.trim());
    if (valorEdad.trim() && !Number.isNaN(edadNum) && edadNum > 0) {
      if (edadNum >= 55) {
        setFamPaquete('Completo');
        setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO));
        setFamIncluirPasaporte(true);
      } else {
        setFamPaquete('Menores55');
        const actual = Number(famPrecioUsd);
        if (Number.isNaN(actual) || actual === TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO) {
          setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_BASICO));
        }
      }
    }
  };

  const handleCambioPaqueteFormFam = (nuevoPaquete: string) => {
    setFamPaquete(nuevoPaquete);
    const edadNum = Number(famEdad.trim());
    if (famEdad.trim() && !Number.isNaN(edadNum) && edadNum >= 55) {
      setFamPaquete('Completo');
      setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO));
      setFamIncluirPasaporte(true);
      return;
    }
    if (esPaqueteMenores(nuevoPaquete)) {
      const actual = Number(famPrecioUsd);
      if (Number.isNaN(actual) || actual === TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO) {
        setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_BASICO));
      }
    } else {
      setFamPrecioUsd(String(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO));
      setFamIncluirPasaporte(true);
    }
  };

  const formFamPrecioEditable = esMenorDe55(famEdad, famPaquete);

  const persistirListaFamiliares = async (nuevaLista: FamiliarDetalle[]) => {
    if (soloLecturaVendedor) return;
    setGuardandoFamiliar(true);
    try {
      const activos = nuevaLista.filter((f) => f.estado_contratacion !== 'No continúa');
      const nuevoValor = activos.reduce((acc, f) => acc + obtenerPrecioBaseFamiliar(f), 0);
      const primer = nuevaLista[0];

      const { error } = await supabase
        .from('prospectos')
        .update({
          familiares_detalle: nuevaLista,
          familiar_nombre: serializarFamiliaresTexto(nuevaLista),
          familiar_pais: primer ? primer.pais : datosLocales.familiar_pais,
          familiar_estado: primer ? primer.estado : datosLocales.familiar_estado,
          valor_potencial: nuevoValor,
          expediente_completo: nuevaLista.length > 0 ? true : datosLocales.expediente_completo,
        })
        .eq('id', datosLocales.id);

      if (error) throw error;

      setDatosLocales((prev) => ({
        ...prev,
        familiares_detalle: nuevaLista,
        familiar_nombre: serializarFamiliaresTexto(nuevaLista),
        familiar_pais: primer ? primer.pais : prev.familiar_pais,
        familiar_estado: primer ? primer.estado : prev.familiar_estado,
        valor_potencial: nuevoValor,
        expediente_completo: nuevaLista.length > 0 ? true : prev.expediente_completo,
      }));
      setIdsIncluidos(activos.map((f) => f.id));

      const nuevoMapaPrecios: Record<string, number> = {};
      const nuevoMapaPasaporte: Record<string, boolean> = {};
      const nuevoMapaServ: Record<string, string> = {};
      nuevaLista.forEach((f) => {
        const menor = esMenorDe55(f.edad, f.paquete);
        nuevoMapaPrecios[f.id] = obtenerPrecioBaseFamiliar(f);
        nuevoMapaPasaporte[f.id] = menor
          ? Boolean(f.incluir_pasaporte || f.servicio === 'Ambas')
          : true;
        nuevoMapaServ[f.id] = menor
          ? CATALOGO_SERVICIOS_ACF[1].nombre
          : CATALOGO_SERVICIOS_ACF[0].nombre;
      });
      setPreciosEditablesCot(nuevoMapaPrecios);
      setIncluirPasaportePorSol(nuevoMapaPasaporte);
      setServiciosPorSolicitante(nuevoMapaServ);

      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo actualizar los familiares: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoFamiliar(false);
    }
  };

  const guardarFamiliar = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (soloLecturaVendedor || !famNombres.trim() || !famApellidos.trim()) return;

    const esEditable = esMenorDe55(famEdad, famPaquete);
    const precioFinal = esEditable
      ? Math.max(0, Number(famPrecioUsd) || 0)
      : TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;
    const incluyePasaporteFinal = esEditable ? famIncluirPasaporte : true;

    const nuevoObjeto: FamiliarDetalle = {
      id: familiarEditandoId || `fam-${Date.now()}`,
      parentesco: famParentesco,
      nombres: limpiarNombreVisible(famNombres.trim()),
      apellidos: limpiarNombreVisible(famApellidos.trim()),
      pais: famPais,
      estado: famEstado,
      edad: famEdad.trim(),
      destino_eeuu: normalizarEstadoEEUU(famDestino),
      solicito_visa_antes: famVisaAntes,
      cuenta_pasaporte: famPasaporte,
      estado_en_eeuu_antes: famEstadoEeuuAntes,
      acompanamiento_especial: famAcompanamiento,
      estado_contratacion: familiarEditandoId
        ? familiares.find((f) => f.id === familiarEditandoId)?.estado_contratacion || 'Pendiente'
        : 'Interesado',
      servicio: esEditable
        ? incluyePasaporteFinal
          ? 'Ambas'
          : 'Visa de Turista'
        : 'Visa de Turista',
      paquete: esEditable ? 'Menores55' : 'Completo',
      precio_usd: precioFinal,
      incluir_pasaporte: incluyePasaporteFinal,
    };

    const nuevaLista = familiarEditandoId
      ? familiares.map((f) => (f.id === familiarEditandoId ? nuevoObjeto : f))
      : [...familiares, nuevoObjeto];

    await persistirListaFamiliares(nuevaLista);
    setMostrandoFormFamiliar(false);
    setFamiliarEditandoId(null);
  };

  const cambiarEstatusFamiliar = async (
    idFam: string,
    nuevoEstado: FamiliarDetalle['estado_contratacion']
  ) => {
    if (soloLecturaVendedor) return;
    const nuevaLista = familiares.map((f) =>
      f.id === idFam ? { ...f, estado_contratacion: nuevoEstado } : f
    );
    await persistirListaFamiliares(nuevaLista);
  };

  const guardarActividad = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!actDetalles.trim() && !actFechaSeg) {
      alert('Escribe los acuerdos del contacto o selecciona una fecha de seguimiento.');
      return;
    }

    setGuardandoActividad(true);
    try {
      const hoy = obtenerHoyLocalISO();
      const ahoraISO = new Date().toISOString();
      const registradorUuid = await obtenerUuidRegistrador();

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: datosLocales.id,
        tipo_interaccion: actCanal,
        fecha_interaccion: hoy,
        detalles: actDetalles.trim() || `Actividad registrada (${actResultado}).`,
        proximo_recontacto: actFechaSeg || null,
        hora_recontacto: actFechaSeg ? actHoraSeg || null : null,
        resultado: actResultado,
        objecion_principal: actObjecion !== 'Por determinar' ? actObjecion : null,
        canal_siguiente: actCanalSig,
      };
      if (registradorUuid) {
        payloadActividad.registrado_por = registradorUuid;
      }

      const { error: actError } = await supabase.from('actividades').insert([payloadActividad]);
      if (actError) throw actError;

      const updateProspecto: Record<string, unknown> = {
        ultimo_contacto: ahoraISO,
      };
      if (actFechaSeg) {
        updateProspecto.proximo_seguimiento = `${actFechaSeg}T${actHoraSeg || '10:00'}:00`;
        updateProspecto.proxima_accion = actProximaAccion;
        updateProspecto.canal_proximo_seguimiento = actCanalSig;
      }
      if (actObjecion !== 'Por determinar') {
        updateProspecto.objecion_principal = actObjecion;
      }
      if (normalizarEtapaId(datosLocales.estado) === 'Nuevos' && actResultado !== 'Sin respuesta') {
        updateProspecto.estado = 'Primer_Contacto';
      }

      const { error: updErr } = await supabase
        .from('prospectos')
        .update(updateProspecto)
        .eq('id', datosLocales.id);
      if (updErr) throw updErr;

      setDatosLocales((prev) => ({
        ...prev,
        ultimo_contacto: ahoraISO,
        proximo_seguimiento: actFechaSeg
          ? `${actFechaSeg}T${actHoraSeg || '10:00'}:00`
          : prev.proximo_seguimiento,
        proxima_accion: actFechaSeg ? actProximaAccion : prev.proxima_accion,
        canal_proximo_seguimiento: actFechaSeg ? actCanalSig : prev.canal_proximo_seguimiento,
        objecion_principal:
          actObjecion !== 'Por determinar' ? actObjecion : prev.objecion_principal,
      }));

      setActDetalles('');
      setActFechaSeg('');
      setMostrandoFormActividad(false);
      await cargarBitacora(datosLocales.id);
      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo registrar la actividad: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoActividad(false);
    }
  };

  const guardarCotizacion = async () => {
    if (soloLecturaVendedor) return;
    setMensajeCotizacion(null);
    setGuardandoCotizacion(true);
    try {
      const familiaresActualizados: FamiliarDetalle[] = familiares.map((f) => {
        if (f.estado_contratacion === 'No continúa' || !idsIncluidos.includes(f.id)) {
          return f;
        }
        const editable = esPrecioEditableEnCotizacion(f);
        const precioFinal = obtenerPrecioSolicitante(f);
        const conPasaporte = incluyePasaporteSolicitante(f);
        return {
          ...f,
          paquete: editable ? 'Menores55' : 'Completo',
          precio_usd: precioFinal,
          incluir_pasaporte: conPasaporte,
          servicio: editable ? (conPasaporte ? 'Ambas' : 'Visa de Turista') : 'Visa de Turista',
        };
      });

      const nuevaCot: CotizacionGuardada = {
        id: `cot-${Date.now()}`,
        referencia: referenciaPDF,
        fecha: new Date().toISOString(),
        tipo: tipoCotizacion,
        servicio: servicioResumenPDF,
        solicitantes: personasParaPDF,
        total_usd: valorPropuestaUSD,
        pago_inicial_usd: pagoInicialRequeridoUSD,
        monto_gestion_usd: montoGestionRequeridoUSD,
        estado:
          estadoContratacion === 'Contratado' || estadoContratacion === 'Pago inicial confirmado'
            ? 'Aceptada'
            : estadoContratacion === 'Cotización enviada'
            ? 'Enviada'
            : 'Borrador',
        asesor: nombreAsesor || datosLocales.vendedor_nombre || 'Equipo ACF',
      };

      const nuevaListaCot = [nuevaCot, ...historialCotizaciones];
      const confirmaVenta =
        estadoContratacion === 'Contratado' ||
        estadoContratacion === 'Pago inicial confirmado' ||
        pagosConfirmadosNum > 0;

      const montoConfirmadoFinal =
        !esAdmin && confirmaVenta && pagosConfirmadosNum === 0
          ? pagoInicialRequeridoUSD
          : pagosConfirmadosNum;

      const etapaSiguiente = confirmaVenta
        ? 'Primer_Pago'
        : estadoContratacion === 'Cotización enviada' &&
          normalizarEtapaId(datosLocales.estado) !== 'Primer_Pago'
        ? 'Pendiente_Contratacion'
        : datosLocales.estado;

      const paqueteProspecto =
        tipoCotizacion === 'unico' && servicioUnicoEsMenores ? 'Menores55' : 'Completo';
      const tramiteProspecto =
        tipoCotizacion === 'unico' && servicioUnicoEsMenores && incluirPasaporteUnico
          ? 'Ambas'
          : 'Visa de Turista';

      const { error } = await supabase
        .from('prospectos')
        .update({
          cotizaciones: nuevaListaCot,
          familiares_detalle:
            familiaresActualizados.length > 0
              ? familiaresActualizados
              : datosLocales.familiares_detalle,
          tipo_paquete: paqueteProspecto,
          tipo_tramite: tramiteProspecto,
          valor_potencial: valorPropuestaUSD,
          pagos_confirmados: montoConfirmadoFinal,
          estado_contratacion: estadoContratacion,
          estado: etapaSiguiente,
          estatus_pago:
            montoConfirmadoFinal >= valorPropuestaUSD && valorPropuestaUSD > 0
              ? 'Liquidado'
              : confirmaVenta
              ? 'Abono_Inicial'
              : 'Pendiente',
        })
        .eq('id', datosLocales.id);
      if (error) throw error;

      const registradorUuid = await obtenerUuidRegistrador();
      const payloadActCot: Record<string, unknown> = {
        prospecto_id: datosLocales.id,
        tipo_interaccion: 'WhatsApp',
        fecha_interaccion: obtenerHoyLocalISO(),
        detalles: `Cotización ${referenciaPDF} guardada por ${formatearMonedaUSD(
          valorPropuestaUSD
        )} (${estadoContratacion}).`,
        resultado: confirmaVenta ? 'Pago inicial confirmado' : 'Cotización enviada',
      };
      if (registradorUuid) {
        payloadActCot.registrado_por = registradorUuid;
      }

      const { error: actCotErr } = await supabase.from('actividades').insert([payloadActCot]);
      if (actCotErr) throw actCotErr;

      setDatosLocales((prev) => ({
        ...prev,
        cotizaciones: nuevaListaCot,
        familiares_detalle:
          familiaresActualizados.length > 0 ? familiaresActualizados : prev.familiares_detalle,
        tipo_paquete: paqueteProspecto,
        tipo_tramite: tramiteProspecto,
        valor_potencial: valorPropuestaUSD,
        pagos_confirmados: montoConfirmadoFinal,
        estado_contratacion: estadoContratacion,
        estado: etapaSiguiente,
        estatus_pago:
          montoConfirmadoFinal >= valorPropuestaUSD && valorPropuestaUSD > 0
            ? 'Liquidado'
            : confirmaVenta
            ? 'Abono_Inicial'
            : 'Pendiente',
      }));
      setPagosConfirmadosInput(String(montoConfirmadoFinal));
      setEtapa(etapaSiguiente || 'Nuevos');

      await cargarBitacora(datosLocales.id);
      onActualizado();
      setMensajeCotizacion({
        tipo: 'exito',
        texto: confirmaVenta
          ? 'Primer pago confirmado. El prospecto pasó a Cliente y queda listo para seguimiento administrativo.'
          : 'Cotización guardada correctamente en el historial del expediente.',
      });
    } catch (error: unknown) {
      setMensajeCotizacion({
        tipo: 'error',
        texto: `No se pudo guardar la cotización: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setGuardandoCotizacion(false);
    }
  };

  const handleDescargarPDF = async () => {
    try {
      setProcesandoPDF('descarga');
      await descargarCotizacionPDF(datosPDF);
    } catch (error) {
      console.error('Error al generar PDF:', error);
      alert('No se pudo generar el PDF.');
    } finally {
      setProcesandoPDF(null);
    }
  };

  const handleVistaPreviaPDF = async () => {
    try {
      setProcesandoPDF('preview');
      await abrirVistaPreviaPDF(datosPDF);
    } catch (error) {
      console.error('Error al abrir vista previa PDF:', error);
      alert('No se pudo abrir la vista previa del PDF.');
    } finally {
      setProcesandoPDF(null);
    }
  };

  const actividadesFiltradas = actividades
    .filter((act) => {
      if (filtroTipoAct !== 'Todas' && act.tipo_interaccion !== filtroTipoAct) return false;
      if (filtroResAct !== 'Todos' && (act.resultado || '') !== filtroResAct) return false;
      return true;
    })
    .sort((a, b) => {
      const fa = a.created_at || a.fecha_interaccion || '';
      const fb = b.created_at || b.fecha_interaccion || '';
      return ordenAct === 'recientes' ? fb.localeCompare(fa) : fa.localeCompare(fb);
    });

  const obtenerNombreRegistrador = (valor?: string | null): string => {
    if (!valor || esUUIDValido(valor)) {
      return datosLocales.vendedor_nombre || nombreAsesor || 'Equipo ACF';
    }
    return valor;
  };

  return (
    <div className="p-3.5 sm:p-6 pb-28 lg:pb-8 bg-[#f8fafc] min-h-full max-w-7xl 2xl:max-w-[1440px] mx-auto w-full">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-5">
        <div className="space-y-4">
          <button
            type="button"
            onClick={onVolver}
            className="inline-flex items-center gap-2 bg-[#00006a]/[0.06] hover:bg-[#00006a]/15 text-[#00006a] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
          >
            ← Volver a la lista
          </button>

          {soloLecturaVendedor && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 text-xs sm:text-sm text-emerald-900 flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">
                ✓
              </span>
              <p>
                <span className="font-black">Venta concretada (Cliente):</span> el primer pago fue
                confirmado y tu etapa comercial concluyó. Los pagos posteriores y el seguimiento del
                trámite los gestiona el área administrativa.
              </p>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#00006a]/10 text-[#00006a] border border-[#00006a]/10 flex items-center justify-center shrink-0 shadow-2xs">
                <IconoUsuarioSolido className="w-6 h-6" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight break-words">
                    {nombreTitularLimpio}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide ${
                      esCliente
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-[#00006a]/10 text-[#00006a] border border-[#00006a]/20'
                    }`}
                  >
                    {esCliente ? 'Cliente' : 'Prospecto'}
                  </span>

                  {!datosLocales.expediente_completo ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      Expediente incompleto
                    </span>
                  ) : (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${prioEstilo.clase}`}
                    >
                      Prioridad {prioEstilo.etiqueta.toLowerCase()}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 flex-wrap">
                  <span className="font-semibold text-slate-700">
                    {!datosLocales.expediente_completo
                      ? 'Prospecto nuevo'
                      : datosLocales.tipo_tramite || 'Visa de Turista'}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-md font-semibold text-slate-700">
                    <BanderaPais pais={paisPrincipal} tamano="sm" mostrarNombre />
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                    <IconoGrupoPersonas className="w-4 h-4 text-[#00006a]" />
                    <span>
                      {familiaresActivos.length > 0
                        ? `${familiaresActivos.length} ${
                            familiaresActivos.length === 1 ? 'solicitante' : 'solicitantes'
                          }`
                        : 'Por confirmar'}
                    </span>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="inline-flex items-center gap-1.5 font-black text-[#00006a] tabular-nums">
                    <IconoBolsaDinero className="w-4 h-4 text-[#00006a]" />
                    <span>
                      {valorPotencial > 0 ? formatearMonedaUSD(valorPotencial) : 'Por determinar'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-2 shrink-0">
              {linkWADirecto && (
                <a
                  href={linkWADirecto}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all hover:shadow-sm whitespace-nowrap"
                >
                  <IconoWhatsApp className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}

              {linkLlamada && (
                <a
                  href={linkLlamada}
                  className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <IconoTelefono className="w-3.5 h-3.5 text-[#00006a]" />
                  <span>Llamar</span>
                </a>
              )}

              {!soloLecturaVendedor && (
                <button
                  type="button"
                  onClick={() => setModalExpedienteAbierto(true)}
                  className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all hover:shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <IconoEditar className="w-3.5 h-3.5" />
                  <span>
                    {datosLocales.expediente_completo
                      ? 'Editar expediente'
                      : 'Completar expediente'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPestana('historial');
                  setMostrandoFormActividad(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-blue-50/60 border border-[#00006a]/30 text-[#00006a] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="text-sm leading-none">+</span>
                <span>Actividad</span>
              </button>
            </div>
          </div>

          <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3">
            <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#00006a] uppercase tracking-wider">
                <IconoGraficaBarras className="w-3.5 h-3.5" />
                <span>
                  Etapa comercial ({etapaActualConfig.paso} de 6)
                  {soloLecturaVendedor ? ' — Concluida' : ' — Clic para avanzar'}
                </span>
              </span>
              <span className="text-[11px] font-bold text-slate-500 hidden sm:inline">
                {etapaActualConfig.titulo}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
              {ETAPAS_COMERCIALES.map((col) => {
                const esActual = etapaEfectivaId === col.id;
                const completada = etapaActualConfig.paso > col.paso;
                const esCierreVerde = col.id === 'Primer_Pago';

                return (
                  <button
                    key={col.id}
                    type="button"
                    disabled={guardandoAvance || soloLecturaVendedor}
                    onClick={() => void cambiarEtapaRapida(col.id)}
                    className={`px-2.5 py-2 rounded-xl text-xs font-bold text-left transition-all border flex items-center gap-1.5 ${
                      soloLecturaVendedor ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      esActual
                        ? esCierreVerde
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-[#00006a] text-white border-[#00006a] shadow-xs'
                        : completada
                        ? 'bg-blue-50/80 text-[#00006a] border-blue-200 hover:border-[#00006a]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#00006a]/40 hover:text-[#00006a]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                        esActual
                          ? 'bg-white/20 text-white'
                          : completada
                          ? 'bg-[#00006a] text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {completada ? '✓' : col.paso}
                    </span>
                    <span className="truncate">{col.corto}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-3.5 -mx-1 px-1">
            {(
              [
                {
                  id: 'general',
                  label: 'General',
                  icono: <IconoUsuarioSolido className="w-3.5 h-3.5" />,
                },
                {
                  id: 'familiares',
                  label: `Familiares (${familiaresActivos.length})`,
                  icono: <IconoGrupoPersonas className="w-3.5 h-3.5" />,
                },
                {
                  id: 'historial',
                  label: `Historial (${actividades.length})`,
                  icono: <IconoReloj className="w-3.5 h-3.5" />,
                },
                {
                  id: 'ventas',
                  label: 'Ventas y Cotización',
                  icono: <IconoBolsaDinero className="w-3.5 h-3.5" />,
                },
              ] as const
            ).map((tab) => {
              const activa = pestana === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPestana(tab.id)}
                  className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    activa
                      ? 'bg-[#00006a] text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-[#00006a]/40 hover:text-[#00006a]'
                  }`}
                >
                  {tab.icono}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ============================================================
            PESTAÑA 1: GENERAL
            ============================================================ */}
        {pestana === 'general' && (
          <div className="space-y-5">
            {!datosLocales.expediente_completo && !soloLecturaVendedor && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-xl bg-amber-200/80 text-amber-900 flex items-center justify-center font-black text-sm shrink-0">
                    !
                  </span>
                  <div>
                    <p className="text-sm font-black text-amber-950">Expediente incompleto</p>
                    <p className="text-xs sm:text-sm text-amber-800/90">
                      Complete la información durante la primera llamada con el prospecto.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalExpedienteAbierto(true)}
                  className="bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-xs"
                >
                  Completar ahora
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/90 border border-slate-200 rounded-2xl p-4">
              <div className="flex items-start gap-2.5">
                <IconoSeccion>
                  <IconoGraficaBarras className="w-3.5 h-3.5" />
                </IconoSeccion>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Etapa comercial</p>
                  <p className="text-sm sm:text-base font-black text-[#00006a] mt-0.5 truncate">
                    {!datosLocales.expediente_completo && etapaEfectivaId === 'Nuevos'
                      ? 'Nuevo sin contactar'
                      : etapaActualConfig.corto}
                  </p>
                </div>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4 flex items-start gap-2.5">
                <IconoSeccion>
                  <IconoGrupoPersonas className="w-4 h-4" />
                </IconoSeccion>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Solicitantes</p>
                  <p className="text-sm sm:text-base font-black text-slate-900 mt-0.5 truncate">
                    {familiaresActivos.length > 0
                      ? `${familiaresActivos.length} ${
                          familiaresActivos.length === 1 ? 'solicitante' : 'solicitantes'
                        }`
                      : 'Por confirmar'}
                  </p>
                </div>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4 flex items-start gap-2.5">
                <IconoSeccion>
                  <IconoBolsaDinero className="w-4 h-4" />
                </IconoSeccion>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Valor potencial</p>
                  <p className="text-sm sm:text-base font-black text-[#00006a] mt-0.5 tabular-nums truncate">
                    {valorPotencial > 0 ? formatearMonedaUSD(valorPotencial) : 'Por determinar'}
                  </p>
                </div>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4 flex items-start gap-2.5">
                <IconoSeccion>
                  <IconoDocumento className="w-4 h-4" />
                </IconoSeccion>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Estado de pago</p>
                  <p
                    className={`text-sm sm:text-base font-black mt-0.5 truncate ${resumenPagoActual.claseTexto}`}
                  >
                    {resumenPagoActual.etiquetaEstado}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3 flex items-center gap-2.5">
                  <IconoSeccion>
                    <IconoUsuarioSolido className="w-4 h-4" />
                  </IconoSeccion>
                  <h4 className="text-sm sm:text-base font-black text-[#00006a]">
                    Información de contacto
                  </h4>
                </div>
                <div className="p-4 divide-y divide-slate-100 text-xs sm:text-sm">
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Titular</span>
                    <span className="font-bold text-slate-900 text-right">
                      {nombreTitularLimpio}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between items-center gap-3">
                    <span className="font-bold text-slate-500">Teléfono / WhatsApp</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-emerald-700 tabular-nums">
                        {datosLocales.telefono || 'Sin registrar'}
                      </span>
                      {datosLocales.telefono && (
                        <button
                          type="button"
                          onClick={copiarTelefono}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                        >
                          {telefonoCopiado ? '✓ Copiado' : 'Copiar'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="py-2.5 flex justify-between items-center gap-3">
                    <span className="font-bold text-slate-500">País de los solicitantes</span>
                    <BanderaPais
                      pais={paisPrincipal}
                      tamano="sm"
                      mostrarNombre
                      className="font-bold text-slate-800"
                    />
                  </div>
                  <div className="py-2.5 flex justify-between items-center gap-3">
                    <span className="font-bold text-slate-500">Estado en EE. UU.</span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 text-right">
                      {estadoEeuuNormalizado ? (
                        <>
                          <BanderaPais pais="EE. UU." tamano="sm" />
                          <span>{estadoEeuuNormalizado}</span>
                        </>
                      ) : (
                        'Por confirmar'
                      )}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Asesor responsable</span>
                    <span className="font-bold text-[#00006a] text-right">
                      {datosLocales.vendedor_nombre || nombreAsesor || 'Equipo ACF'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3 flex items-center gap-2.5">
                  <IconoSeccion>
                    <IconoPortafolioSolido className="w-4 h-4" />
                  </IconoSeccion>
                  <h4 className="text-sm sm:text-base font-black text-[#00006a]">
                    Información comercial
                  </h4>
                </div>
                <div className="p-4 divide-y divide-slate-100 text-xs sm:text-sm">
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Servicio</span>
                    <span className="font-bold text-slate-900 text-right">
                      {datosLocales.tipo_tramite || 'Por confirmar'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Origen</span>
                    <span className="font-bold text-slate-800 text-right">
                      {datosLocales.medio_contacto || 'Registro directo'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Último contacto</span>
                    <span className="font-bold text-slate-800 text-right">
                      {fechaUltimoContacto
                        ? formatearFechaCorta(fechaUltimoContacto)
                        : 'Sin contacto registrado'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <span className="font-bold text-slate-500">Objeción principal</span>
                    <span className="font-bold text-slate-800 text-right">
                      {datosLocales.objecion_principal || 'Por determinar'}
                    </span>
                  </div>
                  {datosLocales.notas_iniciales && (
                    <div className="py-2.5">
                      <p className="font-bold text-slate-500 mb-1">Notas iniciales</p>
                      <p className="text-slate-700 text-xs leading-relaxed">
                        {datosLocales.notas_iniciales}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <form
              onSubmit={guardarAvanceComercial}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs"
            >
              <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3 flex items-center gap-2.5">
                <IconoSeccion>
                  <IconoGraficaBarras className="w-4 h-4" />
                </IconoSeccion>
                <h4 className="text-sm sm:text-base font-black text-[#00006a]">Avance comercial</h4>
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Etapa comercial
                    </label>
                    <select
                      disabled={soloLecturaVendedor}
                      value={etapa}
                      onChange={(e) => {
                        setEtapa(e.target.value);
                        setMensajeAvance(null);
                      }}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a] focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      {ETAPAS_COMERCIALES.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.titulo}
                        </option>
                      ))}
                      <option value="No_Interesado">No interesado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Resultado del acercamiento
                    </label>
                    <select
                      disabled={soloLecturaVendedor}
                      value={resultadoAcercamiento}
                      onChange={(e) => setResultadoAcercamiento(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="Sin contactar">Sin contactar</option>
                      <option value="Contactado">Contactado</option>
                      <option value="Asesoría realizada">Asesoría realizada</option>
                      <option value="Cotización enviada">Cotización enviada</option>
                      <option value="Pago inicial confirmado">Pago inicial confirmado</option>
                      <option value="No interesado">No interesado</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Prioridad</label>
                    <select
                      disabled={soloLecturaVendedor}
                      value={prioridad}
                      onChange={(e) => setPrioridad(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      <option value="Por determinar">Por determinar</option>
                      <option value="Alta">Alta</option>
                      <option value="Media">Media</option>
                      <option value="Baja">Baja</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Objeción principal
                    </label>
                    <select
                      disabled={soloLecturaVendedor}
                      value={objecion}
                      onChange={(e) => setObjecion(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
                    >
                      {OBJECIONES_PRINCIPALES.map((obj) => (
                        <option key={obj} value={obj}>
                          {obj}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {mensajeAvance && (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border flex items-center gap-2 ${
                      mensajeAvance.tipo === 'exito'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-red-50 border-red-200 text-[#fa0101]'
                    }`}
                  >
                    <span>{mensajeAvance.tipo === 'exito' ? '✓' : '!'}</span>
                    <span>{mensajeAvance.texto}</span>
                  </div>
                )}

                {!soloLecturaVendedor && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={guardandoAvance}
                      className="w-full sm:w-auto bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-all hover:shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      {guardandoAvance ? 'Guardando...' : 'Guardar avance comercial'}
                    </button>
                  </div>
                )}
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <IconoSeccion>
                    <IconoCalendario className="w-4 h-4" />
                  </IconoSeccion>
                  <h4 className="text-sm sm:text-base font-black text-[#00006a]">
                    Próximo seguimiento comercial
                  </h4>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      urgenciaActual === 'vencido'
                        ? 'bg-[#fa0101] text-white'
                        : urgenciaActual === 'hoy'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#00006a] text-white'
                    }`}
                  >
                    {urgenciaActual === 'vencido'
                      ? 'Vencido'
                      : urgenciaActual === 'hoy'
                      ? 'Para hoy'
                      : fechaProximoSeg
                      ? 'Programado'
                      : 'Pendiente'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPestana('historial');
                    setMostrandoFormActividad(true);
                  }}
                  className="text-xs font-bold text-[#00006a] hover:underline cursor-pointer"
                >
                  + Programar seguimiento
                </button>
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Próxima acción</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">
                    {datosLocales.proxima_accion || 'Primer contacto'}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Fecha y hora</p>
                  <p
                    className={`text-sm font-bold mt-1 ${
                      urgenciaActual === 'vencido' ? 'text-[#fa0101]' : 'text-[#00006a]'
                    }`}
                  >
                    {fechaProximoSeg
                      ? formatearFechaHora(fechaProximoSeg, horaProximoSeg)
                      : 'Por programar'}
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Canal</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">
                    {datosLocales.canal_proximo_seguimiento || 'Llamada'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            PESTAÑA 2: FAMILIARES (2 PAQUETES + PASAPORTE OPCIONAL <55)
            ============================================================ */}
        {pestana === 'familiares' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <IconoSeccion>
                  <IconoGrupoPersonas className="w-4 h-4" />
                </IconoSeccion>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Familiares registrados</h3>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Adultos 55+: $2,200 USD (pasaporte incluido). Menores de 55: precio editable con opción de incluir pasaporte.
                  </p>
                </div>
              </div>
              {!soloLecturaVendedor && (
                <button
                  type="button"
                  onClick={() =>
                    mostrandoFormFamiliar ? setMostrandoFormFamiliar(false) : abrirNuevoFamiliar()
                  }
                  className="w-full sm:w-auto bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
                >
                  {mostrandoFormFamiliar ? 'Cerrar formulario' : '+ Agregar familiar'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Solicitantes activos</p>
                <p className="text-xl font-black text-[#00006a] mt-0.5 tabular-nums">
                  {familiaresActivos.length}
                </p>
              </div>
              <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                <p className="text-xs font-semibold text-slate-500">País de residencia</p>
                <div className="mt-1">
                  <BanderaPais
                    pais={paisPrincipal}
                    tamano="md"
                    mostrarNombre
                    className="text-base font-black text-slate-900"
                  />
                </div>
              </div>
              <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                <p className="text-xs font-semibold text-slate-500">Destino en EE. UU.</p>
                <div className="mt-1 flex items-center gap-1.5 text-base font-black text-slate-900">
                  {estadoEeuuNormalizado ? (
                    <>
                      <BanderaPais pais="EE. UU." tamano="md" />
                      <span>{estadoEeuuNormalizado}</span>
                    </>
                  ) : (
                    <span>Por confirmar</span>
                  )}
                </div>
              </div>
            </div>

            {mostrandoFormFamiliar && !soloLecturaVendedor && (
              <form
                onSubmit={guardarFamiliar}
                className="bg-[#00006a]/[0.025] border border-[#00006a]/20 border-l-4 border-l-[#00006a] rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-[#00006a] uppercase tracking-wide">
                    {familiarEditandoId ? 'Editar solicitante' : 'Agregar nuevo solicitante'}
                  </h4>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      formFamPrecioEditable
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-blue-50 text-[#00006a] border-blue-200'
                    }`}
                  >
                    {formFamPrecioEditable
                      ? 'Menores de 55 · Precio editable'
                      : 'Adultos 55+ · $2,200 USD (pasaporte incluido)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Parentesco</label>
                    <select
                      value={famParentesco}
                      onChange={(e) => setFamParentesco(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    >
                      <option value="Mamá">Mamá</option>
                      <option value="Papá">Papá</option>
                      <option value="Esposo/a">Esposo/a</option>
                      <option value="Hijo/a">Hijo/a</option>
                      <option value="Hermano/a">Hermano/a</option>
                      <option value="Titular">Titular</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Nombre(s) *</label>
                    <input
                      required
                      type="text"
                      value={famNombres}
                      onChange={(e) => setFamNombres(e.target.value)}
                      placeholder="Ej. Elena"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Apellidos *</label>
                    <input
                      required
                      type="text"
                      value={famApellidos}
                      onChange={(e) => setFamApellidos(e.target.value)}
                      placeholder="Ej. Cruz Hernández"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Edad</label>
                    <input
                      type="number"
                      min={1}
                      max={110}
                      value={famEdad}
                      onChange={(e) => handleCambioEdadFormFam(e.target.value)}
                      placeholder="Ej. 45 o 65"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a] focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">País</label>
                    <select
                      value={famPais}
                      onChange={(e) => {
                        const nuevo = e.target.value as 'México' | 'Guatemala';
                        setFamPais(nuevo);
                        setFamEstado(
                          nuevo === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA[0] : ESTADOS_MEXICO[0]
                        );
                      }}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    >
                      <option value="México">México</option>
                      <option value="Guatemala">Guatemala</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {famPais === 'Guatemala' ? 'Departamento' : 'Estado'}
                    </label>
                    <select
                      value={famEstado}
                      onChange={(e) => setFamEstado(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    >
                      {(famPais === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA : ESTADOS_MEXICO).map(
                        (u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Destino en EE. UU.
                    </label>
                    <select
                      value={famDestino}
                      onChange={(e) => setFamDestino(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                    >
                      <option value="">Seleccionar</option>
                      {ESTADOS_EEUU.map((est) => (
                        <option key={est} value={est}>
                          {est}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Paquete</label>
                    <select
                      value={famPaquete}
                      onChange={(e) => handleCambioPaqueteFormFam(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800"
                    >
                      <option value="Completo">Paquete completo · Adultos 55+</option>
                      <option value="Menores55">Paquete completo · Menores de 55</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Precio (USD)
                    </label>
                    {formFamPrecioEditable ? (
                      <input
                        type="number"
                        min={0}
                        step={50}
                        required
                        value={famPrecioUsd}
                        onChange={(e) => setFamPrecioUsd(e.target.value)}
                        className="w-full border border-amber-400 bg-amber-50/40 rounded-xl px-3 py-2 text-xs sm:text-sm font-black text-[#00006a] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                      />
                    ) : (
                      <div className="w-full border border-slate-200 bg-slate-100 rounded-xl px-3 py-2 text-xs sm:text-sm font-black text-[#00006a] tabular-nums">
                        $2,200 USD
                      </div>
                    )}
                  </div>
                </div>

                {formFamPrecioEditable && (
                  <label className="flex items-center gap-2.5 bg-amber-50/60 border border-amber-200 rounded-xl px-3.5 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={famIncluirPasaporte}
                      onChange={(e) => setFamIncluirPasaporte(e.target.checked)}
                      className="w-4 h-4 accent-[#00006a] shrink-0"
                    />
                    <span className="text-xs sm:text-sm font-bold text-slate-800">
                      Incluir trámite de pasaporte (si aún no cuenta con él)
                    </span>
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ¿Ha solicitado visa antes?
                    </label>
                    <select
                      value={famVisaAntes}
                      onChange={(e) => setFamVisaAntes(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Por confirmar">Por confirmar</option>
                      <option value="Sí">Sí</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ¿Cuenta con pasaporte?
                    </label>
                    <select
                      value={famPasaporte}
                      onChange={(e) => setFamPasaporte(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Por confirmar">Por confirmar</option>
                      <option value="Sí">Sí</option>
                      <option value="No">No</option>
                      <option value="Vencido">Vencido</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ¿Ha estado en EE. UU.?
                    </label>
                    <select
                      value={famEstadoEeuuAntes}
                      onChange={(e) => setFamEstadoEeuuAntes(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Por confirmar">Por confirmar</option>
                      <option value="Sí">Sí</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Acompañamiento especial
                    </label>
                    <select
                      value={famAcompanamiento}
                      onChange={(e) => setFamAcompanamiento(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Por confirmar">Por confirmar</option>
                      <option value="No requerido">No requerido</option>
                      <option value="Apoyo para lectura">Apoyo para lectura</option>
                      <option value="Movilidad / Silla de ruedas">Movilidad / Silla de ruedas</option>
                      <option value="Apoyo auditivo / Traductor">Apoyo auditivo / Traductor</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMostrandoFormFamiliar(false);
                      setFamiliarEditandoId(null);
                    }}
                    className="px-4 py-2 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-200 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoFamiliar}
                    className="bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {guardandoFamiliar ? 'Guardando...' : 'Guardar solicitante'}
                  </button>
                </div>
              </form>
            )}

            {familiares.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-slate-500">
                  Todavía no hay familiares registrados en este expediente.
                </p>
                {!soloLecturaVendedor && (
                  <button
                    type="button"
                    onClick={() => setModalExpedienteAbierto(true)}
                    className="bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Completar expediente
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {familiares.map((fam) => {
                  const nombreCompleto = limpiarNombreVisible(`${fam.nombres} ${fam.apellidos}`.trim());
                  const destinoFam = normalizarEstadoEEUU(fam.destino_eeuu) || estadoEeuuNormalizado;
                  const iniciales = `${(fam.nombres[0] || 'F').toUpperCase()}${(
                    fam.apellidos[0] ||
                    fam.nombres[1] ||
                    ''
                  ).toUpperCase()}`;
                  const inactivo = fam.estado_contratacion === 'No continúa';
                  const esMenor = esMenorDe55(fam.edad, fam.paquete);
                  const precioMostrar = obtenerPrecioBaseFamiliar(fam);
                  const tienePasaporteIncluido = esMenor
                    ? Boolean(fam.incluir_pasaporte || fam.servicio === 'Ambas')
                    : true;

                  return (
                    <div
                      key={fam.id}
                      className={`border rounded-2xl overflow-hidden shadow-2xs transition-all hover:border-slate-300 ${
                        inactivo
                          ? 'bg-slate-50 border-slate-200 opacity-75'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                                inactivo
                                  ? 'bg-slate-200 text-slate-500'
                                  : 'bg-[#00006a]/10 text-[#00006a]'
                              }`}
                            >
                              {iniciales}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <p
                                className={`font-black text-base sm:text-lg break-words ${
                                  inactivo ? 'text-slate-500 line-through' : 'text-slate-900'
                                }`}
                              >
                                {nombreCompleto}
                              </p>
                              <span className="bg-[#00006a]/[0.08] text-[#00006a] text-xs font-bold px-2.5 py-0.5 rounded-full">
                                {fam.parentesco}
                              </span>
                              <span className="bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                                {tienePasaporteIncluido ? 'Visa + Pasaporte' : 'Visa de Turista'}
                              </span>
                            </div>
                          </div>

                          {!soloLecturaVendedor && (
                            <div className="flex flex-wrap items-center gap-2">
                              {!inactivo && (
                                <button
                                  type="button"
                                  disabled={guardandoFamiliar}
                                  onClick={() =>
                                    void cambiarEstatusFamiliar(
                                      fam.id,
                                      fam.estado_contratacion === 'Interesado'
                                        ? 'Pendiente'
                                        : 'Interesado'
                                    )
                                  }
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                                    fam.estado_contratacion === 'Interesado' ||
                                    fam.estado_contratacion === 'Contratado'
                                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                  }`}
                                >
                                  {fam.estado_contratacion === 'Contratado'
                                    ? 'Contratado'
                                    : fam.estado_contratacion === 'Interesado'
                                    ? 'Interesado'
                                    : 'Marcar interesado'}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => abrirEditarFamiliar(fam)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:border-[#00006a] hover:text-[#00006a] cursor-pointer"
                              >
                                <IconoEditar className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>

                              <button
                                type="button"
                                disabled={guardandoFamiliar}
                                onClick={() =>
                                  void cambiarEstatusFamiliar(
                                    fam.id,
                                    inactivo ? 'Interesado' : 'No continúa'
                                  )
                                }
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                                  inactivo
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                    : 'text-slate-500 hover:text-[#fa0101] hover:bg-red-50'
                                }`}
                              >
                                {inactivo ? 'Reactivar' : 'No continúa'}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs sm:text-sm">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              País de residencia
                            </p>
                            <div className="mt-1">
                              <BanderaPais
                                pais={fam.pais}
                                tamano="sm"
                                mostrarNombre
                                className="font-bold text-slate-900"
                              />
                            </div>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              {fam.pais === 'Guatemala' ? 'Departamento' : 'Estado'}
                            </p>
                            <p className="font-bold text-slate-900 mt-1">
                              {fam.estado || 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Edad</p>
                            <p className="font-bold text-slate-900 mt-1">
                              {fam.edad ? `${fam.edad} años` : 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              Destino en EE. UU.
                            </p>
                            <div className="mt-1 flex items-center gap-1.5 font-bold text-slate-900">
                              {destinoFam ? (
                                <>
                                  <BanderaPais pais="EE. UU." tamano="sm" />
                                  <span>{destinoFam}</span>
                                </>
                              ) : (
                                <span>Por confirmar</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100 text-xs sm:text-sm">
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              ¿Ha solicitado visa antes?
                            </p>
                            <p className="font-bold text-slate-900 mt-0.5">
                              {fam.solicito_visa_antes || 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              ¿Cuenta con pasaporte?
                            </p>
                            <p className="font-bold text-slate-900 mt-0.5">
                              {fam.cuenta_pasaporte || 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              ¿Ha estado en EE. UU.?
                            </p>
                            <p className="font-bold text-slate-900 mt-0.5">
                              {fam.estado_en_eeuu_antes || 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              Acompañamiento especial
                            </p>
                            <p className="font-bold text-slate-900 mt-0.5">
                              {fam.acompanamiento_especial || 'Por confirmar'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              Estado de contratación
                            </p>
                            <p className="font-bold text-[#00006a] mt-0.5">
                              {fam.estado_contratacion}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-blue-50/50 border-t border-slate-200/80 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#00006a] tabular-nums">
                          <IconoBolsaDinero className="w-3.5 h-3.5" />
                          <span>
                            {esMenor
                              ? `Paquete completo · Menores de 55 (${
                                  tienePasaporteIncluido ? 'incluye pasaporte' : 'solo visa'
                                })`
                              : 'Paquete completo · Adultos 55+ (pasaporte incluido si no tiene)'}{' '}
                            · {formatearMonedaUSD(precioMostrar)}
                          </span>
                        </span>
                        {!soloLecturaVendedor && (
                          <button
                            type="button"
                            onClick={() => abrirEditarFamiliar(fam)}
                            className="font-bold text-[#00006a] hover:underline cursor-pointer"
                          >
                            Ver / editar información →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            PESTAÑA 3: HISTORIAL
            ============================================================ */}
        {pestana === 'historial' && (
          <div className="space-y-5">
            <div className="flex items-center gap-2.5">
              <IconoSeccion>
                <IconoReloj className="w-4 h-4" />
              </IconoSeccion>
              <div>
                <h3 className="text-lg font-black text-slate-900">Historial de contactos</h3>
                <p className="text-xs sm:text-sm text-slate-500">
                  Consulta las llamadas, mensajes, cotizaciones y acuerdos registrados en el expediente.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Actividades registradas</p>
                <p className="text-xl font-black text-[#00006a] mt-0.5 tabular-nums">
                  {actividades.length}
                </p>
              </div>
              <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                <p className="text-xs font-semibold text-slate-500">Último contacto</p>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {fechaUltimoContacto ? formatearFechaCorta(fechaUltimoContacto) : 'Sin registro'}
                </p>
              </div>
              <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                <p className="text-xs font-semibold text-slate-500">Próximo seguimiento</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-base font-black text-slate-900">
                    {fechaProximoSeg ? formatearFechaCorta(fechaProximoSeg) : 'Por programar'}
                  </p>
                  {urgenciaActual === 'vencido' && (
                    <span className="bg-red-100 text-[#fa0101] text-[10px] font-black px-2 py-0.5 rounded-full">
                      Vencido
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filtroTipoAct}
                  onChange={(e) => setFiltroTipoAct(e.target.value)}
                  className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700"
                >
                  <option value="Todas">Todas las actividades</option>
                  <option value="Llamada">Llamada</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Oficina">Visita en oficina</option>
                  <option value="Actualización comercial">Actualización comercial</option>
                </select>

                <select
                  value={filtroResAct}
                  onChange={(e) => setFiltroResAct(e.target.value)}
                  className="border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-700"
                >
                  <option value="Todos">Todos los resultados</option>
                  <option value="Contactado">Contactado</option>
                  <option value="Asesoría realizada">Asesoría realizada</option>
                  <option value="Cotización enviada">Cotización enviada</option>
                  <option value="Sin respuesta">Sin respuesta</option>
                  <option value="Pago inicial confirmado">Pago inicial confirmado</option>
                  <option value="No interesado">No interesado</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  setOrdenAct((prev) => (prev === 'recientes' ? 'antiguas' : 'recientes'))
                }
                className="border border-slate-200 bg-white hover:bg-slate-50 rounded-xl px-3.5 py-2 text-xs font-bold text-[#00006a] cursor-pointer"
              >
                ⇅ {ordenAct === 'recientes' ? 'Más recientes' : 'Más antiguas'}
              </button>
            </div>

            {mostrandoFormActividad && (
              <form
                onSubmit={guardarActividad}
                className="bg-[#00006a]/[0.03] border border-[#00006a]/20 border-l-4 border-l-[#00006a] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-[#00006a]">Registrar nueva actividad</h4>
                  <button
                    type="button"
                    onClick={() => setMostrandoFormActividad(false)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cerrar ✕
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Canal</label>
                    <select
                      value={actCanal}
                      onChange={(e) => setActCanal(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Llamada">Llamada</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Oficina">Visita en oficina</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Resultado</label>
                    <select
                      value={actResultado}
                      onChange={(e) => setActResultado(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Contactado">Contactado</option>
                      <option value="Asesoría realizada">Asesoría realizada</option>
                      <option value="Cotización enviada">Cotización enviada</option>
                      <option value="Sin respuesta">Sin respuesta</option>
                      <option value="No interesado">No interesado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Objeción principal
                    </label>
                    <select
                      value={actObjecion}
                      onChange={(e) => setActObjecion(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      {OBJECIONES_PRINCIPALES.map((obj) => (
                        <option key={obj} value={obj}>
                          {obj}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Acuerdos y compromisos
                  </label>
                  <textarea
                    rows={2}
                    value={actDetalles}
                    onChange={(e) => setActDetalles(e.target.value)}
                    placeholder="Ej. Resolver dudas con su familia y confirmar interés el lunes..."
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Próxima acción
                    </label>
                    <select
                      value={actProximaAccion}
                      onChange={(e) => setActProximaAccion(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Llamada de seguimiento">Llamada de seguimiento</option>
                      <option value="Enviar cotización">Enviar cotización</option>
                      <option value="Resolver dudas y confirmar interés">
                        Resolver dudas y confirmar interés
                      </option>
                      <option value="Confirmar pago inicial">Confirmar pago inicial</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Próximo seguimiento (Fecha y hora)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={actFechaSeg}
                        onChange={(e) => setActFechaSeg(e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-2.5 py-2 text-xs font-bold text-[#00006a]"
                      />
                      <input
                        type="time"
                        value={actHoraSeg}
                        onChange={(e) => setActHoraSeg(e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-2.5 py-2 text-xs font-bold text-[#00006a]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Canal del siguiente contacto
                    </label>
                    <select
                      value={actCanalSig}
                      onChange={(e) => setActCanalSig(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Llamada">Llamada</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Oficina">Visita en oficina</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={guardandoActividad}
                    className="w-full sm:w-auto bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {guardandoActividad ? 'Guardando...' : 'Guardar actividad'}
                  </button>
                </div>
              </form>
            )}

            {cargandoActividades ? (
              <div className="py-8 flex justify-center">
                <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#00006a]" />
              </div>
            ) : actividadesFiltradas.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                Todavía no hay actividades registradas con este filtro.
              </div>
            ) : (
              <div className="space-y-3">
                {actividadesFiltradas.map((act) => {
                  const fechaSegAct = extraerFechaYYYYMMDD(act.proximo_recontacto);
                  const vencidoAct = Boolean(fechaSegAct && fechaSegAct < obtenerHoyLocalISO());

                  return (
                    <div
                      key={act.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs hover:border-slate-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-base text-[#00006a]">
                              {act.tipo_interaccion}
                            </span>
                            {act.resultado && (
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeResultadoActividad(
                                  act.resultado
                                )}`}
                              >
                                {act.resultado}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Registrado por:{' '}
                            <span className="font-semibold text-slate-700">
                              {obtenerNombreRegistrador(act.registrado_por)}
                            </span>
                          </p>
                        </div>

                        <span className="text-xs font-semibold text-slate-500">
                          {formatearFechaCorta(act.fecha_interaccion)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs sm:text-sm">
                        {act.resultado && (
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">Resultado</p>
                            <p className="font-bold text-slate-800 mt-0.5">{act.resultado}</p>
                          </div>
                        )}
                        {act.objecion_principal && (
                          <div>
                            <p className="text-[11px] font-semibold text-slate-500">
                              Objeción principal
                            </p>
                            <p className="font-bold text-slate-800 mt-0.5">
                              {act.objecion_principal}
                            </p>
                          </div>
                        )}
                        <div className={act.objecion_principal ? '' : 'md:col-span-2'}>
                          <p className="text-[11px] font-semibold text-slate-500">
                            Acuerdos y compromisos
                          </p>
                          <p className="font-semibold text-slate-800 mt-0.5">{act.detalles}</p>
                        </div>
                      </div>

                      {act.proximo_recontacto && (
                        <div
                          className={`rounded-xl px-3.5 py-2.5 text-xs font-bold flex flex-wrap items-center gap-2 ${
                            vencidoAct
                              ? 'bg-red-50 text-[#fa0101] border border-red-100'
                              : 'bg-blue-50/70 text-[#00006a] border border-blue-100'
                          }`}
                        >
                          <IconoCalendario className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Próximo seguimiento:{' '}
                            {formatearFechaHora(act.proximo_recontacto, act.hora_recontacto)}
                            {act.canal_siguiente ? ` · ${act.canal_siguiente}` : ''}
                          </span>
                          {vencidoAct && (
                            <span className="bg-[#fa0101] text-white px-2 py-0.5 rounded-full text-[10px]">
                              Vencido
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            PESTAÑA 4: VENTAS Y COTIZACIÓN (2 PAQUETES + PASAPORTE <55)
            ============================================================ */}
        {pestana === 'ventas' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <IconoSeccion>
                  <IconoBolsaDinero className="w-4 h-4" />
                </IconoSeccion>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Ventas y cotización</h3>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Adultos 55+: $2,200 USD (pasaporte incluido si no tiene) · Menores de 55: precio editable con opción de pasaporte.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMostrandoHistorialCot((prev) => !prev)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-[#00006a] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
              >
                <IconoDocumento className="w-4 h-4" />
                <span>Historial de cotizaciones ({historialCotizaciones.length})</span>
              </button>
            </div>

            {mostrandoHistorialCot && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
                <h4 className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                  Cotizaciones guardadas
                </h4>
                {historialCotizaciones.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Aún no has guardado ninguna cotización para este expediente.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {historialCotizaciones.map((cot) => (
                      <div
                        key={cot.id}
                        className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-black text-[#00006a]">
                            {cot.referencia} · {cot.servicio}
                          </p>
                          <p className="text-slate-500">
                            {formatearFechaCorta(cot.fecha)} · {cot.solicitantes.length} solicitante(s) · Asesor: {cot.asesor}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-black text-slate-900 tabular-nums">
                            {formatearMonedaUSD(cot.total_usd)}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#00006a] font-bold">
                            {cot.estado}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Solicitantes</p>
                <p className="text-lg sm:text-xl font-black text-slate-900 mt-0.5 tabular-nums">
                  {numCotizados}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Valor de la propuesta</p>
                <p className="text-lg sm:text-xl font-black text-[#00006a] mt-0.5 tabular-nums">
                  {formatearMonedaUSD(valorPropuestaUSD)}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Pago inicial / apartado</p>
                <p className="text-lg sm:text-xl font-black text-[#00006a] mt-0.5 tabular-nums">
                  {formatearMonedaUSD(pagoInicialRequeridoUSD)}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Pagos confirmados</p>
                <p className="text-lg sm:text-xl font-black text-emerald-700 mt-0.5 tabular-nums">
                  {formatearMonedaUSD(pagosConfirmadosNum)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <IconoSeccion>
                    <IconoPortafolioSolido className="w-4 h-4" />
                  </IconoSeccion>
                  <h4 className="text-base font-black text-[#00006a]">Información del servicio</h4>
                </div>

                <div className="inline-flex bg-slate-100 border border-slate-200 p-1 rounded-xl">
                  <button
                    type="button"
                    disabled={soloLecturaVendedor}
                    onClick={() => setTipoCotizacion('unico')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      soloLecturaVendedor ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      tipoCotizacion === 'unico'
                        ? 'bg-[#00006a] text-white'
                        : 'text-slate-600 hover:text-[#00006a]'
                    }`}
                  >
                    Un servicio para todos
                  </button>
                  <button
                    type="button"
                    disabled={soloLecturaVendedor}
                    onClick={() => setTipoCotizacion('varios')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      soloLecturaVendedor ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      tipoCotizacion === 'varios'
                        ? 'bg-[#00006a] text-white'
                        : 'text-slate-600 hover:text-[#00006a]'
                    }`}
                  >
                    Por solicitante
                  </button>
                </div>

                {tipoCotizacion === 'unico' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      <div className="sm:col-span-7">
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          Paquete
                        </label>
                        <select
                          disabled={soloLecturaVendedor}
                          value={servicioSeleccionado}
                          onChange={(e) => handleCambioServicioUnico(e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-900 disabled:bg-slate-50"
                        >
                          {CATALOGO_SERVICIOS_ACF.map((item) => (
                            <option key={item.nombre} value={item.nombre}>
                              {item.nombre}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          {servicioUnicoEsMenores ? 'Precio por persona (USD)' : 'Tarifa fija'}
                        </label>
                        {servicioUnicoEsMenores ? (
                          <div className="flex items-center gap-1.5 border border-amber-400 bg-amber-50/40 rounded-xl px-3 py-2">
                            <span className="text-xs font-black text-slate-500">$</span>
                            <input
                              type="number"
                              min={0}
                              step={50}
                              disabled={soloLecturaVendedor}
                              value={precioUnicoMenores}
                              onChange={(e) => handleCambioPrecioUnicoMenores(e.target.value)}
                              className="w-full bg-transparent text-sm font-black text-[#00006a] tabular-nums focus:outline-none disabled:text-slate-500"
                            />
                            <span className="text-xs font-bold text-slate-500">USD</span>
                          </div>
                        ) : (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex items-center gap-2">
                            <svg
                              className="w-4 h-4 text-[#00006a] shrink-0"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2.2}
                              viewBox="0 0 24 24"
                            >
                              <rect x="5" y="11" width="14" height="10" rx="2" />
                              <path d="M8 11V7a4 4 0 018 0v4" />
                            </svg>
                            <div>
                              <p className="text-sm font-black text-[#00006a] leading-tight tabular-nums">
                                {formatearMonedaUSD(TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO)}
                              </p>
                              <p className="text-[10px] font-semibold text-slate-500">
                                Pasaporte incluido si no tiene
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {servicioUnicoEsMenores && (
                      <label className="flex items-center gap-2.5 bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={soloLecturaVendedor}
                          checked={incluirPasaporteUnico}
                          onChange={(e) => handleTogglePasaporteUnico(e.target.checked)}
                          className="w-4 h-4 accent-[#00006a] shrink-0"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-800">
                          Incluir trámite de pasaporte (si aún no cuenta con él)
                        </span>
                      </label>
                    )}
                  </div>
                )}

                <div className="space-y-2 pt-1">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wide">
                    Solicitantes incluidos
                  </p>

                  {familiares.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4">
                      Completa el expediente o agrega al menos un solicitante en la pestaña Familiares para cotizar.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {familiares.map((fam) => {
                        const inactivo = fam.estado_contratacion === 'No continúa';
                        const incluido = !inactivo && idsIncluidos.includes(fam.id);
                        const precioIndividual = obtenerPrecioSolicitante(fam);
                        const puedeEditarPrecio =
                          !inactivo &&
                          incluido &&
                          !soloLecturaVendedor &&
                          esPrecioEditableEnCotizacion(fam);
                        const conPasaporte = incluyePasaporteSolicitante(fam);
                        const nombreFull = limpiarNombreVisible(
                          `${fam.nombres} ${fam.apellidos}`.trim()
                        );

                        return (
                          <div
                            key={fam.id}
                            className={`border rounded-xl p-3 flex flex-col gap-2 transition-colors ${
                              inactivo
                                ? 'bg-slate-50 border-slate-200 opacity-60'
                                : incluido
                                ? 'bg-[#00006a]/[0.03] border-[#00006a]/30'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                              <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={inactivo || soloLecturaVendedor}
                                  checked={incluido}
                                  onChange={() =>
                                    setIdsIncluidos((prev) =>
                                      prev.includes(fam.id)
                                        ? prev.filter((id) => id !== fam.id)
                                        : [...prev, fam.id]
                                    )
                                  }
                                  className="w-4 h-4 accent-[#00006a] shrink-0"
                                />
                                <div className="min-w-0">
                                  <span
                                    className={`text-xs sm:text-sm font-bold block truncate ${
                                      inactivo ? 'line-through text-slate-500' : 'text-slate-900'
                                    }`}
                                  >
                                    {nombreFull} · {fam.parentesco}
                                    {fam.edad ? ` (${fam.edad} años)` : ''}
                                  </span>
                                  {!inactivo && (
                                    <span
                                      className={`text-[10px] font-bold ${
                                        esPrecioEditableEnCotizacion(fam)
                                          ? 'text-amber-700'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {esPrecioEditableEnCotizacion(fam)
                                        ? conPasaporte
                                          ? 'Menores de 55 · Precio editable · Incluye pasaporte'
                                          : 'Menores de 55 · Precio editable · Solo visa'
                                        : 'Adultos 55+ · Pasaporte incluido si no tiene'}
                                    </span>
                                  )}
                                </div>
                              </label>

                              {inactivo ? (
                                <span className="text-xs font-bold text-slate-400">
                                  No continúa
                                </span>
                              ) : puedeEditarPrecio ? (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-xs font-bold text-slate-500">$</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step={50}
                                    value={precioIndividual}
                                    onChange={(e) =>
                                      setPreciosEditablesCot((prev) => ({
                                        ...prev,
                                        [fam.id]: Math.max(0, Number(e.target.value) || 0),
                                      }))
                                    }
                                    className="w-24 border border-amber-400 bg-white rounded-lg px-2 py-1 text-xs sm:text-sm font-black text-[#00006a] text-right tabular-nums focus:outline-none focus:border-[#00006a]"
                                  />
                                  <span className="text-[11px] font-bold text-slate-500">USD</span>
                                </div>
                              ) : (
                                <span className="text-xs sm:text-sm font-black text-[#00006a] shrink-0 tabular-nums">
                                  {formatearMonedaUSD(precioIndividual)}
                                </span>
                              )}
                            </div>

                            {tipoCotizacion === 'varios' && incluido && (
                              <select
                                disabled={soloLecturaVendedor}
                                value={
                                  serviciosPorSolicitante[fam.id] || CATALOGO_SERVICIOS_ACF[0].nombre
                                }
                                onChange={(e) => {
                                  const nuevoNombre = e.target.value;
                                  const catSel = CATALOGO_SERVICIOS_ACF.find(
                                    (c) => c.nombre === nuevoNombre
                                  );
                                  setServiciosPorSolicitante((prev) => ({
                                    ...prev,
                                    [fam.id]: nuevoNombre,
                                  }));
                                  if (catSel) {
                                    setPreciosEditablesCot((prev) => ({
                                      ...prev,
                                      [fam.id]: catSel.precio,
                                    }));
                                  }
                                }}
                                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:bg-slate-50"
                              >
                                {CATALOGO_SERVICIOS_ACF.map((cat) => (
                                  <option key={cat.nombre} value={cat.nombre}>
                                    {cat.nombre}
                                  </option>
                                ))}
                              </select>
                            )}

                            {puedeEditarPrecio && (
                              <label className="flex items-center gap-2 pt-1 text-xs font-semibold text-slate-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={conPasaporte}
                                  onChange={(e) =>
                                    setIncluirPasaportePorSol((prev) => ({
                                      ...prev,
                                      [fam.id]: e.target.checked,
                                    }))
                                  }
                                  className="w-3.5 h-3.5 accent-[#00006a] shrink-0"
                                />
                                <span>Incluir pasaporte si aún no tiene</span>
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 bg-[#00006a]/[0.03] border border-[#00006a]/20 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <IconoSeccion>
                        <IconoDocumento className="w-4 h-4" />
                      </IconoSeccion>
                      <h4 className="text-base font-black text-[#00006a]">Resumen de cotización</h4>
                      <span className="bg-blue-100 text-[#00006a] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                        {estadoCotizacionBadge}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-500">Ref. {referenciaPDF}</span>
                  </div>

                  <p className="text-3xl sm:text-4xl font-black text-[#00006a] tabular-nums">
                    {formatearMonedaUSD(valorPropuestaUSD)}
                  </p>

                  {numCotizados > 0 && (
                    <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 space-y-2.5">
                      <div className="relative flex items-center justify-between">
                        <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${resumenTrackerCotizacion.porcentajeBarra}%` }}
                          />
                        </div>
                        {[1, 2, 3].map((paso) => {
                          const ok = resumenTrackerCotizacion.pasoAlcanzado >= paso;
                          return (
                            <span
                              key={paso}
                              className={`relative z-10 w-6 h-6 rounded-full border-2 text-xs font-black flex items-center justify-center ${
                                ok
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300 text-slate-500'
                              }`}
                            >
                              {ok ? '✓' : paso}
                            </span>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 text-[11px] leading-snug pt-0.5 tabular-nums">
                        <div>
                          <p className="text-slate-500 font-semibold">Apartado</p>
                          <p className="font-black text-slate-900">
                            ${pagoInicialRequeridoUSD.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="text-slate-500 font-semibold">Inicio trámite</p>
                          <p className="font-black text-slate-900">
                            ${montoGestionRequeridoUSD.toLocaleString('en-US')}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-slate-500 font-semibold">Costo total</p>
                          <p className="font-black text-[#00006a]">
                            ${valorPropuestaUSD.toLocaleString('en-US')}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80 text-xs sm:text-sm tabular-nums">
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-600">
                        Pago inicial (${TARIFAS_ACF.PAGO_INICIAL_POR_PERSONA} por persona)
                      </span>
                      <span className="font-black text-slate-900">
                        {formatearMonedaUSD(pagoInicialRequeridoUSD)}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="text-slate-600">
                        Monto para iniciar trámite (${TARIFAS_ACF.MONTO_GESTION_POR_PERSONA} por persona)
                      </span>
                      <span className="font-black text-slate-900">
                        {formatearMonedaUSD(montoGestionRequeridoUSD)}
                      </span>
                    </div>
                    <div className="py-2.5 flex justify-between gap-2">
                      <span className="font-bold text-slate-800">Saldo pendiente actual</span>
                      <span className="font-black text-[#00006a]">
                        {formatearMonedaUSD(saldoPendienteUSD)}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 bg-white/80 border border-slate-200 rounded-xl px-3 py-2.5">
                  Adultos 55+: $2,200 USD por persona (pasaporte incluido si no tiene). Menores de 55: precio editable con opción de pasaporte. Liquidación: una semana antes de la cita consular.
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center shadow-2xs">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Estado de contratación
                </label>
                <select
                  disabled={soloLecturaVendedor}
                  value={estadoContratacion}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEstadoContratacion(val);
                    if (
                      (val === 'Pago inicial confirmado' || val === 'Contratado') &&
                      pagosConfirmadosNum === 0 &&
                      pagoInicialRequeridoUSD > 0
                    ) {
                      setPagosConfirmadosInput(String(pagoInicialRequeridoUSD));
                    }
                  }}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
                >
                  <option value="Pendiente de contratación">Pendiente de contratación</option>
                  <option value="Cotización enviada">Cotización enviada</option>
                  <option value="Pago inicial confirmado">Pago inicial confirmado</option>
                  {esAdmin && <option value="Contratado">Contratado</option>}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {esAdmin ? 'Pagos confirmados (USD)' : 'Primer pago / apartado (USD)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step={50}
                  disabled={soloLecturaVendedor}
                  value={pagosConfirmadosInput}
                  onChange={(e) => setPagosConfirmadosInput(e.target.value)}
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-black text-emerald-700 tabular-nums disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div className="md:border-l md:border-slate-200 md:pl-5">
                <p className="text-xs font-bold text-slate-500">Comisión potencial base</p>
                <p className="text-xl font-black text-[#00006a] mt-0.5 tabular-nums">
                  {formatearMonedaUSD(comisionPotencialUSD)}
                </p>
                <p className="text-[11px] text-slate-500">
                  Uso interno · Escalonada desde ${TARIFAS_ACF.COMISION_POR_PERSONA} por persona
                </p>
              </div>
            </div>

            {mensajeCotizacion && (
              <div
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border flex items-center gap-2 ${
                  mensajeCotizacion.tipo === 'exito'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-red-50 border-red-200 text-[#fa0101]'
                }`}
              >
                <span>{mensajeCotizacion.tipo === 'exito' ? '✓' : '!'}</span>
                <span>{mensajeCotizacion.texto}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleVistaPreviaPDF()}
                  disabled={procesandoPDF !== null}
                  className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <IconoOjo className="w-4 h-4" />
                  <span>{procesandoPDF === 'preview' ? 'Abriendo...' : 'Vista previa PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDescargarPDF()}
                  disabled={procesandoPDF !== null}
                  className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-[#00006a]/30 text-[#00006a] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <IconoDescargar className="w-4 h-4" />
                  <span>{procesandoPDF === 'descarga' ? 'Descargando...' : 'Descargar PDF'}</span>
                </button>

                {linkWACotizacion && (
                  <a
                    href={linkWACotizacion}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    <IconoWhatsApp className="w-4 h-4" />
                    <span>Compartir por WhatsApp</span>
                  </a>
                )}
              </div>

              {!soloLecturaVendedor && (
                <button
                  type="button"
                  disabled={guardandoCotizacion}
                  onClick={() => void guardarCotizacion()}
                  className="bg-[#fa0101] hover:bg-red-700 text-white px-6 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  {guardandoCotizacion ? 'Guardando...' : 'Guardar cotización'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2.5 shadow-lg">
        <div className="max-w-md mx-auto grid grid-cols-3 gap-2 text-xs font-bold">
          {linkWADirecto ? (
            <a
              href={linkWADirecto}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 bg-emerald-600 text-white py-2.5 rounded-xl shadow-2xs"
            >
              <IconoWhatsApp className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
          ) : (
            <span className="flex items-center justify-center bg-slate-100 text-slate-400 py-2.5 rounded-xl">
              WhatsApp
            </span>
          )}

          {linkLlamada ? (
            <a
              href={linkLlamada}
              className="flex items-center justify-center gap-1.5 bg-[#00006a] text-white py-2.5 rounded-xl shadow-2xs"
            >
              <IconoTelefono className="w-3.5 h-3.5" />
              <span>Llamar</span>
            </a>
          ) : (
            <span className="flex items-center justify-center bg-slate-100 text-slate-400 py-2.5 rounded-xl">
              Llamar
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              setPestana('historial');
              setMostrandoFormActividad(true);
            }}
            className="flex items-center justify-center gap-1 bg-[#fa0101] text-white py-2.5 rounded-xl shadow-2xs cursor-pointer"
          >
            <span>+ Actividad</span>
          </button>
        </div>
      </div>

      <CompletarExpedienteModal
        isOpen={modalExpedienteAbierto}
        prospecto={datosLocales}
        nombreAsesor={nombreAsesor}
        onClose={() => setModalExpedienteAbierto(false)}
        onGuardado={() => {
          void cargarBitacora(datosLocales.id);
          onActualizado();
        }}
      />
    </div>
  );
}