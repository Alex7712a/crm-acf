import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import {
  abrirVistaPreviaPDF,
  descargarCotizacionPDF,
  generarEnlaceLlamada,
  generarEnlaceWhatsApp,
} from './herramientasCRM';
import {
  CATALOGO_SERVICIOS_ACF,
  ETAPAS_COMERCIALES,
  TARIFAS_ACF,
  esUUIDValido,
  formatearFechaCorta,
  formatearMonedaUSD,
  limpiarNombreVisible,
  normalizarEtapaId,
  obtenerConfigEtapa,
  obtenerFamiliaresDeProspecto,
  obtenerHoyLocalISO,
  type ProspectoCRM,
} from './tiposCRM';

export interface ProspectoEditable {
  id: string;
  nombre_cliente: string;
  telefono?: string | null;
  nacionalidad?: string | null;
  estado?: string | null;
  tipo_tramite?: string | null;
  tipo_paquete?: string | null;
  modalidad_cita?: string | null;
  estatus_documentos?: string | null;
  estatus_pago?: string | null;
  estatus_cita?: string | null;
  resultado_tramite?: string | null;
  vendedor_id?: string | null;
  vendedor_nombre?: string | null;
  titular_estado_eeuu?: string | null;
  medio_contacto?: string | null;
  familiar_nombre?: string | null;
  familiar_pais?: string | null;
  familiar_estado?: string | null;
  familiares_detalle?: ProspectoCRM['familiares_detalle'];
  estado_contratacion?: string | null;
  valor_potencial?: number | null;
  pagos_confirmados?: number | null;
  proximo_seguimiento?: string | null;
}

interface Actividad {
  id: string;
  fecha_interaccion: string;
  tipo_interaccion: string;
  detalles: string;
  proximo_recontacto?: string | null;
  hora_recontacto?: string | null;
  resultado?: string | null;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  prospecto: ProspectoEditable | null;
  esAdmin?: boolean;
  onActualizado: () => void;
}

const ETAPAS_CON_PAGO = ['Primer_Pago', 'Finalizado'];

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

function obtenerServicioLimpio(tramite?: string | null): string {
  if (!tramite || tramite === 'Por confirmar') return 'Visa de Turista';
  if (tramite === 'Ambas') return 'Visa de Turista y Pasaporte';
  return tramite;
}

