import { useEffect, useState, type MouseEvent } from 'react';
import { supabase } from './supabase';
import NuevoProspectoModal from './NuevoProspectoModal';
import EditarEstadoModal, { type ProspectoEditable } from './EditarEstadoModal';
import HistorialExcel from './HistorialExcel';
import { generarEnlaceWhatsApp } from './herramientasCRM';

export default function TableroKanban() {
  const [prospectos, setProspectos] = useState<ProspectoEditable[]>([]);
  const [cargando, setCargando] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState<ProspectoEditable | null>(null);
  const [rolUsuario, setRolUsuario] = useState<string | null>(null);

  const [vistaActual, setVistaActual] = useState<'tablero' | 'historial'>('tablero');
  const [busqueda, setBusqueda] = useState('');
  const [etapaMovil, setEtapaMovil] = useState<string>('Todas');

  const columnas = [
    { id: 'Nuevos', aliases: ['Nuevos', 'Contactos / Informes'], titulo: '1. Contactos / Informes', corto: '1. Contactos', colorBorde: 'border-t-blue-600' },
    { id: 'Asesoria', aliases: ['Asesoria', 'Asesoría / Documentos'], titulo: '2. Asesoría / Documentos', corto: '2. Asesoría', colorBorde: 'border-t-amber-500' },
    { id: 'Primer_Pago', aliases: ['Primer_Pago'], titulo: '3. Prospectos (Primer Pago)', corto: '3. Primer Pago', colorBorde: 'border-t-emerald-500' },
    { id: 'Seguimiento', aliases: ['Seguimiento'], titulo: '4. Seguimiento General', corto: '4. Seguimiento', colorBorde: 'border-t-indigo-500' },
    { id: 'Cita_Cierre', aliases: ['Cita_Cierre'], titulo: '5. Cita de Cierre', corto: '5. Cita Cierre', colorBorde: 'border-t-[#fa0101]' },
  ];

  const cargarDatosPrincipales = async () => {
    try {
      setCargando(true);
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', session.user.id)
          .single();
        if (perfil) setRolUsuario(perfil.rol);
      }

      const { data, error } = await supabase
        .from('prospectos')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setProspectos(data as ProspectoEditable[]);
    } catch (error) {
      console.error('Error al cargar datos:', error);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDatosPrincipales();
  }, []);

  const abrirEditor = (prospecto: ProspectoEditable) => {
    setProspectoSeleccionado(prospecto);
    setIsEditModalOpen(true);
  };

  const eliminarProspecto = async (e: MouseEvent, id: string, nombre: string) => {
    e.stopPropagation();
    if (
      window.confirm(
        `¿Estás seguro de que deseas eliminar permanentemente a ${nombre}? Esta acción no se puede deshacer.`
      )
    ) {
      try {
        const { error } = await supabase.from('prospectos').delete().eq('id', id);
        if (error) throw error;
        void cargarDatosPrincipales();
      } catch (error) {
        console.error('Error al eliminar:', error);
        alert('Hubo un error al eliminar el registro.');
      }
    }
  };

  const termino = busqueda.trim().toLowerCase();
  const prospectosFiltrados = prospectos.filter((p) => {
    if (!termino) return true;
    return (
      (p.nombre_cliente || '').toLowerCase().includes(termino) ||
      (p.telefono || '').toLowerCase().includes(termino) ||
      (p.tipo_tramite || '').toLowerCase().includes(termino) ||
      (p.nacionalidad || '').toLowerCase().includes(termino)
    );
  });

  const totalFinalizados = prospectos.filter((p) => p.estado === 'Finalizado').length;
  const totalActivos = prospectos.filter((p) =>
    columnas.some((c) => c.aliases.includes(p.estado || ''))
  ).length;
  const totalConPago = prospectos.filter(
    (p) =>
      columnas.some((c) => c.aliases.includes(p.estado || '')) &&
      (p.estatus_pago === 'Abono_Inicial' || p.estatus_pago === 'Liquidado')
  ).length;

  if (cargando) {
    return (
      <div className="flex-1 flex justify-center items-center h-[70vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#00006a]"></div>
      </div>
    );
  }

  if (vistaActual === 'historial') {
    return <HistorialExcel onVolver={() => setVistaActual('tablero')} />;
  }

  return (
    <div className="p-4 sm:p-6 flex flex-col min-h-full bg-[#f8fafc] max-w-[1600px] mx-auto w-full">
      {/* Encabezado limpio y compacto */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
            Flujo Comercial
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {rolUsuario === 'admin'
              ? 'Gestiona trámites activos, contacta por WhatsApp y genera cotizaciones PDF.'
              : 'Da clic en una tarjeta para actualizar el seguimiento o generar su cotización.'}
          </p>
        </div>

        {/* Buscador + Acción principal */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-72">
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
              placeholder="Buscar cliente, WhatsApp o trámite..."
              className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00006a]/20 focus:border-[#00006a] shadow-2xs"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setVistaActual('historial')}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 bg-white text-emerald-700 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-emerald-200 hover:bg-emerald-50 transition-colors shadow-2xs cursor-pointer"
            >
              <span>Historial ({totalFinalizados})</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 bg-[#fa0101] hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              <span>+ Nuevo Contacto</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mini resumen ejecutivo */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 shadow-2xs border-l-4 border-l-[#00006a]">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Activos</p>
          <p className="text-lg sm:text-2xl font-black text-[#00006a] mt-0.5">{totalActivos}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 shadow-2xs border-l-4 border-l-emerald-500">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Con Pago</p>
          <p className="text-lg sm:text-2xl font-black text-emerald-600 mt-0.5">{totalConPago}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-3 shadow-2xs border-l-4 border-l-slate-400">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Cerrados</p>
          <p className="text-lg sm:text-2xl font-black text-slate-700 mt-0.5">{totalFinalizados}</p>
        </div>
      </div>

      {/* Filtro rápido por etapa (solo visible en móvil/tablet para navegar cómodo) */}
      <div className="flex lg:hidden gap-2 overflow-x-auto pb-3 mb-2">
        <button
          type="button"
          onClick={() => setEtapaMovil('Todas')}
          className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
            etapaMovil === 'Todas'
              ? 'bg-[#00006a] text-white border-[#00006a]'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          Todas ({totalActivos})
        </button>
        {columnas.map((col) => {
          const count = prospectosFiltrados.filter((p) =>
            col.aliases.includes(p.estado || '')
          ).length;
          const activa = etapaMovil === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setEtapaMovil(col.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                activa
                  ? 'bg-[#00006a] text-white border-[#00006a]'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {col.corto} ({count})
            </button>
          );
        })}
      </div>

      {/* Tablero Kanban */}
      <div className="flex gap-4 overflow-x-auto pb-6 snap-x snap-mandatory lg:snap-none">
        {columnas.map((columna) => {
          const ocultoEnMovil = etapaMovil !== 'Todas' && etapaMovil !== columna.id;
          const prospectosColumna = prospectosFiltrados.filter((p) =>
            columna.aliases.includes(p.estado || '')
          );

          return (
            <div
              key={columna.id}
              className={`${
                ocultoEnMovil ? 'hidden lg:flex' : 'flex'
              } bg-slate-100/80 rounded-2xl p-3 border border-slate-200 border-t-4 ${
                columna.colorBorde
              } flex-col snap-center ${
                etapaMovil === columna.id
                  ? 'w-full min-w-full lg:min-w-[270px] lg:w-auto lg:flex-1'
                  : 'min-w-[84vw] sm:min-w-[300px] lg:min-w-[260px] lg:flex-1'
              } min-h-[55vh] lg:h-[66vh]`}
            >
              <div className="flex justify-between items-center border-b border-slate-200/80 pb-2.5 mb-3 px-1">
                <h3 className="font-bold text-slate-700 text-xs sm:text-sm truncate pr-2">
                  {columna.titulo}
                </h3>
                <span className="bg-white text-[#00006a] border border-slate-200 px-2.5 py-0.5 rounded-full text-xs font-black shrink-0 shadow-2xs">
                  {prospectosColumna.length}
                </span>
              </div>

              <div className="flex flex-col gap-3 flex-1 overflow-y-auto pr-0.5">
                {prospectosColumna.length === 0 ? (
                  <div className="flex-1 min-h-[140px] border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center text-slate-400 text-xs font-medium bg-white/40">
                    Sin trámites en esta etapa
                  </div>
                ) : (
                  prospectosColumna.map((prospecto) => {
                    const linkWhatsApp = generarEnlaceWhatsApp(
                      prospecto.telefono,
                      `Hola ${prospecto.nombre_cliente}, te saludamos de Amor Cruzando Fronteras respecto a tu trámite de ${prospecto.tipo_tramite || 'asesoría migratoria'}.`,
                      prospecto.nacionalidad
                    );

                    return (
                      <div
                        key={prospecto.id}
                        onClick={() => abrirEditor(prospecto)}
                        className="bg-white p-3.5 rounded-xl shadow-2xs border border-slate-200 hover:shadow-md hover:border-[#00006a]/50 transition-all cursor-pointer group relative"
                      >
                        {rolUsuario === 'admin' && (
                          <button
                            type="button"
                            onClick={(e) =>
                              void eliminarProspecto(e, prospecto.id, prospecto.nombre_cliente)
                            }
                            className="absolute top-3 right-3 text-slate-300 hover:text-red-600 transition-colors cursor-pointer p-1"
                            title="Eliminar registro"
                            aria-label="Eliminar registro"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        )}

                        <p className="font-bold text-sm text-[#00006a] group-hover:text-[#fa0101] transition-colors pr-7 leading-snug">
                          {prospecto.nombre_cliente}
                        </p>

                        <p className="text-[11px] text-slate-500 mt-1">
                          {prospecto.nacionalidad || 'General'}
                          {prospecto.titular_estado_eeuu ? ` • ${prospecto.titular_estado_eeuu}` : ''}
                        </p>

                        {/* Etiquetas de servicio y pago */}
                        <div className="flex gap-1.5 flex-wrap mt-2.5">
                          <span className="text-[10px] font-bold bg-blue-50 text-[#00006a] border border-blue-100 px-2 py-0.5 rounded-md">
                            {prospecto.tipo_tramite || 'General'}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                              prospecto.estatus_pago === 'Liquidado'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : prospecto.estatus_pago === 'Abono_Inicial'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            {prospecto.estatus_pago === 'Liquidado'
                              ? 'Liquidado'
                              : prospecto.estatus_pago === 'Abono_Inicial'
                              ? 'Abono Inicial'
                              : 'Pago Pendiente'}
                          </span>
                        </div>

                        {/* Pie de tarjeta: Acceso directo a WhatsApp + Detalles */}
                        <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                          {linkWhatsApp ? (
                            <a
                              href={linkWhatsApp}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 hover:border-emerald-600 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors"
                              title="Abrir chat en WhatsApp"
                            >
                              <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M20.52 3.48A11.86 11.86 0 0012.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.87 11.87 0 005.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 01-5.03-1.38l-.36-.21-3.73.98.99-3.64-.24-.37a9.85 9.85 0 01-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.84 9.84 0 012.9 7c0 5.46-4.44 9.88-9.91 9.88zm5.43-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                              </svg>
                              <span className="truncate max-w-[115px]">{prospecto.telefono}</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-400">Sin teléfono</span>
                          )}

                          <span className="text-[11px] font-bold text-[#00006a] group-hover:underline shrink-0">
                            Detalles →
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

      <NuevoProspectoModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onGuardado={() => {
          setIsModalOpen(false);
          void cargarDatosPrincipales();
        }}
      />
      <EditarEstadoModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        prospecto={prospectoSeleccionado}
        onActualizado={() => {
          setIsEditModalOpen(false);
          void cargarDatosPrincipales();
        }}
      />
    </div>
  );
}