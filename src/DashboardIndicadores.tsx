import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import {
  TARIFAS_ACF,
  calcularValorPotencial,
  esClienteContratado,
  extraerFechaYYYYMMDD,
  formatearMonedaUSD,
  normalizarEtapaId,
  obtenerHoyLocalISO,
  obtenerResumenPago,
  obtenerSolicitantesActivos,
  type ProspectoCRM,
} from './tiposCRM';

interface Actividad {
  id?: string;
  created_at?: string;
  fecha_interaccion?: string | null;
  proximo_recontacto?: string | null;
  tipo_interaccion?: string | null;
  detalles?: string | null;
}

interface ProspectoDash extends ProspectoCRM {
  fecha_agenda?: string | null;
  actividades?: Actividad[] | null;
}

interface Perfil {
  id: string;
  rol?: string | null;
  nombre_completo?: string | null;
  nombre?: string | null;
  email?: string | null;
  correo?: string | null;
}

interface EtapaEmbudo {
  clave: string;
  nombre: string;
  cantidad: number;
  valorUSD: number;
  porcentaje: number;
  color: string;
}

interface ResumenVendedor {
  id: string;
  nombre: string;
  asignados: number;
  activos: number;
  enAgenda: number;
  cerradas: number;
  perdidas: number;
  solicitantesCerrados: number;
  ingresosConfirmadosUSD: number;
  comisionEstimadaUSD: number;
  conversion: number;
}

interface ResumenOrigen {
  canal: string;
  total: number;
  cerradas: number;
  conversion: number;
}

type FiltroPeriodo = 'todo' | 'mes_actual' | 'ultimos_30';

const normalizarTexto = (valor?: string | null): string =>
  (valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const obtenerFechaLocalConOffset = (diasOffset: number): string => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() + diasOffset);
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
};

const obtenerInicioMesLocalISO = (): string => {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  return `${anio}-${mes}-01`;
};

const diasEntreYMD = (fechaAnteriorYMD: string, fechaActualYMD: string): number => {
  const [a1, m1, d1] = fechaAnteriorYMD.split('-').map(Number);
  const [a2, m2, d2] = fechaActualYMD.split('-').map(Number);
  if ([a1, m1, d1, a2, m2, d2].some(Number.isNaN)) return 0;
  const t1 = new Date(a1, m1 - 1, d1).getTime();
  const t2 = new Date(a2, m2 - 1, d2).getTime();
  return Math.floor((t2 - t1) / (1000 * 60 * 60 * 24));
};

const obtenerMensajeError = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Error desconocido';
};

