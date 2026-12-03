export interface FamiliarDetalle {
  id: string;
  parentesco: string;
  nombres: string;
  apellidos: string;
  pais: 'México' | 'Guatemala';
  estado: string;
  edad: string;
  destino_eeuu: string;
  solicito_visa_antes: string;
  cuenta_pasaporte: string;
  estado_en_eeuu_antes: string;
  acompanamiento_especial: string;
  estado_contratacion: 'Pendiente' | 'Interesado' | 'Contratado' | 'No continúa';
  servicio: string;
  paquete: string;
  precio_usd: number;
}

export interface CotizacionGuardada {
  id: string;
  referencia: string;
  fecha: string;
  tipo: 'unico' | 'varios';
  servicio: string;
  solicitantes: string[];
  total_usd: number;
  pago_inicial_usd: number;
  monto_gestion_usd: number;
  estado: 'Borrador' | 'Enviada' | 'Aceptada';
  asesor: string;
}

export interface ProspectoCRM {
  id: string;
  created_at?: string | null;
  vendedor_id?: string | null;
  vendedor_nombre?: string | null;
  nombre_cliente: string;
  telefono?: string | null;
  nacionalidad?: string | null;
  tipo_tramite?: string | null;
  tipo_paquete?: string | null;
  estado?: string | null;
  estatus_documentos?: string | null;
  estatus_pago?: string | null;
  estatus_cita?: string | null;
  resultado_tramite?: string | null;
  titular_estado_eeuu?: string | null;
  medio_contacto?: string | null;
  familiar_nombre?: string | null;
  familiar_pais?: string | null;
  familiar_estado?: string | null;
  // Campos v2
  prioridad?: string | null;
  objecion_principal?: string | null;
  expediente_completo?: boolean | null;
  tipo_modelo?: string | null;
  estado_contratacion?: string | null;
  valor_potencial?: number | null;
  pagos_confirmados?: number | null;
  familiares_detalle?: FamiliarDetalle[] | null;
  cotizaciones?: CotizacionGuardada[] | null;
  notas_iniciales?: string | null;
  ultimo_contacto?: string | null;
  proximo_seguimiento?: string | null;
  proxima_accion?: string | null;
  canal_proximo_seguimiento?: string | null;
}

export interface EtapaComercialConfig {
  id: string;
  paso: number;
  aliases: string[];
  titulo: string;
  corto: string;
  badgeClass: string;
  bordeColumna: string;
}

/**
 * 6 etapas oficiales del Área Comercial (responsabilidad de los vendedores)
 */
export const ETAPAS_COMERCIALES: EtapaComercialConfig[] = [
  {
    id: 'Nuevos',
    paso: 1,
    aliases: [
      'Nuevos',
      'Prospecto_Asignado',
      'Prospecto asignado',
      'Contactos / Informes',
      'Nuevo sin contactar',
    ],
    titulo: '1. Prospecto asignado',
    corto: 'Asignado',
    badgeClass: 'bg-blue-50 text-[#00006a] border-blue-200',
    bordeColumna: 'border-t-[#00006a]',
  },
  {
    id: 'Primer_Contacto',
    paso: 2,
    aliases: ['Primer_Contacto', 'Primer contacto', 'Contactados'],
    titulo: '2. Primer contacto',
    corto: 'Primer contacto',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    bordeColumna: 'border-t-sky-600',
  },
  {
    id: 'Presentacion',
    paso: 3,
    aliases: ['Presentacion', 'Presentación del servicio', 'Asesoria', 'Asesoría / Documentos'],
    titulo: '3. Presentación del servicio',
    corto: 'Presentación',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    bordeColumna: 'border-t-indigo-600',
  },
  {
    id: 'Seguimiento',
    paso: 4,
    aliases: ['Seguimiento', 'Seguimiento comercial', 'En Pausa / Agenda'],
    titulo: '4. Seguimiento comercial',
    corto: 'Seguimiento',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    bordeColumna: 'border-t-amber-500',
  },
  {
    id: 'Pendiente_Contratacion',
    paso: 5,
    aliases: [
      'Pendiente_Contratacion',
      'Pendiente de pago inicial',
      'Pendientes de contratación',
      'Cita_Cierre',
    ],
    titulo: '5. Pendiente de pago inicial',
    corto: 'Pago inicial',
    badgeClass: 'bg-red-50 text-[#fa0101] border-red-200',
    bordeColumna: 'border-t-[#fa0101]',
  },
  {
    id: 'Primer_Pago',
    paso: 6,
    aliases: ['Primer_Pago', 'Venta_Concretada', 'Venta concretada', 'Ventas concretadas'],
    titulo: '6. Venta concretada',
    corto: 'Venta concretada',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    bordeColumna: 'border-t-emerald-600',
  },
];

