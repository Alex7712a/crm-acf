import { useEffect, useState, type ChangeEvent } from 'react';
import { supabase } from './supabase';
import * as XLSX from 'xlsx';
import BanderaPais from './BanderaPais';
import {
  calcularValorPotencial,
  formatearFechaCorta,
  formatearMonedaUSD,
  limpiarNombreVisible,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerResumenPago,
  obtenerSolicitantesActivos,
  type ProspectoCRM,
} from './tiposCRM';

interface ClienteHistorico {
  id?: string;
  responsable: string;
  fecha_contacto: string;
  pais: string;
  estado_usa: string;
  nombre_contacto: string;
  familiares_traer: string;
  telefono: string;
  medio: string;
  estatus: string;
  notas_adicionales: string;
}

interface TramiteFinalizadoCRM extends ProspectoCRM {
  created_at?: string | null;
}

interface ResumenPreviaExcel {
  nombreArchivo: string;
  totalLeidos: number;
  duplicadosOmitidos: number;
  nuevosRegistros: ClienteHistorico[];
}

interface Props {
  onVolver?: () => void;
  onAbrirProspecto?: (prospecto: ProspectoCRM) => void;
}

function normalizarBusqueda(valor?: string | null): string {
  return (valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function soloDigitos(valor?: string | null): string {
  return (valor || '').replace(/\D/g, '');
}

function obtenerMensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
}

function convertirFechaExcel(valor: unknown): string {
  if (typeof valor === 'number' && valor > 20000 && valor < 80000) {
    const fechaJs = new Date(Math.round((valor - 25569) * 86400 * 1000));
    if (!Number.isNaN(fechaJs.getTime())) {
      const anio = fechaJs.getUTCFullYear();
      const mes = String(fechaJs.getUTCMonth() + 1).padStart(2, '0');
      const dia = String(fechaJs.getUTCDate()).padStart(2, '0');
      return `${anio}-${mes}-${dia}`;
    }
  }
  const texto = String(valor || '').trim();
  return texto || '-';
}

function obtenerServicioLimpio(tramite?: string | null): string {
  if (!tramite || tramite === 'Por confirmar') return 'Visa de Turista';
  if (tramite === 'Ambas') return 'Visa y Pasaporte';
  return tramite;
}

function detectarPaisTexto(texto?: string | null): string {
  const t = normalizarBusqueda(texto);
  if (t.includes('guatemala')) return 'Guatemala';
  if (t.includes('mex')) return 'México';
  return 'Por confirmar';
}

export default function HistorialExcel({ onAbrirProspecto }: Props) {
  const [pestana, setPestana] = useState<'crm' | 'excel'>('crm');
  const [clientes, setClientes] = useState<ClienteHistorico[]>([]);
  const [finalizadosCRM, setFinalizadosCRM] = useState<TramiteFinalizadoCRM[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroResultado, setFiltroResultado] = useState<'todos' | 'aprobados' | 'denegados'>(
    'todos'
  );
  const [cargando, setCargando] = useState(true);
  const [esAdmin, setEsAdmin] = useState(false);

  const [previaImportacion, setPreviaImportacion] = useState<ResumenPreviaExcel | null>(null);
  const [importando, setImportando] = useState(false);
  const [mensajeSistema, setMensajeSistema] = useState<{
    tipo: 'exito' | 'error' | 'info';
    texto: string;
  } | null>(null);

  const cargarTodo = async () => {
    setCargando(true);
    setMensajeSistema(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      let rolDetectado = 'vendedor';

      if (uid) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        rolDetectado = perfil?.rol || 'vendedor';
      }

      const esAdminActual = rolDetectado.toLowerCase().includes('admin');
      setEsAdmin(esAdminActual);

      let consultaCRM = supabase
        .from('prospectos')
        .select('*')
        .eq('estado', 'Finalizado')
        .order('created_at', { ascending: false });

      if (!esAdminActual && uid) {
        consultaCRM = consultaCRM.eq('vendedor_id', uid);
      }

      const [resHistorial, resCRM] = await Promise.all([
        esAdminActual
          ? supabase
              .from('historial_clientes')
              .select('*')
              .order('fecha_contacto', { ascending: false })
              .limit(1000)
          : Promise.resolve({ data: [] as ClienteHistorico[], error: null }),
        consultaCRM,
      ]);

      if (resHistorial.error) throw resHistorial.error;
      if (resCRM.error) throw resCRM.error;

      setClientes((resHistorial.data as ClienteHistorico[]) || []);
      setFinalizadosCRM((resCRM.data as TramiteFinalizadoCRM[]) || []);
    } catch (error: unknown) {
      console.error('Error al cargar el historial:', error);
      setMensajeSistema({
        tipo: 'error',
        texto: `No se pudo cargar la base histórica: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarTodo();
  }, []);

  const manejarSubidaExcel = (e: ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo || !esAdmin) return;

    setMensajeSistema(null);
    setPreviaImportacion(null);

    const lector = new FileReader();
    lector.onload = (evento) => {
      try {
        const buffer = evento.target?.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error('No se pudo leer el contenido binario del archivo.');
        }

        const libro = XLSX.read(new Uint8Array(buffer), { type: 'array' });
        const nombreHoja = libro.SheetNames[0];
        if (!nombreHoja) {
          throw new Error('El archivo Excel no contiene hojas válidas.');
        }

        const hoja = libro.Sheets[nombreHoja];
        const datosBrutos = XLSX.utils.sheet_to_json<Record<string, unknown>>(hoja, {
          defval: '',
        });

        const datosMapeados: ClienteHistorico[] = datosBrutos
          .map((row) => {
            const fechaRaw =
              row['Fecha de primer contacto'] ?? row['Fecha'] ?? row['FECHA'] ?? '';

            return {
              fecha_contacto: convertirFechaExcel(fechaRaw),
              responsable: String(
                row['Responsible'] || row['Responsable'] || row['RESPONSABLE'] || 'General'
              ).trim(),
              nombre_contacto: String(
                row['Nombre contacto en USA'] ||
                  row['Nombre Contacto USA'] ||
                  row['Cliente'] ||
                  row['NOMBRE'] ||
                  'Sin nombre'
              ).trim(),
              telefono: String(
                row['Número de teléfono'] ||
                  row['Teléfono'] ||
                  row['Telefono'] ||
                  row['TELEFONO'] ||
                  'S/N'
              ).trim(),
              pais: String(
                row['País'] || row['Pais'] || row['País / Estado'] || 'México'
              ).trim(),
              estado_usa: String(
                row['Estado en el que se encuentra en USA'] ||
                  row['Estado USA'] ||
                  row['Estado EE. UU.'] ||
                  ''
              ).trim(),
              familiares_traer: String(
                row['Familiar(es) que quiere traer'] ||
                  row['Familiar a Traer'] ||
                  row['Familiares'] ||
                  '-'
              ).trim(),
              medio: String(
                row['Medio por el que se enteró de ACF'] || row['Medio'] || '-'
              ).trim(),
              estatus: String(row['Estatus'] || row['Estado'] || 'En Seguimiento').trim(),
              notas_adicionales: String(
                row['Notas adicionales'] || row['Notas Adicionales'] || row['Notas'] || '-'
              ).trim(),
            };
          })
          .filter((item) => item.nombre_contacto && item.nombre_contacto !== 'Sin nombre');

        if (datosMapeados.length === 0) {
          setMensajeSistema({
            tipo: 'error',
            texto:
              'No se encontraron filas válidas en el archivo. Verifica que incluya la columna de nombre de contacto.',
          });
          return;
        }

        const telefonosExistentes = new Set(
          clientes.map((c) => soloDigitos(c.telefono)).filter((d) => d.length >= 7)
        );
        const clavesNombreExistentes = new Set(
          clientes.map(
            (c) => `${normalizarBusqueda(c.nombre_contacto)}|${normalizarBusqueda(c.fecha_contacto)}`
          )
        );

        const nuevosRegistros: ClienteHistorico[] = [];
        let duplicadosOmitidos = 0;

        datosMapeados.forEach((item) => {
          const telNorm = soloDigitos(item.telefono);
          const claveNombre = `${normalizarBusqueda(item.nombre_contacto)}|${normalizarBusqueda(
            item.fecha_contacto
          )}`;

          const esDuplicado =
            (telNorm.length >= 7 && telefonosExistentes.has(telNorm)) ||
            clavesNombreExistentes.has(claveNombre);

          if (esDuplicado) {
            duplicadosOmitidos += 1;
            return;
          }

          if (telNorm.length >= 7) telefonosExistentes.add(telNorm);
          clavesNombreExistentes.add(claveNombre);
          nuevosRegistros.push(item);
        });

        setPreviaImportacion({
          nombreArchivo: archivo.name,
          totalLeidos: datosMapeados.length,
          duplicadosOmitidos,
          nuevosRegistros,
        });
        setPestana('excel');
      } catch (error: unknown) {
        console.error('Error leyendo Excel:', error);
        setMensajeSistema({
          tipo: 'error',
          texto: `Error al leer el archivo Excel: ${obtenerMensajeError(error)}`,
        });
      }
    };

    lector.readAsArrayBuffer(archivo);
  };

  const confirmarImportacionExcel = async () => {
    if (!previaImportacion || previaImportacion.nuevosRegistros.length === 0) {
      setPreviaImportacion(null);
      return;
    }

    setImportando(true);
    setMensajeSistema(null);
    try {
      const loteTamano = 100;
      const lista = previaImportacion.nuevosRegistros;

      for (let i = 0; i < lista.length; i += loteTamano) {
        const chunk = lista.slice(i, i + loteTamano);
        const { error } = await supabase.from('historial_clientes').insert(chunk);
        if (error) throw error;
      }

      const cantidadGuardada = lista.length;
      const omitidos = previaImportacion.duplicadosOmitidos;
      setPreviaImportacion(null);
      await cargarTodo();
      setPestana('excel');
      setMensajeSistema({
        tipo: 'exito',
        texto: `Importación completada: ${cantidadGuardada} registro(s) nuevo(s) guardado(s)${
          omitidos > 0 ? ` y ${omitidos} duplicado(s) omitido(s)` : ''
        }.`,
      });
    } catch (error: unknown) {
      console.error('Error insertando Excel en Supabase:', error);
      setMensajeSistema({
        tipo: 'error',
        texto: `Error al guardar en Supabase: ${obtenerMensajeError(error)}`,
      });
    } finally {
      setImportando(false);
    }
  };

  const exportarExcel = () => {
    if (!esAdmin) return;
    setMensajeSistema(null);

    const hoy = obtenerHoyLocalISO();

    if (pestana === 'crm') {
      if (finalizadosCRM.length === 0) {
        setMensajeSistema({
          tipo: 'info',
          texto: 'Aún no hay trámites finalizados en el CRM para exportar.',
        });
        return;
      }

      const filas = finalizadosCRM.map((item) => {
        const pago = obtenerResumenPago(item);
        const solicitantes = obtenerSolicitantesActivos(item).length;
        return {
          'Fecha Registro': item.created_at ? item.created_at.split('T')[0] : '-',
          Responsable: item.vendedor_nombre || 'CRM ACF',
          Cliente: limpiarNombreVisible(item.nombre_cliente),
          Solicitantes: solicitantes || 1,
          Teléfono: item.telefono || 'S/N',
          'País / Ubicación': item.nacionalidad || item.familiar_pais || 'México',
          'Estado EE. UU.': item.titular_estado_eeuu || '-',
          Trámite: obtenerServicioLimpio(item.tipo_tramite),
          'Pagado (USD)': pago.pagado,
          'Estado de Pago': pago.etiquetaEstado,
          Resultado: item.resultado_tramite || 'Aprobado',
        };
      });

      const hoja = XLSX.utils.json_to_sheet(filas);
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, 'Finalizados_CRM');
      XLSX.writeFile(libro, `Historial_Finalizados_ACF_${hoy}.xlsx`);
      setMensajeSistema({
        tipo: 'exito',
        texto: `Archivo Excel generado con ${filas.length} trámite(s) finalizado(s) del CRM.`,
      });
      return;
    }

    if (clientes.length === 0) {
      setMensajeSistema({
        tipo: 'info',
        texto: 'No hay registros en la Base Histórica Importada para exportar.',
      });
      return;
    }

    const filasHist = clientes.map((c) => ({
      Fecha: c.fecha_contacto || '-',
      Responsable: c.responsable || '-',
      'Nombre Contacto USA': limpiarNombreVisible(c.nombre_contacto),
      Teléfono: c.telefono || 'S/N',
      País: c.pais || '-',
      'Estado USA': c.estado_usa || '-',
      'Familiar a Traer': c.familiares_traer || '-',
      Medio: c.medio || '-',
      Estatus: c.estatus || '-',
      'Notas Adicionales': c.notas_adicionales || '-',
    }));

    const hoja = XLSX.utils.json_to_sheet(filasHist);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Base_Historica_ACF');
    XLSX.writeFile(libro, `Base_Historica_ACF_${hoy}.xlsx`);
    setMensajeSistema({
      tipo: 'exito',
      texto: `Archivo Excel generado con ${filasHist.length} registro(s) de la base histórica.`,
    });
  };

  // --- MÉTRICAS RESUMEN ---
  const aprobadosCRM = finalizadosCRM.filter((i) => i.resultado_tramite !== 'Denegado').length;
  const tasaAprobacion =
    finalizadosCRM.length > 0 ? Math.round((aprobadosCRM / finalizadosCRM.length) * 100) : 0;
  const montoCobradoFinalizadosUSD = finalizadosCRM.reduce(
    (acc, item) => acc + obtenerResumenPago(item).pagado,
    0
  );

  // --- FILTRADO ---
  const termino = normalizarBusqueda(busqueda);
  const terminoDigitos = soloDigitos(busqueda);

  const clientesFiltrados = clientes.filter((cliente) => {
    if (!termino) return true;
    const matchTexto =
      normalizarBusqueda(cliente.nombre_contacto).includes(termino) ||
      normalizarBusqueda(cliente.pais).includes(termino) ||
      normalizarBusqueda(cliente.estado_usa).includes(termino) ||
      normalizarBusqueda(cliente.familiares_traer).includes(termino) ||
      normalizarBusqueda(cliente.responsable).includes(termino) ||
      normalizarBusqueda(cliente.estatus).includes(termino);
    const matchTel =
      terminoDigitos.length >= 3 && soloDigitos(cliente.telefono).includes(terminoDigitos);
    return matchTexto || matchTel;
  });

  const crmFiltrados = finalizadosCRM.filter((item) => {
    if (filtroResultado === 'aprobados' && item.resultado_tramite === 'Denegado') return false;
    if (filtroResultado === 'denegados' && item.resultado_tramite !== 'Denegado') return false;
    if (!termino) return true;

    const matchTexto =
      normalizarBusqueda(limpiarNombreVisible(item.nombre_cliente)).includes(termino) ||
      normalizarBusqueda(item.nacionalidad).includes(termino) ||
      normalizarBusqueda(item.vendedor_nombre).includes(termino) ||
      normalizarBusqueda(item.familiar_nombre).includes(termino) ||
      normalizarBusqueda(item.tipo_tramite).includes(termino);
    const matchTel =
      terminoDigitos.length >= 3 && soloDigitos(item.telefono).includes(terminoDigitos);
    return matchTexto || matchTel;
  });

  return (
    <div className="p-3 sm:p-6 pb-12 w-full max-w-[1600px] mx-auto flex flex-col flex-1 bg-[#f8fafc] space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 space-y-5">
        {/* Encabezado */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4.172a2 2 0 0 1 1.414.586l1.328 1.328A2 2 0 0 0 13.828 7.5H18.5A2.5 2.5 0 0 1 21 10v7.5A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-10Z"
                />
              </svg>
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
                Historial de Trámites y Base Histórica
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {esAdmin
                  ? 'Consulta expedientes concluidos del CRM, importa archivos Excel sin duplicados y exporta reportes.'
                  : 'Consulta el historial de tus expedientes concluidos en el CRM.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esAdmin && (
              <>
                <button
                  type="button"
                  onClick={exportarExcel}
                  className="inline-flex items-center justify-center gap-2 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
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
                      d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
                    />
                  </svg>
                  <span>Descargar Excel (.xlsx)</span>
                </button>

                <label className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer">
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
                      d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
                    />
                  </svg>
                  <span>Cargar Excel</span>
                  <input
                    type="file"
                    accept=".xlsx, .xls"
                    onChange={manejarSubidaExcel}
                    className="hidden"
                  />
                </label>
              </>
            )}

            <button
              type="button"
              onClick={() => void cargarTodo()}
              disabled={cargando}
              className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#00006a] border border-slate-200 hover:border-[#00006a]/40 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>Actualizar</span>
            </button>
          </div>
        </div>

        {/* Franja KPI Resumen */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Finalizados en CRM</p>
            <p className="text-2xl font-black text-[#00006a] mt-1 tabular-nums">
              {finalizadosCRM.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">{aprobadosCRM} aprobado(s)</p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Tasa de aprobación</p>
            <p className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
              {tasaAprobacion}%
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Sobre trámites cerrados</p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Monto cobrado (CRM)</p>
            <p className="text-2xl font-black text-[#00006a] mt-1 tabular-nums">
              {formatearMonedaUSD(montoCobradoFinalizadosUSD)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Expedientes concluidos</p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Base Histórica Excel</p>
            <p className="text-2xl font-black text-slate-800 mt-1 tabular-nums">
              {esAdmin ? clientes.length : 'Restringida'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {esAdmin ? 'Registros importados' : 'Acceso exclusivo Admin'}
            </p>
          </div>
        </div>

        {/* Mensajes del sistema */}
        {mensajeSistema && (
          <div
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border flex items-center justify-between gap-3 ${
              mensajeSistema.tipo === 'exito'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : mensajeSistema.tipo === 'error'
                ? 'bg-red-50 border-red-200 text-[#fa0101]'
                : 'bg-blue-50 border-blue-200 text-[#00006a]'
            }`}
          >
            <span>{mensajeSistema.texto}</span>
            <button
              type="button"
              onClick={() => setMensajeSistema(null)}
              className="text-xs font-black px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Panel de confirmación de importación Excel */}
        {previaImportacion && esAdmin && (
          <div className="bg-blue-50/80 border border-[#00006a]/25 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-[#00006a]">
                  Confirmar importación: {previaImportacion.nombreArchivo}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Revisa el resumen antes de guardar los registros en la base de datos.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
                <span className="bg-white border border-slate-200 text-slate-700 px-3 py-1 rounded-full">
                  Leídos: {previaImportacion.totalLeidos}
                </span>
                <span className="bg-emerald-100 border border-emerald-200 text-emerald-800 px-3 py-1 rounded-full">
                  Nuevos: {previaImportacion.nuevosRegistros.length}
                </span>
                <span className="bg-amber-100 border border-amber-200 text-amber-800 px-3 py-1 rounded-full">
                  Duplicados omitidos: {previaImportacion.duplicadosOmitidos}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={importando}
                onClick={() => setPreviaImportacion(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importando || previaImportacion.nuevosRegistros.length === 0}
                onClick={() => void confirmarImportacionExcel()}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-[#fa0101] hover:bg-red-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
              >
                {importando
                  ? 'Importando...'
                  : previaImportacion.nuevosRegistros.length === 0
                  ? 'Todos los registros ya existen'
                  : `Importar ${previaImportacion.nuevosRegistros.length} registro(s)`}
              </button>
            </div>
          </div>
        )}

        {/* Pestañas + Buscador + Filtro resultado */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPestana('crm')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                pestana === 'crm'
                  ? 'bg-[#00006a] text-white border-[#00006a] shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#00006a]/40 hover:text-[#00006a]'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
              <span>Trámites Finalizados del CRM ({finalizadosCRM.length})</span>
            </button>

            {esAdmin && (
              <button
                type="button"
                onClick={() => setPestana('excel')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                  pestana === 'excel'
                    ? 'bg-[#00006a] text-white border-[#00006a] shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#00006a]/40 hover:text-[#00006a]'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4.172a2 2 0 0 1 1.414.586l1.328 1.328A2 2 0 0 0 13.828 7.5H18.5A2.5 2.5 0 0 1 21 10v7.5A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-10Z"
                  />
                </svg>
                <span>Base Histórica Importada ({clientes.length})</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
            {pestana === 'crm' && (
              <select
                value={filtroResultado}
                onChange={(e) =>
                  setFiltroResultado(e.target.value as 'todos' | 'aprobados' | 'denegados')
                }
                className="border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:bg-white focus:outline-none focus:border-[#00006a]"
              >
                <option value="todos">Todos los resultados</option>
                <option value="aprobados">Solo aprobados</option>
                <option value="denegados">Solo denegados</option>
              </select>
            )}

            <div className="relative flex-1 sm:w-80">
              <svg
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="m21 21-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z"
                />
              </svg>
              <input
                type="text"
                placeholder="Buscar por nombre, teléfono, país o asesor..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-700 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00006a]/15 focus:border-[#00006a]"
              />
            </div>
          </div>
        </div>

        {/* Tabla según pestaña activa */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            {pestana === 'crm' || !esAdmin ? (
              <table className="w-full text-left border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-[#00006a] text-white text-xs uppercase whitespace-nowrap">
                    <th className="py-3.5 px-4 font-bold">Fecha</th>
                    <th className="py-3.5 px-4 font-bold">Responsable</th>
                    <th className="py-3.5 px-4 font-bold">Cliente / Expediente</th>
                    <th className="py-3.5 px-4 font-bold">Teléfono</th>
                    <th className="py-3.5 px-4 font-bold">Ubicación</th>
                    <th className="py-3.5 px-4 font-bold">Trámite</th>
                    <th className="py-3.5 px-4 font-bold">Pago</th>
                    <th className="py-3.5 px-4 font-bold">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {cargando ? (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-slate-500 font-semibold">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00006a] mx-auto mb-2" />
                        Cargando expedientes finalizados...
                      </td>
                    </tr>
                  ) : crmFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-slate-500 font-medium">
                        {busqueda || filtroResultado !== 'todos'
                          ? 'No se encontraron trámites finalizados con estos filtros.'
                          : 'Aún no hay trámites finalizados en el CRM. Al cerrar un expediente aparecerá aquí automáticamente.'}
                      </td>
                    </tr>
                  ) : (
                    crmFiltrados.map((item, index) => {
                      const nombreLimpio = limpiarNombreVisible(item.nombre_cliente);
                      const paisLimpio = obtenerPaisLimpio(item);
                      const solicitantes = obtenerSolicitantesActivos(item);
                      const pago = obtenerResumenPago(item);
                      const valorTotal = calcularValorPotencial(item);
                      const esDenegado = item.resultado_tramite === 'Denegado';

                      return (
                        <tr
                          key={item.id}
                          onClick={() => onAbrirProspecto?.(item)}
                          className={`transition-colors ${
                            onAbrirProspecto ? 'cursor-pointer hover:bg-blue-50/40' : 'hover:bg-slate-50'
                          } ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'}`}
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                            {formatearFechaCorta(item.created_at)}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap">
                            {item.vendedor_nombre || 'CRM ACF'}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="text-sm font-black text-[#00006a] leading-snug">
                              {nombreLimpio}
                            </p>
                            {solicitantes.length > 0 && (
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {solicitantes.length}{' '}
                                {solicitantes.length === 1 ? 'solicitante' : 'solicitantes'}
                                {valorTotal > 0 ? ` · ${formatearMonedaUSD(valorTotal)}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                            {item.telefono || 'S/N'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <BanderaPais
                                pais={paisLimpio}
                                tamano="sm"
                                mostrarNombre
                                className="font-bold text-slate-700"
                              />
                              {item.familiar_estado && (
                                <span className="text-[11px] text-slate-500">
                                  {item.familiar_estado}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#00006a] whitespace-nowrap">
                            {obtenerServicioLimpio(item.tipo_tramite)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
                                item.estatus_pago === 'Liquidado' || pago.pasoAlcanzado === 3
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : pago.pagado > 0
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              <span>
                                {item.estatus_pago === 'Liquidado' || pago.pasoAlcanzado === 3
                                  ? 'Liquidado'
                                  : pago.pagado > 0
                                  ? 'Abono inicial'
                                  : 'Pendiente'}
                              </span>
                              {pago.pagado > 0 && (
                                <span className="tabular-nums opacity-80">
                                  · ${Math.round(pago.pagado).toLocaleString('en-US')}
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold border ${
                                esDenegado
                                  ? 'bg-red-50 text-[#fa0101] border-red-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              <span>{esDenegado ? '✕' : '✓'}</span>
                              <span>{esDenegado ? 'Denegado' : 'Aprobado'}</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse min-w-[1150px]">
                <thead>
                  <tr className="bg-[#00006a] text-white text-xs uppercase whitespace-nowrap">
                    <th className="py-3.5 px-4 font-bold">Fecha</th>
                    <th className="py-3.5 px-4 font-bold">Responsable</th>
                    <th className="py-3.5 px-4 font-bold">Contacto en EE. UU.</th>
                    <th className="py-3.5 px-4 font-bold">Teléfono</th>
                    <th className="py-3.5 px-4 font-bold">Ubicación</th>
                    <th className="py-3.5 px-4 font-bold">Familiar(es)</th>
                    <th className="py-3.5 px-4 font-bold">Estatus</th>
                    <th className="py-3.5 px-4 font-bold">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {cargando ? (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-slate-500 font-semibold">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00006a] mx-auto mb-2" />
                        Sincronizando base histórica...
                      </td>
                    </tr>
                  ) : clientesFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-10 text-center text-slate-500 font-medium">
                        {busqueda
                          ? 'No se encontraron registros con esa búsqueda.'
                          : 'Usa el botón "Cargar Excel" para importar tu base histórica.'}
                      </td>
                    </tr>
                  ) : (
                    clientesFiltrados.map((cliente, index) => {
                      const paisDetectado = detectarPaisTexto(cliente.pais);
                      return (
                        <tr
                          key={cliente.id || index}
                          className={`hover:bg-slate-50 transition-colors ${
                            index % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-600 whitespace-nowrap">
                            {cliente.fecha_contacto && cliente.fecha_contacto !== '-'
                              ? formatearFechaCorta(cliente.fecha_contacto)
                              : '—'}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700 whitespace-nowrap">
                            {cliente.responsable || '—'}
                          </td>
                          <td className="py-3.5 px-4 text-sm font-black text-[#00006a]">
                            {limpiarNombreVisible(cliente.nombre_contacto)}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-600 tabular-nums whitespace-nowrap">
                            {cliente.telefono || 'S/N'}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              {paisDetectado !== 'Por confirmar' ? (
                                <BanderaPais
                                  pais={paisDetectado}
                                  tamano="sm"
                                  mostrarNombre
                                  className="font-bold text-slate-700"
                                />
                              ) : (
                                <span className="font-semibold text-slate-700">
                                  {cliente.pais || '—'}
                                </span>
                              )}
                              {cliente.estado_usa && (
                                <span className="text-[11px] text-slate-500">
                                  EE. UU.: {cliente.estado_usa}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-slate-700 max-w-[220px]">
                            <p className="line-clamp-2">{cliente.familiares_traer || '—'}</p>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full text-[11px] font-bold">
                              {cliente.estatus || 'Sin estatus'}
                            </span>
                          </td>
                          <td
                            className="py-3.5 px-4 text-slate-500 max-w-[240px] truncate"
                            title={cliente.notas_adicionales}
                          >
                            {cliente.notas_adicionales || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}