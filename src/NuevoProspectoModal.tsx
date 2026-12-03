import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import { esUUIDValido } from './tiposCRM';

interface NuevoProspectoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGuardado: () => void;
}

interface PerfilAsesor {
  id: string;
  rol?: string | null;
  nombre_completo?: string | null;
  nombre?: string | null;
  email?: string | null;
  correo?: string | null;
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido al guardar';
}

export default function NuevoProspectoModal({
  isOpen,
  onClose,
  onGuardado,
}: NuevoProspectoModalProps) {
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [lada, setLada] = useState('+52');
  const [telefono10, setTelefono10] = useState('');
  const [paisSolicitantes, setPaisSolicitantes] = useState('Por confirmar');
  const [origen, setOrigen] = useState('Seleccionar medio');
  const [vendedorId, setVendedorId] = useState('');
  const [notasIniciales, setNotasIniciales] = useState('');

  const [esAdmin, setEsAdmin] = useState(false);
  const [asesores, setAsesores] = useState<PerfilAsesor[]>([]);
  const [cargandoAsesores, setCargandoAsesores] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setErrorMsg(null);
    setNombres('');
    setApellidos('');
    setLada('+52');
    setTelefono10('');
    setPaisSolicitantes('Por confirmar');
    setOrigen('Seleccionar medio');
    setNotasIniciales('');
    setVendedorId('');

    const cargarAsesoresYUsuario = async () => {
      setCargandoAsesores(true);
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData?.session?.user;
        const uidActual = user?.id || '';

        let rolActual = 'vendedor';
        let perfilPropio: PerfilAsesor | null = null;

        if (uidActual) {
          const { data: miPerfil } = await supabase
            .from('perfiles')
            .select('id, rol, nombre_completo, nombre, email, correo')
            .eq('id', uidActual)
            .maybeSingle();

          if (miPerfil) {
            perfilPropio = miPerfil as PerfilAsesor;
            rolActual = miPerfil.rol || 'vendedor';
          }
        }

        const esAdminActual = rolActual.toLowerCase().includes('admin');
        setEsAdmin(esAdminActual);

        const lista: PerfilAsesor[] = [];

        if (esAdminActual) {
          const { data: perfilesData, error: perfilesErr } = await supabase
            .from('perfiles')
            .select('id, rol, nombre_completo, nombre, email, correo');

          if (perfilesErr) {
            console.error('Error consultando perfiles:', perfilesErr);
          } else if (perfilesData) {
            lista.push(...(perfilesData as PerfilAsesor[]));
          }
        } else if (perfilPropio) {
          lista.push(perfilPropio);
        }

        if (uidActual && !lista.some((u) => u.id === uidActual)) {
          const meta = user?.user_metadata || {};
          lista.unshift({
            id: uidActual,
            rol: rolActual,
            nombre_completo:
              meta.nombre_completo || meta.nombre || meta.full_name || user?.email || 'Asesor ACF',
            email: user?.email || null,
          });
        }

        setAsesores(lista);

        if (uidActual && lista.some((u) => u.id === uidActual)) {
          setVendedorId(uidActual);
        } else if (lista.length > 0) {
          setVendedorId(lista[0].id);
        }
      } catch (err) {
        console.error('Error cargando asesores:', err);
      } finally {
        setCargandoAsesores(false);
      }
    };

    void cargarAsesoresYUsuario();
  }, [isOpen]);

  if (!isOpen) return null;

  const obtenerEtiquetaAsesor = (u: PerfilAsesor): string =>
    (u.nombre_completo || u.nombre || u.email || u.correo || 'Asesor ACF').trim();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    const nombreLimpio = nombres.trim();
    const apellidoLimpio = apellidos.trim();
    const digitosTel = telefono10.replace(/\D/g, '');

    if (!nombreLimpio || !apellidoLimpio) {
      setErrorMsg('Completa el nombre y los apellidos del prospecto.');
      return;
    }

    if (digitosTel.length < 7) {
      setErrorMsg('Ingresa un número de teléfono o WhatsApp válido.');
      return;
    }

    if (origen === 'Seleccionar medio') {
      setErrorMsg('Selecciona el origen del prospecto.');
      return;
    }

    if (!esUUIDValido(vendedorId)) {
      setErrorMsg('Selecciona un asesor responsable válido.');
      return;
    }

    setGuardando(true);
    try {
      const nombreCompleto = `${nombreLimpio} ${apellidoLimpio}`.trim();
      const telefonoFormateado = `${lada} ${digitosTel}`;
      const asesorElegido = asesores.find((u) => u.id === vendedorId);
      const nombreAsesorElegido = asesorElegido ? obtenerEtiquetaAsesor(asesorElegido) : null;

      const { error } = await supabase.from('prospectos').insert([
        {
          nombre_cliente: nombreCompleto,
          telefono: telefonoFormateado,
          nacionalidad: paisSolicitantes !== 'Por confirmar' ? paisSolicitantes : null,
          familiar_pais: paisSolicitantes !== 'Por confirmar' ? paisSolicitantes : null,
          medio_contacto: origen,
          vendedor_id: vendedorId.trim(),
          vendedor_nombre: nombreAsesorElegido,
          notas_iniciales: notasIniciales.trim() || null,
          estado: 'Nuevos',
          tipo_tramite: 'Por confirmar',
          tipo_paquete: 'Por confirmar',
          estatus_pago: 'Pendiente',
          prioridad: 'Por determinar',
          objecion_principal: 'Por determinar',
          expediente_completo: false,
          proxima_accion: 'Primer contacto',
          canal_proximo_seguimiento: 'Llamada',
        },
      ]);

      if (error) throw error;

      onGuardado();
    } catch (error: unknown) {
      setErrorMsg(`No se pudo guardar el prospecto: ${obtenerMensajeError(error)}`);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 max-h-[92vh] flex flex-col">
        {/* Encabezado */}
        <div className="bg-[#00006a] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              Registrar nuevo prospecto
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">
              Capture los datos iniciales y asigne un asesor comercial.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="text-blue-200 hover:text-white text-xl font-bold px-2 py-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Cuerpo */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-xl px-4 py-3 text-xs sm:text-sm font-bold">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                Nombre(s) <span className="text-[#fa0101]">*</span>
              </label>
              <input
                type="text"
                required
                value={nombres}
                onChange={(e) => setNombres(e.target.value)}
                placeholder="Ingrese el nombre(s)"
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                Apellidos <span className="text-[#fa0101]">*</span>
              </label>
              <input
                type="text"
                required
                value={apellidos}
                onChange={(e) => setApellidos(e.target.value)}
                placeholder="Ingrese los apellidos"
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                Teléfono / WhatsApp <span className="text-[#fa0101]">*</span>
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={lada}
                  onChange={(e) => setLada(e.target.value)}
                  className="border border-slate-300 bg-white rounded-xl px-2.5 py-2.5 text-xs sm:text-sm font-bold text-[#00006a] shrink-0 focus:outline-none focus:border-[#00006a]"
                >
                  <option value="+52">+52</option>
                  <option value="+1">+1</option>
                  <option value="+502">+502</option>
                </select>
                <input
                  type="tel"
                  required
                  value={telefono10}
                  onChange={(e) => setTelefono10(e.target.value.replace(/[^0-9\s-]/g, ''))}
                  placeholder="10 dígitos"
                  className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                País de los solicitantes
              </label>
              <select
                value={paisSolicitantes}
                onChange={(e) => setPaisSolicitantes(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              >
                <option value="Por confirmar">Por confirmar</option>
                <option value="México">México</option>
                <option value="Guatemala">Guatemala</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                Origen del prospecto <span className="text-[#fa0101]">*</span>
              </label>
              <select
                value={origen}
                onChange={(e) => setOrigen(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              >
                <option value="Seleccionar medio">Seleccionar medio</option>
                <option value="TikTok / Instagram">TikTok / Instagram</option>
                <option value="Facebook">Facebook</option>
                <option value="WhatsApp directo">WhatsApp directo</option>
                <option value="Volante / Tarjeta">Volante / Tarjeta</option>
                <option value="Recomendación">Recomendación</option>
                <option value="Llamada entrante">Llamada entrante</option>
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
                Asesor responsable <span className="text-[#fa0101]">*</span>
              </label>
              <select
                disabled={!esAdmin}
                value={vendedorId}
                onChange={(e) => setVendedorId(e.target.value)}
                className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a] disabled:bg-slate-50 disabled:text-slate-600"
              >
                <option value="">
                  {cargandoAsesores ? 'Cargando asesores...' : 'Seleccionar asesor'}
                </option>
                {asesores.map((u) => (
                  <option key={u.id} value={u.id}>
                    {obtenerEtiquetaAsesor(u)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-bold text-[#00006a] mb-1.5">
              Notas iniciales
            </label>
            <textarea
              rows={3}
              value={notasIniciales}
              onChange={(e) => setNotasIniciales(e.target.value)}
              placeholder="Información relevante del prospecto..."
              className="w-full border border-slate-300 bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
            />
          </div>

          <div className="bg-blue-50/70 border border-blue-200/80 rounded-xl p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v2h20v-2c0-3.33-6.67-5-10-5z" />
              </svg>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-[#00006a]">
                Etapa inicial: Nuevos sin contactar
              </p>
              <p className="text-[11px] sm:text-xs text-slate-600">
                El asesor completará el expediente durante la primera llamada.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#fa0101] hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {guardando ? 'Guardando...' : 'Guardar prospecto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}