export const TARIFAS_ACF = {
  PRECIO_PAQUETE_COMPLETO: 2200,
  PRECIO_PAQUETE_BASICO: 1200,
  PRECIO_PASAPORTE: 450,
  PRECIO_AMBAS: 2500,
  PAGO_INICIAL_POR_PERSONA: 150,
  MONTO_GESTION_POR_PERSONA: 600,
  COMISION_POR_PERSONA: 50,
} as const;

export const CATALOGO_SERVICIOS_ACF = [
  {
    nombre: 'Visa de Turista · Paquete completo',
    tramite: 'Visa de Turista',
    paquete: 'Completo',
    precio: TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO,
  },
  {
    nombre: 'Visa de Turista · Paquete básico',
    tramite: 'Visa de Turista',
    paquete: 'Básico',
    precio: TARIFAS_ACF.PRECIO_PAQUETE_BASICO,
  },
  {
    nombre: 'Pasaporte',
    tramite: 'Pasaporte',
    paquete: 'Único',
    precio: TARIFAS_ACF.PRECIO_PASAPORTE,
  },
  {
    nombre: 'Visa y Pasaporte · Paquete completo',
    tramite: 'Ambas',
    paquete: 'Completo',
    precio: TARIFAS_ACF.PRECIO_AMBAS,
  },
] as const;

export const ESTADOS_MEXICO = [
  'Aguascalientes', 'Baja California', 'Baja California Sur', 'Campeche', 'Chiapas',
  'Chihuahua', 'Ciudad de México', 'Coahuila', 'Colima', 'Durango', 'Estado de México',
  'Guanajuato', 'Guerrero', 'Hidalgo', 'Jalisco', 'Michoacán', 'Morelos', 'Nayarit',
  'Nuevo León', 'Oaxaca', 'Puebla', 'Querétaro', 'Quintana Roo', 'San Luis Potosí',
  'Sinaloa', 'Sonora', 'Tabasco', 'Tamaulipas', 'Tlaxcala', 'Veracruz', 'Yucatán', 'Zacatecas',
];

export const DEPARTAMENTOS_GUATEMALA = [
  'Alta Verapaz', 'Baja Verapaz', 'Chimaltenango', 'Chiquimula', 'El Progreso',
  'Escuintla', 'Guatemala', 'Huehuetenango', 'Izabal', 'Jalapa', 'Jutiapa',
  'Petén', 'Quetzaltenango', 'Quiché', 'Retalhuleu', 'Sacatepéquez', 'San Marcos',
  'Santa Rosa', 'Sololá', 'Suchitepéquez', 'Totonicapán', 'Zacapa',
];

export const ESTADOS_EEUU = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Carolina del Norte',
  'Carolina del Sur', 'Colorado', 'Connecticut', 'Dakota del Norte', 'Dakota del Sur',
  'Delaware', 'Florida', 'Georgia', 'Hawái', 'Idaho', 'Illinois', 'Indiana', 'Iowa',
  'Kansas', 'Kentucky', 'Luisiana', 'Maine', 'Maryland', 'Massachusetts', 'Míchigan',
  'Minnesota', 'Misisipi', 'Misuri', 'Montana', 'Nebraska', 'Nevada', 'Nueva Jersey',
  'Nueva York', 'Nuevo Hampshire', 'Nuevo México', 'Ohio', 'Oklahoma', 'Oregón',
  'Pensilvania', 'Rhode Island', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia',
  'Virginia Occidental', 'Washington', 'Wisconsin', 'Wyoming',
];

