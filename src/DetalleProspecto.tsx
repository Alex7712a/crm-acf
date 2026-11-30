import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import { type ProspectoEditable } from './EditarEstadoModal';
import {
  abrirVistaPreviaPDF,
  descargarCotizacionPDF,
  generarEnlaceWhatsApp,
} from './herramientasCRM';

interface Actividad {
  id: string;
  fecha_interaccion: string;
  tipo_interaccion: string;
  detalles: string;
  proximo_recontacto?: string | null;
  created_at?: string | null;
}

interface FamiliarParseado {
  raw: string;
  parentesco: string | null;
  nombre: string;
  etiquetaCorta: string;
  pais: string;
  estado: string;
  tramite: string;
  activo: boolean;
  esFallback?: boolean;
}

interface CotizacionIndividual {
  servicio: string;
  precio: string;
}

interface Props {
  prospecto: ProspectoEditable;
  nombreAsesor?: string;
  onVolver: () => void;
  onActualizado: () => void;
}

const ESTADOS_MEXICO = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas',
  'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México',
  'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit',
  'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí',
  'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
];

const DEPARTAMENTOS_GUATEMALA = [
  'Alta Verapaz', 'Baja Verapaz', 'Chimaltenango', 'Chiquimula', 'El Progreso',
  'Escuintla', 'Guatemala', 'Huehuetenango', 'Izabal', 'Jalapa', 'Jutiapa',
  'Petén', 'Quetzaltenango', 'Quiché', 'Retalhuleu', 'Sacatepéquez', 'San Marcos',
  'Santa Rosa', 'Sololá', 'Suchitepéquez', 'Totonicapán', 'Zacapa',
];

const ETAPAS_CON_PAGO = ['Primer_Pago', 'Seguimiento', 'Cita_Cierre', 'Finalizado'];

const ETIQUETAS_ETAPA: Record<string, string> = {
  'En Pausa / Agenda': 'En Pausa / Agenda',
  Nuevos: '1. Contactos / Informes',
  'Contactos / Informes': '1. Contactos / Informes',
  Asesoria: '2. Asesoría / Documentos',
  'Asesoría / Documentos': '2. Asesoría / Documentos',
  Primer_Pago: '3. Clientes (Primer Pago)',
  Seguimiento: '4. Seguimiento General',
  Cita_Cierre: '5. Cita de Cierre',
  Finalizado: '6. Finalizado',
  No_Interesado: 'No Interesado',
};

function obtenerFechaHoyLocal(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
}

function esClienteActivo(estadoActual?: string | null, pagoActual?: string | null): boolean {
  return (
    ETAPAS_CON_PAGO.includes(estadoActual || '') ||
    pagoActual === 'Abono_Inicial' ||
    pagoActual === 'Liquidado'
  );
}

function parsearFamiliar(
  raw: string,
  fallbackPais: string,
  fallbackEstado: string,
  fallbackTramite: string
): FamiliarParseado {
  let texto = raw.trim();
  let pais = fallbackPais || 'México';
  let estado = fallbackEstado || 'Sin especificar';
  let tramite = fallbackTramite || 'Visa de Turista';
  let activo = true;

  const matchMeta = texto.match(/\s*\[([^\]]+)\]\s*$/);
  if (matchMeta) {
    const partes = matchMeta[1].split('•').map((p) => p.trim());
    if (partes[0]) pais = partes[0];
    if (partes[1]) estado = partes[1];
    if (partes[2]) tramite = partes[2];
    if (partes[3] && partes[3].toLowerCase().includes('no continúa')) {
      activo = false;
    }
    texto = texto.replace(matchMeta[0], '').trim();
  }

  let parentesco: string | null = null;
  let nombre = texto;

  const matchParentesco = texto.match(/^([^:]{2,20}):\s*(.+)$/);
  if (matchParentesco) {
    parentesco = matchParentesco[1].trim();
    nombre = matchParentesco[2].trim();
  }

  const etiquetaCorta = parentesco ? `${parentesco}: ${nombre}` : nombre;

  return {
    raw,
    parentesco,
    nombre,
    etiquetaCorta,
    pais,
    estado,
    tramite,
    activo,
  };
}

function serializarFamiliar(persona: FamiliarParseado, nuevoActivo: boolean): string {
  const base = persona.parentesco ? `${persona.parentesco}: ${persona.nombre}` : persona.nombre;
  const meta = [persona.pais, persona.estado, persona.tramite];
  if (!nuevoActivo) meta.push('No continúa');
  return `${base} [${meta.join(' • ')}]`;
}