export default function EditarEstadoModal({
  isOpen,
  onClose,
  prospecto,
  esAdmin,
  onActualizado,
}: Props) {
  const [pestanaActiva, setPestanaActiva] = useState<'seguimiento' | 'cotizacion'>('seguimiento');
  const [esAdminDetectado, setEsAdminDetectado] = useState<boolean>(esAdmin ?? false);

  // Estados de seguimiento (Supabase)
  const [estado, setEstado] = useState('Nuevos');
  const [resultadoAcercamiento, setResultadoAcercamiento] = useState('Contactado');
  const [estatusDocs, setEstatusDocs] = useState('Pendientes');
  const [estatusPago, setEstatusPago] = useState('Pendiente');
  const [estatusCita, setEstatusCita] = useState('Sin_Agendar');
  const [resultadoTramite, setResultadoTramite] = useState('En_Proceso');

  // Bitácora y Fechas de Seguimiento
  const [tipoInteraccion, setTipoInteraccion] = useState('Llamada');
  const [detallesInteraccion, setDetallesInteraccion] = useState('');
  const [proximoRecontacto, setProximoRecontacto] = useState('');
  const [horaRecontacto, setHoraRecontacto] = useState('17:00');
  const [historialActividades, setHistorialActividades] = useState<Actividad[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [mensajeAlerta, setMensajeAlerta] = useState<{
    tipo: 'error' | 'exito';
    texto: string;
  } | null>(null);

  // Estados del Cotizador PDF
  const [servicioCotizacion, setServicioCotizacion] = useState<string>(
    CATALOGO_SERVICIOS_ACF[0].nombre
  );
  const [personasTexto, setPersonasTexto] = useState('');
  const [condicionesCotizacion, setCondicionesCotizacion] = useState(
    'Servicio de $2,200 USD por persona (pasaporte incluido si no tiene). $150 para apartar y $600 para iniciar trámite por persona. Liquidación: una semana antes de la cita consular.'
  );
  const [procesandoPDF, setProcesandoPDF] = useState<'descarga' | 'preview' | null>(null);

  const esAdminFinal = esAdmin !== undefined ? esAdmin : esAdminDetectado;

  const cargarBitacora = async (idProspecto: string) => {
    const { data } = await supabase
      .from('actividades')
      .select('*')
      .eq('prospecto_id', idProspecto)
      .order('fecha_interaccion', { ascending: false })
      .order('created_at', { ascending: false });

    if (data) setHistorialActividades(data as Actividad[]);
  };

  useEffect(() => {
    if (!isOpen || esAdmin !== undefined) return;
    const detectarRol = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) return;
      const { data: perfil } = await supabase
        .from('perfiles')
        .select('rol')
        .eq('id', uid)
        .maybeSingle();
      setEsAdminDetectado((perfil?.rol || '').toLowerCase().includes('admin'));
    };
    void detectarRol();
  }, [isOpen, esAdmin]);

  useEffect(() => {
    if (!isOpen || !prospecto) return;

    setPestanaActiva('seguimiento');
    setMensajeAlerta(null);

    const estadoNormalizado =
      prospecto.estado === 'Finalizado' || prospecto.estado === 'No_Interesado'
        ? prospecto.estado
        : normalizarEtapaId(prospecto.estado);

    setEstado(estadoNormalizado);
    setResultadoAcercamiento('Contactado');
    setEstatusDocs(prospecto.estatus_documentos || 'Pendientes');
    setEstatusPago(prospecto.estatus_pago || 'Pendiente');
    setEstatusCita(prospecto.estatus_cita || 'Sin_Agendar');
    setResultadoTramite(prospecto.resultado_tramite || 'En_Proceso');
    setTipoInteraccion('Llamada');
    setDetallesInteraccion('');
    setProximoRecontacto('');
    setHoraRecontacto('17:00');

    // Precargar datos reales de tarifa y solicitantes para el PDF
    const catalogoSugerido =
      CATALOGO_SERVICIOS_ACF.find(
        (c) =>
          c.tramite === prospecto.tipo_tramite &&
          (!prospecto.tipo_paquete ||
            prospecto.tipo_paquete.toLowerCase().includes(c.paquete.toLowerCase()))
      ) || CATALOGO_SERVICIOS_ACF[0];

    setServicioCotizacion(catalogoSugerido.nombre);

    const fams = obtenerFamiliaresDeProspecto(prospecto as unknown as ProspectoCRM).filter(
      (f) => f.estado_contratacion !== 'No continúa'
    );
    if (fams.length > 0) {
      setPersonasTexto(
        fams
          .map(
            (f) =>
              `${f.parentesco}: ${limpiarNombreVisible(`${f.nombres} ${f.apellidos}`.trim())}`
          )
          .join('\n')
      );
    } else {
      setPersonasTexto(limpiarNombreVisible(prospecto.nombre_cliente));
    }

    setCondicionesCotizacion(
      'Servicio de $2,200 USD por persona (pasaporte incluido si no tiene). $150 para apartar y $600 para iniciar trámite por persona. Liquidación: una semana antes de la cita consular.'
    );

    void cargarBitacora(prospecto.id);
  }, [isOpen, prospecto]);

  if (!isOpen || !prospecto) return null;

  const nombreTitularLimpio = limpiarNombreVisible(prospecto.nombre_cliente);
  const primerNombreTitular = nombreTitularLimpio.split(/\s+/)[0] || nombreTitularLimpio;
  const servicioLimpio = obtenerServicioLimpio(prospecto.tipo_tramite);

  const esFinalizado = estado === 'Finalizado';
  const esDenegado = esFinalizado && resultadoTramite === 'Denegado';
  const faltaResultadoFinal = esFinalizado && resultadoTramite === 'En_Proceso';
  const requiereLiquidacion =
    esFinalizado && resultadoTramite === 'Aprobado' && estatusPago !== 'Liquidado';
  const requierePagoYEstaPendiente =
    ETAPAS_CON_PAGO.includes(estado) && estatusPago === 'Pendiente' && !esDenegado;

  const catalogoActual =
    CATALOGO_SERVICIOS_ACF.find((c) => c.nombre === servicioCotizacion) ||
    CATALOGO_SERVICIOS_ACF[0];

  const listaPersonas = personasTexto
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
  const personasFinales = listaPersonas.length > 0 ? listaPersonas : [nombreTitularLimpio];
  const cantidadSolicitantes = personasFinales.length;
  const precioPorPersonaUSD = catalogoActual.precio;
  const totalCotizacionUSD = precioPorPersonaUSD * cantidadSolicitantes;
  const pagoInicialUSD = cantidadSolicitantes * TARIFAS_ACF.PAGO_INICIAL_POR_PERSONA;
  const montoGestionUSD = cantidadSolicitantes * TARIFAS_ACF.MONTO_GESTION_POR_PERSONA;
  const referenciaPDF = `ACF-${prospecto.id.slice(0, 6).toUpperCase()}`;

  const linkWhatsAppDirecto = generarEnlaceWhatsApp(
    prospecto.telefono,
    `👋 Hola ${primerNombreTitular}, le saludamos con gusto de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Nos ponemos en contacto para dar seguimiento al trámite de *${servicioLimpio}* y confirmar si tiene alguna duda o desea coordinar el siguiente paso. 📋\n\n` +
      `🤝 Quedamos a sus órdenes.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`,
    prospecto.nacionalidad
  );
  const linkLlamada = generarEnlaceLlamada(prospecto.telefono);

  const linkWhatsAppCotizacion = generarEnlaceWhatsApp(
    prospecto.telefono,
    `👋 Hola, le saludamos de *Amor Cruzando Fronteras.* 💙❤️\n\n` +
      `Hemos preparado su cotización correspondiente al servicio de *${catalogoActual.nombre}* (${cantidadSolicitantes} ${
        cantidadSolicitantes === 1 ? 'solicitante' : 'solicitantes'
      }). 👥\n\n` +
      `💰 *Total de servicios:* ${formatearUSDConDecimales(totalCotizacionUSD)}\n` +
      `💵 *Pago inicial / apartado:* ${formatearUSDConDecimales(pagoInicialUSD)}\n` +
      `📋 *Inicio de trámite:* ${formatearUSDConDecimales(montoGestionUSD)}\n\n` +
      `📄 *Referencia:* ${referenciaPDF}\n\n` +
      `📎 Enseguida le compartiremos el documento PDF con todos los detalles de su cotización.\n\n` +
      `🤝 Estamos a sus órdenes para resolver sus dudas y acompañarle durante este proceso.\n\n` +
      `❤️ *Amor Cruzando Fronteras*\n` +
      `_Uniendo familias más allá de las fronteras._ ✈️`,
    prospecto.nacionalidad
  );

  const datosPDF = {
    idReferencia: referenciaPDF,
    nombreCliente: nombreTitularLimpio,
    telefono: prospecto.telefono,
    servicio: catalogoActual.nombre,
    personasIncluidas: personasFinales,
    precioPorPersona: precioPorPersonaUSD,
    pagoInicial: pagoInicialUSD,
    montoGestion: montoGestionUSD,
    pagosConfirmados: Number(prospecto.pagos_confirmados) || 0,
    condiciones: condicionesCotizacion,
    asesor: prospecto.vendedor_nombre || 'Equipo ACF',
  };

  const handleVistaPreviaPDF = async () => {
    try {
      setMensajeAlerta(null);
      setProcesandoPDF('preview');
      await abrirVistaPreviaPDF(datosPDF);
    } catch (error: unknown) {
      setMensajeAlerta({
        tipo: 'error',
        texto: `No se pudo abrir la vista previa PDF: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setProcesandoPDF(null);
    }
  };

  const handleDescargarPDF = async () => {
    try {
      setMensajeAlerta(null);
      setProcesandoPDF('descarga');
      await descargarCotizacionPDF(datosPDF);
    } catch (error: unknown) {
      setMensajeAlerta({
        tipo: 'error',
        texto: `No se pudo generar el PDF: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setProcesandoPDF(null);
    }
  };

  const handleCambioEstado = (nuevoEstado: string) => {
    setEstado(nuevoEstado);
    setMensajeAlerta(null);
    if (nuevoEstado === 'Primer_Pago' && estatusPago === 'Pendiente') {
      setEstatusPago('Abono_Inicial');
    }
    if (nuevoEstado === 'Finalizado' || nuevoEstado === 'No_Interesado') {
      setProximoRecontacto('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMensajeAlerta(null);

    if (esFinalizado && !esAdminFinal) {
      setMensajeAlerta({
        tipo: 'error',
        texto: 'Solo un administrador puede finalizar y archivar expedientes en la Base Histórica.',
      });
      return;
    }

    if (faltaResultadoFinal) {
      setMensajeAlerta({
        tipo: 'error',
        texto:
          'Para finalizar el trámite debes indicar si el resultado fue "Aprobado" o "Denegado / Cancelado".',
      });
      return;
    }

    if (requierePagoYEstaPendiente) {
      setMensajeAlerta({
        tipo: 'error',
        texto:
          'Para guardar en "Venta concretada" o "Finalizado", el estado de pagos debe ser al menos "Abono inicial realizado".',
      });
      return;
    }

    if (requiereLiquidacion) {
      setMensajeAlerta({
        tipo: 'error',
        texto:
          'Para archivar un trámite como "Aprobado", el estado de pagos debe estar en "Trámite liquidado".',
      });
      return;
    }

    setGuardando(true);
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

      const hoyLocal = obtenerHoyLocalISO();
      const ahoraISO = new Date().toISOString();
      const fechaAgendaFinal =
        esFinalizado || estado === 'No_Interesado' ? null : proximoRecontacto || null;

      const payloadProspecto: Record<string, unknown> = {
        estado,
        estatus_documentos: estatusDocs,
        estatus_pago: estatusPago,
        estatus_cita: estatusCita,
        resultado_tramite: resultadoTramite,
        ultimo_contacto: ahoraISO,
      };

      if (fechaAgendaFinal) {
        payloadProspecto.proximo_seguimiento = `${fechaAgendaFinal}T${horaRecontacto || '10:00'}:00`;
        payloadProspecto.proxima_accion =
          detallesInteraccion.trim() || 'Llamada de seguimiento';
        payloadProspecto.canal_proximo_seguimiento =
          tipoInteraccion === 'WhatsApp' || tipoInteraccion === 'Oficina'
            ? tipoInteraccion
            : 'Llamada';
      } else if (esFinalizado || estado === 'No_Interesado') {
        payloadProspecto.proximo_seguimiento = null;
      }

      if (estado === 'Primer_Pago' || estatusPago === 'Abono_Inicial') {
        payloadProspecto.estado_contratacion = 'Pago inicial confirmado';
        if ((Number(prospecto.pagos_confirmados) || 0) === 0 && pagoInicialUSD > 0) {
          payloadProspecto.pagos_confirmados = pagoInicialUSD;
        }
      }

      if (estatusPago === 'Liquidado') {
        payloadProspecto.estado_contratacion = 'Contratado';
        if (totalCotizacionUSD > 0) {
          payloadProspecto.pagos_confirmados = Math.max(
            Number(prospecto.pagos_confirmados) || 0,
            totalCotizacionUSD
          );
        }
      }

      const { error: updateError } = await supabase
        .from('prospectos')
        .update(payloadProspecto)
        .eq('id', prospecto.id);

      if (updateError) throw updateError;

      const etiquetaEtapaActual =
        estado === 'Finalizado'
          ? 'Trámite finalizado'
          : estado === 'No_Interesado'
          ? 'No interesado'
          : obtenerConfigEtapa(estado).titulo;

      const notaBitacora =
        detallesInteraccion.trim() ||
        (esFinalizado
          ? `Trámite finalizado (${
              resultadoTramite === 'Aprobado'
                ? 'Aprobado y Liquidado'
                : 'Denegado / Cancelado'
            }).`
          : `Seguimiento actualizado · Etapa: ${etiquetaEtapaActual}.`);

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: prospecto.id,
        tipo_interaccion: esFinalizado ? 'Cierre de Trámite' : tipoInteraccion,
        fecha_interaccion: hoyLocal,
        detalles: notaBitacora,
        proximo_recontacto: fechaAgendaFinal,
        hora_recontacto: fechaAgendaFinal ? horaRecontacto || null : null,
        resultado:
          esFinalizado
            ? resultadoTramite
            : estado === 'Primer_Pago'
            ? 'Pago inicial confirmado'
            : resultadoAcercamiento,
      };

      if (registradorUuid) {
        payloadActividad.registrado_por = registradorUuid;
      }

      const { error: actividadError } = await supabase
        .from('actividades')
        .insert([payloadActividad]);

      if (actividadError) throw actividadError;

      if (esFinalizado) {
        const etiquetaEstatus =
          resultadoTramite === 'Aprobado'
            ? 'Finalizado - Aprobado (Liquidado)'
            : 'Finalizado - Denegado';

        const { error: historialError } = await supabase.from('historial_clientes').insert([
          {
            fecha_contacto: hoyLocal,
            responsable: prospecto.vendedor_nombre || 'CRM ACF',
            nombre_contacto: nombreTitularLimpio,
            telefono: prospecto.telefono || 'S/N',
            pais: prospecto.familiar_pais || prospecto.nacionalidad || 'México',
            estado_usa: prospecto.titular_estado_eeuu || '',
            familiares_traer: prospecto.familiar_nombre || '-',
            medio: prospecto.medio_contacto || 'CRM ACF',
            estatus: etiquetaEstatus,
            notas_adicionales:
              detallesInteraccion.trim() ||
              `Trámite: ${servicioLimpio} | Resultado: ${resultadoTramite}`,
          },
        ]);

        if (historialError) {
          console.error('Aviso al sincronizar con historial_clientes:', historialError.message);
        }
      }

      onActualizado();
      onClose();
    } catch (error: unknown) {
      setMensajeAlerta({
        tipo: 'error',
        texto: `Error al guardar: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm flex justify-center items-center p-2.5 sm:p-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]">
        {/* Encabezado */}
        <div className="bg-[#00006a] px-4 sm:px-6 py-4 text-white flex justify-between items-start gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
              {nombreTitularLimpio}
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className="text-xs text-blue-200 font-medium">{servicioLimpio}</span>
              {linkWhatsAppDirecto && (
                <a
                  href={linkWhatsAppDirecto}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 bg-emerald-500 hover:bg-emerald-600 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors"
                >
                  <span>WhatsApp</span>
                </a>
              )}
              {linkLlamada && (
                <a
                  href={linkLlamada}
                  className="inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 text-white px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors"
                >
                  <span>Llamar</span>
                </a>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-blue-200 hover:text-white font-bold text-lg px-2 py-0.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Pestañas internas */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 pt-3 flex gap-2">
          <button
            type="button"
            onClick={() => {
              setPestanaActiva('seguimiento');
              setMensajeAlerta(null);
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
              pestanaActiva === 'seguimiento'
                ? 'border-[#00006a] text-[#00006a] bg-blue-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Seguimiento y Bitácora
          </button>
          <button
            type="button"
            onClick={() => {
              setPestanaActiva('cotizacion');
              setMensajeAlerta(null);
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 transition-colors cursor-pointer ${
              pestanaActiva === 'cotizacion'
                ? 'border-[#fa0101] text-[#fa0101] bg-red-50/50'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            Cotización PDF
          </button>
        </div>

        {mensajeAlerta && (
          <div className="px-4 sm:px-6 pt-3 bg-slate-50">
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border flex items-center justify-between gap-2 ${
                mensajeAlerta.tipo === 'error'
                  ? 'bg-red-50 border-red-200 text-[#fa0101]'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              <span>{mensajeAlerta.texto}</span>
              <button
                type="button"
                onClick={() => setMensajeAlerta(null)}
                className="font-black px-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* PESTAÑA 1: SEGUIMIENTO */}
        {pestanaActiva === 'seguimiento' ? (
          <form
            onSubmit={handleSubmit}
            className="p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto bg-slate-50 flex-1"
          >
            {/* Selector de Etapa Comercial */}
            <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Etapa comercial
                </label>
                <select
                  value={estado}
                  onChange={(e) => handleCambioEstado(e.target.value)}
                  className="w-full border border-[#00006a]/40 p-2 rounded-xl text-xs sm:text-sm font-bold text-[#00006a] bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20"
                >
                  {ETAPAS_COMERCIALES.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.titulo}
                    </option>
                  ))}
                  {esAdminFinal && (
                    <option value="Finalizado">Finalizado (Archivar en Historial)</option>
                  )}
                  <option value="No_Interesado">No interesado</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                  Resultado del contacto
                </label>
                <select
                  value={resultadoAcercamiento}
                  onChange={(e) => setResultadoAcercamiento(e.target.value)}
                  className="w-full border border-slate-300 p-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/20"
                >
                  <option value="Contactado">Contactado</option>
                  <option value="Asesoría realizada">Asesoría realizada</option>
                  <option value="Cotización enviada">Cotización enviada</option>
                  <option value="Pago inicial confirmado">Pago inicial confirmado</option>
                  <option value="Sin respuesta">Sin respuesta</option>
                  <option value="No interesado">No interesado</option>
                </select>
              </div>
            </div>

            {/* Pagos (solo en Venta concretada o Finalizado) */}
            {ETAPAS_CON_PAGO.includes(estado) && (
              <div
                className={`p-4 rounded-xl border space-y-2 ${
                  requierePagoYEstaPendiente || requiereLiquidacion
                    ? 'bg-red-50 border-red-300'
                    : 'bg-emerald-50 border-emerald-200'
                }`}
              >
                <span
                  className={`text-xs font-bold uppercase ${
                    requierePagoYEstaPendiente || requiereLiquidacion
                      ? 'text-red-800'
                      : 'text-emerald-900'
                  }`}
                >
                  Estado de pagos
                </span>
                <select
                  value={estatusPago}
                  onChange={(e) => setEstatusPago(e.target.value)}
                  className={`w-full border p-2 rounded-lg bg-white text-xs sm:text-sm font-bold text-slate-800 ${
                    requierePagoYEstaPendiente || requiereLiquidacion
                      ? 'border-red-400'
                      : 'border-emerald-300'
                  }`}
                >
                  <option value="Pendiente">Pendiente de pago</option>
                  <option value="Abono_Inicial">
                    Abono inicial confirmado (${pagoInicialUSD.toLocaleString('en-US')} USD)
                  </option>
                  {esAdminFinal && <option value="Liquidado">Trámite liquidado</option>}
                </select>

                {requierePagoYEstaPendiente && (
                  <p className="text-[11px] text-red-700 font-bold">
                    Registra al menos el "Abono inicial confirmado" para guardar en esta etapa.
                  </p>
                )}
                {requiereLiquidacion && (
                  <p className="text-[11px] text-red-700 font-bold">
                    Para archivar un trámite aprobado en el Historial, el pago debe estar liquidado.
                  </p>
                )}
              </div>
            )}

            {/* Control administrativo opcional (solo Admin cuando es Cliente o Finalizado) */}
            {esAdminFinal && ETAPAS_CON_PAGO.includes(estado) && (
              <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Documentación
                  </label>
                  <select
                    value={estatusDocs}
                    onChange={(e) => setEstatusDocs(e.target.value)}
                    className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs font-medium text-slate-700"
                  >
                    <option value="Pendientes">Pendientes</option>
                    <option value="Fotos_Recibidas">Recibidos por WhatsApp</option>
                    <option value="Escaneados">Escaneados (PDF)</option>
                    <option value="Fisicos">Entregados en oficina</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                    Cita consular
                  </label>
                  <select
                    value={estatusCita}
                    onChange={(e) => setEstatusCita(e.target.value)}
                    className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs font-medium text-slate-700"
                  >
                    <option value="Sin_Agendar">Pendiente de agendar</option>
                    <option value="Agendada">Cita agendada</option>
                    <option value="Asistio">Asistió a cita</option>
                  </select>
                </div>

                {esFinalizado && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">
                      Resultado final
                    </label>
                    <select
                      value={resultadoTramite}
                      onChange={(e) => setResultadoTramite(e.target.value)}
                      className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs font-bold text-slate-800"
                    >
                      <option value="En_Proceso">Seleccionar...</option>
                      <option value="Aprobado">Visa aprobada</option>
                      <option value="Denegado">Denegado / Cancelado</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Bitácora y Agenda */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
              <span className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                {esFinalizado ? 'Notas de cierre del trámite' : 'Bitácora y próximo seguimiento'}
              </span>

              {!esFinalizado && estado !== 'No_Interesado' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Canal</label>
                    <select
                      value={tipoInteraccion}
                      onChange={(e) => setTipoInteraccion(e.target.value)}
                      className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs"
                    >
                      <option value="Llamada">Llamada telefónica</option>
                      <option value="WhatsApp">Mensaje de WhatsApp</option>
                      <option value="Oficina">Visita en oficina</option>
                      <option value="Seguimiento">Seguimiento programado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Próxima fecha (Agenda)
                    </label>
                    <input
                      type="date"
                      value={proximoRecontacto}
                      onChange={(e) => setProximoRecontacto(e.target.value)}
                      className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs font-bold text-[#00006a]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Hora</label>
                    <input
                      type="time"
                      value={horaRecontacto}
                      onChange={(e) => setHoraRecontacto(e.target.value)}
                      className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs font-bold text-[#00006a]"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                  {esFinalizado
                    ? 'Al finalizar este trámite saldrá del tablero activo y quedará archivado en la Base Histórica y el Dashboard.'
                    : 'El prospecto se marcará como No interesado y no generará nuevos recordatorios.'}
                </p>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {esFinalizado ? 'Observaciones finales (opcional)' : 'Notas y acuerdos'}
                </label>
                <textarea
                  rows={2}
                  value={detallesInteraccion}
                  onChange={(e) => setDetallesInteraccion(e.target.value)}
                  placeholder={
                    esFinalizado
                      ? 'Ej. Visa aprobada por 10 años, pago liquidado y documentos entregados...'
                      : 'Ej. Pidió recontactar el viernes después de confirmar con su familia...'
                  }
                  className="w-full border border-slate-300 p-2.5 rounded-lg bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
                />
              </div>

              {historialActividades.length > 0 && (
                <div className="space-y-1.5 max-h-32 overflow-y-auto pt-2 border-t border-slate-100">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Historial previo ({historialActividades.length})
                  </p>
                  {historialActividades.map((act) => (
                    <div
                      key={act.id}
                      className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#00006a]">{act.tipo_interaccion}</span>
                        <span className="text-[11px] text-slate-500">
                          {formatearFechaCorta(act.fecha_interaccion)}
                        </span>
                      </div>
                      <p className="text-slate-700 mt-0.5">{act.detalles}</p>
                      {act.proximo_recontacto && (
                        <span className="text-[10px] font-bold text-amber-700 block mt-0.5">
                          Programado para: {formatearFechaCorta(act.proximo_recontacto)}
                          {act.hora_recontacto ? ` · ${act.hora_recontacto}` : ''}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-600 font-bold rounded-xl hover:bg-slate-200 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="px-5 py-2 bg-[#fa0101] text-white rounded-xl font-bold hover:bg-red-700 shadow-sm text-xs cursor-pointer disabled:opacity-60"
              >
                {guardando
                  ? 'Guardando...'
                  : esFinalizado
                  ? 'Finalizar y archivar'
                  : 'Guardar registro'}
              </button>
            </div>
          </form>
        ) : (
          /* PESTAÑA 2: GENERADOR DE COTIZACIÓN PDF */
          <div className="p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto bg-slate-50 flex-1">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                  Datos para cotización corporativa
                </h3>
                <span className="text-[11px] font-bold bg-blue-50 text-[#00006a] px-2.5 py-0.5 rounded-full border border-blue-200">
                  Ref: {referenciaPDF}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Servicio y tarifa oficial
                  </label>
                  <select
                    value={servicioCotizacion}
                    onChange={(e) => setServicioCotizacion(e.target.value)}
                    className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs sm:text-sm font-bold text-slate-800"
                  >
                    {CATALOGO_SERVICIOS_ACF.map((item) => (
                      <option key={item.nombre} value={item.nombre}>
                        {item.nombre} ({formatearMonedaUSD(item.precio)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tarifa por persona
                  </label>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-black text-[#00006a] tabular-nums">
                    {formatearMonedaUSD(precioPorPersonaUSD)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Solicitantes incluidos (uno por línea o separados por coma)
                </label>
                <textarea
                  rows={2}
                  value={personasTexto}
                  onChange={(e) => setPersonasTexto(e.target.value)}
                  placeholder="Ej. Mamá: Isabel Ruiz&#10;Papá: Juan Pérez"
                  className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Condiciones de pago / Observaciones
                </label>
                <textarea
                  rows={2}
                  value={condicionesCotizacion}
                  onChange={(e) => setCondicionesCotizacion(e.target.value)}
                  className="w-full border border-slate-300 p-2 rounded-lg bg-white text-xs sm:text-sm"
                />
              </div>
            </div>

            {/* Tarjeta de vista previa en vivo */}
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-2xs space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-500">
                    {catalogoActual.nombre} · {cantidadSolicitantes}{' '}
                    {cantidadSolicitantes === 1 ? 'solicitante' : 'solicitantes'}
                  </p>
                  <p className="text-2xl font-black text-[#00006a] tabular-nums">
                    {formatearMonedaUSD(totalCotizacionUSD)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-1.5 text-right">
                    <p className="text-[10px] font-bold text-[#00006a] uppercase">Apartado</p>
                    <p className="text-sm font-black text-[#00006a] tabular-nums">
                      ${pagoInicialUSD.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-1.5 text-right">
                    <p className="text-[10px] font-bold text-red-700 uppercase">Inicio trámite</p>
                    <p className="text-sm font-black text-[#fa0101] tabular-nums">
                      ${montoGestionUSD.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                <span className="font-bold text-slate-800">Condiciones:</span>{' '}
                {condicionesCotizacion || 'Sin observaciones adicionales.'}
              </p>
            </div>

            {/* Botones de Vista Previa, Descarga PDF y WhatsApp */}
            <div className="flex flex-col sm:flex-row flex-wrap justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void handleVistaPreviaPDF()}
                disabled={procesandoPDF !== null}
                className="inline-flex items-center justify-center gap-1.5 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{procesandoPDF === 'preview' ? 'Abriendo...' : 'Vista previa PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDescargarPDF()}
                disabled={procesandoPDF !== null}
                className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border border-[#00006a]/30 text-[#00006a] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>{procesandoPDF === 'descarga' ? 'Generando...' : 'Descargar PDF'}</span>
              </button>

              {linkWhatsAppCotizacion && (
                <a
                  href={linkWhatsAppCotizacion}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors"
                >
                  <span>Enviar por WhatsApp</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}