export const OBJECIONES_PRINCIPALES = [
  'Por determinar',
  'Ninguna',
  'Consultará con su familia',
  'Costo / Presupuesto',
  'Falta de pasaporte',
  'Tiempo / Disponibilidad',
  'Dudas sobre el proceso',
  'Lo pensará más adelante',
];

/**
 * Extrae el primer nombre limpio del usuario para saludos personalizados.
 */
export function obtenerPrimerNombre(nombreCompleto?: string | null): string {
  const limpio = (nombreCompleto || '').trim();
  if (!limpio) return 'Equipo';
  if (limpio.includes('@')) {
    const base = limpio.split('@')[0].split(/[._-]/)[0] || 'Equipo';
    return base.charAt(0).toUpperCase() + base.slice(1).toLowerCase();
  }
  const primero = limpio.split(/\s+/)[0] || 'Equipo';
  return primero.charAt(0).toUpperCase() + primero.slice(1);
}

/**
 * Genera el saludo dinámico según la hora local del dispositivo.
 */
export function obtenerSaludoHorario(nombreCompleto?: string | null): {
  saludo: string;
  primerNombre: string;
  franja: 'manana' | 'tarde' | 'noche';
} {
  const hora = new Date().getHours();
  const primerNombre = obtenerPrimerNombre(nombreCompleto);

  if (hora >= 5 && hora < 12) {
    return {
      saludo: `Buenos días, ${primerNombre}`,
      primerNombre,
      franja: 'manana',
    };
  }
  if (hora >= 12 && hora < 19) {
    return {
      saludo: `Buenas tardes, ${primerNombre}`,
      primerNombre,
      franja: 'tarde',
    };
  }
  return {
    saludo: `Buenas noches, ${primerNombre}`,
    primerNombre,
    franja: 'noche',
  };
}

export function limpiarNombreVisible(nombre?: string | null): string {
  if (!nombre) return 'Sin nombre';
  let limpio = nombre
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/^\s*(?:us|usa|mx|gt)\b[\s:.-]*/i, '')
    .replace(/\s*\(Trae a [^)]+\)\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!limpio) return nombre.trim();

  const soloLetras = limpio.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]/g, '');
  if (soloLetras.length >= 4 && soloLetras === soloLetras.toUpperCase()) {
    limpio = limpio
      .toLowerCase()
      .split(' ')
      .map((palabra) => (palabra ? palabra.charAt(0).toUpperCase() + palabra.slice(1) : ''))
      .join(' ');
  }

  return limpio;
}

export function obtenerNombreCortoAsesor(nombre?: string | null): string {
  const limpio = (nombre || '').trim();
  if (!limpio) return 'Equipo ACF';
  if (limpio.includes('@')) return limpio.split('@')[0];
  const partes = limpio.split(/\s+/);
  if (partes.length <= 2) return limpio;
  return `${partes[0]} ${partes[1]}`;
}

