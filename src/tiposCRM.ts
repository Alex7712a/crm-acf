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
    aliases: string[];
    titulo: string;
    corto: string;
    badgeClass: string;
    bordeColumna: string;
  }
  
  export const ETAPAS_COMERCIALES: EtapaComercialConfig[] = [
    {
      id: 'Nuevos',
      aliases: ['Nuevos', 'Contactos / Informes', 'Nuevo sin contactar'],
      titulo: '1. Nuevos',
      corto: 'Nuevo',
      badgeClass: 'bg-blue-50 text-[#00006a] border-blue-200',
      bordeColumna: 'border-t-[#00006a]',
    },
    {
      id: 'Contactados',
      aliases: ['Contactados', 'Asesoria', 'Asesoría / Documentos'],
      titulo: '2. Contactados',
      corto: 'Contactado',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      bordeColumna: 'border-t-sky-600',
    },
    {
      id: 'Seguimiento',
      aliases: ['Seguimiento', 'Seguimiento comercial', 'En Pausa / Agenda'],
      titulo: '3. Seguimiento comercial',
      corto: 'Seguimiento comercial',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      bordeColumna: 'border-t-amber-500',
    },
    {
      id: 'Pendiente_Contratacion',
      aliases: ['Pendiente_Contratacion', 'Pendientes de contratación', 'Cita_Cierre'],
      titulo: '4. Pendientes de contratación',
      corto: 'Pendiente de contratación',
      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      bordeColumna: 'border-t-indigo-600',
    },
    {
      id: 'Primer_Pago',
      aliases: ['Primer_Pago', 'Ventas concretadas', 'Venta_Concretada'],
      titulo: '5. Ventas concretadas',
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
  
    // Compatibilidad con expedientes guardados antes de la v2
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
  
      const partesNombre = nombreCompleto.split(/\s+/);
      const nombres = partesNombre[0] || nombreCompleto;
      const apellidos = partesNombre.slice(1).join(' ');
  
      return {
        id: `legacy-${p.id}-${idx}`,
        parentesco,
        nombres,
        apellidos,
        pais,
        estado,
        edad: '',
        destino_eeuu: p.titular_estado_eeuu || '',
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
      return activos.reduce((sum, f) => sum + (Number(f.precio_usd) || TARIFAS_ACF.PRECIO_PAQUETE_COMPLETO), 0);
    }
    return Number(p.valor_potencial) || 0;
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
    const fechaSeg = extraerFechaYYYYMMDD(p.proximo_seguimiento) || extraerFechaYYYYMMDD(fechaFallback);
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