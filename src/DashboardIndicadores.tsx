import { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  calcularValorPotencial,
  esClienteContratado,
  extraerFechaYYYYMMDD,
  formatearMonedaUSD,
  limpiarNombreVisible,
  normalizarEtapaId,
  obtenerHoyLocalISO,
  obtenerPaisLimpio,
  obtenerResumenPago,
  obtenerSolicitantesActivos,
  type ProspectoCRM,
} from './tiposCRM';

interface DashboardIndicadoresProps {
  onIrAgenda?: () => void;
}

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

type NivelComision = 'Sin nivel' | 'Bronce' | 'Plata' | 'Oro' | 'Diamante';

interface DesgloseTramo {
  nivel: Exclude<NivelComision, 'Sin nivel'>;
  cantidad: number;
  tarifa: number;
  subtotal: number;
}

interface InfoComisionEscalonada {
  ventas: number;
  nivelActual: NivelComision;
  nivelSiguiente: Exclude<NivelComision, 'Sin nivel'> | null;
  metaSiguiente: number | null;
  faltantesSiguiente: number;
  tarifaProximaVenta: number;
  comisionTotalUSD: number;
  porcentajeProgresoNivel: number;
  porcentajeBarraGlobal: number;
  desglose: DesgloseTramo[];
}

interface VentaCerradaDetalle {
  id: string;
  cliente: string;
  pais: string;
  solicitantes: number;
  cobradoUSD: number;
  estadoPago: string;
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
  comisionInfo: InfoComisionEscalonada;
  conversion: number;
  ventasDetalle: VentaCerradaDetalle[];
}

interface ResumenOrigen {
  canal: string;
  total: number;
  cerradas: number;
  conversion: number;
}

type FiltroPeriodo = 'todo' | 'mes_actual' | 'ultimos_30';
type FiltroPais = 'todos' | 'México' | 'Guatemala';

const NIVELES_ESQUEMA = [
  { id: 'Bronce' as const, rango: '1–4', tarifa: 50 },
  { id: 'Plata' as const, rango: '5–9', tarifa: 75 },
  { id: 'Oro' as const, rango: '10–14', tarifa: 100 },
  { id: 'Diamante' as const, rango: '15+', tarifa: 150 },
];

/* ==================== ICONOS SVG UNIFORMES ==================== */

const IconoTendencia = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2.1} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8m0 0h-5.5m5.5 0v5.5" />
  </svg>
);

const IconoCandado = ({ className = 'w-3.5 h-3.5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path strokeLinecap="round" d="M8 10.5V7.5a4 4 0 1 1 8 0v3" />
  </svg>
);

const IconoCalendario = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
    <path strokeLinecap="round" d="M8 2.5v4M16 2.5v4M3 9.5h18" />
  </svg>
);

const IconoGlobo = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
  </svg>
);

const IconoUsuarios = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
    />
  </svg>
);

const IconoCarrito = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
    />
  </svg>
);

const IconoCampana = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
    />
  </svg>
);

const IconoMonedas = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <ellipse cx="9.5" cy="7" rx="5.5" ry="2.5" />
    <path d="M4 7v4c0 1.38 2.46 2.5 5.5 2.5S15 12.38 15 11V7" />
    <path d="M4 11v4c0 1.38 2.46 2.5 5.5 2.5 1.4 0 2.68-.24 3.65-.63" />
    <ellipse cx="15.5" cy="14.5" rx="4.5" ry="2" />
    <path d="M11 14.5V18c0 1.1 2.01 2 4.5 2s4.5-.9 4.5-2v-3.5" />
  </svg>
);

const IconoDocumento = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
    />
  </svg>
);

const IconoBilletera = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M21 12a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 12m18 0v6a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 9m18 0V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v3"
    />
  </svg>
);

const IconoReloj = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 7.5V12l3 1.75" />
  </svg>
);

const IconoEmbudo = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 4.5h18l-7.2 8.2v5.8l-3.6 1.5v-7.3L3 4.5Z"
    />
  </svg>
);

const IconoEquis = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2.4} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
  </svg>
);

const IconoAlertaTriangulo = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fillRule="evenodd"
      d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003ZM12 8.25a.75.75 0 0 1 .75.75v3.75a.75.75 0 0 1-1.5 0V9a.75.75 0 0 1 .75-.75Zm0 8.25a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z"
      clipRule="evenodd"
    />
  </svg>
);

const IconoCanales = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0 0 20.25 18V6A2.25 2.25 0 0 0 18 3.75H6A2.25 2.25 0 0 0 3.75 6v12A2.25 2.25 0 0 0 6 20.25Z"
    />
  </svg>
);

const IconoEscudoCheck = ({ className = 'w-5 h-5' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.9} viewBox="0 0 24 24" aria-hidden="true">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
    />
  </svg>
);

/* ==================== CÁLCULO COMISIONES ESCALONADAS ==================== */

