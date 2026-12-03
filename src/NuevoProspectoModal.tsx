import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { supabase } from './supabase';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onGuardado: () => void;
}

interface AsesorOption {
  id: string;
  nombre: string;
}

interface PerfilRow {
  id: string;
  nombre_completo?: string | null;
  nombre?: string | null;
  email?: string | null;
  rol?: string | null;
}

export default function NuevoProspectoModal({ isOpen, onClose, onGuardado }: Props) {
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [lada, setLada] = useState('+1');
  const [telefono, setTelefono] = useState('');
  const [paisSolicitantes, setPaisSolicitantes] = useState('Por confirmar');
  const [origen, setOrigen] = useState('');
  const [asesorId, setAsesorId] = useState('');
  const [notasIniciales, setNotasIniciales] = useState('');

  const [asesores, setAsesores] = useState<AsesorOption[]>([]);
  const [esAdmin, setEsAdmin] = useState(false);
  const [cargandoAsesores, setCargandoAsesores] = useState(false);

  const [guardando, setGuardando] = useState(false);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const cargarAsesores = async () => {
      setCargandoAsesores(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session) return;

        const { data: perfilesData } = await supabase.from('perfiles').select('*');
        const listaPerfiles = (perfilesData as PerfilRow[] | null) || [];

        const perfilPropio = listaPerfiles.find((p) => p.id === session.user.id);
        const rolPropio = (perfilPropio?.rol || '').toLowerCase();
        const usuarioEsAdmin =
          rolPropio === 'admin' || rolPropio === 'administrador';

        setEsAdmin(usuarioEsAdmin);

        const opciones: AsesorOption[] = listaPerfiles
          .map((p) => ({
            id: p.id,
            nombre: (p.nombre_completo || p.nombre || p.email || 'Asesor ACF').trim(),
          }))
          .sort((a, b) => a.nombre.localeCompare(b.nombre));

        const nombrePropio =
          perfilPropio?.nombre_completo ||
          perfilPropio?.nombre ||
          session.user.email ||
          'Asesor ACF';

        if (!opciones.some((o) => o.id === session.user.id)) {
          opciones.unshift({ id: session.user.id, nombre: nombrePropio });
        }

        setAsesores(opciones);
        setAsesorId((prev) => prev || session.user.id);
      } catch (err) {
        console.error('Error cargando asesores:', err);
      } finally {
        setCargandoAsesores(false);
      }
    };

    void cargarAsesores();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTelefonoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const soloNumeros = e.target.value.replace(/[^0-9\s-]/g, '');
    setTelefono(soloNumeros);
  };

  const resetearFormulario = () => {
    setNombres('');
    setApellidos('');
    setLada('+1');
    setTelefono('');
    setPaisSolicitantes('Por confirmar');
    setOrigen('');
    setNotasIniciales('');
    setMensajeError(null);
  };

  const limpiarYCerrar = () => {
    setMensajeExito(null);
    setMensajeError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMensajeError(null);

    if (!origen) {
      setMensajeError('Selecciona el origen del prospecto.');
      return;
    }

    if (!asesorId) {
      setMensajeError('Selecciona un asesor responsable.');
      return;
    }

    setGuardando(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error('No hay sesión activa.');

      const asesorElegido = asesores.find((a) => a.id === asesorId);
      const vendedorIdFinal = esAdmin ? asesorId : session.user.id;
      const vendedorNombreFinal =
        (esAdmin
          ? asesorElegido?.nombre
          : asesores.find((a) => a.id === session.user.id)?.nombre) ||
        session.user.email ||
        'Asesor ACF';

      const nombreCompleto = `${nombres.trim()} ${apellidos.trim()}`.trim();
      const telefonoCompleto = `${lada} ${telefono.trim()}`.trim();
      const paisDefinido = paisSolicitantes !== 'Por confirmar' ? paisSolicitantes : null;

      const { error } = await supabase.from('prospectos').insert([
        {
          vendedor_id: vendedorIdFinal,
          vendedor_nombre: vendedorNombreFinal,
          nombre_cliente: nombreCompleto,
          telefono: telefonoCompleto,
          nacionalidad: paisSolicitantes,
          familiar_pais: paisDefinido,
          medio_contacto: origen,
          tipo_tramite: 'Por confirmar',
          tipo_paquete: 'Completo',
          estado: 'Nuevos',
          estatus_documentos: 'Pendientes',
          estatus_pago: 'Pendiente',
          prioridad: 'Por determinar',
          objecion_principal: 'Por determinar',
          expediente_completo: false,
          tipo_modelo: 'familiar_usa',
          estado_contratacion: 'Pendiente de contratación',
          valor_potencial: 0,
          pagos_confirmados: 0,
          familiares_detalle: [],
          cotizaciones: [],
          notas_iniciales: notasIniciales.trim() || null,
          proxima_accion: 'Primer contacto',
          canal_proximo_seguimiento: 'Llamada',
        },
      ]);

      if (error) throw error;

      resetearFormulario();
      onGuardado();
      setMensajeExito(
        `${nombreCompleto} quedó registrado en "Nuevos sin contactar" y asignado a ${vendedorNombreFinal}.`
      );
    } catch (error: unknown) {
      const mensaje =
        error instanceof Error
          ? error.message
          : error && typeof error === 'object' && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Error desconocido al guardar.';
      console.error('Error al registrar prospecto:', error);
      setMensajeError(`No se pudo guardar el prospecto: ${mensaje}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center p-3 sm:p-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Encabezado corporativo ACF */}
        <div className="bg-[#00006a] px-6 py-4 text-white flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-black tracking-tight">Registrar nuevo prospecto</h2>
            <p className="text-blue-200 text-xs sm:text-sm mt-0.5">
              Capture los datos iniciales y asigne un asesor comercial.
            </p>
          </div>
          <button
            type="button"
            onClick={limpiarYCerrar}
            aria-label="Cerrar ventana"
            className="text-blue-200 hover:text-white text-xl font-bold px-2 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {mensajeExito ? (
          <div className="p-8 sm:p-10 flex flex-col items-center text-center gap-4 bg-white">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <svg
                className="w-9 h-9"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-lg font-black text-[#00006a]">¡Prospecto registrado!</h3>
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
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto bg-white">
            {mensajeError && (
              <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-3 text-xs sm:text-sm font-bold">
                {mensajeError}
              </div>
            )}

            {/* Fila 1: Nombre(s) y Apellidos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  Nombre(s) <span className="text-[#fa0101]">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={nombres}
                  onChange={(e) => setNombres(e.target.value)}
                  placeholder="Ingrese el nombre(s)"
                  className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  Apellidos <span className="text-[#fa0101]">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={apellidos}
                  onChange={(e) => setApellidos(e.target.value)}
                  placeholder="Ingrese los apellidos"
                  className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
                />
              </div>
            </div>

            {/* Fila 2: Teléfono / WhatsApp y País de los solicitantes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  Teléfono / WhatsApp <span className="text-[#fa0101]">*</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={lada}
                    onChange={(e) => setLada(e.target.value)}
                    className="px-3 py-2.5 border border-slate-300 rounded-xl text-sm font-bold text-[#00006a] bg-slate-50 focus:bg-white focus:outline-none focus:border-[#00006a] shrink-0"
                  >
                    <option value="+1">+1</option>
                    <option value="+52">+52</option>
                    <option value="+502">+502</option>
                  </select>
                  <input
                    required
                    type="tel"
                    minLength={8}
                    maxLength={14}
                    value={telefono}
                    onChange={handleTelefonoChange}
                    placeholder="10 dígitos"
                    className="flex-1 min-w-0 border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  País de los solicitantes
                </label>
                <select
                  value={paisSolicitantes}
                  onChange={(e) => setPaisSolicitantes(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-800 bg-white focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
                >
                  <option value="Por confirmar">Por confirmar</option>
                  <option value="México">México</option>
                  <option value="Guatemala">Guatemala</option>
                </select>
              </div>
            </div>

            {/* Fila 3: Origen del prospecto y Asesor responsable */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  Origen del prospecto <span className="text-[#fa0101]">*</span>
                </label>
                <select
                  required
                  value={origen}
                  onChange={(e) => setOrigen(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-800 bg-white focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
                >
                  <option value="">Seleccionar medio</option>
                  <option value="Facebook">Facebook</option>
                  <option value="WhatsApp Directo">WhatsApp Directo</option>
                  <option value="TikTok / Instagram">TikTok / Instagram</option>
                  <option value="Recomendación">Recomendación de cliente</option>
                  <option value="Volante / Tarjeta">Volante / Tarjeta</option>
                  <option value="Llamada directa">Llamada directa</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                  Asesor responsable <span className="text-[#fa0101]">*</span>
                </label>
                <select
                  required
                  value={asesorId}
                  disabled={!esAdmin || cargandoAsesores}
                  onChange={(e) => setAsesorId(e.target.value)}
                  className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-800 bg-white focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15 disabled:bg-slate-50 disabled:text-slate-600"
                >
                  {cargandoAsesores ? (
                    <option value="">Cargando asesores...</option>
                  ) : (
                    <>
                      <option value="">Seleccionar asesor</option>
                      {asesores.map((asesor) => (
                        <option key={asesor.id} value={asesor.id}>
                          {asesor.nombre}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Notas iniciales */}
            <div>
              <label className="block text-sm font-bold text-[#00006a] mb-1.5">
                Notas iniciales
              </label>
              <textarea
                rows={3}
                value={notasIniciales}
                onChange={(e) => setNotasIniciales(e.target.value)}
                placeholder="Información relevante del prospecto..."
                className="w-full border border-slate-300 px-3.5 py-2.5 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#00006a] focus:ring-2 focus:ring-[#00006a]/15"
              />
            </div>

            {/* Banner informativo de etapa inicial */}
            <div className="bg-blue-50/80 border border-blue-100 rounded-xl p-3.5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
                </svg>
              </div>
              <div className="border-l-2 border-[#00006a]/25 pl-3">
                <p className="text-sm font-black text-[#00006a]">
                  Etapa inicial: Nuevos sin contactar
                </p>
                <p className="text-xs text-slate-600">
                  El asesor completará el expediente durante la primera llamada.
                </p>
              </div>
            </div>

            {/* Botones */}
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={limpiarYCerrar}
                className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-300 text-[#00006a] font-bold rounded-xl hover:bg-slate-50 text-sm transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="w-full sm:w-auto px-6 py-2.5 bg-[#fa0101] hover:bg-red-700 text-white rounded-xl font-bold shadow-sm text-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {guardando ? 'Guardando...' : 'Guardar prospecto'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}