import { useEffect, useState, type SyntheticEvent } from 'react';
import { supabase } from './supabase';
import {
  DEPARTAMENTOS_GUATEMALA,
  ESTADOS_EEUU,
  ESTADOS_MEXICO,
  ETAPAS_COMERCIALES,
  OBJECIONES_PRINCIPALES,
  TARIFAS_ACF,
  esUUIDValido,
  normalizarEtapaId,
  obtenerFamiliaresDeProspecto,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerPrecioTarifa,
  serializarFamiliaresTexto,
  type FamiliarDetalle,
  type ProspectoCRM,
} from './tiposCRM';

interface Props {
  isOpen: boolean;
  prospecto: ProspectoCRM;
  nombreAsesor?: string;
  onClose: () => void;
  onGuardado: () => void;
}

function esMenorDe55(edad?: string | null, paqueteFam?: string | null): boolean {
  const edadNum = Number(edad);
  if (edad && !Number.isNaN(edadNum) && edadNum > 0) {
    return edadNum < 55;
  }
  const p = (paqueteFam || '').toLowerCase();
  return p.includes('básico') || p.includes('basico') || p.includes('menor');
}

function separarNombreCompleto(nombreCompleto: string): { nombres: string; apellidos: string } {
  const limpio = (nombreCompleto || '').replace(/\s*\(Trae a [^)]+\)\s*/i, '').trim();
  const partes = limpio.split(/\s+/);
  if (partes.length <= 1) return { nombres: limpio, apellidos: '' };
  if (partes.length === 2) return { nombres: partes[0], apellidos: partes[1] };
  return {
    nombres: partes.slice(0, partes.length - 2).join(' '),
    apellidos: partes.slice(partes.length - 2).join(' '),
  };
}

function separarTelefono(telefono?: string | null): { lada: string; numero: string } {
  const limpio = (telefono || '').trim();
  if (limpio.startsWith('+502')) return { lada: '+502', numero: limpio.slice(4).trim() };
  if (limpio.startsWith('+52')) return { lada: '+52', numero: limpio.slice(3).trim() };
  if (limpio.startsWith('+1')) return { lada: '+1', numero: limpio.slice(2).trim() };
  return { lada: '+52', numero: limpio };
}