export default function DashboardIndicadores() {
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [prospectos, setProspectos] = useState<ProspectoDash[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [esAdmin, setEsAdmin] = useState(false);
  const [periodo, setPeriodo] = useState<FiltroPeriodo>('todo');

  const cargarIndicadores = async () => {
    setCargando(true);
    setErrorCarga(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      let rolDetectado = 'vendedor';

      if (uid) {
        const { data: perfilPropio } = await supabase
          .from('perfiles')
          .select('rol')
          .eq('id', uid)
          .maybeSingle();
        rolDetectado = perfilPropio?.rol || 'vendedor';
      }

      const esAdminActual = rolDetectado.toLowerCase().includes('admin');
      setEsAdmin(esAdminActual);

      let consultaProspectos = supabase.from('prospectos').select('*, actividades(*)');
      if (!esAdminActual && uid) {
        consultaProspectos = consultaProspectos.eq('vendedor_id', uid);
      }

      const [resProspectos, resPerfiles] = await Promise.all([
        consultaProspectos,
        esAdminActual
          ? supabase.from('perfiles').select('*')
          : uid
          ? supabase.from('perfiles').select('*').eq('id', uid)
          : Promise.resolve({ data: [] as Perfil[], error: null }),
      ]);

      if (resProspectos.error) throw resProspectos.error;
      if (resPerfiles.error) throw resPerfiles.error;

      setProspectos((resProspectos.data as ProspectoDash[]) || []);
      setPerfiles((resPerfiles.data as Perfil[]) || []);
    } catch (error: unknown) {
      console.error('Error al cargar indicadores:', error);
      setErrorCarga(`No se pudieron cargar los indicadores: ${obtenerMensajeError(error)}`);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarIndicadores();
  }, []);

  // --- FILTRO POR PERIODO ---
  const hoyStr = obtenerHoyLocalISO();
  const inicioMesStr = obtenerInicioMesLocalISO();
  const hace30DiasStr = obtenerFechaLocalConOffset(-30);
  const mananaStr = obtenerFechaLocalConOffset(1);

  const prospectosFiltrados = prospectos.filter((p) => {
    if (periodo === 'todo') return true;
    const fechaCreacion = extraerFechaYYYYMMDD(p.created_at);
    if (!fechaCreacion) return true;
    if (periodo === 'mes_actual') return fechaCreacion >= inicioMesStr;
    return fechaCreacion >= hace30DiasStr;
  });

  // --- CLASIFICACIÓN CONSISTENTE CON EL EMBUDO ---
  const esPerdido = (p: ProspectoDash): boolean =>
    normalizarTexto(p.resultado_tramite) === 'denegado' ||
    normalizarTexto(p.estado) === 'no_interesado' ||
    normalizarTexto(p.estado) === 'no interesado' ||
    normalizarTexto(p.estado) === 'perdido';

  const esVentaCerrada = (p: ProspectoDash): boolean => {
    if (esPerdido(p)) return false;
    return (
      esClienteContratado(p) ||
      normalizarTexto(p.estado) === 'finalizado' ||
      normalizarTexto(p.estado) === 'tramite finalizado'
    );
  };

  const obtenerEtapaLimpia = (p: ProspectoDash): string | null => {
    if (esPerdido(p)) return null;
    if (esVentaCerrada(p)) return 'Primer_Pago';
    return normalizarEtapaId(p.estado);
  };

  // --- MÉTRICAS PRINCIPALES Y FINANCIERAS ---
  const totalProspectos = prospectosFiltrados.length;
  const cerradosLista = prospectosFiltrados.filter(esVentaCerrada);
  const perdidosLista = prospectosFiltrados.filter(esPerdido);
  const enSeguimientoLista = prospectosFiltrados.filter(
    (p) => !esVentaCerrada(p) && !esPerdido(p) && obtenerEtapaLimpia(p) === 'Seguimiento'
  );
  const activosLista = prospectosFiltrados.filter((p) => !esVentaCerrada(p) && !esPerdido(p));

  const ventasCerradas = cerradosLista.length;
  const ventasPerdidas = perdidosLista.length;
  const enPausaAgenda = enSeguimientoLista.length;
  const prospectosActivos = activosLista.length;

  const tasaConversion =
    totalProspectos > 0 ? Math.round((ventasCerradas / totalProspectos) * 100) : 0;

  let ingresosConfirmadosUSD = 0;
  let valorEmbudoActivoUSD = 0;
  let saldoPendienteClientesUSD = 0;
  let totalSolicitantesCerrados = 0;

  const saludPagos = {
    pendiente: { cantidad: 0, montoUSD: 0 },
    apartado: { cantidad: 0, montoUSD: 0 },
    inicioTramite: { cantidad: 0, montoUSD: 0 },
    liquidado: { cantidad: 0, montoUSD: 0 },
  };

  prospectosFiltrados.forEach((p) => {
    if (esPerdido(p)) return;

    const resumen = obtenerResumenPago(p);
    const valorPot = calcularValorPotencial(p);
    const solicitantesActivos = Math.max(
      obtenerSolicitantesActivos(p).length,
      esVentaCerrada(p) ? 1 : 0
    );

    ingresosConfirmadosUSD += resumen.pagado;

    if (esVentaCerrada(p)) {
      saldoPendienteClientesUSD += resumen.saldoPendiente;
      totalSolicitantesCerrados += solicitantesActivos;
    } else {
      valorEmbudoActivoUSD += valorPot;
    }

    if (resumen.pasoAlcanzado === 3) {
      saludPagos.liquidado.cantidad += 1;
      saludPagos.liquidado.montoUSD += resumen.pagado;
    } else if (resumen.pasoAlcanzado === 2) {
      saludPagos.inicioTramite.cantidad += 1;
      saludPagos.inicioTramite.montoUSD += resumen.pagado;
    } else if (resumen.pasoAlcanzado === 1) {
      saludPagos.apartado.cantidad += 1;
      saludPagos.apartado.montoUSD += resumen.pagado;
    } else {
      saludPagos.pendiente.cantidad += 1;
      saludPagos.pendiente.montoUSD += valorPot;
    }
  });

  const comisionesTotalesUSD = totalSolicitantesCerrados * TARIFAS_ACF.COMISION_POR_PERSONA;

  // --- ALERTAS DE SEGUIMIENTO (ZONA HORARIA LOCAL) ---
  let seguimientosUrgentes = 0;
  let sinContactoReciente = 0;

  activosLista.forEach((p) => {
    const actividadesOrdenadas =
      p.actividades && p.actividades.length > 0
        ? [...p.actividades].sort(
            (a, b) =>
              new Date(b.created_at || b.fecha_interaccion || 0).getTime() -
              new Date(a.created_at || a.fecha_interaccion || 0).getTime()
          )
        : [];

    const ultimaAct = actividadesOrdenadas[0] || null;
    const fechaAgenda =
      extraerFechaYYYYMMDD(ultimaAct?.proximo_recontacto) ||
      extraerFechaYYYYMMDD(p.proximo_seguimiento) ||
      extraerFechaYYYYMMDD(p.fecha_agenda);

    if (fechaAgenda && fechaAgenda <= mananaStr) {
      seguimientosUrgentes += 1;
    }

    const fechaUltimo =
      extraerFechaYYYYMMDD(p.ultimo_contacto) ||
      extraerFechaYYYYMMDD(ultimaAct?.fecha_interaccion) ||
      extraerFechaYYYYMMDD(p.created_at);

    if (fechaUltimo && diasEntreYMD(fechaUltimo, hoyStr) >= 14) {
      sinContactoReciente += 1;
    }
  });

  // --- EMBUDO DE CONVERSIÓN POR ETAPA (6 ETAPAS OFICIALES ACF) ---
  const etapasBase = [
    { id: 'Nuevos', nombre: '1. Prospecto asignado', color: 'bg-[#00006a]' },
    { id: 'Primer_Contacto', nombre: '2. Primer contacto', color: 'bg-sky-600' },
    { id: 'Presentacion', nombre: '3. Presentación del servicio', color: 'bg-indigo-600' },
    { id: 'Seguimiento', nombre: '4. Seguimiento comercial', color: 'bg-amber-500' },
    { id: 'Pendiente_Contratacion', nombre: '5. Pendiente de pago inicial', color: 'bg-[#fa0101]' },
    { id: 'Primer_Pago', nombre: '6. Venta concretada', color: 'bg-emerald-600' },
  ];

  const baseEmbudoTotal = totalProspectos - ventasPerdidas;
  const embudo: EtapaEmbudo[] = etapasBase.map((etapa) => {
    const itemsEtapa = prospectosFiltrados.filter((p) => obtenerEtapaLimpia(p) === etapa.id);
    const cantidad = itemsEtapa.length;
    const valorUSD = itemsEtapa.reduce((acc, p) => acc + calcularValorPotencial(p), 0);
    const porcentaje =
      baseEmbudoTotal > 0 ? Math.round((cantidad / baseEmbudoTotal) * 100) : 0;
    return {
      clave: etapa.id,
      nombre: etapa.nombre,
      cantidad,
      valorUSD,
      porcentaje,
      color: etapa.color,
    };
  });

  // --- CONVERSIÓN POR CANAL DE ORIGEN ---
  const mapaOrigen = new Map<string, { total: number; cerradas: number }>();
  prospectosFiltrados.forEach((p) => {
    const canal = (p.medio_contacto || '').trim() || 'Registro directo';
    const actual = mapaOrigen.get(canal) || { total: 0, cerradas: 0 };
    actual.total += 1;
    if (esVentaCerrada(p)) actual.cerradas += 1;
    mapaOrigen.set(canal, actual);
  });

  const tablaOrigen: ResumenOrigen[] = Array.from(mapaOrigen.entries())
    .map(([canal, stats]) => ({
      canal,
      total: stats.total,
      cerradas: stats.cerradas,
      conversion: stats.total > 0 ? Math.round((stats.cerradas / stats.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // --- RENDIMIENTO POR VENDEDOR ---
  const mapaPerfiles = new Map<string, string>();
  perfiles.forEach((pf) => {
    mapaPerfiles.set(
      pf.id,
      pf.nombre_completo || pf.nombre || pf.email || pf.correo || 'Asesor ACF'
    );
  });

  const mapaVendedores = new Map<string, ResumenVendedor>();

  prospectosFiltrados.forEach((p) => {
    const key = p.vendedor_id || p.vendedor_nombre || 'sin_asignar';
    const nombre =
      (p.vendedor_id && mapaPerfiles.get(p.vendedor_id)) ||
      p.vendedor_nombre ||
      'Sin asignar / General';

    if (!mapaVendedores.has(key)) {
      mapaVendedores.set(key, {
        id: key,
        nombre,
        asignados: 0,
        activos: 0,
        enAgenda: 0,
        cerradas: 0,
        perdidas: 0,
        solicitantesCerrados: 0,
        ingresosConfirmadosUSD: 0,
        comisionEstimadaUSD: 0,
        conversion: 0,
      });
    }

    const row = mapaVendedores.get(key);
    if (!row) return;

    row.asignados += 1;

    if (esVentaCerrada(p)) {
      const solCerrados = Math.max(obtenerSolicitantesActivos(p).length, 1);
      const pago = obtenerResumenPago(p);
      row.cerradas += 1;
      row.solicitantesCerrados += solCerrados;
      row.ingresosConfirmadosUSD += pago.pagado;
      row.comisionEstimadaUSD += solCerrados * TARIFAS_ACF.COMISION_POR_PERSONA;
    } else if (esPerdido(p)) {
      row.perdidas += 1;
    } else if (obtenerEtapaLimpia(p) === 'Seguimiento') {
      row.enAgenda += 1;
    } else {
      row.activos += 1;
    }
  });

  const tablaVendedores: ResumenVendedor[] = Array.from(mapaVendedores.values())
    .map((v) => ({
      ...v,
      conversion: v.asignados > 0 ? Math.round((v.cerradas / v.asignados) * 100) : 0,
    }))
    .sort((a, b) => b.cerradas - a.cerradas || b.asignados - a.asignados);

  return (
    <div className="p-4 sm:p-6 pb-12 w-full max-w-[1600px] mx-auto flex flex-col flex-1 bg-[#f8fafc] space-y-6">
      {/* Encabezado */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="4" y="13" width="4" height="7" rx="1.2" />
              <rect x="10" y="9" width="4" height="11" rx="1.2" />
              <rect x="16" y="4.5" width="4" height="15.5" rx="1.2" />
            </svg>
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
              {esAdmin ? 'Dashboard Administrativo e Indicadores' : 'Mis Indicadores Comerciales'}
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              {esAdmin
                ? 'Control financiero en USD, embudo de 6 etapas, comisiones y desempeño del equipo.'
                : 'Seguimiento de tus prospectos, cierres de primer pago y comisiones estimadas.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="inline-flex bg-slate-100 border border-slate-200 rounded-xl p-1">
            {(
              [
                { id: 'todo', label: 'Todo' },
                { id: 'mes_actual', label: 'Este mes' },
                { id: 'ultimos_30', label: 'Últimos 30 días' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodo(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  periodo === opt.id
                    ? 'bg-[#00006a] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#00006a]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void cargarIndicadores()}
            disabled={cargando}
            className="inline-flex items-center justify-center gap-2 bg-[#00006a] hover:bg-[#00004d] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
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
            <span>{cargando ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

      {errorCarga && (
        <div className="bg-red-50 border border-red-200 text-[#fa0101] rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-3">
          <span>{errorCarga}</span>
          <button
            type="button"
            onClick={() => setErrorCarga(null)}
            className="text-xs font-black px-2 py-0.5 rounded hover:bg-red-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {cargando ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm font-bold">
          <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#00006a]" />
          <span>Calculando métricas financieras y embudo comercial...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* FILA 1: RESUMEN FINANCIERO EN USD */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 border-l-emerald-600 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-black text-emerald-700 uppercase tracking-wide">
                  Ingresos confirmados
                </p>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m3-9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 1.8 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2" />
                  </svg>
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-emerald-700 mt-2.5 tabular-nums">
                {formatearMonedaUSD(ingresosConfirmadosUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Apartados, inicios de trámite y liquidaciones
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 border-l-[#00006a] shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-black text-[#00006a] uppercase tracking-wide">
                  Valor en embudo activo
                </p>
                <span className="w-8 h-8 rounded-lg bg-[#00006a]/10 text-[#00006a] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8m0 0h-5m5 0v5" />
                  </svg>
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-2.5 tabular-nums">
                {formatearMonedaUSD(valorEmbudoActivoUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {prospectosActivos} prospecto(s) en negociación
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 border-l-amber-500 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-black text-amber-800 uppercase tracking-wide">
                  Saldo por cobrar (Clientes)
                </p>
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="9" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5v4.5l3 1.5" />
                  </svg>
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-amber-700 mt-2.5 tabular-nums">
                {formatearMonedaUSD(saldoPendienteClientesUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Restante antes de cita consular
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 border-l-4 border-l-indigo-600 shadow-2xs">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-black text-indigo-700 uppercase tracking-wide">
                  {esAdmin ? 'Comisiones por pagar' : 'Mis comisiones'}
                </p>
                <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-black text-indigo-700 mt-2.5 tabular-nums">
                {formatearMonedaUSD(comisionesTotalesUSD)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {totalSolicitantesCerrados} solicitante(s) × ${TARIFAS_ACF.COMISION_POR_PERSONA} USD
              </p>
            </div>
          </div>

          {/* FILA 2: KPI OPERATIVOS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Total Prospectos</p>
              <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-2 tabular-nums">
                {totalProspectos}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {enPausaAgenda} en seguimiento comercial
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs">
              <p className="text-[11px] font-bold text-slate-500 uppercase">En Proceso Activo</p>
              <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-2 tabular-nums">
                {prospectosActivos}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Avanzando en embudo</p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-emerald-200 shadow-2xs">
              <p className="text-[11px] font-bold text-emerald-700 uppercase">Ventas Concretadas</p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-2 tabular-nums">
                {ventasCerradas}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {ventasPerdidas} no interesados / denegados
              </p>
            </div>

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-indigo-200 shadow-2xs">
              <p className="text-[11px] font-bold text-indigo-700 uppercase">Tasa Conversión</p>
              <p className="text-2xl sm:text-3xl font-black text-indigo-700 mt-2 tabular-nums">
                {tasaConversion}%
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Prospectos a cliente</p>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl p-4 sm:p-5 border border-red-200 shadow-2xs">
              <p className="text-[11px] font-bold text-[#fa0101] uppercase">
                Seguimientos Urgentes
              </p>
              <p className="text-2xl sm:text-3xl font-black text-[#fa0101] mt-2 tabular-nums">
                {seguimientosUrgentes}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {sinContactoReciente} sin contacto (+14 días)
              </p>
            </div>
          </div>

          {/* FILA 3: EMBUDO DE CONVERSIÓN + SALUD DE PAGOS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-5">
                <div>
                  <h2 className="text-base font-black text-[#00006a]">
                    Embudo de Conversión por Etapa (6 Etapas)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Distribución actual de prospectos y clientes activos (excluye no interesados).
                  </p>
                </div>
                <span className="text-xs font-bold bg-blue-50 text-[#00006a] border border-blue-200 px-3 py-1 rounded-full tabular-nums">
                  En seguimiento: {enPausaAgenda}
                </span>
              </div>

              <div className="space-y-4">
                {embudo.map((item) => (
                  <div key={item.clave} className="space-y-1.5">
                    <div className="flex flex-wrap justify-between items-baseline gap-2 text-xs font-bold text-slate-700">
                      <span>{item.nombre}</span>
                      <div className="flex items-center gap-2.5 tabular-nums">
                        {item.valorUSD > 0 && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            {formatearMonedaUSD(item.valorUSD)}
                          </span>
                        )}
                        <span className="text-[#00006a] font-black">
                          {item.cantidad} ({item.porcentaje}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 rounded-lg h-6 overflow-hidden">
                      {item.cantidad > 0 && (
                        <div
                          className={`${item.color} h-6 rounded-lg transition-all duration-300 flex items-center px-2.5`}
                          style={{
                            width: `${Math.max(item.porcentaje, 8)}%`,
                          }}
                        >
                          <span className="text-[11px] font-bold text-white tabular-nums">
                            {item.cantidad}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Salud de Pagos y Cartera (3 Hitos ACF) */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs flex flex-col justify-between gap-4">
              <div>
                <h2 className="text-base font-black text-[#00006a] mb-1">
                  Salud de Pagos y Cartera
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Avance financiero por hito: $150 apartado · $600 inicio · $2,200 total.
                </p>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-red-50 border border-red-100">
                    <div>
                      <p className="text-xs font-bold text-[#fa0101]">Pendiente de pago</p>
                      <p className="text-[11px] text-red-700/80 tabular-nums">
                        Potencial: {formatearMonedaUSD(saludPagos.pendiente.montoUSD)}
                      </p>
                    </div>
                    <span className="text-xl font-black text-[#fa0101] tabular-nums">
                      {saludPagos.pendiente.cantidad}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 border border-amber-100">
                    <div>
                      <p className="text-xs font-bold text-amber-900">Apartado confirmado</p>
                      <p className="text-[11px] text-amber-800/80 tabular-nums">
                        Cobrado: {formatearMonedaUSD(saludPagos.apartado.montoUSD)}
                      </p>
                    </div>
                    <span className="text-xl font-black text-amber-700 tabular-nums">
                      {saludPagos.apartado.cantidad}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 border border-blue-100">
                    <div>
                      <p className="text-xs font-bold text-[#00006a]">Inicio de trámite cubierto</p>
                      <p className="text-[11px] text-[#00006a]/80 tabular-nums">
                        Cobrado: {formatearMonedaUSD(saludPagos.inicioTramite.montoUSD)}
                      </p>
                    </div>
                    <span className="text-xl font-black text-[#00006a] tabular-nums">
                      {saludPagos.inicioTramite.cantidad}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                    <div>
                      <p className="text-xs font-bold text-emerald-900">Trámite liquidado</p>
                      <p className="text-[11px] text-emerald-800/80 tabular-nums">
                        Cobrado: {formatearMonedaUSD(saludPagos.liquidado.montoUSD)}
                      </p>
                    </div>
                    <span className="text-xl font-black text-emerald-700 tabular-nums">
                      {saludPagos.liquidado.cantidad}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className={`p-3.5 rounded-xl border text-xs ${
                  seguimientosUrgentes > 0 || sinContactoReciente > 0
                    ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <strong className="text-[#00006a] block mb-1">Alerta de seguimiento:</strong>
                {seguimientosUrgentes > 0 || sinContactoReciente > 0
                  ? `Tienes ${seguimientosUrgentes} recordatorio(s) urgente(s) y ${sinContactoReciente} prospecto(s) con +14 días sin actividad.`
                  : 'Todo el seguimiento comercial está al corriente.'}
              </div>
            </div>
          </div>

          {/* FILA 4: CONVERSIÓN POR CANAL DE ORIGEN */}
          {tablaOrigen.length > 0 && (
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs">
              <div className="mb-4">
                <h2 className="text-base font-black text-[#00006a]">
                  Conversión por Canal de Origen
                </h2>
                <p className="text-xs text-slate-500">
                  Identifica qué medios de contacto generan más prospectos y cierres efectivos.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {tablaOrigen.map((item) => (
                  <div
                    key={item.canal}
                    className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-800 truncate">
                        {item.canal}
                      </span>
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                        {item.conversion}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>{item.total} prospecto(s)</span>
                      <span className="font-bold text-[#00006a]">
                        {item.cerradas} cierre(s)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      {item.conversion > 0 && (
                        <div
                          className="h-full bg-[#00006a] rounded-full"
                          style={{ width: `${item.conversion}%` }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* FILA 5: RENDIMIENTO POR VENDEDOR */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs">
            <h2 className="text-base font-black text-[#00006a] mb-1">
              {esAdmin ? 'Desempeño y Comisiones por Vendedor' : 'Mi Resumen de Desempeño'}
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Comparativa de prospectos asignados, cierres, ingresos confirmados y comisión ($
              {TARIFAS_ACF.COMISION_POR_PERSONA} USD por solicitante contratado).
            </p>

            {tablaVendedores.length === 0 ? (
              <p className="text-sm text-slate-400 italic py-4">
                Aún no hay prospectos registrados en este periodo para calcular el desempeño.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="bg-[#00006a] text-white text-xs uppercase whitespace-nowrap">
                      <th className="py-3 px-4 rounded-tl-xl">Vendedor / Responsable</th>
                      <th className="py-3 px-3 text-center">Asignados</th>
                      <th className="py-3 px-3 text-center">Activos</th>
                      <th className="py-3 px-3 text-center">En Seguimiento</th>
                      <th className="py-3 px-3 text-center">Cerradas</th>
                      <th className="py-3 px-3 text-center">Perdidas</th>
                      <th className="py-3 px-3 text-right">Cobrado (USD)</th>
                      <th className="py-3 px-3 text-right">Comisión</th>
                      <th className="py-3 px-4 text-center rounded-tr-xl">% Conversión</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs divide-y divide-slate-100 tabular-nums">
                    {tablaVendedores.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/90 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-800 whitespace-nowrap">
                          {v.nombre}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-[#00006a]">
                          {v.asignados}
                        </td>
                        <td className="py-3 px-3 text-center text-slate-700 font-semibold">
                          {v.activos}
                        </td>
                        <td className="py-3 px-3 text-center text-amber-700 font-semibold">
                          {v.enAgenda}
                        </td>
                        <td className="py-3 px-3 text-center text-emerald-700 font-black">
                          {v.cerradas}
                        </td>
                        <td className="py-3 px-3 text-center text-[#fa0101] font-semibold">
                          {v.perdidas}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                          {formatearMonedaUSD(v.ingresosConfirmadosUSD)}
                        </td>
                        <td className="py-3 px-3 text-right font-black text-indigo-700 whitespace-nowrap">
                          {formatearMonedaUSD(v.comisionEstimadaUSD)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-1 rounded-full font-extrabold ${
                              v.conversion >= 25
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : v.conversion > 0
                                ? 'bg-blue-50 text-[#00006a] border border-blue-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {v.conversion}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}