function calcularComisionEscalonada(ventasRaw: number): InfoComisionEscalonada {
  const ventas = Math.max(0, Math.floor(ventasRaw));

  const cantBronce = Math.min(ventas, 4);
  const cantPlata = Math.min(Math.max(ventas - 4, 0), 5);
  const cantOro = Math.min(Math.max(ventas - 9, 0), 5);
  const cantDiamante = Math.max(ventas - 14, 0);

  const desglose: DesgloseTramo[] = [];
  if (cantBronce > 0) {
    desglose.push({ nivel: 'Bronce', cantidad: cantBronce, tarifa: 50, subtotal: cantBronce * 50 });
  }
  if (cantPlata > 0) {
    desglose.push({ nivel: 'Plata', cantidad: cantPlata, tarifa: 75, subtotal: cantPlata * 75 });
  }
  if (cantOro > 0) {
    desglose.push({ nivel: 'Oro', cantidad: cantOro, tarifa: 100, subtotal: cantOro * 100 });
  }
  if (cantDiamante > 0) {
    desglose.push({
      nivel: 'Diamante',
      cantidad: cantDiamante,
      tarifa: 150,
      subtotal: cantDiamante * 150,
    });
  }

  const comisionTotalUSD = desglose.reduce((acc, d) => acc + d.subtotal, 0);

  let nivelActual: NivelComision = 'Sin nivel';
  let nivelSiguiente: Exclude<NivelComision, 'Sin nivel'> | null = 'Bronce';
  let metaSiguiente: number | null = 1;

  if (ventas >= 15) {
    nivelActual = 'Diamante';
    nivelSiguiente = null;
    metaSiguiente = null;
  } else if (ventas >= 10) {
    nivelActual = 'Oro';
    nivelSiguiente = 'Diamante';
    metaSiguiente = 15;
  } else if (ventas >= 5) {
    nivelActual = 'Plata';
    nivelSiguiente = 'Oro';
    metaSiguiente = 10;
  } else if (ventas >= 1) {
    nivelActual = 'Bronce';
    nivelSiguiente = 'Plata';
    metaSiguiente = 5;
  }

  const proximaVentaNum = ventas + 1;
  const tarifaProximaVenta =
    proximaVentaNum >= 15 ? 150 : proximaVentaNum >= 10 ? 100 : proximaVentaNum >= 5 ? 75 : 50;

  const faltantesSiguiente = metaSiguiente !== null ? Math.max(0, metaSiguiente - ventas) : 0;
  const porcentajeProgresoNivel =
    metaSiguiente !== null && metaSiguiente > 0
      ? Math.min(100, Math.round((ventas / metaSiguiente) * 100))
      : 100;

  let porcentajeBarraGlobal = 0;
  if (ventas <= 0) {
    porcentajeBarraGlobal = 0;
  } else if (ventas <= 4) {
    porcentajeBarraGlobal = Math.round((ventas / 4.5) * 25);
  } else if (ventas <= 9) {
    porcentajeBarraGlobal = Math.round(25 + ((ventas - 4) / 5.5) * 25);
  } else if (ventas <= 14) {
    porcentajeBarraGlobal = Math.round(50 + ((ventas - 9) / 5.5) * 25);
  } else {
    porcentajeBarraGlobal = Math.min(100, Math.round(75 + ((ventas - 14) / 6) * 25));
  }

  return {
    ventas,
    nivelActual,
    nivelSiguiente,
    metaSiguiente,
    faltantesSiguiente,
    tarifaProximaVenta,
    comisionTotalUSD,
    porcentajeProgresoNivel,
    porcentajeBarraGlobal,
    desglose,
  };
}

function obtenerEstiloBadgeNivel(nivel: NivelComision): string {
  switch (nivel) {
    case 'Diamante':
      return 'bg-red-50 text-[#fa0101] border-red-200';
    case 'Oro':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Plata':
      return 'bg-blue-50 text-[#00006a] border-blue-200';
    case 'Bronce':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    default:
      return 'bg-slate-50 text-slate-500 border-slate-200';
  }
}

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