export function normalizarEstadoEEUU(valor?: string | null): string {
  const limpio = (valor || '').trim();
  if (!limpio) return '';
  const normalizar = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const buscado = normalizar(limpio);
  const encontrado = ESTADOS_EEUU.find((e) => normalizar(e) === buscado);
  if (encontrado) return encontrado;
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

export function obtenerPrecioTarifa(tramite?: string | null, paquete?: string | null): number {
  const t = (tramite || '').toLowerCase();
  const p = (paquete || '').toLowerCase();
  if (t.includes('ambas') || (t.includes('visa') && t.includes('pasaporte'))) {
    return TARIFAS_ACF.PRECIO_AMBAS;
  }
  if (t.includes('pasaporte') && !t.includes('visa')) {
    return TARIFAS_ACF.PRECIO_PASAPORTE;
  }
  if (p.includes('básico') || p.includes('basico') || p.includes('menores')) {
    return TARIFAS_ACF.PRECIO_PAQUETE_BASICO;
  }
  return TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO;
}

export function normalizarEtapaId(estado?: string | null): string {
  const encontrada = ETAPAS_COMERCIALES.find((e) => e.aliases.includes(estado || ''));
  return encontrada ? encontrada.id : 'Nuevos';
}

export function obtenerConfigEtapa(estado?: string | null): EtapaComercialConfig {
  return (
    ETAPAS_COMERCIALES.find((e) => e.aliases.includes(estado || '')) || ETAPAS_COMERCIALES[0]
  );
}

export function esClienteContratado(p: ProspectoCRM): boolean {
  const etapaId = normalizarEtapaId(p.estado);
  return (
    etapaId === 'Primer_Pago' ||
    p.estatus_pago === 'Abono_Inicial' ||
    p.estatus_pago === 'Liquidado' ||
    p.estado_contratacion === 'Contratado' ||
    p.estado_contratacion === 'Pago inicial confirmado' ||
    (Number(p.pagos_confirmados) || 0) > 0
  );
}

export function obtenerHoyLocalISO(): string {
  const ahora = new Date();
  const anio = ahora.getFullYear();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export function extraerFechaYYYYMMDD(valor?: string | null): string | null {
  if (!valor) return null;
  const match = valor.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return null;
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

export function formatearFechaCorta(valor?: string | null): string {
  if (!valor) return '—';
  const ymd = extraerFechaYYYYMMDD(valor);
  if (!ymd) return valor;
  const [anio, mes, dia] = ymd.split('-').map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatearFechaHora(valor?: string | null, horaExtra?: string | null): string {
  if (!valor) return 'Por programar';
  const fechaCorta = formatearFechaCorta(valor);
  if (horaExtra) return `${fechaCorta} · ${horaExtra}`;
  if (valor.includes('T')) {
    const fecha = new Date(valor);
    if (!Number.isNaN(fecha.getTime())) {
      const hora = fecha.toLocaleTimeString('es-MX', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      });
      return `${fechaCorta} · ${hora}`;
    }
  }
  return fechaCorta;
}

export function formatearMonedaUSD(monto: number): string {
  return `$${Math.round(monto).toLocaleString('en-US')} USD`;
}

export function obtenerPaisLimpio(p: ProspectoCRM): string {
  const fuente = p.familiar_pais || p.nacionalidad || 'Por confirmar';
  if (fuente.toLowerCase().includes('guatemala')) return 'Guatemala';
  if (fuente.toLowerCase().includes('méx') || fuente.toLowerCase().includes('mex')) return 'México';
  return 'Por confirmar';
}

export function obtenerBanderaPais(pais: string): string {
  if (pais === 'México') return 'MX';
  if (pais === 'Guatemala') return 'GT';
  return '—';
}

export function obtenerFamiliaresDeProspecto(p: ProspectoCRM): FamiliarDetalle[] {
  if (Array.isArray(p.familiares_detalle) && p.familiares_detalle.length > 0) {
    return p.familiares_detalle;
  }

  const rawLista = (p.familiar_nombre || '')
    .split(/\n|,|;/)
    .map((f) => f.trim())
    .filter((f) => f && f !== '-');

  if (rawLista.length === 0) return [];

  const paisDefault: 'México' | 'Guatemala' =
    obtenerPaisLimpio(p) === 'Guatemala' ? 'Guatemala' : 'México';
  const estadoDefault =
    p.familiar_estado ||
    (paisDefault === 'Guatemala' ? DEPARTAMENTOS_GUATEMALA[0] : ESTADOS_MEXICO[0]);
  const tramiteDefault =
    p.tipo_tramite && p.tipo_tramite !== 'Por confirmar' ? p.tipo_tramite : 'Visa de Turista';
  const paqueteDefault =
    p.tipo_paquete && p.tipo_paquete.toLowerCase().includes('básico') ? 'Básico' : 'Completo';
  const precioDefault = obtenerPrecioTarifa(tramiteDefault, paqueteDefault);

  return rawLista.map((raw, idx) => {
    let texto = raw;
    let pais: 'México' | 'Guatemala' = paisDefault;
    let estado = estadoDefault;
    let tramite = tramiteDefault;
    let estadoContratacion: FamiliarDetalle['estado_contratacion'] = 'Pendiente';

    const matchMeta = texto.match(/\s*\[([^\]]+)\]\s*$/);
    if (matchMeta) {
      const partes = matchMeta[1].split('•').map((part) => part.trim());
      if (partes[0] === 'Guatemala' || partes[0] === 'México') pais = partes[0];
      if (partes[1]) estado = partes[1];
      if (partes[2]) tramite = partes[2];
      if (partes[3] && partes[3].toLowerCase().includes('no continúa')) {
        estadoContratacion = 'No continúa';
      }
      texto = texto.replace(matchMeta[0], '').trim();
    }

    let parentesco = 'Familiar';
    let nombreCompleto = texto;
    const matchPar = texto.match(/^([^:]{2,20}):\s*(.+)$/);
    if (matchPar) {
      parentesco = matchPar[1].trim();
      nombreCompleto = matchPar[2].trim();
    }

    const limpioNombre = limpiarNombreVisible(nombreCompleto);
    const partesNombre = limpioNombre.split(/\s+/);
    const nombres = partesNombre[0] || limpioNombre;
    const apellidos = partesNombre.slice(1).join(' ');

    return {
      id: `legacy-${p.id}-${idx}`,
      parentesco,
      nombres,
      apellidos,
      pais,
      estado,
      edad: '',
      destino_eeuu: normalizarEstadoEEUU(p.titular_estado_eeuu),
      solicito_visa_antes: 'Por confirmar',
      cuenta_pasaporte: 'Por confirmar',
      estado_en_eeuu_antes: 'Por confirmar',
      acompanamiento_especial: 'Por confirmar',
      estado_contratacion: estadoContratacion,
      servicio: tramite,
      paquete: paqueteDefault,
      precio_usd: obtenerPrecioTarifa(tramite, paqueteDefault) || precioDefault,
    };
  });
}

export function obtenerSolicitantesActivos(p: ProspectoCRM): FamiliarDetalle[] {
  return obtenerFamiliaresDeProspecto(p).filter((f) => f.estado_contratacion !== 'No continúa');
}

export function calcularValorPotencial(p: ProspectoCRM): number {
  const activos = obtenerSolicitantesActivos(p);
  if (activos.length > 0) {
    return activos.reduce(
      (sum, f) => sum + (Number(f.precio_usd) || TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO),
      0
    );
  }
  return Number(p.valor_potencial) || 0;
}

export interface ResumenHitosPago {
  solicitantes: number;
  apartado: number;
  inicioTramite: number;
  total: number;
  pagado: number;
  saldoPendiente: number;
  pasoAlcanzado: 0 | 1 | 2 | 3;
  porcentajeBarra: number;
  etiquetaEstado: string;
  claseTexto: string;
}

export function obtenerResumenPago(
  p: ProspectoCRM,
  overridePagado?: number,
  overrideSolicitantes?: number,
  overrideTotal?: number
): ResumenHitosPago {
  const activos = obtenerSolicitantesActivos(p);
  const solicitantes = overrideSolicitantes ?? activos.length;
  const total = overrideTotal ?? calcularValorPotencial(p);
  const apartado = solicitantes * TARIFAS_ACF.PAGO_INICIAL_POR_PERSONA;
  const inicioTramite = solicitantes * TARIFAS_ACF.MONTO_GESTION_POR_PERSONA;

  let pagado =
    overridePagado !== undefined
      ? Math.max(0, overridePagado)
      : Math.max(0, Number(p.pagos_confirmados) || 0);

  if (overridePagado === undefined && pagado === 0) {
    if (p.estatus_pago === 'Liquidado' && total > 0) {
      pagado = total;
    } else if (
      p.estatus_pago === 'Abono_Inicial' ||
      p.estado_contratacion === 'Pago inicial confirmado' ||
      p.estado_contratacion === 'Contratado' ||
      normalizarEtapaId(p.estado) === 'Primer_Pago'
    ) {
      pagado = apartado;
    }
  }

  let pasoAlcanzado: 0 | 1 | 2 | 3 = 0;
  let etiquetaEstado = 'Pago pendiente';
  let claseTexto = 'text-slate-700';

  if (total > 0 && pagado >= total) {
    pasoAlcanzado = 3;
    etiquetaEstado = 'Trámite liquidado';
    claseTexto = 'text-emerald-700';
  } else if (inicioTramite > 0 && pagado >= inicioTramite) {
    pasoAlcanzado = 2;
    etiquetaEstado = 'Inicio de trámite cubierto';
    claseTexto = 'text-emerald-700';
  } else if (apartado > 0 && pagado >= apartado) {
    pasoAlcanzado = 1;
    etiquetaEstado = 'Apartado confirmado';
    claseTexto = 'text-emerald-700';
  } else if (pagado > 0) {
    pasoAlcanzado = 1;
    etiquetaEstado = 'Abono parcial registrado';
    claseTexto = 'text-amber-700';
  }

  let porcentajeBarra = 0;
  if (pasoAlcanzado === 3) {
    porcentajeBarra = 100;
  } else if (pasoAlcanzado === 2) {
    const avance = total > inicioTramite ? (pagado - inicioTramite) / (total - inicioTramite) : 0;
    porcentajeBarra = Math.round(55 + avance * 45);
  } else if (pasoAlcanzado === 1) {
    const avance = inicioTramite > apartado ? (pagado - apartado) / (inicioTramite - apartado) : 0;
    porcentajeBarra = Math.round(18 + Math.max(0, avance) * 37);
  } else if (pagado > 0 && apartado > 0) {
    porcentajeBarra = Math.min(16, Math.round((pagado / apartado) * 16));
  }

  return {
    solicitantes,
    apartado,
    inicioTramite,
    total,
    pagado,
    saldoPendiente: Math.max(0, total - pagado),
    pasoAlcanzado,
    porcentajeBarra,
    etiquetaEstado,
    claseTexto,
  };
}

export function serializarFamiliaresTexto(familiares: FamiliarDetalle[]): string | null {
  if (familiares.length === 0) return null;
  return familiares
    .map((f) => {
      const nombre = `${f.nombres} ${f.apellidos}`.trim();
      const base = f.parentesco ? `${f.parentesco}: ${nombre}` : nombre;
      const meta = [f.pais, f.estado || 'Sin especificar', f.servicio || 'Visa de Turista'];
      if (f.estado_contratacion === 'No continúa') meta.push('No continúa');
      return `${base} [${meta.join(' • ')}]`;
    })
    .join(', ');
}

export type CategoriaUrgencia = 'nuevo' | 'vencido' | 'hoy' | 'proximo' | 'contratado';

export function clasificarUrgencia(
  p: ProspectoCRM,
  fechaFallback?: string | null
): CategoriaUrgencia {
  if (esClienteContratado(p)) return 'contratado';

  const etapaId = normalizarEtapaId(p.estado);
  const fechaSeg =
    extraerFechaYYYYMMDD(p.proximo_seguimiento) || extraerFechaYYYYMMDD(fechaFallback);
  const hoy = obtenerHoyLocalISO();

  if (fechaSeg) {
    if (fechaSeg < hoy) return 'vencido';
    if (fechaSeg === hoy) return 'hoy';
    return 'proximo';
  }

  if (etapaId === 'Nuevos' && !p.ultimo_contacto) return 'nuevo';
  if (!p.expediente_completo && etapaId === 'Nuevos') return 'nuevo';
  return 'proximo';
}

export function estiloPrioridad(prioridad?: string | null): {
  etiqueta: string;
  clase: string;
} {
  const p = (prioridad || '').toLowerCase();
  if (p === 'alta') {
    return {
      etiqueta: 'Alta',
      clase: 'bg-red-50 text-[#fa0101] border border-red-200',
    };
  }
  if (p === 'media') {
    return {
      etiqueta: 'Media',
      clase: 'bg-amber-50 text-amber-800 border border-amber-200',
    };
  }
  if (p === 'baja') {
    return {
      etiqueta: 'Baja',
      clase: 'bg-blue-50 text-[#00006a] border border-blue-200',
    };
  }
  return {
    etiqueta: 'Por determinar',
    clase: 'bg-slate-100 text-slate-600 border border-slate-200',
  };
}