import { useState, type ChangeEvent, type FormEvent } from 'react';
import { supabase } from './supabase';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onGuardado: () => void;
}

const estadosMexico = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas',
  'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México',
  'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit',
  'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí',
  'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
];

const departamentosGuatemala = [
  'Alta Verapaz', 'Baja Verapaz', 'Chimaltenango', 'Chiquimula', 'El Progreso',
  'Escuintla', 'Guatemala', 'Huehuetenango', 'Izabal', 'Jalapa', 'Jutiapa',
  'Petén', 'Quetzaltenango', 'Quiché', 'Retalhuleu', 'Sacatepéquez', 'San Marcos',
  'Santa Rosa', 'Sololá', 'Suchitepéquez', 'Totonicapán', 'Zacapa',
];

function obtenerHoyLocalISO(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export default function NuevoProspectoModal({ isOpen, onClose, onGuardado }: Props) {
  const [tipoModelo, setTipoModelo] = useState<'familiar_usa' | 'directo'>('familiar_usa');

  // Campos compartidos
  const [tipoTramite, setTipoTramite] = useState('Visa de Turista');
  const [tipoPaquete, setTipoPaquete] = useState('Completo_Mayores55');

  // Titular en USA
  const [nombreUsa, setNombreUsa] = useState('');
  const [apellidosUsa, setApellidosUsa] = useState('');
  const [ladaUsa, setLadaUsa] = useState('+1');
  const [telefonoUsa, setTelefonoUsa] = useState('');
  const [estadoUsa, setEstadoUsa] = useState('');
  const [medio, setMedio] = useState('Volante / Tarjeta');

  // Familiar a traer (solo México y Guatemala)
  const [nombreFamiliar, setNombreFamiliar] = useState('');
  const [apellidosFamiliar, setApellidosFamiliar] = useState('');
  const [parentescoFamiliar, setParentescoFamiliar] = useState('Mamá');
  const [paisOrigen, setPaisOrigen] = useState<'México' | 'Guatemala'>('México');
  const [ubicacionDetalle, setUbicacionDetalle] = useState(estadosMexico[0]);

  // Prospecto Directo
  const [nombre, setNombre] = useState('');
  const [apellidoPaterno, setApellidoPaterno] = useState('');
  const [apellidoMaterno, setApellidoMaterno] = useState('');
  const [ladaDirecto, setLadaDirecto] = useState('+52');
  const [telefonoDirecto, setTelefonoDirecto] = useState('');
  const [paisDirecto, setPaisDirecto] = useState<'México' | 'Guatemala'>('México');

  // Calificación inicial
  const [estatusDecision, setEstatusDecision] = useState<
    'Analizando' | 'Confirmado_SI' | 'No_Interesado'
  >('Analizando');
  const [fechaRecontacto, setFechaRecontacto] = useState('');
  const [notas, setNotas] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePaisChange = (nuevoPais: 'México' | 'Guatemala') => {
    setPaisOrigen(nuevoPais);
    if (nuevoPais === 'México') {
      setUbicacionDetalle(estadosMexico[0]);
    } else {
      setUbicacionDetalle(departamentosGuatemala[0]);
    }
  };

  const handleTelefonoChange = (
    e: ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const soloNumeros = e.target.value.replace(/[^0-9\s-]/g, '');
    setter(soloNumeros);
  };

  const limpiarYCerrar = () => {
    setMensajeExito(null);
    setMensajeError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    setMensajeError(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error('No hay sesión activa');

      const { data: perfilActual } = await supabase
        .from('perfiles')
        .select('*')
        .eq('id', session.user.id)
        .maybeSingle();

      const vendedorNombre =
        perfilActual?.nombre_completo ||
        perfilActual?.nombre ||
        session.user.email ||
        'Usuario ACF';

      const estadoEtapa =
        estatusDecision === 'Confirmado_SI'
          ? 'Nuevos'
          : estatusDecision === 'No_Interesado'
          ? 'No_Interesado'
          : 'En Pausa / Agenda';

      let datosAInsertar: Record<string, unknown> = {};

      if (tipoModelo === 'familiar_usa') {
        const nombreCompletoUsa = `${nombreUsa.trim()} ${apellidosUsa.trim()}`.trim();
        const nombreCompletoFam = `${nombreFamiliar.trim()} ${apellidosFamiliar.trim()}`.trim();
        const telefonoCompletoUsa = `${ladaUsa} ${telefonoUsa.trim()}`.trim();

        datosAInsertar = {
          vendedor_id: session.user.id,
          vendedor_nombre: vendedorNombre,
          nombre_cliente: nombreCompletoUsa,
          telefono: telefonoCompletoUsa,
          nacionalidad: `${paisOrigen} (${ubicacionDetalle || 'N/A'})`,
          tipo_tramite: tipoTramite,
          tipo_paquete: tipoPaquete,
          estado: estadoEtapa,
          estatus_documentos: 'Pendientes',
          titular_estado_eeuu: estadoUsa.trim(),
          medio_contacto: medio,
          familiar_nombre: `${parentescoFamiliar}: ${nombreCompletoFam}`,
          familiar_pais: paisOrigen,
          familiar_estado: ubicacionDetalle || 'N/A',
        };
      } else {
        const nombreCompletoDirecto =
          `${nombre.trim()} ${apellidoPaterno.trim()} ${apellidoMaterno.trim()}`.trim();
        const telefonoCompletoDirecto = `${ladaDirecto} ${telefonoDirecto.trim()}`.trim();

        datosAInsertar = {
          vendedor_id: session.user.id,
          vendedor_nombre: vendedorNombre,
          nombre_cliente: nombreCompletoDirecto,
          telefono: telefonoCompletoDirecto,
          nacionalidad: paisDirecto,
          tipo_tramite: tipoTramite,
          tipo_paquete: tipoPaquete,
          estado: estadoEtapa,
          estatus_documentos: 'Pendientes',
          medio_contacto: medio,
        };
      }

      const { data: prospectoCreado, error } = await supabase
        .from('prospectos')
        .insert([datosAInsertar])
        .select()
        .single();

      if (error) throw error;

      if (prospectoCreado) {
        const tipoInteraccion =
          estatusDecision === 'Confirmado_SI'
            ? 'Inicio de Trámite'
            : estatusDecision === 'No_Interesado'
            ? 'Descartado / No interesado'
            : 'Lo va a pensar';

        const detalleDefault =
          estatusDecision === 'Confirmado_SI'
            ? 'Confirmó de inmediato.'
            : estatusDecision === 'No_Interesado'
            ? 'El contacto indicó que no está interesado por el momento.'
            : 'Quedó pendiente de analizar con su familia.';

        await supabase.from('actividades').insert([
          {
            prospecto_id: prospectoCreado.id,
            tipo_interaccion: tipoInteraccion,
            fecha_interaccion: obtenerHoyLocalISO(),
            detalles: notas.trim() || detalleDefault,
            proximo_recontacto: estatusDecision === 'Analizando' ? fechaRecontacto || null : null,
          },
        ]);
      }

      const textoConfirmacion =
        estatusDecision === 'Confirmado_SI'
          ? 'Prospecto registrado con éxito en Seguimiento Comercial.'
          : estatusDecision === 'No_Interesado'
          ? 'Prospecto registrado como No interesado (reflejado en el Dashboard).'
          : 'Prospecto guardado y enviado a la Agenda de Recordatorios.';

      // Limpiar formulario
      setNombreUsa('');
      setApellidosUsa('');
      setLadaUsa('+1');
      setTelefonoUsa('');
      setEstadoUsa('');
      setNombreFamiliar('');
      setApellidosFamiliar('');
      setPaisOrigen('México');
      setUbicacionDetalle(estadosMexico[0]);
      setNombre('');
      setApellidoPaterno('');
      setApellidoMaterno('');
      setLadaDirecto('+52');
      setTelefonoDirecto('');
      setPaisDirecto('México');
      setNotas('');
      setFechaRecontacto('');

      onGuardado();
      setMensajeExito(textoConfirmacion);
    } catch (error: unknown) {
      const mensaje =
        error instanceof Error
          ? error.message
          : error && typeof error === 'object' && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Error desconocido';
      console.error('Error al guardar:', error);
      setMensajeError(`Error al guardar: ${mensaje}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-3 sm:p-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Encabezado corporativo */}
        <div className="bg-[#00006a] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-wide">
              Registrar Nuevo Prospecto
            </h2>
            <p className="text-blue-200 text-xs mt-0.5">
              Estructura comercial: Titular (EE. UU.) y Familiar Beneficiario.
            </p>
          </div>
          <button
            type="button"
            onClick={limpiarYCerrar}
            aria-label="Cerrar ventana"
            className="text-blue-200 hover:text-white text-xl font-bold px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {mensajeExito ? (
          <div className="p-8 sm:p-10 flex flex-col items-center text-center gap-4 bg-white">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <svg className="w-9 h-9" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-lg font-black text-[#00006a]">¡Registro completado!</h3>
              <p className="text-sm text-slate-600">{mensajeExito}</p>
            </div>
            <button
              type="button"
              onClick={limpiarYCerrar}
              className="mt-2 px-7 py-2.5 bg-[#00006a] hover:bg-[#00004d] text-white rounded-xl font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              Continuar
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-4 sm:p-6 flex flex-col gap-4 bg-[#f8fafc] overflow-y-auto flex-1"
          >
            {mensajeError && (
              <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-3 text-xs sm:text-sm font-bold">
                {mensajeError}
              </div>
            )}

            {/* Selector de modalidad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 bg-slate-200/80 p-1 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setTipoModelo('familiar_usa')}
                className={`py-2 px-3 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  tipoModelo === 'familiar_usa'
                    ? 'bg-[#00006a] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Familiar en EE. UU. (Trayendo a Familiar)
              </button>
              <button
                type="button"
                onClick={() => setTipoModelo('directo')}
                className={`py-2 px-3 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  tipoModelo === 'directo'
                    ? 'bg-[#00006a] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                Solicitante Directo (Individual)
              </button>
            </div>

            {/* Trámite y Paquete */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1">
                  Tipo de Trámite *
                </label>
                <select
                  value={tipoTramite}
                  onChange={(e) => setTipoTramite(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white focus:outline-none focus:border-[#00006a]"
                >
                  <option value="Visa de Turista">Visa de Turista (B1/B2)</option>
                  <option value="Pasaporte">Pasaporte</option>
                  <option value="Ambas">Ambas</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#00006a] mb-1">
                  Tipo de Paquete *
                </label>
                <select
                  value={tipoPaquete}
                  onChange={(e) => setTipoPaquete(e.target.value)}
                  className="w-full border border-slate-300 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white focus:outline-none focus:border-[#00006a]"
                >
                  <option value="Completo_Mayores55">Completo (Mayores de 55 años)</option>
                  <option value="Basico_Menores55">Básico (Menores de 55 años)</option>
                </select>
              </div>
            </div>

            {tipoModelo === 'familiar_usa' ? (
              <div className="flex flex-col gap-3.5 bg-white p-4 rounded-xl border border-[#00006a]/20 shadow-2xs">
                <span className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                  1. Datos del Titular (En EE. UU.)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre(s) del Titular *
                    </label>
                    <input
                      required
                      type="text"
                      value={nombreUsa}
                      onChange={(e) => setNombreUsa(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Ej. Alexander"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Apellidos del Titular *
                    </label>
                    <input
                      required
                      type="text"
                      value={apellidosUsa}
                      onChange={(e) => setApellidosUsa(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Ej. Ramírez Ruiz"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Teléfono / WhatsApp *
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={ladaUsa}
                        onChange={(e) => setLadaUsa(e.target.value)}
                        className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-[#00006a] bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00006a] shrink-0"
                      >
                        <option value="+52">MX +52</option>
                        <option value="+1">US +1</option>
                      </select>
                      <input
                        required
                        type="tel"
                        minLength={10}
                        maxLength={14}
                        value={telefonoUsa}
                        onChange={(e) => handleTelefonoChange(e, setTelefonoUsa)}
                        className="flex-1 min-w-0 border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                        placeholder="10 dígitos"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Estado en EE. UU. *
                    </label>
                    <input
                      required
                      type="text"
                      value={estadoUsa}
                      onChange={(e) => setEstadoUsa(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Ej. California, Texas"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Medio por el que se enteró el Titular
                  </label>
                  <select
                    value={medio}
                    onChange={(e) => setMedio(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="Facebook">Facebook</option>
                    <option value="WhatsApp">WhatsApp Directo</option>
                    <option value="Recomendación">Recomendación de cliente</option>
                    <option value="TikTok / Instagram">TikTok / Instagram</option>
                    <option value="Volante / Tarjeta">Volante / Tarjeta</option>
                  </select>
                </div>

                <div className="border-t border-slate-200 pt-3.5 mt-1">
                  <span className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                    2. Datos del Familiar Beneficiario
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Parentesco *
                    </label>
                    <select
                      value={parentescoFamiliar}
                      onChange={(e) => setParentescoFamiliar(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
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
                      required
                      type="text"
                      value={nombreFamiliar}
                      onChange={(e) => setNombreFamiliar(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Ej. Isabel"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Apellidos Familiar *
                    </label>
                    <input
                      required
                      type="text"
                      value={apellidosFamiliar}
                      onChange={(e) => setApellidosFamiliar(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Ej. Ruiz"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      País de Residencia *
                    </label>
                    <select
                      value={paisOrigen}
                      onChange={(e) => handlePaisChange(e.target.value as 'México' | 'Guatemala')}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      <option value="México">México</option>
                      <option value="Guatemala">Guatemala</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {paisOrigen === 'México' ? 'Estado *' : 'Departamento *'}
                    </label>
                    {paisOrigen === 'México' ? (
                      <select
                        value={ubicacionDetalle}
                        onChange={(e) => setUbicacionDetalle(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                      >
                        {estadosMexico.map((est) => (
                          <option key={est} value={est}>
                            {est}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={ubicacionDetalle}
                        onChange={(e) => setUbicacionDetalle(e.target.value)}
                        className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                      >
                        {departamentosGuatemala.map((dep) => (
                          <option key={dep} value={dep}>
                            {dep}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5 bg-white p-4 rounded-xl border border-[#00006a]/20 shadow-2xs">
                <span className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                  Datos del Solicitante Directo
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nombre(s) *
                    </label>
                    <input
                      required
                      type="text"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Juan"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ap. Paterno *
                    </label>
                    <input
                      required
                      type="text"
                      value={apellidoPaterno}
                      onChange={(e) => setApellidoPaterno(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="Pérez"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ap. Materno
                    </label>
                    <input
                      type="text"
                      value={apellidoMaterno}
                      onChange={(e) => setApellidoMaterno(e.target.value)}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                      placeholder="López"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Teléfono / WhatsApp *
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={ladaDirecto}
                        onChange={(e) => setLadaDirecto(e.target.value)}
                        className="px-2.5 py-2 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-[#00006a] bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00006a] shrink-0"
                      >
                        <option value="+52">MX +52</option>
                        <option value="+1">US +1</option>
                      </select>
                      <input
                        required
                        type="tel"
                        minLength={10}
                        maxLength={14}
                        value={telefonoDirecto}
                        onChange={(e) => handleTelefonoChange(e, setTelefonoDirecto)}
                        className="flex-1 min-w-0 border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm focus:outline-none focus:border-[#00006a]"
                        placeholder="10 dígitos"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      País de Residencia *
                    </label>
                    <select
                      value={paisDirecto}
                      onChange={(e) => setPaisDirecto(e.target.value as 'México' | 'Guatemala')}
                      className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                    >
                      <option value="México">México</option>
                      <option value="Guatemala">Guatemala</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Medio por el que se enteró
                  </label>
                  <select
                    value={medio}
                    onChange={(e) => setMedio(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-medium focus:outline-none focus:border-[#00006a]"
                  >
                    <option value="Facebook">Facebook</option>
                    <option value="WhatsApp">WhatsApp Directo</option>
                    <option value="Recomendación">Recomendación de cliente</option>
                    <option value="TikTok / Instagram">TikTok / Instagram</option>
                    <option value="Volante / Tarjeta">Volante / Tarjeta</option>
                  </select>
                </div>
              </div>
            )}

            {/* Calificación inicial */}
            <div className="bg-[#00006a]/[0.04] p-4 rounded-xl border border-[#00006a]/20 space-y-2.5">
              <span className="text-xs font-black text-[#00006a] uppercase tracking-wide block">
                Calificación del Primer Contacto
              </span>
              <select
                value={estatusDecision}
                onChange={(e) =>
                  setEstatusDecision(
                    e.target.value as 'Analizando' | 'Confirmado_SI' | 'No_Interesado'
                  )
                }
                className="w-full border border-[#00006a]/30 px-3 py-2 rounded-xl bg-white text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:border-[#00006a]"
              >
                <option value="Analizando">
                  Lo va a pensar / Consultará con su familia (Enviar a Agenda)
                </option>
                <option value="Confirmado_SI">
                  Sí quiere iniciar de inmediato (Mover a Seguimiento)
                </option>
                <option value="No_Interesado">No interesado</option>
              </select>

              {estatusDecision === 'Analizando' && (
                <div className="pt-1">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fecha de Recontacto para la Agenda (Opcional)
                  </label>
                  <input
                    type="date"
                    value={fechaRecontacto}
                    onChange={(e) => setFechaRecontacto(e.target.value)}
                    className="w-full border border-slate-300 px-3 py-2 rounded-xl text-xs sm:text-sm bg-white font-semibold text-[#00006a] focus:outline-none focus:border-[#00006a]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Si no eliges fecha, el sistema te recordará automáticamente a las 2 semanas.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notas / Comentarios Iniciales
              </label>
              <textarea
                rows={2}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                className="w-full border border-slate-300 px-3 py-2 rounded-xl text-xs sm:text-sm bg-white focus:outline-none focus:border-[#00006a]"
                placeholder="Detalles de lo conversado..."
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={limpiarYCerrar}
                className="w-full sm:w-auto px-4 py-2.5 text-slate-600 font-bold rounded-xl hover:bg-slate-200 text-xs sm:text-sm transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="w-full sm:w-auto px-6 py-2.5 bg-[#fa0101] hover:bg-red-700 text-white rounded-xl font-bold shadow-sm text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {guardando ? 'Guardando...' : 'Guardar Prospecto'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}