const obtenerFechaCierreMesTexto = (): string => {
  const ahora = new Date();
  const ultimoDia = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0);
  return ultimoDia.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const obtenerEtiquetaMesActual = (): string => {
  const ahora = new Date();
  const texto = ahora.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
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

/* ==================== PANEL REUTILIZABLE: COMISIONES ESCALONADAS ==================== */

function PanelComisionEscalonada({
  titulo,
  subtitulo,
  info,
  fechaPago,
  compacto = false,
}: {
  titulo: string;
  subtitulo?: string;
  info: InfoComisionEscalonada;
  fechaPago: string;
  compacto?: boolean;
}) {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs ${
        compacto ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      } space-y-5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-blue-50 text-[#00006a] border border-blue-100 flex items-center justify-center shrink-0">
            <IconoMonedas className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-black text-[#00006a] leading-tight">{titulo}</h2>
            {subtitulo && <p className="text-xs text-slate-500 mt-0.5">{subtitulo}</p>}
          </div>
        </div>
        <span className="text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
          1 persona contratada = 1 venta · No retroactivo
        </span>
      </div>

      {/* Fila superior: Nivel actual | Ventas concretadas | Próxima venta */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center border-y border-slate-100 py-4">
        <div className="flex md:justify-start justify-center">
          <span
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-black border ${obtenerEstiloBadgeNivel(
              info.nivelActual
            )}`}
          >
            <span>Nivel actual:</span>
            <span>{info.nivelActual}</span>
          </span>
        </div>

        <div className="text-center md:border-x md:border-slate-200/80 md:px-4">
          <p className="text-xl sm:text-2xl font-black text-[#00006a] tabular-nums">
            {info.ventas} {info.ventas === 1 ? 'venta concretada' : 'ventas concretadas'}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {info.nivelSiguiente ? (
              <>
                Te {info.faltantesSiguiente === 1 ? 'falta' : 'faltan'}{' '}
                <strong className="text-[#00006a]">
                  {info.faltantesSiguiente}{' '}
                  {info.faltantesSiguiente === 1 ? 'venta' : 'ventas'}
                </strong>{' '}
                para llegar a <strong className="text-[#00006a]">{info.nivelSiguiente}</strong>
              </>
            ) : (
              <span className="font-bold text-[#fa0101]">Nivel máximo Diamante alcanzado</span>
            )}
          </p>
        </div>

        <div className="text-center md:text-right">
          <p className="text-2xl sm:text-3xl font-black text-[#00006a] tabular-nums">
            ${info.tarifaProximaVenta} USD
          </p>
          <p className="text-xs text-slate-500 mt-0.5">Comisión de la próxima venta</p>
        </div>
      </div>

      {/* Escala Bronce -> Plata -> Oro -> Diamante */}
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-2 text-center">
          {NIVELES_ESQUEMA.map((nivel) => {
            const activo = info.nivelActual === nivel.id;
            return (
              <div
                key={nivel.id}
                className={`rounded-xl py-2.5 px-2 border transition-all ${
                  activo
                    ? 'bg-blue-50/90 border-blue-200 shadow-2xs'
                    : 'bg-slate-50/50 border-slate-100'
                }`}
              >
                <p
                  className={`text-xs sm:text-sm font-black ${
                    activo ? 'text-[#00006a]' : 'text-slate-700'
                  }`}
                >
                  {nivel.id}
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-[#00006a] tabular-nums">
                  ${nivel.tarifa}
                </p>
                <p className="text-[11px] text-slate-500 font-semibold">{nivel.rango}</p>
              </div>
            );
          })}
        </div>

        {/* Barra de progreso con indicador */}
        <div className="relative pt-1 pb-7">
          <div className="w-full h-3 bg-slate-200/90 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#00006a] via-blue-600 to-sky-500 rounded-full transition-all duration-500"
              style={{ width: `${info.porcentajeBarraGlobal}%` }}
            />
          </div>

          <div
            className="absolute top-0 -translate-x-1/2 flex flex-col items-center transition-all duration-500"
            style={{
              left: `${Math.min(95, Math.max(5, info.porcentajeBarraGlobal))}%`,
            }}
          >
            <span className="w-5 h-5 rounded-full bg-white border-[3px] border-[#00006a] shadow-sm" />
            <span className="mt-1 px-2.5 py-0.5 rounded-full bg-[#00006a] text-white text-[11px] font-black whitespace-nowrap shadow-xs tabular-nums">
              {info.ventas} {info.ventas === 1 ? 'venta' : 'ventas'}
            </span>
          </div>
        </div>
      </div>

      {/* Desglose por tramo + Pago de comisiones */}
      <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 space-y-3">
        {info.desglose.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 text-xs">
            <span className="font-bold text-slate-600">Desglose escalonado:</span>
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              {info.desglose.map((d, i) => (
                <span key={d.nivel} className="inline-flex items-center gap-1">
                  {i > 0 && <span className="text-slate-400 font-bold">+</span>}
                  <span className="bg-white border border-slate-200 px-2 py-0.5 rounded-lg font-bold text-[#00006a]">
                    {d.cantidad} × ${d.tarifa} ({d.nivel})
                  </span>
                </span>
              ))}
              <span className="text-slate-400 font-bold">=</span>
              <span className="font-black text-emerald-700">
                {formatearMonedaUSD(info.comisionTotalUSD)}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
          <div className="sm:border-r sm:border-slate-200/80 sm:pr-3">
            <p className="text-sm font-black text-[#00006a]">Pago de comisiones</p>
            <p className="text-[11px] text-slate-500">Conteo reinicia cada mes</p>
          </div>

          <div className="sm:border-r sm:border-slate-200/80 sm:pr-3">
            <p className="text-[11px] font-bold text-slate-500">Comisión acumulada</p>
            <p className="text-xl font-black text-emerald-700 tabular-nums">
              {formatearMonedaUSD(info.comisionTotalUSD)}
            </p>
            <p className="text-[11px] text-slate-400">Pago al cierre del mes</p>
          </div>

          <div className="sm:border-r sm:border-slate-200/80 sm:pr-3">
            <p className="text-[11px] font-bold text-slate-500">Fecha de pago</p>
            <p className="text-base font-black text-slate-900">{fechaPago}</p>
            <p className="text-[11px] text-slate-400">Pago al cierre del mes</p>
          </div>

          <div className="flex sm:justify-end">
            <span
              className={`px-3.5 py-1.5 rounded-full text-xs font-black border ${
                info.comisionTotalUSD > 0
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {info.comisionTotalUSD > 0 ? 'Pendiente de pago' : 'Sin comisión aún'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== COMPONENTE PRINCIPAL ==================== */

export default function DashboardIndicadores({ onIrAgenda }: DashboardIndicadoresProps) {
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [prospectos, setProspectos] = useState<ProspectoDash[]>([]);
  const [perfiles, setPerfiles] = useState<Perfil[]>([]);
  const [esAdmin, setEsAdmin] = useState(false);
  const [usuarioActualId, setUsuarioActualId] = useState<string | null>(null);

  const [periodo, setPeriodo] = useState<FiltroPeriodo>('todo');
  const [filtroPais, setFiltroPais] = useState<FiltroPais>('todos');
  const [filtroAsesor, setFiltroAsesor] = useState<string>('todos');
  const [vendedorDetalleModal, setVendedorDetalleModal] = useState<ResumenVendedor | null>(null);

  const cargarIndicadores = async () => {
    setCargando(true);
    setErrorCarga(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const uid = session?.user?.id || null;
      setUsuarioActualId(uid);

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

  const hoyStr = obtenerHoyLocalISO();
  const inicioMesStr = obtenerInicioMesLocalISO();
  const hace30DiasStr = obtenerFechaLocalConOffset(-30);
  const mananaStr = obtenerFechaLocalConOffset(1);
  const fechaCierreMes = obtenerFechaCierreMesTexto();
  const etiquetaMesActual = obtenerEtiquetaMesActual();

  const mapaPerfiles = useMemo(() => {
    const mapa = new Map<string, string>();
    perfiles.forEach((pf) => {
      mapa.set(
        pf.id,
        pf.nombre_completo || pf.nombre || pf.email || pf.correo || 'Asesor ACF'
      );
    });
    return mapa;
  }, [perfiles]);

  const opcionesAsesores = useMemo(() => {
    const mapa = new Map<string, string>();
    prospectos.forEach((p) => {
      const key = p.vendedor_id || p.vendedor_nombre || '';
      if (!key) return;
      const nombre =
        (p.vendedor_id && mapaPerfiles.get(p.vendedor_id)) ||
        p.vendedor_nombre ||
        'Asesor ACF';
      mapa.set(key, nombre);
    });
    return Array.from(mapa.entries())
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [prospectos, mapaPerfiles]);

  // --- FILTRADO GENERAL ---
  const prospectosFiltrados = useMemo(() => {
    return prospectos.filter((p) => {
      if (periodo !== 'todo') {
        const fechaRef =
          extraerFechaYYYYMMDD(p.ultimo_contacto) || extraerFechaYYYYMMDD(p.created_at);
        if (fechaRef) {
          if (periodo === 'mes_actual' && fechaRef < inicioMesStr) return false;
          if (periodo === 'ultimos_30' && fechaRef < hace30DiasStr) return false;
        }
      }

      if (filtroPais !== 'todos') {
        const pais = obtenerPaisLimpio(p);
        if (pais !== filtroPais) return false;
      }

      if (esAdmin && filtroAsesor !== 'todos') {
        const key = p.vendedor_id || p.vendedor_nombre || '';
        if (key !== filtroAsesor) return false;
      }

      return true;
    });
  }, [prospectos, periodo, inicioMesStr, hace30DiasStr, filtroPais, esAdmin, filtroAsesor]);

  // --- CLASIFICACIÓN ---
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
  let valorContratadoUSD = 0;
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
      valorContratadoUSD += resumen.total > 0 ? resumen.total : valorPot;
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

  // --- ALERTAS DE SEGUIMIENTO ---
  let seguimientosUrgentes = 0;
  let seguimientosVencidos = 0;
  let nuevosSinContactar = 0;
  let sinProximaAccion = 0;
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

    if (fechaAgenda) {
      if (fechaAgenda < hoyStr) seguimientosVencidos += 1;
      if (fechaAgenda <= mananaStr) seguimientosUrgentes += 1;
    } else {
      sinProximaAccion += 1;
    }

    if (obtenerEtapaLimpia(p) === 'Nuevos') {
      nuevosSinContactar += 1;
    }

    const fechaUltimo =
      extraerFechaYYYYMMDD(p.ultimo_contacto) ||
      extraerFechaYYYYMMDD(ultimaAct?.fecha_interaccion) ||
      extraerFechaYYYYMMDD(p.created_at);

    if (fechaUltimo && diasEntreYMD(fechaUltimo, hoyStr) >= 14) {
      sinContactoReciente += 1;
    }
  });

  // --- EMBUDO COMERCIAL (6 ETAPAS OFICIALES ACF) ---
  const etapasBase = [
    { id: 'Nuevos', nombre: '1. Prospecto asignado', color: 'bg-[#00006a]' },
    { id: 'Primer_Contacto', nombre: '2. Primer contacto', color: 'bg-sky-500' },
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

  // --- CONVERSIÓN POR CANAL DE ORIGEN (INTACTA) ---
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

  // --- RENDIMIENTO Y COMISIONES ESCALONADAS POR VENDEDOR ---
  const tablaVendedores: ResumenVendedor[] = useMemo(() => {
    const mapaVendedores = new Map<
      string,
      Omit<ResumenVendedor, 'comisionInfo' | 'conversion'>
    >();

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
          ventasDetalle: [],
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
        row.ventasDetalle.push({
          id: p.id,
          cliente: limpiarNombreVisible(p.nombre_cliente),
          pais: obtenerPaisLimpio(p),
          solicitantes: solCerrados,
          cobradoUSD: pago.pagado,
          estadoPago: pago.etiquetaEstado,
        });
      } else if (esPerdido(p)) {
        row.perdidas += 1;
      } else if (obtenerEtapaLimpia(p) === 'Seguimiento') {
        row.enAgenda += 1;
      } else {
        row.activos += 1;
      }
    });

    return Array.from(mapaVendedores.values())
      .map((v) => ({
        ...v,
        comisionInfo: calcularComisionEscalonada(v.solicitantesCerrados),
        conversion: v.asignados > 0 ? Math.round((v.cerradas / v.asignados) * 100) : 0,
      }))
      .sort(
        (a, b) =>
          b.solicitantesCerrados - a.solicitantesCerrados ||
          b.cerradas - a.cerradas ||
          b.asignados - a.asignados
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospectosFiltrados, mapaPerfiles]);

  const comisionesTotalesUSD = tablaVendedores.reduce(
    (acc, v) => acc + v.comisionInfo.comisionTotalUSD,
    0
  );
  const vendedoresPorPagar = tablaVendedores.filter(
    (v) => v.comisionInfo.comisionTotalUSD > 0
  ).length;

  const miComisionInfo = useMemo(() => {
    const propio = tablaVendedores.find((v) => v.id === usuarioActualId);
    if (propio) return propio.comisionInfo;
    return calcularComisionEscalonada(totalSolicitantesCerrados);
  }, [tablaVendedores, usuarioActualId, totalSolicitantesCerrados]);

  return (
    <div className="p-4 sm:p-6 pb-12 w-full max-w-[1560px] mx-auto flex flex-col flex-1 bg-[#f4f7fb] space-y-4">
      {/* ==================== ENCABEZADO Y FILTROS ==================== */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[#00006a]">
                <IconoTendencia className="w-6 h-6" />
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-[#00006a] tracking-tight">
                {esAdmin ? 'Dashboard administrativo' : 'Mi dashboard'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                  esAdmin
                    ? 'bg-blue-50 text-[#00006a] border-blue-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <IconoCandado className="w-3 h-3" />
                <span>{esAdmin ? 'Vista de administrador' : 'Vista de vendedor'}</span>
              </span>
            </div>
            <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
              {esAdmin
                ? 'Consulta los indicadores comerciales, financieros y de seguimiento de ACF.'
                : 'Consulta tus resultados y el avance de tus comisiones.'}
            </p>
          </div>
        </div>

        {/* Barra de filtros con íconos + Botón Actualizar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro Periodo */}
            <div className="relative flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-[#00006a]/40 transition-colors">
              <span className="pl-3 text-[#00006a]/80 pointer-events-none">
                <IconoCalendario className="w-4 h-4" />
              </span>
              <select
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value as FiltroPeriodo)}
                className="pl-2 pr-7 py-2 text-xs font-bold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="todo">Todo el historial</option>
                <option value="mes_actual">Este mes ({etiquetaMesActual})</option>
                <option value="ultimos_30">Últimos 30 días</option>
              </select>
            </div>

            {/* Filtro País */}
            <div className="relative flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-[#00006a]/40 transition-colors">
              <span className="pl-3 text-[#00006a]/80 pointer-events-none">
                <IconoGlobo className="w-4 h-4" />
              </span>
              <select
                value={filtroPais}
                onChange={(e) => setFiltroPais(e.target.value as FiltroPais)}
                className="pl-2 pr-7 py-2 text-xs font-bold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="todos">Todos los países</option>
                <option value="México">México</option>
                <option value="Guatemala">Guatemala</option>
              </select>
            </div>

            {/* Filtro Asesor (Solo Admin) */}
            {esAdmin && (
              <div className="relative flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs hover:border-[#00006a]/40 transition-colors">
                <span className="pl-3 text-[#00006a]/80 pointer-events-none">
                  <IconoUsuarios className="w-4 h-4" />
                </span>
                <select
                  value={filtroAsesor}
                  onChange={(e) => setFiltroAsesor(e.target.value)}
                  className="pl-2 pr-7 py-2 text-xs font-bold text-slate-700 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="todos">Todos los asesores</option>
                  {opcionesAsesores.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(filtroPais !== 'todos' || (esAdmin && filtroAsesor !== 'todos')) && (
              <button
                type="button"
                onClick={() => {
                  setFiltroPais('todos');
                  setFiltroAsesor('todos');
                }}
                className="text-xs font-bold text-[#fa0101] hover:underline px-2 cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void cargarIndicadores()}
            disabled={cargando}
            className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#00006a] text-[#00006a] hover:text-white border border-[#00006a]/30 px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <svg
              className={`w-4 h-4 ${cargando ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span>{cargando ? 'Actualizando...' : 'Actualizar indicadores'}</span>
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
          <span>Calculando métricas y comisiones escalonadas...</span>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* ==================== FILA 1: 5 KPI COMPACTOS CON ÍCONO LATERAL ==================== */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {/* KPI 1 */}
            <div className="bg-white rounded-2xl px-4 py-3.5 border border-slate-200/90 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#00006a] flex items-center justify-center shrink-0">
                <IconoUsuarios className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide truncate">
                  Prospectos asignados
                </p>
                <p className="text-2xl sm:text-3xl font-black text-[#00006a] leading-tight tabular-nums">
                  {totalProspectos}
                </p>
              </div>
            </div>

            {/* KPI 2 */}
            <div className="bg-white rounded-2xl px-4 py-3.5 border border-blue-200/80 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <IconoUsuarios className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide truncate">
                  Prospectos activos
                </p>
                <p className="text-2xl sm:text-3xl font-black text-blue-600 leading-tight tabular-nums">
                  {prospectosActivos}
                </p>
              </div>
            </div>

            {/* KPI 3 */}
            <div className="bg-white rounded-2xl px-4 py-3.5 border border-emerald-200/90 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <IconoCarrito className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide truncate">
                  Ventas concretadas
                </p>
                <div className="flex items-baseline gap-1.5">
                  <p className="text-2xl sm:text-3xl font-black text-emerald-600 leading-tight tabular-nums">
                    {totalSolicitantesCerrados}
                  </p>
                  <span className="text-[10px] font-semibold text-slate-400">
                    ({ventasCerradas} exp.)
                  </span>
                </div>
              </div>
            </div>

            {/* KPI 4 */}
            <div className="bg-white rounded-2xl px-4 py-3.5 border border-indigo-200/90 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <IconoTendencia className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide truncate">
                  Tasa de conversión
                </p>
                <p className="text-2xl sm:text-3xl font-black text-indigo-600 leading-tight tabular-nums">
                  {tasaConversion}%
                </p>
              </div>
            </div>

            {/* KPI 5 */}
            <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl px-4 py-3.5 border border-red-200/90 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-red-50 text-[#fa0101] flex items-center justify-center shrink-0">
                <IconoCampana className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide truncate">
                  Seguimientos urgentes
                </p>
                <p className="text-2xl sm:text-3xl font-black text-[#fa0101] leading-tight tabular-nums">
                  {seguimientosUrgentes}
                </p>
              </div>
            </div>
          </div>

          {/* ==================== VENDEDOR: MIS COMISIONES DEL MES ==================== */}
          {!esAdmin && (
            <PanelComisionEscalonada
              titulo="Mis comisiones del mes"
              subtitulo="Esquema escalonado ACF: México y Guatemala suman en conjunto."
              info={miComisionInfo}
              fechaPago={fechaCierreMes}
            />
          )}

          {/* ==================== ADMIN: INDICADORES FINANCIEROS CONSOLIDADOS ==================== */}
          {esAdmin && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#00006a]">
                  <IconoCandado className="w-4 h-4" />
                </span>
                <h2 className="text-sm sm:text-base font-black text-[#00006a]">
                  Indicadores financieros
                </h2>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#00006a] border border-blue-200">
                  Solo administradores
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x lg:divide-slate-200/80">
                <div className="flex items-center gap-3.5 lg:pr-5">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-[#00006a] flex items-center justify-center shrink-0">
                    <IconoMonedas className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">Valor potencial</p>
                    <p className="text-xl sm:text-2xl font-black text-[#00006a] tabular-nums">
                      {formatearMonedaUSD(valorEmbudoActivoUSD)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 lg:px-5">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <IconoDocumento className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">Valor contratado</p>
                    <p className="text-xl sm:text-2xl font-black text-blue-600 tabular-nums">
                      {formatearMonedaUSD(valorContratadoUSD)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 lg:px-5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <IconoBilletera className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">Pagos recibidos</p>
                    <p className="text-xl sm:text-2xl font-black text-emerald-600 tabular-nums">
                      {formatearMonedaUSD(ingresosConfirmadosUSD)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 lg:pl-5">
                  <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <IconoReloj className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">Saldo por cobrar</p>
                    <p className="text-xl sm:text-2xl font-black text-amber-600 tabular-nums">
                      {formatearMonedaUSD(saldoPendienteClientesUSD)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== FILA: EMBUDO COMERCIAL + ALERTAS Y SEGUIMIENTO ==================== */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Embudo comercial */}
            <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#00006a]">
                    <IconoEmbudo className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#00006a]">
                    {esAdmin ? 'Embudo comercial' : 'Mi embudo comercial'}
                  </h2>
                </div>
                <span className="text-[11px] font-bold bg-blue-50 text-[#00006a] border border-blue-100 px-2.5 py-1 rounded-full tabular-nums">
                  En seguimiento: {enPausaAgenda} · Perdidos: {ventasPerdidas}
                </span>
              </div>

              <div className="space-y-3">
                {embudo.map((item) => (
                  <div
                    key={item.clave}
                    className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-3"
                  >
                    <span className="sm:col-span-4 text-xs font-bold text-slate-700 truncate">
                      {item.nombre}
                    </span>
                    <div className="sm:col-span-5 w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                      {item.cantidad > 0 && (
                        <div
                          className={`${item.color} h-3 rounded-full transition-all duration-300`}
                          style={{ width: `${Math.max(item.porcentaje, 6)}%` }}
                        />
                      )}
                    </div>
                    <div className="sm:col-span-3 flex items-center justify-end gap-2 text-xs tabular-nums">
                      {esAdmin && item.valorUSD > 0 && (
                        <span className="text-[11px] text-slate-400 font-semibold hidden xl:inline">
                          {formatearMonedaUSD(item.valorUSD)}
                        </span>
                      )}
                      <span className="font-black text-slate-800 whitespace-nowrap">
                        {item.cantidad} ({item.porcentaje}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Alertas y seguimiento */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-[#00006a]">
                    <IconoCampana className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#00006a]">
                    {esAdmin ? 'Alertas y seguimiento' : 'Mis alertas y seguimientos'}
                  </h2>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-red-50/90 border border-red-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#fa0101]">
                        <IconoEquis className="w-4 h-4" />
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        Seguimientos vencidos
                      </span>
                    </div>
                    <span className="text-lg font-black text-[#fa0101] tabular-nums">
                      {seguimientosVencidos}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-50/90 border border-amber-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-amber-500">
                        <IconoAlertaTriangulo className="w-4 h-4" />
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        Nuevos sin contactar
                      </span>
                    </div>
                    <span className="text-lg font-black text-amber-600 tabular-nums">
                      {nuevosSinContactar}
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-emerald-600">
                        <IconoCalendario className="w-4 h-4" />
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-800">
                        Sin próxima acción
                      </span>
                    </div>
                    <span className="text-lg font-black text-emerald-700 tabular-nums">
                      {sinProximaAccion}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2">
                  {sinContactoReciente > 0
                    ? `Hay ${sinContactoReciente} prospecto(s) con más de 14 días sin contacto registrado.`
                    : 'Sin prospectos rezagados (+14 días) en este periodo.'}
                </p>

                {onIrAgenda && (
                  <button
                    type="button"
                    onClick={onIrAgenda}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white hover:bg-[#00006a] text-[#00006a] hover:text-white border border-slate-200 hover:border-[#00006a] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <IconoCalendario className="w-4 h-4" />
                    <span>Ir a mi agenda</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ==================== ADMIN: COMISIONES DEL MES ==================== */}
          {esAdmin && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#00006a]">
                    <IconoBilletera className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#00006a]">Comisiones del mes</h2>
                </div>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
                  Bronce $50 (1–4) · Plata $75 (5–9) · Oro $100 (10–14) · Diamante $150 (15+)
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-0 lg:divide-x lg:divide-slate-200/80 text-center">
                <div className="px-3">
                  <p className="text-xs font-semibold text-slate-500">Comisión acumulada</p>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1 tabular-nums">
                    {formatearMonedaUSD(comisionesTotalesUSD)}
                  </p>
                </div>

                <div className="px-3">
                  <p className="text-xs font-semibold text-slate-500">Pendiente de pago</p>
                  <p className="text-2xl sm:text-3xl font-black text-amber-600 mt-1 tabular-nums">
                    {formatearMonedaUSD(comisionesTotalesUSD)}
                  </p>
                </div>

                <div className="px-3">
                  <p className="text-xs font-semibold text-slate-500">Vendedores por pagar</p>
                  <p className="text-2xl sm:text-3xl font-black text-[#00006a] mt-1 tabular-nums">
                    {vendedoresPorPagar}
                  </p>
                </div>

                <div className="px-3">
                  <p className="text-xs font-semibold text-slate-500">Fecha de pago</p>
                  <p className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
                    {fechaCierreMes}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ==================== ADMIN: SALUD DE PAGOS Y CARTERA (COMPACTO) ==================== */}
          {esAdmin && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#00006a]">
                    <IconoEscudoCheck className="w-5 h-5" />
                  </span>
                  <h2 className="text-base font-black text-[#00006a]">Salud de pagos y cartera</h2>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  Hitos ACF: $150 apartado · $600 inicio · $2,200 total por persona
                </span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-red-50/80 border border-red-100">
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

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-amber-50/80 border border-amber-100">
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

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-blue-50/80 border border-blue-100">
                  <div>
                    <p className="text-xs font-bold text-[#00006a]">Inicio cubierto</p>
                    <p className="text-[11px] text-[#00006a]/80 tabular-nums">
                      Cobrado: {formatearMonedaUSD(saludPagos.inicioTramite.montoUSD)}
                    </p>
                  </div>
                  <span className="text-xl font-black text-[#00006a] tabular-nums">
                    {saludPagos.inicioTramite.cantidad}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-100">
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
          )}

          {/* ==================== CONVERSIÓN POR CANAL DE ORIGEN (INTACTA) ==================== */}
          {tablaOrigen.length > 0 && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-3.5">
              <div className="flex items-center gap-2">
                <span className="text-[#00006a]">
                  <IconoCanales className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-black text-[#00006a]">
                    Conversión por Canal de Origen
                  </h2>
                  <p className="text-xs text-slate-500">
                    Identifica qué medios de contacto generan más prospectos y cierres efectivos.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {tablaOrigen.map((item) => (
                  <div
                    key={item.canal}
                    className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5 space-y-2"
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

          {/* ==================== ADMIN: DESEMPEÑO POR VENDEDOR ==================== */}
          {esAdmin && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#00006a]">
                  <IconoUsuarios className="w-5 h-5" />
                </span>
                <h2 className="text-base font-black text-[#00006a]">Desempeño por vendedor</h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-[#00006a] border border-blue-200">
                  <IconoCandado className="w-3 h-3" />
                  <span>Solo administradores</span>
                </span>
              </div>

              {tablaVendedores.length === 0 ? (
                <p className="text-sm text-slate-400 italic py-4">
                  Aún no hay prospectos registrados en este periodo para calcular el desempeño.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[920px]">
                    <thead>
                      <tr className="bg-[#00006a] text-white text-xs whitespace-nowrap">
                        <th className="py-3 px-4 rounded-l-xl font-bold">Vendedor</th>
                        <th className="py-3 px-3 text-center font-bold">Asignados</th>
                        <th className="py-3 px-3 text-center font-bold">Ventas</th>
                        <th className="py-3 px-3 text-center font-bold">Conversión</th>
                        <th className="py-3 px-3 text-center font-bold">Nivel actual</th>
                        <th className="py-3 px-3 font-bold">Progreso al siguiente nivel</th>
                        <th className="py-3 px-3 text-right font-bold">Comisión acumulada</th>
                        <th className="py-3 px-3 text-center font-bold">Estado de pago</th>
                        <th className="py-3 px-4 text-center rounded-r-xl font-bold">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs sm:text-sm divide-y divide-slate-100 tabular-nums">
                      {tablaVendedores.map((v) => {
                        const info = v.comisionInfo;
                        return (
                          <tr key={v.id} className="hover:bg-slate-50/90 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                              {v.nombre}
                            </td>

                            <td className="py-3.5 px-3 text-center font-semibold text-slate-700">
                              {v.asignados}
                            </td>

                            <td className="py-3.5 px-3 text-center font-black text-slate-900">
                              {v.solicitantesCerrados}
                            </td>

                            <td className="py-3.5 px-3 text-center font-bold text-slate-700">
                              {v.conversion}%
                            </td>

                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-3 py-0.5 rounded-full text-xs font-bold border ${obtenerEstiloBadgeNivel(
                                  info.nivelActual
                                )}`}
                              >
                                {info.nivelActual}
                              </span>
                            </td>

                            <td className="py-3.5 px-3 min-w-[210px]">
                              <div className="flex items-center gap-3">
                                <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#00006a] to-blue-500 rounded-full"
                                    style={{ width: `${info.porcentajeProgresoNivel}%` }}
                                  />
                                </div>
                                <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
                                  {info.nivelSiguiente && info.metaSiguiente
                                    ? `${info.ventas}/${info.metaSiguiente} · ${info.nivelSiguiente}`
                                    : 'Nivel máximo'}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 px-3 text-right font-black text-emerald-700 whitespace-nowrap">
                              {formatearMonedaUSD(info.comisionTotalUSD)}
                            </td>

                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-3 py-0.5 rounded-full text-xs font-bold border ${
                                  info.comisionTotalUSD > 0
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {info.comisionTotalUSD > 0 ? 'Pendiente' : 'Sin comisión'}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setVendedorDetalleModal(v)}
                                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#00006a] text-[#00006a] hover:text-white border border-[#00006a]/35 text-xs font-bold transition-colors cursor-pointer"
                              >
                                Ver detalle
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== MODAL DETALLE DE VENDEDOR (ADMIN) ==================== */}
      {esAdmin && vendedorDetalleModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setVendedorDetalleModal(null)}
        >
          <div
            className="bg-[#f4f7fb] rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden border border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#00006a] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-bold text-blue-200 uppercase tracking-wide">
                  Detalle individual de comisiones
                </p>
                <h3 className="text-lg font-black">{vendedorDetalleModal.nombre}</h3>
              </div>
              <button
                type="button"
                onClick={() => setVendedorDetalleModal(null)}
                aria-label="Cerrar detalle"
                className="text-blue-200 hover:text-white text-xl font-bold px-2 py-0.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white rounded-xl p-3 border border-slate-200 text-center">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Asignados</p>
                  <p className="text-xl font-black text-[#00006a] tabular-nums">
                    {vendedorDetalleModal.asignados}
                  </p>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-200 text-center">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Activos</p>
                  <p className="text-xl font-black text-blue-600 tabular-nums">
                    {vendedorDetalleModal.activos + vendedorDetalleModal.enAgenda}
                  </p>
                </div>
                <div className="bg-white rounded-xl p-3 border border-emerald-200 text-center">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Conversión</p>
                  <p className="text-xl font-black text-emerald-700 tabular-nums">
                    {vendedorDetalleModal.conversion}%
                  </p>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-200 text-center">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Cobrado USD</p>
                  <p className="text-lg font-black text-emerald-700 tabular-nums">
                    {formatearMonedaUSD(vendedorDetalleModal.ingresosConfirmadosUSD)}
                  </p>
                </div>
              </div>

              <PanelComisionEscalonada
                titulo={`Avance de comisiones · ${vendedorDetalleModal.nombre}`}
                info={vendedorDetalleModal.comisionInfo}
                fechaPago={fechaCierreMes}
                compacto
              />

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-black text-[#00006a] uppercase tracking-wide">
                  Expedientes cerrados incluidos ({vendedorDetalleModal.ventasDetalle.length})
                </h4>
                {vendedorDetalleModal.ventasDetalle.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Este vendedor aún no registra ventas concretadas en el periodo seleccionado.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {vendedorDetalleModal.ventasDetalle.map((venta) => (
                      <div
                        key={venta.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-800">{venta.cliente}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-500">{venta.pais}</span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="font-bold text-[#00006a]">
                            {venta.solicitantes}{' '}
                            {venta.solicitantes === 1 ? 'persona' : 'personas'}
                          </span>
                          <span className="font-bold text-emerald-700">
                            {formatearMonedaUSD(venta.cobradoUSD)}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {venta.estadoPago}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}