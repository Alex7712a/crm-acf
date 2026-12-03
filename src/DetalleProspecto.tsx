import { useEffect, useState, type SyntheticEvent } from 'react';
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
  obtenerPrecioTarifa,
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
  if (r.includes('contact') || r.includes('asesor') || r.includes('interes') || r.includes('pago')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (r.includes('no interes')) return 'bg-red-50 text-[#fa0101] border-red-200';
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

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
  const [famServicio, setFamServicio] = useState('Visa de Turista');
  const [famPaquete, setFamPaquete] = useState('Completo');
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

  const [tipoCotizacion, setTipoCotizacion] = useState<'unico' | 'varios'>('unico');
  const [servicioSeleccionado, setServicioSeleccionado] = useState<string>(
    CATALOGO_SERVICIOS_ACF[0].nombre
  );
  const [serviciosPorSolicitante, setServiciosPorSolicitante] = useState<Record<string, string>>(
    {}
  );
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
    fams.forEach((f) => {
      const cat =
        CATALOGO_SERVICIOS_ACF.find(
          (c) => c.tramite === f.servicio && c.paquete === f.paquete
        ) || CATALOGO_SERVICIOS_ACF[0];
      mapaServ[f.id] = cat.nombre;
    });
    setServiciosPorSolicitante(mapaServ);

    const catPrincipal =
      CATALOGO_SERVICIOS_ACF.find(
        (c) =>
          c.tramite === prospecto.tipo_tramite &&
          (!prospecto.tipo_paquete ||
            prospecto.tipo_paquete.toLowerCase().includes(c.paquete.toLowerCase()))
      ) || CATALOGO_SERVICIOS_ACF[0];
    setServicioSeleccionado(catPrincipal.nombre);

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

  const mensajeWADirecto = !datosLocales.expediente_completo
    ? `👋 Hola ${primerNombreTitular}, le saludamos de *Amor Cruzando Fronteras.* 💙❤️\n\nCon gusto le brindamos información sobre el *${textoServicioWA}*, ¿cómo podemos apoyarle?`
    : datosLocales.tipo_modelo === 'familiar_usa'
    ? `👋 Hola ${primerNombreTitular}, le saludamos de *Amor Cruzando Fronteras* 💙❤️ para dar seguimiento al *${textoServicioWA}* de su familia.`
    : `👋 Hola ${primerNombreTitular}, le saludamos de *Amor Cruzando Fronteras* 💙❤️ para dar seguimiento a su *${textoServicioWA}*.`;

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

  const solicitantesCotizados = familiaresActivos.filter((f) => idsIncluidos.includes(f.id));
  const listaCotizados =
    solicitantesCotizados.length > 0 ? solicitantesCotizados : familiaresActivos;
  const numCotizados = listaCotizados.length;

  const obtenerPrecioSolicitante = (f: FamiliarDetalle): number => {
    if (tipoCotizacion === 'unico') return catalogoActual.precio;
    const nombreServ = serviciosPorSolicitante[f.id] || CATALOGO_SERVICIOS_ACF[0].nombre;
    const cat =
      CATALOGO_SERVICIOS_ACF.find((c) => c.nombre === nombreServ) || CATALOGO_SERVICIOS_ACF[0];
    return cat.precio;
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

  const personasParaPDF =
    listaCotizados.length > 0
      ? listaCotizados.map((f) => {
          const nombre = limpiarNombreVisible(`${f.nombres} ${f.apellidos}`.trim());
          const base = `${f.parentesco}: ${nombre}`;
          if (tipoCotizacion === 'varios') {
            const serv = serviciosPorSolicitante[f.id] || CATALOGO_SERVICIOS_ACF[0].nombre;
            const monto = obtenerPrecioSolicitante(f);
            return `${base} — ${serv} (${formatearMonedaUSD(monto)})`;
          }
          return base;
        })
      : [nombreTitularLimpio];

  const servicioResumenPDF =
    tipoCotizacion === 'varios' ? 'Cotización personalizada por solicitante' : catalogoActual.nombre;

  const datosPDF = {
    idReferencia: referenciaPDF,
    nombreCliente: nombreTitularLimpio,
    telefono: datosLocales.telefono,
    servicio: servicioResumenPDF,
    personasIncluidas: personasParaPDF,
    precioPorPersona:
      tipoCotizacion === 'varios' && numCotizados > 0
        ? valorPropuestaUSD / numCotizados
        : catalogoActual.precio,
    pagoInicial: pagoInicialRequeridoUSD,
    montoGestion: montoGestionRequeridoUSD,
    pagosConfirmados: pagosConfirmadosNum,
    condiciones:
      'Servicio de $2,200 USD por persona (pasaporte incluido si no tiene). $150 para apartar y $600 para iniciar trámite por persona. Liquidación: una semana antes de la cita consular.',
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
    setFamServicio(datosLocales.tipo_tramite === 'Ambas' ? 'Ambas' : 'Visa de Turista');
    setFamPaquete('Completo');
    setMostrandoFormFamiliar(true);
  };

  const abrirEditarFamiliar = (f: FamiliarDetalle) => {
    if (soloLecturaVendedor) return;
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
    setFamServicio(f.servicio === 'Ambas' ? 'Ambas' : 'Visa de Turista');
    setFamPaquete(f.paquete || 'Completo');
    setMostrandoFormFamiliar(true);
  };

  const persistirListaFamiliares = async (nuevaLista: FamiliarDetalle[]) => {
    if (soloLecturaVendedor) return;
    setGuardandoFamiliar(true);
    try {
      const activos = nuevaLista.filter((f) => f.estado_contratacion !== 'No continúa');
      const nuevoValor = activos.reduce(
        (acc, f) => acc + (Number(f.precio_usd) || TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO),
        0
      );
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
      servicio: famServicio,
      paquete: famPaquete,
      precio_usd: obtenerPrecioTarifa(famServicio, famPaquete),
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

      const { error } = await supabase
        .from('prospectos')
        .update({
          cotizaciones: nuevaListaCot,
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
              <span className="font-black text-emerald-700 shrink-0">✓</span>
              <p>
                <span className="font-black">Venta concretada (Cliente):</span> el primer pago fue
                confirmado y tu etapa comercial concluyó. Los pagos posteriores y el seguimiento del
                trámite los gestiona el área administrativa.
              </p>
            </div>
          )}

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
                </svg>
              </div>
              <div className="min-w-0">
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

                <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 mt-1 flex-wrap">
                  <span className="font-medium">
                    {!datosLocales.expediente_completo
                      ? 'Prospecto nuevo'
                      : datosLocales.tipo_tramite || 'Visa de Turista'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-md font-semibold text-slate-700">
                    <BanderaPais pais={paisPrincipal} tamano="sm" mostrarNombre />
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
                  className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
                >
                  <span>WhatsApp</span>
                </a>
              )}

              {linkLlamada && (
                <a
                  href={linkLlamada}
                  className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <span>Llamar</span>
                </a>
              )}

              {!soloLecturaVendedor && (
                <button
                  type="button"
                  onClick={() => setModalExpedienteAbierto(true)}
                  className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                >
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
                className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-[#00006a]/30 text-[#00006a] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>+ Actividad</span>
              </button>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-2.5">
            <div className="flex items-center justify-between gap-2 mb-2 px-1">
              <span className="text-[11px] font-black text-[#00006a] uppercase tracking-wider">
                Etapa comercial ({etapaActualConfig.paso} de 6)
                {soloLecturaVendedor ? ' — Concluida' : ' — Clic para avanzar'}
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
                { id: 'general', label: 'General' },
                { id: 'familiares', label: `Familiares (${familiaresActivos.length})` },
                { id: 'historial', label: `Historial (${actividades.length})` },
                { id: 'ventas', label: 'Ventas y Cotización' },
              ] as const
            ).map((tab) => {
              const activa = pestana === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPestana(tab.id)}
                  className={`shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                    activa
                      ? 'bg-[#00006a] text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-[#00006a]/40 hover:text-[#00006a]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {pestana === 'general' && (
          <div className="space-y-5">
            {!datosLocales.expediente_completo && !soloLecturaVendedor && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-lg bg-amber-200/70 text-amber-800 flex items-center justify-center font-black text-sm shrink-0">
                    !
                  </span>
                  <div>
                    <p className="text-sm font-black text-amber-900">Expediente incompleto</p>
                    <p className="text-xs sm:text-sm text-amber-800/90">
                      Complete la información durante la primera llamada con el prospecto.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalExpedienteAbierto(true)}
                  className="bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer"
                >
                  Completar ahora
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Etapa comercial</p>
                <p className="text-sm sm:text-base font-black text-[#00006a] mt-0.5">
                  {!datosLocales.expediente_completo && etapaEfectivaId === 'Nuevos'
                    ? 'Nuevo sin contactar'
                    : etapaActualConfig.corto}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Solicitantes</p>
                <p className="text-sm sm:text-base font-black text-slate-900 mt-0.5">
                  {familiaresActivos.length > 0
                    ? `${familiaresActivos.length} ${
                        familiaresActivos.length === 1 ? 'solicitante' : 'solicitantes'
                      }`
                    : 'Por confirmar'}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Valor potencial</p>
                <p className="text-sm sm:text-base font-black text-[#00006a] mt-0.5">
                  {valorPotencial > 0 ? formatearMonedaUSD(valorPotencial) : 'Por determinar'}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Estado de pago</p>
                <p className={`text-sm sm:text-base font-black mt-0.5 ${resumenPagoActual.claseTexto}`}>
                  {resumenPagoActual.etiquetaEstado}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3">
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
                      <span className="font-bold text-emerald-700">
                        {datosLocales.telefono || 'Sin registrar'}
                      </span>
                      {datosLocales.telefono && (
                        <button
                          type="button"
                          onClick={copiarTelefono}
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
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
                <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3">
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
                      <p className="text-slate-700 text-xs">{datosLocales.notas_iniciales}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <form
              onSubmit={guardarAvanceComercial}
              className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs"
            >
              <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-3">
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a] disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold disabled:bg-slate-50 disabled:text-slate-500"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm disabled:bg-slate-50 disabled:text-slate-500"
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
                    className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
                      mensajeAvance.tipo === 'exito'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-red-50 border-red-200 text-[#fa0101]'
                    }`}
                  >
                    {mensajeAvance.texto}
                  </div>
                )}

                {!soloLecturaVendedor && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={guardandoAvance}
                      className="w-full sm:w-auto bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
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

        {pestana === 'familiares' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Familiares registrados</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Administra a las personas que recibirán el servicio y su situación individual.
                </p>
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
                <p className="text-xl font-black text-[#00006a] mt-0.5">{familiaresActivos.length}</p>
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
                <h4 className="text-sm font-black text-[#00006a] uppercase tracking-wide">
                  {familiarEditandoId ? 'Editar solicitante' : 'Agregar nuevo solicitante'}
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Parentesco</label>
                    <select
                      value={famParentesco}
                      onChange={(e) => setFamParentesco(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Edad</label>
                    <input
                      type="number"
                      min={1}
                      max={110}
                      value={famEdad}
                      onChange={(e) => setFamEdad(e.target.value)}
                      placeholder="Ej. 65"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Servicio / Paquete
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={famServicio}
                        onChange={(e) => setFamServicio(e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-2 py-2 text-xs"
                      >
                        <option value="Visa de Turista">Visa</option>
                        <option value="Ambas">Visa + Pasaporte</option>
                      </select>
                      <select
                        value={famPaquete}
                        onChange={(e) => setFamPaquete(e.target.value)}
                        className="border border-slate-300 bg-white rounded-xl px-2 py-2 text-xs"
                      >
                        <option value="Completo">Completo</option>
                        <option value="Básico">Básico</option>
                      </select>
                    </div>
                  </div>
                </div>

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

                  return (
                    <div
                      key={fam.id}
                      className={`border rounded-2xl overflow-hidden shadow-2xs transition-opacity ${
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
                                {fam.servicio || 'Visa de Turista'}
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
                                className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:border-[#00006a] hover:text-[#00006a] cursor-pointer"
                              >
                                Editar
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
                        <span className="font-bold text-[#00006a]">
                          Servicio: Paquete {(fam.paquete || 'Completo').toLowerCase()} ·{' '}
                          {formatearMonedaUSD(
                            Number(fam.precio_usd) || TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO
                          )}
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

        {pestana === 'historial' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-black text-slate-900">Historial de contactos</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Consulta las llamadas, mensajes, cotizaciones y acuerdos registrados en el expediente.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
              <div>
                <p className="text-xs font-semibold text-slate-500">Actividades registradas</p>
                <p className="text-xl font-black text-[#00006a] mt-0.5">{actividades.length}</p>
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
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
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
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs"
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

        {pestana === 'ventas' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Ventas y cotización</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Cada persona suma $150 para apartar, $600 para iniciar trámite y $2,200 total (pasaporte incluido si no tiene).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMostrandoHistorialCot((prev) => !prev)}
                className="w-full sm:w-auto border border-slate-300 bg-white hover:bg-slate-50 text-[#00006a] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
              >
                Historial de cotizaciones ({historialCotizaciones.length})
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
                          <span className="font-black text-slate-900">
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
                <p className="text-lg sm:text-xl font-black text-slate-900 mt-0.5">{numCotizados}</p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Valor de la propuesta</p>
                <p className="text-lg sm:text-xl font-black text-[#00006a] mt-0.5">
                  {formatearMonedaUSD(valorPropuestaUSD)}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Pago inicial / apartado</p>
                <p className="text-lg sm:text-xl font-black text-[#00006a] mt-0.5">
                  {formatearMonedaUSD(pagoInicialRequeridoUSD)}
                </p>
              </div>
              <div className="lg:border-l lg:border-slate-200 lg:pl-4">
                <p className="text-xs font-semibold text-slate-500">Pagos confirmados</p>
                <p className="text-lg sm:text-xl font-black text-emerald-700 mt-0.5">
                  {formatearMonedaUSD(pagosConfirmadosNum)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                <h4 className="text-base font-black text-[#00006a]">Información del servicio</h4>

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
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-7">
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Servicio
                      </label>
                      <select
                        disabled={soloLecturaVendedor}
                        value={servicioSeleccionado}
                        onChange={(e) => setServicioSeleccionado(e.target.value)}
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
                        Precio por persona
                      </label>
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
                          <p className="text-sm font-black text-[#00006a] leading-tight">
                            {formatearMonedaUSD(catalogoActual.precio)}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-500">
                            Pasaporte incluido si no tiene
                          </p>
                        </div>
                      </div>
                    </div>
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
                        const nombreFull = limpiarNombreVisible(
                          `${fam.nombres} ${fam.apellidos}`.trim()
                        );

                        return (
                          <div
                            key={fam.id}
                            className={`border rounded-xl p-3 flex flex-col gap-2 ${
                              inactivo
                                ? 'bg-slate-50 border-slate-200 opacity-60'
                                : incluido
                                ? 'bg-[#00006a]/[0.03] border-[#00006a]/30'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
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
                                <span
                                  className={`text-xs sm:text-sm font-bold truncate ${
                                    inactivo ? 'line-through text-slate-500' : 'text-slate-900'
                                  }`}
                                >
                                  {nombreFull} · {fam.parentesco}
                                </span>
                              </label>

                              <span className="text-xs sm:text-sm font-black text-[#00006a] shrink-0">
                                {inactivo ? 'No continúa' : formatearMonedaUSD(precioIndividual)}
                              </span>
                            </div>

                            {tipoCotizacion === 'varios' && incluido && (
                              <select
                                disabled={soloLecturaVendedor}
                                value={
                                  serviciosPorSolicitante[fam.id] || CATALOGO_SERVICIOS_ACF[0].nombre
                                }
                                onChange={(e) =>
                                  setServiciosPorSolicitante((prev) => ({
                                    ...prev,
                                    [fam.id]: e.target.value,
                                  }))
                                }
                                className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 disabled:bg-slate-50"
                              >
                                {CATALOGO_SERVICIOS_ACF.map((cat) => (
                                  <option key={cat.nombre} value={cat.nombre}>
                                    {cat.nombre} ({formatearMonedaUSD(cat.precio)})
                                  </option>
                                ))}
                              </select>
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
                      <h4 className="text-base font-black text-[#00006a]">Resumen de cotización</h4>
                      <span className="bg-blue-100 text-[#00006a] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                        {estadoCotizacionBadge}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-500">Ref. {referenciaPDF}</span>
                  </div>

                  <p className="text-3xl sm:text-4xl font-black text-[#00006a]">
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

                      <div className="grid grid-cols-3 text-[11px] leading-snug pt-0.5">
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

                  <div className="divide-y divide-slate-200/80 border-t border-b border-slate-200/80 text-xs sm:text-sm">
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
                  Servicio de $2,200 USD por persona (pasaporte incluido si no tiene). Liquidación: una semana antes de la cita consular.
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
                  className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-black text-emerald-700 disabled:bg-slate-50 disabled:text-slate-500"
                />
              </div>

              <div className="md:border-l md:border-slate-200 md:pl-5">
                <p className="text-xs font-bold text-slate-500">Comisión potencial</p>
                <p className="text-xl font-black text-[#00006a] mt-0.5">
                  {formatearMonedaUSD(comisionPotencialUSD)}
                </p>
                <p className="text-[11px] text-slate-500">
                  Uso interno · ${TARIFAS_ACF.COMISION_POR_PERSONA} por persona
                </p>
              </div>
            </div>

            {mensajeCotizacion && (
              <div
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border ${
                  mensajeCotizacion.tipo === 'exito'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-red-50 border-red-200 text-[#fa0101]'
                }`}
              >
                {mensajeCotizacion.texto}
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200">
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleVistaPreviaPDF()}
                  disabled={procesandoPDF !== null}
                  className="bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {procesandoPDF === 'preview' ? 'Abriendo...' : 'Vista previa PDF'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleDescargarPDF()}
                  disabled={procesandoPDF !== null}
                  className="bg-white hover:bg-slate-50 border border-[#00006a]/30 text-[#00006a] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {procesandoPDF === 'descarga' ? 'Descargando...' : 'Descargar PDF'}
                </button>

                {linkWACotizacion && (
                  <a
                    href={linkWACotizacion}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    Compartir por WhatsApp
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
              className="flex items-center justify-center bg-emerald-600 text-white py-2.5 rounded-xl shadow-2xs"
            >
              WhatsApp
            </a>
          ) : (
            <span className="flex items-center justify-center bg-slate-100 text-slate-400 py-2.5 rounded-xl">
              WhatsApp
            </span>
          )}

          {linkLlamada ? (
            <a
              href={linkLlamada}
              className="flex items-center justify-center bg-[#00006a] text-white py-2.5 rounded-xl shadow-2xs"
            >
              Llamar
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
            className="flex items-center justify-center bg-[#fa0101] text-white py-2.5 rounded-xl shadow-2xs cursor-pointer"
          >
            + Actividad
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