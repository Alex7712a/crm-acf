import { jsPDF } from 'jspdf';

export interface DatosCotizacionPDF {
  idReferencia: string;
  nombreCliente: string;
  telefono?: string | null;
  servicio: string;
  personasIncluidas: string[];
  precioPorPersona: number;
  pagoInicial: number;
  condiciones: string;
  asesor?: string | null;
}

export function generarEnlaceWhatsApp(
  telefono?: string | null,
  mensaje?: string,
  nacionalidad?: string | null
): string | null {
  if (!telefono) return null;
  let digitos = telefono.replace(/\D/g, '');
  if (!digitos) return null;

  // Si solo tiene 10 dígitos y el cliente es de México, agregamos lada 52
  if (digitos.length === 10 && nacionalidad?.toLowerCase().includes('mex')) {
    digitos = `52${digitos}`;
  }

  const texto = mensaje ? `?text=${encodeURIComponent(mensaje)}` : '';
  return `https://wa.me/${digitos}${texto}`;
}

async function cargarLogoBase64(ruta: string): Promise<string | null> {
  try {
    const respuesta = await fetch(ruta);
    if (!respuesta.ok) return null;
    const blob = await respuesta.blob();
    return await new Promise((resolve) => {
      const lector = new FileReader();
      lector.onloadend = () =>
        resolve(typeof lector.result === 'string' ? lector.result : null);
      lector.onerror = () => resolve(null);
      lector.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function formatoUSD(monto: number): string {
  return `$${monto.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} USD`;
}

export async function descargarCotizacionPDF(datos: DatosCotizacionPDF): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ancho = doc.internal.pageSize.getWidth();
  const margen = 14;
  const anchoUtil = ancho - margen * 2;

  const numPersonas = Math.max(1, datos.personasIncluidas.length);
  const totalUSD = datos.precioPorPersona * numPersonas;
  const fechaHoy = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // Franja superior azul marino
  doc.setFillColor(0, 0, 106);
  doc.rect(0, 0, ancho, 6, 'F');

  // Logo + Identidad ACF
  const logoBase64 = await cargarLogoBase64('/Feliz_ACF.jpeg');
  if (logoBase64) {
    doc.addImage(logoBase64, 'JPEG', margen, 11, 22, 22);
  }

  const inicioTextoHeader = logoBase64 ? margen + 27 : margen;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(250, 1, 1);
  doc.text('AMOR', inicioTextoHeader, 20);

  doc.setFontSize(13);
  doc.setTextColor(0, 0, 106);
  doc.text('CRUZANDO FRONTERAS', inicioTextoHeader, 26.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Uniendo familias más allá de las fronteras', inicioTextoHeader, 31.5);

  // Banner principal azul marino
  let y = 39;
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 11, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text('COTIZACIÓN DE SERVICIOS', ancho / 2, y + 7.2, { align: 'center' });

  // Bloque de datos del cliente
  y += 16;
  doc.setFillColor(241, 245, 255);
  doc.roundedRect(margen, y, anchoUtil, 30, 3, 3, 'F');

  const colDerecha = margen + anchoUtil * 0.56;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(0, 0, 106);
  doc.text('Cliente:', margen + 5, y + 7);
  doc.text('Servicio:', margen + 5, y + 19);
  doc.text('Fecha:', colDerecha, y + 7);
  doc.text('Referencia:', colDerecha, y + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(datos.nombreCliente || 'Cliente ACF', margen + 5, y + 12.5, {
    maxWidth: anchoUtil * 0.48,
  });
  doc.text(datos.servicio || 'Asesoría Migratoria', margen + 5, y + 24.5, {
    maxWidth: anchoUtil * 0.48,
  });
  doc.text(fechaHoy, colDerecha, y + 12.5);
  doc.text(datos.idReferencia, colDerecha, y + 24.5);

  // Banner rojo: Personas incluidas
  y += 36;
  doc.setFillColor(250, 1, 1);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('PERSONAS INCLUIDAS', margen + 4, y + 5.7);

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  datos.personasIncluidas.forEach((persona, indice) => {
    doc.text(`${indice + 1}. ${persona}`, margen + 4, y);
    y += 6.5;
  });

  // Banner azul: Resumen de cotización
  y += 4;
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('RESUMEN DE COTIZACIÓN', margen + 4, y + 5.7);

  y += 13;
  doc.setFillColor(241, 245, 255);
  doc.roundedRect(margen, y, anchoUtil, 28, 3, 3, 'F');

  // Columna izquierda del resumen
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Precio por persona', margen + 5, y + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 106);
  doc.text(formatoUSD(datos.precioPorPersona), margen + 5, y + 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Personas incluidas: ${numPersonas}`, margen + 5, y + 22.5);

  // Caja derecha resaltada del total
  const cajaTotalX = margen + anchoUtil * 0.5;
  const cajaTotalW = anchoUtil * 0.47;
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(cajaTotalX, y + 4, cajaTotalW, 20, 2.5, 2.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 38, 38);
  doc.text('TOTAL DE SERVICIOS', cajaTotalX + 5, y + 10.5);

  doc.setFontSize(15);
  doc.setTextColor(250, 1, 1);
  doc.text(formatoUSD(totalUSD), cajaTotalX + 5, y + 19.5);

  // Pago inicial propuesto
  y += 35;
  const anchoMitad = anchoUtil * 0.58;
  doc.setFillColor(250, 1, 1);
  doc.roundedRect(margen, y, anchoMitad, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('PAGO INICIAL PROPUESTO', margen + 4, y + 5.7);

  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 106);
  doc.text(formatoUSD(datos.pagoInicial), margen + 4, y);

  // Condiciones
  y += 10;
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('CONDICIONES Y OBSERVACIONES', margen + 4, y + 5.7);

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  const textoCondiciones =
    datos.condiciones.trim() || 'Sujeto a confirmación de documentos e inicio de trámite.';
  const lineasCondiciones = doc.splitTextToSize(textoCondiciones, anchoUtil - 8);
  doc.text(lineasCondiciones, margen + 4, y);

  // Pie de página
  const altoPagina = doc.internal.pageSize.getHeight();
  doc.setDrawColor(226, 232, 240);
  doc.line(margen, altoPagina - 18, ancho - margen, altoPagina - 18);

  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Asesor: ${datos.asesor || 'Equipo Amor Cruzando Fronteras'}   •   WhatsApp Cliente: ${datos.telefono || 'S/N'}`,
    margen,
    altoPagina - 12
  );
  doc.text('Amor Cruzando Fronteras • Documento informativo de cotización', ancho - margen, altoPagina - 12, {
    align: 'right',
  });

  const nombreArchivo = (datos.nombreCliente || 'Cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  doc.save(`Cotizacion_ACF_${nombreArchivo}.pdf`);
}