function crearFamiliarVacio(
  pais: 'México' | 'Guatemala',
  destinoEeuu: string,
  servicio: string,
  paquete: string,
  esDirecto: boolean
): FamiliarDetalle {
  return {
    id: `fam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    parentesco: esDirecto ? 'Titular' : 'Mamá',
    nombres: '',
    apellidos: '',
    pais,
    estado: pais === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA[0] : ESTADOS_MEXICO[0],
    edad: '',
    destino_eeuu: destinoEeuu || '',
    solicito_visa_antes: 'Por confirmar',
    cuenta_pasaporte: 'Por confirmar',
    estado_en_eeuu_antes: 'Por confirmar',
    acompanamiento_especial: 'Por confirmar',
    estado_contratacion: 'Pendiente',
    servicio,
    paquete,
    precio_usd: obtenerPrecioTarifa(servicio, paquete),
  };
}

export default function CompletarExpedienteModal({
  isOpen,
  prospecto,
  nombreAsesor,
  onClose,
  onGuardado,
}: Props) {
  const [tipoModelo, setTipoModelo] = useState<'familiar_usa' | 'directo'>('familiar_usa');

  // 1. Información de contacto
  const [nombresTitular, setNombresTitular] = useState('');
  const [apellidosTitular, setApellidosTitular] = useState('');
  const [lada, setLada] = useState('+52');
  const [telefono, setTelefono] = useState('');
  const [paisSolicitantes, setPaisSolicitantes] = useState<'México' | 'Guatemala'>('México');
  const [estadoUsa, setEstadoUsa] = useState('');
  const [asesorResponsable, setAsesorResponsable] = useState('');
  const [vendedorIdValido, setVendedorIdValido] = useState<string | null>(null);

  // 2. Información comercial
  const [servicio, setServicio] = useState('Visa de Turista');
  const [paquete, setPaquete] = useState('Completo');
  const [origen, setOrigen] = useState('Volante / Tarjeta');
  const [objecionPrincipal, setObjecionPrincipal] = useState('Por determinar');

  // 3. Familiares solicitantes
  const [familiares, setFamiliares] = useState<FamiliarDetalle[]>([]);

  // 4. Avance y seguimiento comercial
  const [etapaComercial, setEtapaComercial] = useState('Primer_Contacto');
  const [resultadoAcercamiento, setResultadoAcercamiento] = useState('Contactado');
  const [prioridad, setPrioridad] = useState('Media');
  const [proximaAccion, setProximaAccion] = useState('Llamada de seguimiento');
  const [fechaSeguimiento, setFechaSeguimiento] = useState('');
  const [horaSeguimiento, setHoraSeguimiento] = useState('17:00');
  const [canalSeguimiento, setCanalSeguimiento] = useState('Llamada');
  const [notasLlamada, setNotasLlamada] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const { nombres, apellidos } = separarNombreCompleto(prospecto.nombre_cliente);
    const { lada: ladaIni, numero: numIni } = separarTelefono(prospecto.telefono);
    const paisDetectado: 'México' | 'Guatemala' =
      obtenerPaisLimpio(prospecto) === 'Guatemala' ? 'Guatemala' : 'México';
    const modeloIni = prospecto.tipo_modelo === 'directo' ? 'directo' : 'familiar_usa';
    const servicioIni = prospecto.tipo_tramite === 'Ambas' ? 'Ambas' : 'Visa de Turista';
    const paqueteIni =
      prospecto.tipo_paquete && prospecto.tipo_paquete.toLowerCase().includes('básico')
        ? 'Básico'
        : 'Completo';

    setTipoModelo(modeloIni);
    setNombresTitular(nombres);
    setApellidosTitular(apellidos);
    setLada(ladaIni);
    setTelefono(numIni);
    setPaisSolicitantes(paisDetectado);
    setEstadoUsa(prospecto.titular_estado_eeuu || '');
    setAsesorResponsable(prospecto.vendedor_nombre || nombreAsesor || 'Equipo ACF');
    setVendedorIdValido(esUUIDValido(prospecto.vendedor_id) ? prospecto.vendedor_id.trim() : null);
    setServicio(servicioIni);
    setPaquete(paqueteIni);
    setOrigen(prospecto.medio_contacto || 'Volante / Tarjeta');
    setObjecionPrincipal(prospecto.objecion_principal || 'Por determinar');

    const existentes = obtenerFamiliaresDeProspecto(prospecto);
    if (existentes.length > 0) {
      setFamiliares(existentes);
    } else {
      const inicial = crearFamiliarVacio(
        paisDetectado,
        prospecto.titular_estado_eeuu || '',
        servicioIni,
        paqueteIni,
        modeloIni === 'directo'
      );
      if (modeloIni === 'directo') {
        inicial.nombres = nombres;
        inicial.apellidos = apellidos;
      }
      setFamiliares([inicial]);
    }

    const etapaActual = normalizarEtapaId(prospecto.estado);
    setEtapaComercial(etapaActual === 'Nuevos' ? 'Primer_Contacto' : etapaActual);
    setResultadoAcercamiento('Contactado');
    setPrioridad(
      prospecto.prioridad && prospecto.prioridad !== 'Por determinar'
        ? prospecto.prioridad
        : 'Media'
    );
    setProximaAccion(prospecto.proxima_accion || 'Llamada de seguimiento');
    setCanalSeguimiento(prospecto.canal_proximo_seguimiento || 'Llamada');

    if (prospecto.proximo_seguimiento) {
      const matchFecha = prospecto.proximo_seguimiento.match(/^(\d{4}-\d{2}-\d{2})/);
      setFechaSeguimiento(matchFecha ? matchFecha[1] : '');
    } else {
      setFechaSeguimiento('');
    }
    setHoraSeguimiento('17:00');
    setNotasLlamada(prospecto.notas_iniciales || '');
    setMensajeError(null);
  }, [isOpen, prospecto, nombreAsesor]);

  if (!isOpen) return null;

  const familiaresActivosLista = familiares.filter(
    (f) => f.estado_contratacion !== 'No continúa'
  );
  const solicitantesActivosCount = familiaresActivosLista.length;
  const totalEstimadoActual = familiaresActivosLista.reduce(
    (acc, f) =>
      acc +
      (esMenorDe55(f.edad, f.paquete)
        ? Math.max(0, Number(f.precio_usd) || 0)
        : TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO),
    0
  );

  const handleCambioPaqueteGlobal = (nuevoPaquete: string) => {
    setPaquete(nuevoPaquete);
    setFamiliares((prev) =>
      prev.map((item) => {
        const edadNum = Number(item.edad);
        // Si ya tiene edad >= 55, mantiene tarifa fija de adulto ($2,200)
        if (item.edad && !Number.isNaN(edadNum) && edadNum >= 55) {
          return {
            ...item,
            paquete: 'Completo',
            precio_usd: TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO,
          };
        }
        return {
          ...item,
          paquete: nuevoPaquete,
          precio_usd:
            nuevoPaquete === 'Básico'
              ? item.precio_usd === TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO
                ? TARIFAS_ACF.PRECIO_PAQUETE_BASICO
                : item.precio_usd
              : TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO,
        };
      })
    );
  };

  const actualizarFamiliar = <K extends keyof FamiliarDetalle>(
    indice: number,
    campo: K,
    valor: FamiliarDetalle[K]
  ) => {
    setFamiliares((prev) =>
      prev.map((item, idx) => {
        if (idx !== indice) return item;
        const actualizado: FamiliarDetalle = { ...item, [campo]: valor };

        if (campo === 'pais') {
          actualizado.estado =
            valor === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA[0] : ESTADOS_MEXICO[0];
        }

        if (campo === 'edad') {
          const edadStr = String(valor || '').trim();
          const edadNum = Number(edadStr);
          if (edadStr && !Number.isNaN(edadNum) && edadNum > 0) {
            if (edadNum >= 55) {
              actualizado.paquete = 'Completo';
              actualizado.precio_usd = TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;
            } else {
              actualizado.paquete = 'Básico';
              if (
                !actualizado.precio_usd ||
                actualizado.precio_usd === TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO
              ) {
                actualizado.precio_usd = TARIFAS_ACF.PRECIO_PAQUETE_BASICO;
              }
            }
          }
        }

        return actualizado;
      })
    );
  };

  const agregarFamiliar = () => {
    setFamiliares((prev) => [
      ...prev,
      crearFamiliarVacio(paisSolicitantes, estadoUsa, servicio, paquete, false),
    ]);
  };

  const quitarFamiliar = (indice: number) => {
    setFamiliares((prev) => prev.filter((_, idx) => idx !== indice));
  };

  const handleCambioModelo = (nuevoModelo: 'familiar_usa' | 'directo') => {
    setTipoModelo(nuevoModelo);
    if (nuevoModelo === 'directo' && familiares.length === 1 && !familiares[0].nombres.trim()) {
      setFamiliares([
        {
          ...familiares[0],
          parentesco: 'Titular',
          nombres: nombresTitular,
          apellidos: apellidosTitular,
        },
      ]);
    }
  };

  const handleSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMensajeError(null);

    const familiaresValidos = familiares
      .map((f) => {
        const menor55 = esMenorDe55(f.edad, f.paquete);
        const precioFinal = menor55
          ? Math.max(0, Number(f.precio_usd) || 0)
          : TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;

        return {
          ...f,
          nombres: f.nombres.trim(),
          apellidos: f.apellidos.trim(),
          destino_eeuu: f.destino_eeuu || estadoUsa,
          servicio,
          paquete: menor55 ? 'Básico' : 'Completo',
          precio_usd: precioFinal,
        };
      })
      .filter((f) => f.nombres || f.apellidos);

    if (familiaresValidos.length === 0) {
      setMensajeError('Agrega al menos un solicitante con su nombre para completar el expediente.');
      return;
    }

    setGuardando(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uidSesion = session?.user?.id;
      const vendedorIdFinal = esUUIDValido(vendedorIdValido)
        ? vendedorIdValido
        : esUUIDValido(prospecto.vendedor_id)
        ? prospecto.vendedor_id.trim()
        : esUUIDValido(uidSesion)
        ? uidSesion
        : null;

      const registradoPorUuid = esUUIDValido(uidSesion) ? uidSesion : vendedorIdFinal;

      const nombreTitularCompleto = `${nombresTitular.trim()} ${apellidosTitular.trim()}`.trim();
      const telefonoCompleto = `${lada} ${telefono.trim()}`.trim();
      const primerFamiliar = familiaresValidos[0];
      const solicitantesActivos = familiaresValidos.filter(
        (f) => f.estado_contratacion !== 'No continúa'
      );
      const valorPotencialTotal = solicitantesActivos.reduce(
        (acc, f) => acc + (Number(f.precio_usd) || 0),
        0
      );

      const ahoraISO = new Date().toISOString();
      const proximoSeguimientoISO = fechaSeguimiento
        ? `${fechaSeguimiento}T${horaSeguimiento || '10:00'}:00`
        : null;

      const estadoFinal =
        resultadoAcercamiento === 'No interesado' ? 'No_Interesado' : etapaComercial;

      const payloadUpdate: Record<string, unknown> = {
        nombre_cliente: nombreTitularCompleto,
        telefono: telefonoCompleto,
        nacionalidad: `${paisSolicitantes} (${primerFamiliar.estado})`,
        titular_estado_eeuu: estadoUsa || null,
        medio_contacto: origen,
        tipo_tramite: servicio,
        tipo_paquete: paquete,
        tipo_modelo: tipoModelo,
        objecion_principal: objecionPrincipal,
        familiar_nombre: serializarFamiliaresTexto(familiaresValidos),
        familiar_pais: primerFamiliar.pais,
        familiar_estado: primerFamiliar.estado,
        familiares_detalle: familiaresValidos,
        expediente_completo: true,
        estado: estadoFinal,
        prioridad,
        valor_potencial: valorPotencialTotal,
        ultimo_contacto: ahoraISO,
        proximo_seguimiento: proximoSeguimientoISO,
        proxima_accion: proximaAccion,
        canal_proximo_seguimiento: canalSeguimiento,
        vendedor_nombre: asesorResponsable || nombreAsesor || 'Equipo ACF',
      };

      if (vendedorIdFinal) {
        payloadUpdate.vendedor_id = vendedorIdFinal;
      }

      const { error: errorUpdate } = await supabase
        .from('prospectos')
        .update(payloadUpdate)
        .eq('id', prospecto.id);

      if (errorUpdate) throw errorUpdate;

      const payloadActividad: Record<string, unknown> = {
        prospecto_id: prospecto.id,
        tipo_interaccion: canalSeguimiento || 'Llamada',
        fecha_interaccion: obtenerHoyLocalISO(),
        detalles:
          notasLlamada.trim() ||
          `Expediente completado durante primera llamada. ${solicitantesActivos.length} solicitante(s) activo(s).`,
        proximo_recontacto: fechaSeguimiento || null,
        hora_recontacto: fechaSeguimiento ? horaSeguimiento || null : null,
        resultado: resultadoAcercamiento,
        objecion_principal: objecionPrincipal !== 'Por determinar' ? objecionPrincipal : null,
        canal_siguiente: canalSeguimiento,
      };

      if (registradoPorUuid) {
        payloadActividad.registrado_por = registradoPorUuid;
      }

      const { error: errorAct } = await supabase.from('actividades').insert([payloadActividad]);

      if (errorAct) throw errorAct;

      onGuardado();
      onClose();
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : error && typeof error === 'object' && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Error desconocido';
      console.error('Error al completar expediente:', error);
      setMensajeError(`No se pudo guardar el expediente: ${msg}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm flex justify-center items-center p-2 sm:p-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[94vh]">
        <div className="bg-[#00006a] px-5 sm:px-6 py-4 text-white flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">Completar expediente</h2>
            <p className="text-blue-200 text-xs sm:text-sm mt-0.5">
              Actualice la información durante la primera llamada con el prospecto.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-blue-200 hover:text-white text-xl font-bold px-2 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-5 bg-[#f8fafc]"
        >
          {mensajeError && (
            <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-3 text-xs sm:text-sm font-bold">
              {mensajeError}
            </div>
          )}

          <div className="flex justify-center">
            <div className="inline-grid grid-cols-2 bg-white border border-slate-200 p-1 rounded-xl shadow-2xs w-full max-w-md">
              <button
                type="button"
                onClick={() => handleCambioModelo('familiar_usa')}
                className={`py-2 px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  tipoModelo === 'familiar_usa'
                    ? 'bg-[#00006a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Familiar en EE. UU.
              </button>
              <button
                type="button"
                onClick={() => handleCambioModelo('directo')}
                className={`py-2 px-4 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                  tipoModelo === 'directo'
                    ? 'bg-[#00006a] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Solicitante directo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-2.5">
                <h3 className="text-sm font-black text-[#00006a]">1. Información de contacto</h3>
              </div>
              <div className="p-4 space-y-3 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Titular <span className="text-[#fa0101]">*</span>
                  </label>
                  <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                    <input
                      required
                      type="text"
                      value={nombresTitular}
                      onChange={(e) => setNombresTitular(e.target.value)}
                      placeholder="Nombre(s)"
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                    />
                    <input
                      required
                      type="text"
                      value={apellidosTitular}
                      onChange={(e) => setApellidosTitular(e.target.value)}
                      placeholder="Apellidos"
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Teléfono / WhatsApp <span className="text-[#fa0101]">*</span>
                  </label>
                  <div className="sm:col-span-2 flex gap-2">
                    <select
                      value={lada}
                      onChange={(e) => setLada(e.target.value)}
                      className="border border-slate-300 rounded-lg px-2 py-1.5 font-bold text-[#00006a] bg-slate-50"
                    >
                      <option value="+52">+52</option>
                      <option value="+1">+1</option>
                      <option value="+502">+502</option>
                    </select>
                    <input
                      required
                      type="tel"
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value.replace(/[^0-9\s-]/g, ''))}
                      className="flex-1 min-w-0 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#00006a]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    País de los solicitantes <span className="text-[#fa0101]">*</span>
                  </label>
                  <select
                    value={paisSolicitantes}
                    onChange={(e) => {
                      const nuevoPais = e.target.value as 'México' | 'Guatemala';
                      setPaisSolicitantes(nuevoPais);
                      setFamiliares((prev) =>
                        prev.map((f) => ({
                          ...f,
                          pais: nuevoPais,
                          estado:
                            nuevoPais === 'Guatemala'
                              ? DEPARTAMENTOS_GUATEMALA[0]
                              : ESTADOS_MEXICO[0],
                        }))
                      );
                    }}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="México">México</option>
                    <option value="Guatemala">Guatemala</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Estado en EE. UU.{' '}
                    {tipoModelo === 'familiar_usa' && <span className="text-[#fa0101]">*</span>}
                  </label>
                  <select
                    required={tipoModelo === 'familiar_usa'}
                    value={estadoUsa}
                    onChange={(e) => setEstadoUsa(e.target.value)}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="">Seleccionar estado</option>
                    {ESTADOS_EEUU.map((est) => (
                      <option key={est} value={est}>
                        {est}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">Asesor responsable</label>
                  <input
                    type="text"
                    readOnly
                    value={asesorResponsable}
                    className="sm:col-span-2 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-600 font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-2.5">
                <h3 className="text-sm font-black text-[#00006a]">2. Información comercial</h3>
              </div>
              <div className="p-4 space-y-3 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Servicio <span className="text-[#fa0101]">*</span>
                  </label>
                  <select
                    value={servicio}
                    onChange={(e) => setServicio(e.target.value)}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="Visa de Turista">Visa de Turista</option>
                    <option value="Ambas">Ambas (Visa y Pasaporte incluido)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Paquete base <span className="text-[#fa0101]">*</span>
                  </label>
                  <select
                    value={paquete}
                    onChange={(e) => handleCambioPaqueteGlobal(e.target.value)}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="Completo">Completo · Adultos 55+ ($2,200 USD fijo)</option>
                    <option value="Básico">Básico · Menores de 55 (Precio editable)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">
                    Origen <span className="text-[#fa0101]">*</span>
                  </label>
                  <select
                    value={origen}
                    onChange={(e) => setOrigen(e.target.value)}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="Facebook">Facebook</option>
                    <option value="WhatsApp Directo">WhatsApp Directo</option>
                    <option value="TikTok / Instagram">TikTok / Instagram</option>
                    <option value="Recomendación">Recomendación de cliente</option>
                    <option value="Volante / Tarjeta">Volante / Tarjeta</option>
                    <option value="Llamada directa">Llamada directa</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">Último contacto</label>
                  <div className="sm:col-span-2 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-500 flex items-center justify-between">
                    <span>
                      {prospecto.ultimo_contacto
                        ? new Date(prospecto.ultimo_contacto).toLocaleDateString('es-MX')
                        : 'Sin contacto registrado'}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">Auto</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <label className="font-bold text-slate-700">Objeción principal</label>
                  <select
                    value={objecionPrincipal}
                    onChange={(e) => setObjecionPrincipal(e.target.value)}
                    className="sm:col-span-2 border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:border-[#00006a]"
                  >
                    {OBJECIONES_PRINCIPALES.map((obj) => (
                      <option key={obj} value={obj}>
                        {obj}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-[#00006a]">3. Familiares solicitantes</h3>
                <span className="text-xs font-bold text-[#00006a] bg-white border border-blue-200 px-2.5 py-0.5 rounded-full">
                  55+ años: $2,200 USD · Menores de 55: precio editable
                </span>
                <span className="text-xs font-black text-white bg-[#00006a] px-2.5 py-0.5 rounded-full tabular-nums">
                  Total ({solicitantesActivosCount}): ${totalEstimadoActual.toLocaleString('en-US')}{' '}
                  USD
                </span>
              </div>
              <button
                type="button"
                onClick={agregarFamiliar}
                className="bg-white hover:bg-[#00006a] text-[#00006a] hover:text-white border border-[#00006a]/30 px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                + Agregar otro familiar
              </button>
            </div>

            <div className="p-4 space-y-4">
              {familiares.map((fam, idx) => {
                const esEditablePrecio = esMenorDe55(fam.edad, fam.paquete);
                const precioVisible = esEditablePrecio
                  ? fam.precio_usd
                  : TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;

                return (
                  <div
                    key={fam.id}
                    className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                          Solicitante #{idx + 1}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            esEditablePrecio
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-blue-50 text-[#00006a] border-blue-200'
                          }`}
                        >
                          {esEditablePrecio
                            ? 'Menor de 55 · Precio editable'
                            : 'Adulto 55+ · Tarifa fija $2,200 USD'}
                        </span>
                      </div>
                      {familiares.length > 1 && (
                        <button
                          type="button"
                          onClick={() => quitarFamiliar(idx)}
                          className="text-xs font-bold text-slate-400 hover:text-[#fa0101] cursor-pointer"
                        >
                          Quitar
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Parentesco
                        </label>
                        <select
                          value={fam.parentesco}
                          onChange={(e) => actualizarFamiliar(idx, 'parentesco', e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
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
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Nombre(s) *
                        </label>
                        <input
                          required
                          type="text"
                          value={fam.nombres}
                          onChange={(e) => actualizarFamiliar(idx, 'nombres', e.target.value)}
                          placeholder="Nombre(s)"
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Apellidos *
                        </label>
                        <input
                          required
                          type="text"
                          value={fam.apellidos}
                          onChange={(e) => actualizarFamiliar(idx, 'apellidos', e.target.value)}
                          placeholder="Apellidos"
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          País
                        </label>
                        <select
                          value={fam.pais}
                          onChange={(e) =>
                            actualizarFamiliar(idx, 'pais', e.target.value as 'México' | 'Guatemala')
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="México">México</option>
                          <option value="Guatemala">Guatemala</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {fam.pais === 'Guatemala' ? 'Departamento' : 'Estado / depto.'}
                        </label>
                        <select
                          value={fam.estado}
                          onChange={(e) => actualizarFamiliar(idx, 'estado', e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          {(fam.pais === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA : ESTADOS_MEXICO).map(
                            (ubic) => (
                              <option key={ubic} value={ubic}>
                                {ubic}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Edad
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={110}
                          value={fam.edad}
                          onChange={(e) => actualizarFamiliar(idx, 'edad', e.target.value)}
                          placeholder="Ej. 45"
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs font-bold text-[#00006a]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Precio (USD)
                        </label>
                        {esEditablePrecio ? (
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={precioVisible}
                            onChange={(e) =>
                              actualizarFamiliar(
                                idx,
                                'precio_usd',
                                Math.max(0, Number(e.target.value) || 0)
                              )
                            }
                            className="w-full border border-amber-400 bg-amber-50/40 rounded-lg px-2 py-1.5 text-xs font-black text-[#00006a] tabular-nums focus:outline-none focus:border-[#00006a]"
                          />
                        ) : (
                          <div className="w-full border border-slate-200 bg-slate-100 rounded-lg px-2 py-1.5 text-xs font-black text-[#00006a] tabular-nums">
                            $2,200
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Destino en EE. UU.
                        </label>
                        <select
                          value={fam.destino_eeuu || estadoUsa}
                          onChange={(e) => actualizarFamiliar(idx, 'destino_eeuu', e.target.value)}
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="">Seleccionar</option>
                          {ESTADOS_EEUU.map((est) => (
                            <option key={est} value={est}>
                              {est}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          ¿Ha solicitado visa antes?
                        </label>
                        <select
                          value={fam.solicito_visa_antes}
                          onChange={(e) =>
                            actualizarFamiliar(idx, 'solicito_visa_antes', e.target.value)
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="Por confirmar">Por confirmar</option>
                          <option value="Sí">Sí</option>
                          <option value="No">No</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          ¿Cuenta con pasaporte?
                        </label>
                        <select
                          value={fam.cuenta_pasaporte}
                          onChange={(e) =>
                            actualizarFamiliar(idx, 'cuenta_pasaporte', e.target.value)
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="Por confirmar">Por confirmar</option>
                          <option value="Sí">Sí</option>
                          <option value="No">No</option>
                          <option value="Vencido">Vencido</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          ¿Ha estado en EE. UU.?
                        </label>
                        <select
                          value={fam.estado_en_eeuu_antes}
                          onChange={(e) =>
                            actualizarFamiliar(idx, 'estado_en_eeuu_antes', e.target.value)
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="Por confirmar">Por confirmar</option>
                          <option value="Sí">Sí</option>
                          <option value="No">No</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Acompañamiento especial
                        </label>
                        <select
                          value={fam.acompanamiento_especial}
                          onChange={(e) =>
                            actualizarFamiliar(idx, 'acompanamiento_especial', e.target.value)
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs"
                        >
                          <option value="Por confirmar">Por confirmar</option>
                          <option value="No requerido">No requerido</option>
                          <option value="Apoyo para lectura">Apoyo para lectura</option>
                          <option value="Movilidad / Silla de ruedas">
                            Movilidad / Silla de ruedas
                          </option>
                          <option value="Apoyo auditivo / Traductor">
                            Apoyo auditivo / Traductor
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Estado de contratación
                        </label>
                        <select
                          value={fam.estado_contratacion}
                          onChange={(e) =>
                            actualizarFamiliar(
                              idx,
                              'estado_contratacion',
                              e.target.value as FamiliarDetalle['estado_contratacion']
                            )
                          }
                          className="w-full border border-slate-300 bg-white rounded-lg px-2 py-1.5 text-xs font-bold text-[#00006a]"
                        >
                          <option value="Pendiente">Pendiente</option>
                          <option value="Interesado">Interesado</option>
                          <option value="Contratado">Contratado</option>
                          <option value="No continúa">No continúa</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
            <div className="bg-blue-50/70 border-b border-slate-200 px-4 py-2.5">
              <h3 className="text-sm font-black text-[#00006a]">4. Avance y seguimiento comercial</h3>
            </div>
            <div className="p-4 space-y-3.5 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Etapa comercial
                  </label>
                  <select
                    value={etapaComercial}
                    onChange={(e) => setEtapaComercial(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs sm:text-sm font-bold text-[#00006a]"
                  >
                    {ETAPAS_COMERCIALES.map((etapa) => (
                      <option key={etapa.id} value={etapa.id}>
                        {etapa.titulo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Resultado del acercamiento
                  </label>
                  <select
                    value={resultadoAcercamiento}
                    onChange={(e) => setResultadoAcercamiento(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="Sin contactar">Sin contactar</option>
                    <option value="Contactado">Contactado</option>
                    <option value="Asesoría realizada">Asesoría realizada</option>
                    <option value="Cotización enviada">Cotización enviada</option>
                    <option value="Sin respuesta">Sin respuesta</option>
                    <option value="No interesado">No interesado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Prioridad</label>
                  <select
                    value={prioridad}
                    onChange={(e) => setPrioridad(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs sm:text-sm font-bold"
                  >
                    <option value="Por determinar">Por determinar</option>
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Próxima acción
                  </label>
                  <select
                    value={proximaAccion}
                    onChange={(e) => setProximaAccion(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="Primer contacto">Primer contacto</option>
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
                    Fecha y hora
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={fechaSeguimiento}
                      onChange={(e) => setFechaSeguimiento(e.target.value)}
                      className="border border-slate-300 bg-white rounded-lg px-2 py-2 text-xs font-bold text-[#00006a]"
                    />
                    <input
                      type="time"
                      value={horaSeguimiento}
                      onChange={(e) => setHoraSeguimiento(e.target.value)}
                      className="border border-slate-300 bg-white rounded-lg px-2 py-2 text-xs font-bold text-[#00006a]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Canal</label>
                  <select
                    value={canalSeguimiento}
                    onChange={(e) => setCanalSeguimiento(e.target.value)}
                    className="w-full border border-slate-300 bg-white rounded-lg px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="Llamada">Llamada</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Oficina">Visita en oficina</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notas y acuerdos de la llamada
                </label>
                <textarea
                  rows={2}
                  value={notasLlamada}
                  onChange={(e) => setNotasLlamada(e.target.value)}
                  placeholder="Registra la información relevante, acuerdos y próximos pasos..."
                  className="w-full border border-slate-300 bg-white rounded-lg px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <p className="text-xs text-slate-500">
              Los datos se actualizarán en el expediente y el seguimiento en la agenda.
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-300 text-[#00006a] font-bold rounded-xl hover:bg-slate-50 text-xs sm:text-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="w-full sm:w-auto px-6 py-2.5 bg-[#fa0101] hover:bg-red-700 text-white rounded-xl font-bold shadow-sm text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {guardando ? 'Guardando...' : 'Guardar expediente'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}