export default function DetalleProspecto({
  prospecto,
  nombreAsesor,
  onVolver,
  onActualizado,
}: Props) {
  const [pestana, setPestana] = useState<'general' | 'familiares' | 'historial' | 'ventas'>(
    'general'
  );

  // Datos locales editables del prospecto
  const [datosLocales, setDatosLocales] = useState<ProspectoEditable>(prospecto);
  const [editandoInfo, setEditandoInfo] = useState(false);
  const [telefonoEdit, setTelefonoEdit] = useState(prospecto.telefono || '');
  const [nacionalidadEdit, setNacionalidadEdit] = useState(prospecto.nacionalidad || '');
  const [estadoUsaEdit, setEstadoUsaEdit] = useState(prospecto.titular_estado_eeuu || '');
  const [medioEdit, setMedioEdit] = useState(prospecto.medio_contacto || '');
  const [tramiteEdit, setTramiteEdit] = useState(prospecto.tipo_tramite || '');
  const [guardandoInfo, setGuardandoInfo] = useState(false);

  // Control comercial (etapa, docs, pagos, cita, cierre)
  const [estado, setEstado] = useState(
    prospecto.estado === 'Contactos / Informes' ? 'Nuevos' : prospecto.estado || 'Nuevos'
  );
  const [estatusConfirmacion, setEstatusConfirmacion] = useState('Analizando');
  const [estatusDocs, setEstatusDocs] = useState(prospecto.estatus_documentos || 'Pendientes');
  const [estatusPago, setEstatusPago] = useState(prospecto.estatus_pago || 'Pendiente');
  const [estatusCita, setEstatusCita] = useState(prospecto.estatus_cita || 'Sin_Agendar');
  const [resultadoTramite, setResultadoTramite] = useState(
    prospecto.resultado_tramite || 'En_Proceso'
  );
  const [notaCierre, setNotaCierre] = useState('');
  const [guardandoEtapa, setGuardandoEtapa] = useState(false);
  const [mensajeAvance, setMensajeAvance] = useState<{
    tipo: 'exito' | 'error';
    texto: string;
  } | null>(null);

  // Formulario estructurado para agregar nuevo familiar
  const [agregandoFamiliar, setAgregandoFamiliar] = useState(false);
  const [nuevoParentesco, setNuevoParentesco] = useState('Mamá');
  const [nuevoNombreFamiliar, setNuevoNombreFamiliar] = useState('');
  const [nuevoApellidosFamiliar, setNuevoApellidosFamiliar] = useState('');
  const [nuevoPaisFamiliar, setNuevoPaisFamiliar] = useState<'México' | 'Guatemala'>('México');
  const [nuevoEstadoFamiliar, setNuevoEstadoFamiliar] = useState(ESTADOS_MEXICO[0]);
  const [nuevoTramiteFamiliar, setNuevoTramiteFamiliar] = useState(
    prospecto.tipo_tramite || 'Visa de Turista'
  );
  const [guardandoFamiliar, setGuardandoFamiliar] = useState(false);

  // Historial de contactos (tabla actividades)
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [cargandoActividades, setCargandoActividades] = useState(true);
  const [mostrandoFormActividad, setMostrandoFormActividad] = useState(false);
  const [tipoInteraccion, setTipoInteraccion] = useState('Llamada');
  const [detallesInteraccion, setDetallesInteraccion] = useState('');
  const [proximoRecontacto, setProximoRecontacto] = useState('');
  const [guardandoActividad, setGuardandoActividad] = useState(false);

  // Ventas / Cotización PDF
  const [tipoCotizacion, setTipoCotizacion] = useState<'unico' | 'varios'>('unico');
  const [servicioCotizacion, setServicioCotizacion] = useState(
    prospecto.tipo_tramite || 'Visa de turista particular'
  );
  const [beneficiariosSeleccionados, setBeneficiariosSeleccionados] = useState<string[]>([]);
  const [precioPorPersona, setPrecioPorPersona] = useState('600');
  const [cotizacionesPorPersona, setCotizacionesPorPersona] = useState<
    Record<string, CotizacionIndividual>
  >({});
  const [pagoInicial, setPagoInicial] = useState('300');
  const [condicionesCotizacion, setCondicionesCotizacion] = useState(
    'Pago en 2 partes: anticipo al iniciar y liquidación antes de la cita.'
  );
  const [procesandoPDF, setProcesandoPDF] = useState<'descarga' | 'preview' | null>(null);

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
    setTelefonoEdit(prospecto.telefono || '');
    setNacionalidadEdit(prospecto.nacionalidad || '');
    setEstadoUsaEdit(prospecto.titular_estado_eeuu || '');
    setMedioEdit(prospecto.medio_contacto || '');
    setTramiteEdit(prospecto.tipo_tramite || '');
    setEstado(
      prospecto.estado === 'Contactos / Informes' ? 'Nuevos' : prospecto.estado || 'Nuevos'
    );
    setEstatusConfirmacion('Analizando');
    setEstatusDocs(prospecto.estatus_documentos || 'Pendientes');
    setEstatusPago(prospecto.estatus_pago || 'Pendiente');
    setEstatusCita(prospecto.estatus_cita || 'Sin_Agendar');
    setResultadoTramite(prospecto.resultado_tramite || 'En_Proceso');
    setMensajeAvance(null);
    setServicioCotizacion(prospecto.tipo_tramite || 'Visa de turista particular');
    setNuevoTramiteFamiliar(prospecto.tipo_tramite || 'Visa de Turista');

    const paisInicial = prospecto.familiar_pais === 'Guatemala' ? 'Guatemala' : 'México';
    setNuevoPaisFamiliar(paisInicial);
    if (paisInicial === 'Guatemala') {
      setNuevoEstadoFamiliar(
        prospecto.familiar_estado && DEPARTAMENTOS_GUATEMALA.includes(prospecto.familiar_estado)
          ? prospecto.familiar_estado
          : DEPARTAMENTOS_GUATEMALA[0]
      );
    } else {
      setNuevoEstadoFamiliar(
        prospecto.familiar_estado && ESTADOS_MEXICO.includes(prospecto.familiar_estado)
          ? prospecto.familiar_estado
          : ESTADOS_MEXICO[0]
      );
    }

    const fallbackPais = prospecto.familiar_pais || prospecto.nacionalidad || 'México';
    const fallbackEstado = prospecto.familiar_estado || 'Sin especificar';
    const fallbackTramite = prospecto.tipo_tramite || 'Visa de Turista';
    const parseadosInicial = (prospecto.familiar_nombre || '')
      .split(/\n|,|;/)
      .map((f) => f.trim())
      .filter((f) => f && f !== '-')
      .map((raw) => parsearFamiliar(raw, fallbackPais, fallbackEstado, fallbackTramite));

    const activosInicial = parseadosInicial.filter((p) => p.activo).map((p) => p.etiquetaCorta);
    setBeneficiariosSeleccionados(
      activosInicial.length > 0 ? activosInicial : [`${prospecto.nombre_cliente} (Para sí mismo)`]
    );

    const mapaInicial: Record<string, CotizacionIndividual> = {};
    parseadosInicial.forEach((p) => {
      mapaInicial[p.etiquetaCorta] = {
        servicio: p.tramite || fallbackTramite,
        precio: '600',
      };
    });
    setCotizacionesPorPersona(mapaInicial);

    void cargarBitacora(prospecto.id);
  }, [prospecto]);

  const fallbackPais = datosLocales.familiar_pais || datosLocales.nacionalidad || 'México';
  const fallbackEstado = datosLocales.familiar_estado || 'Sin especificar';
  const fallbackTramite = datosLocales.tipo_tramite || 'Visa de Turista';

  const familiaresRawLista = (datosLocales.familiar_nombre || '')
    .split(/\n|,|;/)
    .map((f) => f.trim())
    .filter((f) => f && f !== '-');

  const familiaresParseados: FamiliarParseado[] =
    familiaresRawLista.length > 0
      ? familiaresRawLista.map((raw) =>
          parsearFamiliar(raw, fallbackPais, fallbackEstado, fallbackTramite)
        )
      : [
          {
            raw: datosLocales.nombre_cliente,
            parentesco: 'Titular',
            nombre: `${datosLocales.nombre_cliente} (Para sí mismo)`,
            etiquetaCorta: `${datosLocales.nombre_cliente} (Para sí mismo)`,
            pais: fallbackPais,
            estado: fallbackEstado,
            tramite: fallbackTramite,
            activo: true,
            esFallback: true,
          },
        ];

  const familiaresActivos = familiaresParseados.filter((f) => f.activo);
  const opcionesBeneficiariosActivos = familiaresActivos.map((f) => f.etiquetaCorta);

  const esCliente = esClienteActivo(datosLocales.estado, datosLocales.estatus_pago);
  const esFinalizado = estado === 'Finalizado';
  const esNoInteresado = estado === 'No_Interesado';
  const esDenegado = esFinalizado && resultadoTramite === 'Denegado';
  const faltaResultadoFinal = esFinalizado && resultadoTramite === 'En_Proceso';
  const requiereLiquidacion =
    esFinalizado && resultadoTramite === 'Aprobado' && estatusPago !== 'Liquidado';
  const requierePagoYEstaPendiente =
    ETAPAS_CON_PAGO.includes(estado) && estatusPago === 'Pendiente' && !esDenegado;

  const proximoSeguimiento = actividades.find((a) => Boolean(a.proximo_recontacto));

  const linkWhatsAppDirecto = generarEnlaceWhatsApp(
    datosLocales.telefono,
    `Hola ${datosLocales.nombre_cliente}, te saludamos de Amor Cruzando Fronteras para dar seguimiento a tu trámite de ${datosLocales.tipo_tramite || 'asesoría migratoria'}.`,
    datosLocales.nacionalidad
  );

  const seleccionActiva = beneficiariosSeleccionados.filter((etiqueta) =>
    opcionesBeneficiariosActivos.includes(etiqueta)
  );
  const personasSeleccionadas =
    seleccionActiva.length > 0 ? seleccionActiva : opcionesBeneficiariosActivos;

  const obtenerCotizacionIndividual = (etiqueta: string): CotizacionIndividual => {
    const guardado = cotizacionesPorPersona[etiqueta];
    if (guardado) return guardado;
    const familiar = familiaresParseados.find((f) => f.etiquetaCorta === etiqueta);
    return {
      servicio: familiar?.tramite || servicioCotizacion || 'Visa de Turista',
      precio: precioPorPersona || '600',
    };
  };

  const actualizarCotizacionIndividual = (
    etiqueta: string,
    campo: 'servicio' | 'precio',
    valor: string
  ) => {
    setCotizacionesPorPersona((prev) => ({
      ...prev,
      [etiqueta]: {
        ...obtenerCotizacionIndividual(etiqueta),
        [campo]: valor,
      },
    }));
  };

  const precioNum = Math.max(0, Number(precioPorPersona) || 0);
  const pagoInicialNum = Math.max(0, Number(pagoInicial) || 0);

  const totalUSD =
    tipoCotizacion === 'varios'
      ? personasSeleccionadas.reduce((acum, etiqueta) => {
          const item = obtenerCotizacionIndividual(etiqueta);
          return acum + Math.max(0, Number(item.precio) || 0);
        }, 0)
      : precioNum * personasSeleccionadas.length;

  const personasParaPDF =
    tipoCotizacion === 'varios'
      ? personasSeleccionadas.map((etiqueta) => {
          const item = obtenerCotizacionIndividual(etiqueta);
          const monto = Math.max(0, Number(item.precio) || 0);
          return `${etiqueta} — ${item.servicio} ($${monto.toLocaleString('en-US')} USD)`;
        })
      : personasSeleccionadas;

  const servicioResumen =
    tipoCotizacion === 'varios'
      ? 'Cotización personalizada por beneficiario'
      : servicioCotizacion;

  const precioBasePDF =
    tipoCotizacion === 'varios'
      ? personasSeleccionadas.length > 0
        ? totalUSD / personasSeleccionadas.length
        : 0
      : precioNum;

  const referenciaPDF = `ACF-${datosLocales.id.slice(0, 6).toUpperCase()}`;

  const datosPDF = {
    idReferencia: referenciaPDF,
    nombreCliente: datosLocales.nombre_cliente,
    telefono: datosLocales.telefono,
    servicio: servicioResumen,
    personasIncluidas: personasParaPDF,
    precioPorPersona: precioBasePDF,
    pagoInicial: pagoInicialNum,
    condiciones: condicionesCotizacion,
    asesor: nombreAsesor || datosLocales.vendedor_nombre || 'Amor Cruzando Fronteras',
  };

  const totalFormateado = totalUSD.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const linkWhatsAppCotizacion = generarEnlaceWhatsApp(
    datosLocales.telefono,
    `👋 Hola, le saludamos de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Hemos preparado su cotización correspondiente al servicio de *${servicioResumen}.* 👥\n\n` +
      `💰 *Total de servicios:* $${totalFormateado} USD\n\n` +
      `📄 *Referencia:* ${referenciaPDF}\n\n` +
      `📎 Enseguida le compartiremos el documento PDF con todos los detalles de su cotización.\n\n` +
      `🤝 Estamos a sus órdenes para resolver sus dudas y acompañarle durante este proceso.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`,
    datosLocales.nacionalidad
  );

  const handleCambioPaisNuevoFamiliar = (pais: 'México' | 'Guatemala') => {
    setNuevoPaisFamiliar(pais);
    setNuevoEstadoFamiliar(pais === 'México' ? ESTADOS_MEXICO[0] : DEPARTAMENTOS_GUATEMALA[0]);
  };

  const guardarInfoGeneral = async (e: FormEvent) => {
    e.preventDefault();
    setGuardandoInfo(true);
    try {
      const { error } = await supabase
        .from('prospectos')
        .update({
          telefono: telefonoEdit.trim() || null,
          nacionalidad: nacionalidadEdit.trim() || null,
          titular_estado_eeuu: estadoUsaEdit.trim() || null,
          medio_contacto: medioEdit.trim() || null,
          tipo_tramite: tramiteEdit.trim() || null,
        })
        .eq('id', datosLocales.id);

      if (error) throw error;

      setDatosLocales((prev) => ({
        ...prev,
        telefono: telefonoEdit.trim() || null,
        nacionalidad: nacionalidadEdit.trim() || null,
        titular_estado_eeuu: estadoUsaEdit.trim() || null,
        medio_contacto: medioEdit.trim() || null,
        tipo_tramite: tramiteEdit.trim() || null,
      }));
      setServicioCotizacion(tramiteEdit.trim() || 'Visa de turista particular');
      setEditandoInfo(false);
      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo guardar la información general: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoInfo(false);
    }
  };

  const guardarAvanceComercial = async (e: FormEvent) => {
    e.preventDefault();
    setMensajeAvance(null);

    if (faltaResultadoFinal) {
      setMensajeAvance({
        tipo: 'error',
        texto:
          "Para finalizar el trámite debes seleccionar si fue 'Aprobado' o 'Denegado / Cancelado'.",
      });
      return;
    }

    if (ETAPAS_CON_PAGO.includes(estado) && estatusDocs === 'Pendientes' && !esDenegado) {
      setMensajeAvance({
        tipo: 'error',
        texto:
          'No puedes avanzar a pagos, citas o cierre si los documentos siguen marcados como pendientes.',
      });
      return;
    }

    if (requierePagoYEstaPendiente) {
      setMensajeAvance({
        tipo: 'error',
        texto:
          "No puedes avanzar a 'Primer Pago' ni a etapas posteriores mientras el pago siga en 'Pendiente de Pago'.",
      });
      return;
    }

    if (requiereLiquidacion) {
      setMensajeAvance({
        tipo: 'error',
        texto:
          "Para concluir un trámite como 'Aprobado' y archivarlo, el Estado de Pagos debe estar en 'Trámite Liquidado'.",
      });
      return;
    }

    setGuardandoEtapa(true);
    const fechaHoy = obtenerFechaHoyLocal();

    try {
      const { error: updateError } = await supabase
        .from('prospectos')
        .update({
          estado,
          estatus_documentos: estatusDocs,
          estatus_pago: estatusPago,
          estatus_cita: estatusCita,
          resultado_tramite: resultadoTramite,
        })
        .eq('id', datosLocales.id);

      if (updateError) throw updateError;

      if (esFinalizado || notaCierre.trim()) {
        const notaBitacora =
          notaCierre.trim() ||
          `Trámite finalizado (${
            resultadoTramite === 'Aprobado' ? 'Aprobado y Liquidado' : 'Denegado / Cancelado'
          }).`;

        const { error: actError } = await supabase.from('actividades').insert([
          {
            prospecto_id: datosLocales.id,
            tipo_interaccion: esFinalizado ? 'Cierre de Trámite' : 'Actualización Comercial',
            fecha_interaccion: fechaHoy,
            detalles: notaBitacora,
            proximo_recontacto: null,
          },
        ]);
        if (actError) throw actError;
      }

      if (esFinalizado) {
        const etiquetaEstatus =
          resultadoTramite === 'Aprobado'
            ? 'Finalizado - Aprobado (Liquidado)'
            : 'Finalizado - Denegado';

        const { error: histError } = await supabase.from('historial_clientes').insert([
          {
            fecha_contacto: fechaHoy,
            responsable: nombreAsesor || datosLocales.vendedor_nombre || 'CRM ACF',
            nombre_contacto: datosLocales.nombre_cliente,
            telefono: datosLocales.telefono || 'S/N',
            pais: datosLocales.familiar_pais || datosLocales.nacionalidad || 'México',
            estado_usa: datosLocales.titular_estado_eeuu || '',
            familiares_traer:
              familiaresActivos.length > 0
                ? familiaresActivos.map((f) => f.etiquetaCorta).join(', ')
                : '-',
            medio: datosLocales.medio_contacto || 'CRM ACF',
            estatus: etiquetaEstatus,
            notas_adicionales:
              notaCierre.trim() ||
              `Trámite: ${datosLocales.tipo_tramite || 'Visa de Turista'} | Resultado: ${resultadoTramite}`,
          },
        ]);
        if (histError) throw histError;

        onActualizado();
        onVolver();
        return;
      }

      setDatosLocales((prev) => ({
        ...prev,
        estado,
        estatus_documentos: estatusDocs,
        estatus_pago: estatusPago,
        estatus_cita: estatusCita,
        resultado_tramite: resultadoTramite,
      }));
      setNotaCierre('');
      await cargarBitacora(datosLocales.id);
      onActualizado();
      setMensajeAvance({
        tipo: 'exito',
        texto: 'Avance comercial guardado correctamente.',
      });
    } catch (error: unknown) {
      setMensajeAvance({
        tipo: 'error',
        texto: `Error al guardar cambios: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setGuardandoEtapa(false);
    }
  };

  const guardarNuevoFamiliar = async (e: FormEvent) => {
    e.preventDefault();
    const nombreLimpio = nuevoNombreFamiliar.trim().replace(/[,;]/g, '');
    const apellidosLimpio = nuevoApellidosFamiliar.trim().replace(/[,;]/g, '');
    if (!nombreLimpio || !apellidosLimpio) return;

    const nombreCompleto = `${nombreLimpio} ${apellidosLimpio}`;
    const entradaFormateada = `${nuevoParentesco}: ${nombreCompleto} [${nuevoPaisFamiliar} • ${nuevoEstadoFamiliar} • ${nuevoTramiteFamiliar}]`;
    const etiquetaCorta = `${nuevoParentesco}: ${nombreCompleto}`;

    setGuardandoFamiliar(true);
    try {
      const nuevaLista = [...familiaresRawLista, entradaFormateada];
      const cadenaActualizada = nuevaLista.join(', ');

      const payload: Record<string, string | null> = {
        familiar_nombre: cadenaActualizada,
      };
      if (!datosLocales.familiar_pais) {
        payload.familiar_pais = nuevoPaisFamiliar;
      }
      if (!datosLocales.familiar_estado) {
        payload.familiar_estado = nuevoEstadoFamiliar;
      }

      const { error } = await supabase
        .from('prospectos')
        .update(payload)
        .eq('id', datosLocales.id);

      if (error) throw error;

      setDatosLocales((prev) => ({
        ...prev,
        familiar_nombre: cadenaActualizada,
        familiar_pais: prev.familiar_pais || nuevoPaisFamiliar,
        familiar_estado: prev.familiar_estado || nuevoEstadoFamiliar,
      }));
      setBeneficiariosSeleccionados((prev) => {
        const filtrados = prev.filter((item) => !item.includes('(Para sí mismo)'));
        return filtrados.includes(etiquetaCorta) ? filtrados : [...filtrados, etiquetaCorta];
      });
      setCotizacionesPorPersona((prev) => ({
        ...prev,
        [etiquetaCorta]: {
          servicio: nuevoTramiteFamiliar,
          precio: precioPorPersona || '600',
        },
      }));

      setNuevoParentesco('Mamá');
      setNuevoNombreFamiliar('');
      setNuevoApellidosFamiliar('');
      setNuevoTramiteFamiliar(datosLocales.tipo_tramite || 'Visa de Turista');
      setAgregandoFamiliar(false);
      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo agregar el familiar: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoFamiliar(false);
    }
  };

  const toggleEstadoFamiliar = async (indice: number, persona: FamiliarParseado) => {
    const nuevoActivo = !persona.activo;
    setGuardandoFamiliar(true);
    try {
      const nuevaLista = familiaresRawLista.map((item, idx) =>
        idx === indice ? serializarFamiliar(persona, nuevoActivo) : item
      );
      const cadenaActualizada = nuevaLista.join(', ');

      const { error } = await supabase
        .from('prospectos')
        .update({ familiar_nombre: cadenaActualizada })
        .eq('id', datosLocales.id);

      if (error) throw error;

      setDatosLocales((prev) => ({
        ...prev,
        familiar_nombre: cadenaActualizada,
      }));

      if (!nuevoActivo) {
        setBeneficiariosSeleccionados((prev) =>
          prev.filter((item) => item !== persona.etiquetaCorta)
        );
      } else {
        setBeneficiariosSeleccionados((prev) =>
          prev.includes(persona.etiquetaCorta) ? prev : [...prev, persona.etiquetaCorta]
        );
      }

      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo actualizar el estado del familiar: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoFamiliar(false);
    }
  };

  const eliminarFamiliar = async (indice: number, etiqueta: string) => {
    if (!window.confirm(`¿Deseas quitar a "${etiqueta}" de la lista de familiares?`)) return;

    setGuardandoFamiliar(true);
    try {
      const nuevaLista = familiaresRawLista.filter((_, idx) => idx !== indice);
      const cadenaActualizada = nuevaLista.length > 0 ? nuevaLista.join(', ') : null;

      const { error } = await supabase
        .from('prospectos')
        .update({ familiar_nombre: cadenaActualizada })
        .eq('id', datosLocales.id);

      if (error) throw error;

      setDatosLocales((prev) => ({
        ...prev,
        familiar_nombre: cadenaActualizada,
      }));
      setBeneficiariosSeleccionados((prev) => prev.filter((item) => item !== etiqueta));
      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo quitar el familiar: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoFamiliar(false);
    }
  };

  const guardarActividad = async (e: FormEvent) => {
    e.preventDefault();
    if (!detallesInteraccion.trim() && !proximoRecontacto) {
      alert('Escribe los detalles del contacto o selecciona una fecha de próximo seguimiento.');
      return;
    }

    setGuardandoActividad(true);
    try {
      const { error } = await supabase.from('actividades').insert([
        {
          prospecto_id: datosLocales.id,
          tipo_interaccion: tipoInteraccion,
          fecha_interaccion: obtenerFechaHoyLocal(),
          detalles:
            detallesInteraccion.trim() || 'Seguimiento programado desde ficha del prospecto.',
          proximo_recontacto: proximoRecontacto || null,
        },
      ]);

      if (error) throw error;

      setDetallesInteraccion('');
      setProximoRecontacto('');
      setMostrandoFormActividad(false);
      await cargarBitacora(datosLocales.id);
      onActualizado();
    } catch (error: unknown) {
      alert(`No se pudo registrar la actividad: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardandoActividad(false);
    }
  };

  const toggleBeneficiario = (nombre: string) => {
    setBeneficiariosSeleccionados((prev) =>
      prev.includes(nombre) ? prev.filter((item) => item !== nombre) : [...prev, nombre]
    );
  };

  const handleDescargarPDF = async () => {
    try {
      setProcesandoPDF('descarga');
      await descargarCotizacionPDF(datosPDF);
    } catch (error) {
      console.error('Error al generar PDF:', error);
      alert('No se pudo generar el PDF. Intenta nuevamente.');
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

  const handleCambioConfirmacion = (nuevoEstatus: string) => {
    setEstatusConfirmacion(nuevoEstatus);
    setMensajeAvance(null);
    if (
      nuevoEstatus === 'Confirmado_SI' &&
      (estado === 'Nuevos' || estado === 'En Pausa / Agenda')
    ) {
      setEstado('Asesoria');
    } else if (nuevoEstatus === 'No_Interesado') {
      setEstado('No_Interesado');
    }
  };

  return (
    <div className="p-3 sm:p-6 bg-[#f8fafc] min-h-full max-w-[1500px] mx-auto w-full">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-5">
        {/* Navegación superior */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onVolver}
              className="inline-flex items-center gap-2 bg-[#00006a]/[0.06] hover:bg-[#00006a]/15 text-[#00006a] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <span>← Volver a la lista</span>
            </button>
          </div>

          {/* Nombre del titular + insignia automática Prospecto / Cliente */}
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-2xl font-black text-slate-900 leading-tight break-words">
                  {datosLocales.nombre_cliente}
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
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {datosLocales.tipo_tramite || 'Asesoría Migratoria'} •{' '}
                {datosLocales.telefono || 'Sin WhatsApp registrado'}
              </p>
            </div>
          </div>

          {/* Pestañas */}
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

        {/* ======================================================
            PESTAÑA 1: GENERAL
            ====================================================== */}
        {pestana === 'general' && (
          <div className="space-y-5">
            <div className="bg-[#00006a]/[0.03] border border-[#00006a]/15 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#00006a]">
                  Resumen del {esCliente ? 'cliente' : 'prospecto'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Información general y situación comercial del expediente.
                </p>
              </div>
              <span className="bg-white border border-[#00006a]/25 text-[#00006a] px-3.5 py-1.5 rounded-full text-xs font-bold shadow-2xs">
                {ETIQUETAS_ETAPA[datosLocales.estado || 'Nuevos'] || datosLocales.estado || 'Nuevo'}
              </span>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setEditandoInfo((prev) => !prev)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
              >
                <span>{editandoInfo ? 'Cancelar edición' : 'Editar información general'}</span>
              </button>
            </div>

            {editandoInfo && (
              <form
                onSubmit={guardarInfoGeneral}
                className="bg-slate-50 border border-[#00006a]/20 rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">WhatsApp</label>
                  <input
                    type="text"
                    value={telefonoEdit}
                    onChange={(e) => setTelefonoEdit(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Servicio de interés
                  </label>
                  <input
                    type="text"
                    value={tramiteEdit}
                    onChange={(e) => setTramiteEdit(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    País / Nacionalidad
                  </label>
                  <input
                    type="text"
                    value={nacionalidadEdit}
                    onChange={(e) => setNacionalidadEdit(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Estado en EE. UU.
                  </label>
                  <input
                    type="text"
                    value={estadoUsaEdit}
                    onChange={(e) => setEstadoUsaEdit(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Cómo conoció ACF
                  </label>
                  <input
                    type="text"
                    value={medioEdit}
                    onChange={(e) => setMedioEdit(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={guardandoInfo}
                    className="w-full bg-[#fa0101] hover:bg-red-700 text-white py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold shadow-xs cursor-pointer disabled:opacity-60"
                  >
                    {guardandoInfo ? 'Guardando...' : 'Guardar datos'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <h4 className="text-base font-black text-[#00006a] border-b border-slate-100 pb-2.5">
                  Información de contacto
                </h4>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">WhatsApp</p>
                    {linkWhatsAppDirecto ? (
                      <a
                        href={linkWhatsAppDirecto}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-emerald-700 hover:underline"
                      >
                        {datosLocales.telefono}
                      </a>
                    ) : (
                      <p className="font-bold text-slate-800">Sin registrar</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">País / Nacionalidad</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.nacionalidad || 'Sin especificar'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Estado en EE. UU.</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.titular_estado_eeuu || 'Sin especificar'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Asesor responsable</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.vendedor_nombre || nombreAsesor || 'Equipo ACF'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <h4 className="text-base font-black text-[#00006a] border-b border-slate-100 pb-2.5">
                  Información comercial
                </h4>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Servicio de interés</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.tipo_tramite || 'General'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Cómo conoció ACF</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.medio_contacto || 'Registro directo'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Estado de documentación</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.estatus_documentos || 'Pendientes'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Estado de pagos</p>
                    <p className="font-bold text-slate-800">
                      {datosLocales.estatus_pago === 'Liquidado'
                        ? 'Trámite Liquidado'
                        : datosLocales.estatus_pago === 'Abono_Inicial'
                        ? 'Abono Inicial Realizado'
                        : 'Pendiente de Pago'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={guardarAvanceComercial}
              className="bg-[#00006a]/[0.025] border border-[#00006a]/20 border-l-4 border-l-[#00006a] rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div>
                <h4 className="text-base font-black text-[#00006a]">
                  Avance comercial y validaciones del trámite
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Actualiza etapa, documentación, pagos y cierre del expediente con las reglas de ACF.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Etapa comercial
                  </label>
                  <select
                    value={estado}
                    onChange={(e) => {
                      setEstado(e.target.value);
                      setMensajeAvance(null);
                    }}
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a]"
                  >
                    <option value="En Pausa / Agenda">En Pausa / Agenda</option>
                    <option value="Nuevos">1. Contactos / Informes</option>
                    <option value="Asesoria">2. Asesoría / Documentos</option>
                    <option value="Primer_Pago">3. Clientes (Primer Pago)</option>
                    <option value="Seguimiento">4. Seguimiento General</option>
                    <option value="Cita_Cierre">5. Cita de Cierre</option>
                    <option value="Finalizado">6. Finalizado (Archivar)</option>
                    <option value="No_Interesado">No Interesado</option>
                  </select>
                </div>

                {(estado === 'Nuevos' || estado === 'En Pausa / Agenda') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Resultado del acercamiento
                    </label>
                    <select
                      value={estatusConfirmacion}
                      onChange={(e) => handleCambioConfirmacion(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Analizando">Lo pensará / En seguimiento</option>
                      <option value="Confirmado_SI">Confirmó SÍ (Pasar a Asesoría)</option>
                      <option value="No_Interesado">No interesado</option>
                    </select>
                  </div>
                )}

                {!esNoInteresado && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Documentación
                    </label>
                    <select
                      value={estatusDocs}
                      onChange={(e) => {
                        setEstatusDocs(e.target.value);
                        setMensajeAvance(null);
                      }}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Pendientes">Pendientes</option>
                      <option value="Fotos_Recibidas">Recibidos por WhatsApp (Fotos)</option>
                      <option value="Escaneados">Escaneados (PDF)</option>
                      <option value="Fisicos">Entregados en Oficina</option>
                    </select>
                  </div>
                )}

                {ETAPAS_CON_PAGO.includes(estado) && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estado de pagos
                    </label>
                    <select
                      value={estatusPago}
                      onChange={(e) => {
                        setEstatusPago(e.target.value);
                        setMensajeAvance(null);
                      }}
                      className={`w-full border bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold ${
                        requierePagoYEstaPendiente || requiereLiquidacion
                          ? 'border-[#fa0101] text-[#fa0101]'
                          : 'border-slate-300 text-emerald-700'
                      }`}
                    >
                      <option value="Pendiente">Pendiente de Pago</option>
                      <option value="Abono_Inicial">Abono Inicial Realizado</option>
                      <option value="Liquidado">Trámite Liquidado</option>
                    </select>
                  </div>
                )}

                {estado === 'Cita_Cierre' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estado de cita
                    </label>
                    <select
                      value={estatusCita}
                      onChange={(e) => setEstatusCita(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    >
                      <option value="Sin_Agendar">Pendiente de Agendar</option>
                      <option value="Agendada">Cita Agendada</option>
                      <option value="Asistio">Asistió a Cita</option>
                    </select>
                  </div>
                )}

                {esFinalizado && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Resultado final del trámite
                    </label>
                    <select
                      value={resultadoTramite}
                      onChange={(e) => {
                        setResultadoTramite(e.target.value);
                        setMensajeAvance(null);
                      }}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold"
                    >
                      <option value="En_Proceso">Selecciona resultado...</option>
                      <option value="Aprobado">Aprobado (Requiere Liquidación)</option>
                      <option value="Denegado">Denegado / Cancelado</option>
                    </select>
                  </div>
                )}
              </div>

              {(requierePagoYEstaPendiente || requiereLiquidacion || faltaResultadoFinal) && (
                <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-3.5 py-2.5 text-xs font-bold">
                  {faltaResultadoFinal
                    ? 'Selecciona si el trámite fue Aprobado o Denegado antes de finalizar.'
                    : requiereLiquidacion
                    ? 'Candado de Liquidación: para cerrar un trámite Aprobado el pago debe estar en "Trámite Liquidado".'
                    : 'Debes registrar al menos "Abono Inicial Realizado" para guardar en esta etapa.'}
                </div>
              )}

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

              {esFinalizado && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Observaciones finales para el Historial (Opcional)
                  </label>
                  <input
                    type="text"
                    value={notaCierre}
                    onChange={(e) => setNotaCierre(e.target.value)}
                    placeholder="Ej. Visa aprobada por 10 años y pago liquidado..."
                    className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={guardandoEtapa}
                  className="w-full sm:w-auto bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {guardandoEtapa
                    ? 'Guardando...'
                    : esFinalizado
                    ? 'Finalizar y Archivar'
                    : 'Guardar avance comercial'}
                </button>
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-black text-[#00006a]">
                  Próximo seguimiento comercial
                </h4>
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

              {proximoSeguimiento ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Próxima acción</p>
                    <p className="text-sm font-bold text-slate-800 mt-1">
                      {proximoSeguimiento.detalles}
                    </p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Fecha programada</p>
                    <p className="text-sm font-bold text-[#00006a] mt-1">
                      {proximoSeguimiento.proximo_recontacto}
                    </p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Canal</p>
                    <p className="text-sm font-bold text-slate-800 mt-1">
                      {proximoSeguimiento.tipo_interaccion}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4">
                  No hay un seguimiento futuro agendado para este expediente todavía.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ======================================================
            PESTAÑA 2: FAMILIARES
            ====================================================== */}
        {pestana === 'familiares' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Familiares registrados</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Administra a los beneficiarios incluidos en este trámite y en la cotización.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAgregandoFamiliar((prev) => !prev)}
                className="w-full sm:w-auto bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
              >
                {agregandoFamiliar ? 'Cerrar formulario' : '+ Agregar familiar'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#00006a]/[0.04] border border-[#00006a]/20 rounded-2xl p-4">
                <p className="text-xs font-bold text-[#00006a]">Beneficiarios activos</p>
                <p className="text-2xl font-black text-[#00006a] mt-1">
                  {familiaresActivos.length}{' '}
                  {familiaresParseados.length > familiaresActivos.length && (
                    <span className="text-xs font-semibold text-slate-500">
                      de {familiaresParseados.length} registrados
                    </span>
                  )}
                </p>
              </div>
              <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4">
                <p className="text-xs font-bold text-[#fa0101]">País y destino registrados</p>
                <p className="text-base sm:text-lg font-black text-slate-800 mt-1">
                  {datosLocales.familiar_pais || datosLocales.nacionalidad || 'México'} →{' '}
                  {datosLocales.titular_estado_eeuu || 'EE. UU.'}
                </p>
              </div>
            </div>

            {agregandoFamiliar && (
              <form
                onSubmit={guardarNuevoFamiliar}
                className="bg-[#00006a]/[0.025] border border-[#00006a]/20 border-l-4 border-l-[#00006a] rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-[#00006a] uppercase tracking-wide">
                    Datos del Nuevo Familiar Beneficiario
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    El familiar se añadirá al expediente y quedará disponible en Ventas y Cotización.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Parentesco *
                    </label>
                    <select
                      value={nuevoParentesco}
                      onChange={(e) => setNuevoParentesco(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      <option value="Mamá">Mamá</option>
                      <option value="Papá">Papá</option>
                      <option value="Esposo/a">Esposo/a</option>
                      <option value="Hijo/a">Hijo/a</option>
                      <option value="Hermano/a">Hermano/a</option>
                      <option value="Otro">Otro</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre(s) Familiar *
                    </label>
                    <input
                      type="text"
                      required
                      value={nuevoNombreFamiliar}
                      onChange={(e) => setNuevoNombreFamiliar(e.target.value)}
                      placeholder="Ej. Isabel"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Apellidos Familiar *
                    </label>
                    <input
                      type="text"
                      required
                      value={nuevoApellidosFamiliar}
                      onChange={(e) => setNuevoApellidosFamiliar(e.target.value)}
                      placeholder="Ej. Ruiz"
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Tipo de Trámite *
                    </label>
                    <select
                      value={nuevoTramiteFamiliar}
                      onChange={(e) => setNuevoTramiteFamiliar(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      <option value="Visa de Turista">Visa de Turista (B1/B2)</option>
                      <option value="Pasaporte">Pasaporte</option>
                      <option value="Ambas">Ambas (Visa y Pasaporte)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      País de Residencia *
                    </label>
                    <select
                      value={nuevoPaisFamiliar}
                      onChange={(e) =>
                        handleCambioPaisNuevoFamiliar(e.target.value as 'México' | 'Guatemala')
                      }
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      <option value="México">México</option>
                      <option value="Guatemala">Guatemala</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {nuevoPaisFamiliar === 'México' ? 'Estado *' : 'Departamento *'}
                    </label>
                    <select
                      value={nuevoEstadoFamiliar}
                      onChange={(e) => setNuevoEstadoFamiliar(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      {(nuevoPaisFamiliar === 'México'
                        ? ESTADOS_MEXICO
                        : DEPARTAMENTOS_GUATEMALA
                      ).map((ubicacion) => (
                        <option key={ubicacion} value={ubicacion}>
                          {ubicacion}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAgregandoFamiliar(false)}
                    className="w-full sm:w-auto px-4 py-2 text-slate-600 font-bold rounded-xl hover:bg-slate-200/70 text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoFamiliar}
                    className="w-full sm:w-auto bg-[#fa0101] hover:bg-red-700 text-white px-5 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {guardandoFamiliar ? 'Guardando...' : 'Guardar familiar'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              {familiaresParseados.map((persona, idx) => (
                <div
                  key={`${persona.raw}-${idx}`}
                  className={`border rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs transition-opacity ${
                    persona.activo
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-50 border-slate-200/80 opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                          persona.activo
                            ? 'bg-[#00006a]/10 text-[#00006a]'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {persona.nombre.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className={`font-black text-base break-words ${
                              persona.activo ? 'text-[#00006a]' : 'text-slate-500 line-through'
                            }`}
                          >
                            {persona.nombre}
                          </p>
                          {persona.parentesco && (
                            <span className="bg-[#00006a]/[0.08] text-[#00006a] text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                              {persona.parentesco}
                            </span>
                          )}
                          <span className="bg-red-50 text-[#fa0101] border border-red-200 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                            {persona.tramite === 'Ambas'
                              ? 'Ambas (Visa y Pasaporte)'
                              : persona.tramite}
                          </span>
                          {!persona.activo && (
                            <span className="bg-slate-200 text-slate-700 text-[11px] font-black px-2.5 py-0.5 rounded-full">
                              No continúa
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Beneficiario #{idx + 1}
                        </p>
                      </div>
                    </div>

                    {!persona.esFallback && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={guardandoFamiliar}
                          onClick={() => void toggleEstadoFamiliar(idx, persona)}
                          className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                            persona.activo
                              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {persona.activo ? 'No continúa' : 'Reactivar'}
                        </button>

                        {familiaresRawLista.length > 1 && (
                          <button
                            type="button"
                            disabled={guardandoFamiliar}
                            onClick={() => void eliminarFamiliar(idx, persona.etiquetaCorta)}
                            className="text-slate-400 hover:text-[#fa0101] text-xs font-bold px-2.5 py-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                            title="Quitar familiar"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3.5 text-sm">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">País de residencia</p>
                      <p className="font-bold text-slate-800">{persona.pais}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {persona.pais === 'Guatemala' ? 'Departamento' : 'Estado o departamento'}
                      </p>
                      <p className="font-bold text-slate-800">{persona.estado}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-500">Destino en EE. UU.</p>
                      <p className="font-bold text-slate-800">
                        {datosLocales.titular_estado_eeuu || 'Por definir'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ======================================================
            PESTAÑA 3: HISTORIAL DE CONTACTOS
            ====================================================== */}
        {pestana === 'historial' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">Historial de contactos</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Consulta las llamadas, mensajes, asesorías y acuerdos registrados con este expediente.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setMostrandoFormActividad((prev) => !prev)}
                className="w-full sm:w-auto bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
              >
                {mostrandoFormActividad ? 'Cerrar formulario' : '+ Registrar actividad'}
              </button>

              {mostrandoFormActividad && (
                <form
                  onSubmit={guardarActividad}
                  className="bg-[#00006a]/[0.03] border border-[#00006a]/20 rounded-2xl p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Canal / Tipo de actividad
                      </label>
                      <select
                        value={tipoInteraccion}
                        onChange={(e) => setTipoInteraccion(e.target.value)}
                        className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                      >
                        <option value="Llamada">Llamada Telefónica</option>
                        <option value="WhatsApp">Mensaje de WhatsApp</option>
                        <option value="Oficina">Visita a Oficina</option>
                        <option value="Seguimiento">Seguimiento Programado</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Próximo seguimiento (Para Agenda)
                      </label>
                      <input
                        type="date"
                        value={proximoRecontacto}
                        onChange={(e) => setProximoRecontacto(e.target.value)}
                        className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-[#00006a]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Acuerdos, dudas y notas del contacto
                    </label>
                    <textarea
                      rows={3}
                      value={detallesInteraccion}
                      onChange={(e) => setDetallesInteraccion(e.target.value)}
                      placeholder="Ej. Se explicó proceso y costos; enviará pasaporte el viernes..."
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    />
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
                  <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-[#00006a]"></div>
                </div>
              ) : actividades.length === 0 ? (
                <p className="text-sm text-slate-500 pt-2">
                  Todavía no hay actividades registradas.
                </p>
              ) : (
                <div className="space-y-3 pt-2">
                  {actividades.map((act) => (
                    <div
                      key={act.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <span className="font-black text-base text-[#00006a]">
                          {act.tipo_interaccion}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {act.fecha_interaccion}
                        </span>
                      </div>

                      <div>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                          Acuerdos y compromisos
                        </p>
                        <p className="text-sm text-slate-800 mt-1">{act.detalles}</p>
                      </div>

                      <div className="bg-[#00006a]/[0.03] border border-[#00006a]/15 rounded-xl p-3.5 text-xs sm:text-sm">
                        <p className="font-bold text-[#00006a]">Próximo seguimiento acordado</p>
                        {act.proximo_recontacto ? (
                          <p className="text-slate-700 mt-1 font-semibold">
                            Fecha programada:{' '}
                            <span className="text-[#fa0101] font-bold">
                              {act.proximo_recontacto}
                            </span>
                          </p>
                        ) : (
                          <p className="text-slate-500 mt-1">No se programó otro seguimiento.</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================
            PESTAÑA 4: VENTAS Y COTIZACIÓN PDF
            ====================================================== */}
        {pestana === 'ventas' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-lg font-black text-slate-900">Gestión de ventas</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Prepara la propuesta comercial, revísala en vista previa, descarga el PDF de ACF y compártelo por WhatsApp.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-5 shadow-2xs">
              <div>
                <h4 className="text-base font-black text-slate-900">Información del servicio</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Estos datos se recuperan automáticamente del registro del expediente.
                </p>
              </div>

              <div className="bg-[#00006a]/[0.03] border border-[#00006a]/15 rounded-2xl p-4 space-y-3">
                <div>
                  <p className="text-sm font-black text-[#00006a]">Tipo de cotización</p>
                  <p className="text-xs text-slate-500">
                    Elige si todos llevan el mismo precio/servicio o si cada beneficiario tiene su propio monto.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setTipoCotizacion('unico')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      tipoCotizacion === 'unico'
                        ? 'bg-[#00006a] text-white shadow-xs'
                        : 'bg-white text-[#00006a] border border-[#00006a]/25 hover:bg-[#00006a]/5'
                    }`}
                  >
                    Un servicio para todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoCotizacion('varios')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      tipoCotizacion === 'varios'
                        ? 'bg-[#00006a] text-white shadow-xs'
                        : 'bg-white text-[#00006a] border border-[#00006a]/25 hover:bg-[#00006a]/5'
                    }`}
                  >
                    Cotización por beneficiario
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-3">
                  {tipoCotizacion === 'unico' ? (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 uppercase tracking-wide mb-1">
                          Servicio solicitado
                        </label>
                        <input
                          type="text"
                          value={servicioCotizacion}
                          onChange={(e) => setServicioCotizacion(e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Precio por persona (USD)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="10"
                            value={precioPorPersona}
                            onChange={(e) => setPrecioPorPersona(e.target.value)}
                            className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm font-black text-[#00006a]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Pago inicial (USD)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="10"
                            value={pagoInicial}
                            onChange={(e) => setPagoInicial(e.target.value)}
                            className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm font-black text-[#fa0101]"
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs font-bold text-slate-600 uppercase tracking-wide">
                        Servicio y precio individual por beneficiario
                      </p>
                      <div className="space-y-2.5">
                        {personasSeleccionadas.map((etiqueta) => {
                          const item = obtenerCotizacionIndividual(etiqueta);
                          return (
                            <div
                              key={etiqueta}
                              className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2"
                            >
                              <p className="text-xs font-black text-[#00006a]">{etiqueta}</p>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                                    Servicio
                                  </label>
                                  <input
                                    type="text"
                                    value={item.servicio}
                                    onChange={(e) =>
                                      actualizarCotizacionIndividual(
                                        etiqueta,
                                        'servicio',
                                        e.target.value
                                      )
                                    }
                                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-slate-500 mb-0.5">
                                    Precio (USD)
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="10"
                                    value={item.precio}
                                    onChange={(e) =>
                                      actualizarCotizacionIndividual(
                                        etiqueta,
                                        'precio',
                                        e.target.value
                                      )
                                    }
                                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-1.5 text-xs font-black text-[#00006a]"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">
                          Pago inicial total (USD)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="10"
                          value={pagoInicial}
                          onChange={(e) => setPagoInicial(e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-sm font-black text-[#fa0101]"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Condiciones de pago
                    </label>
                    <textarea
                      rows={2}
                      value={condicionesCotizacion}
                      onChange={(e) => setCondicionesCotizacion(e.target.value)}
                      className="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wide">
                    Beneficiarios que recibirán los servicios
                  </p>
                  <div className="space-y-2">
                    {familiaresParseados.map((persona) => {
                      const marcado =
                        persona.activo && beneficiariosSeleccionados.includes(persona.etiquetaCorta);
                      return (
                        <label
                          key={persona.raw}
                          className={`flex items-center gap-3 p-3.5 rounded-xl border transition-colors ${
                            !persona.activo
                              ? 'bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed'
                              : marcado
                              ? 'bg-[#00006a]/[0.04] border-[#00006a]/40 cursor-pointer'
                              : 'bg-white border-slate-200 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!persona.activo}
                            checked={marcado}
                            onChange={() => toggleBeneficiario(persona.etiquetaCorta)}
                            className="w-4 h-4 accent-[#00006a] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`text-sm font-bold break-words ${
                                  persona.activo ? 'text-slate-900' : 'text-slate-500 line-through'
                                }`}
                              >
                                {persona.etiquetaCorta}
                              </p>
                              {!persona.activo && (
                                <span className="bg-slate-200 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  No continúa
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              {persona.pais}
                              {persona.estado && persona.estado !== 'Sin especificar'
                                ? ` • ${persona.estado}`
                                : ''}
                              {` • ${
                                persona.tramite === 'Ambas'
                                  ? 'Ambas (Visa y Pasaporte)'
                                  : persona.tramite
                              }`}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-xs font-bold text-[#00006a] pt-1">
                    {personasSeleccionadas.length} beneficiario(s) incluido(s) en la propuesta.
                  </p>
                </div>
              </div>
            </div>

            {/* Tarjeta: Resumen + Vista previa PDF + Descargar PDF + Abrir WhatsApp */}
            <div className="bg-[#00006a]/[0.03] border border-[#00006a]/20 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-black text-[#00006a]">{servicioResumen}</h4>
                  <span className="bg-white border border-[#00006a]/20 text-[#00006a] px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                    Ref. {referenciaPDF}
                  </span>
                </div>
                <span className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold">
                  Cotización activa
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-xs text-slate-600 font-semibold">
                  Personas incluidas:{' '}
                  <span className="font-bold text-slate-900">{personasSeleccionadas.length}</span>
                </p>
                <p className="text-2xl sm:text-3xl font-black text-[#00006a]">
                  ${totalUSD.toLocaleString('en-US')} USD
                </p>
                <p className="text-sm text-slate-700">
                  Pago inicial propuesto:{' '}
                  <span className="font-black text-[#fa0101]">
                    ${pagoInicialNum.toLocaleString('en-US')} USD
                  </span>
                </p>
                <p className="text-xs sm:text-sm text-slate-600">
                  <span className="font-bold text-slate-800">Condiciones:</span>{' '}
                  {condicionesCotizacion}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => void handleVistaPreviaPDF()}
                  disabled={procesandoPDF !== null}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#00006a] hover:bg-[#00004d] text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{procesandoPDF === 'preview' ? 'Abriendo...' : 'Vista previa PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDescargarPDF()}
                  disabled={procesandoPDF !== null}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white hover:bg-[#00006a]/5 text-[#00006a] border border-[#00006a]/30 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span>{procesandoPDF === 'descarga' ? 'Descargando...' : 'Descargar PDF'}</span>
                </button>

                {linkWhatsAppCotizacion && (
                  <a
                    href={linkWhatsAppCotizacion}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    <span>Abrir WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}