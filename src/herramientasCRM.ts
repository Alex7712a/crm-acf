import { jsPDF } from 'jspdf';

export interface DatosCotizacionPDF {
  idReferencia: string;
  nombreCliente: string;
  telefono?: string | null;
  servicio: string;
  personasIncluidas: string[];
  precioPorPersona: number;
  pagoInicial: number;
  montoGestion?: number;
  pagosConfirmados?: number;
  condiciones: string;
  asesor?: string | null;
}

export function limpiarTextoPDF(texto?: string | null): string {
  if (!texto) return '';
  return texto
    .replace(/[\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[\u2600-\u27BF\uFE0F\u200D]/g, '')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function generarEnlaceWhatsApp(
  telefono?: string | null,
  mensaje?: string,
  nacionalidad?: string | null
): string | null {
  if (!telefono) return null;
  let digitos = telefono.replace(/\D/g, '');
  if (!digitos) return null;

  const nac = (nacionalidad || '').toLowerCase();
  if (digitos.length === 10 && nac.includes('mex')) {
    digitos = `52${digitos}`;
  } else if (digitos.length === 8 && nac.includes('guat')) {
    digitos = `502${digitos}`;
  }

  const texto = mensaje ? `&text=${encodeURIComponent(mensaje)}` : '';
  return `https://api.whatsapp.com/send?phone=${digitos}${texto}`;
}

export function generarEnlaceLlamada(telefono?: string | null): string | null {
  if (!telefono) return null;
  const limpio = telefono.replace(/[^\d+]/g, '');
  if (!limpio) return null;
  return `tel:${limpio}`;
}

async function cargarImagenBase64(ruta: string): Promise<string | null> {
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

async function construirDocumentoPDF(
  datos: DatosCotizacionPDF
): Promise<{ doc: jsPDF; nombreArchivo: string }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ancho = doc.internal.pageSize.getWidth();
  const altoPagina = doc.internal.pageSize.getHeight();
  const margen = 15;
  const anchoUtil = ancho - margen * 2;

  const clienteLimpio =
    limpiarTextoPDF(datos.nombreCliente)
      .replace(/\s*\(Trae a [^)]+\)\s*/i, '')
      .trim() || 'Cliente ACF';
  const servicioLimpio = limpiarTextoPDF(datos.servicio) || 'Visa de Turista';
  const referenciaLimpia = limpiarTextoPDF(datos.idReferencia) || 'ACF-001';
  const asesorLimpio = limpiarTextoPDF(datos.asesor) || 'Equipo Amor Cruzando Fronteras';
  const condicionesLimpias =
    limpiarTextoPDF(datos.condiciones) ||
    'Servicio de $2,200 USD por persona (pasaporte incluido si no tiene). Liquidación: una semana antes de la cita consular.';

  const personasLimpias = datos.personasIncluidas
    .map((p) => limpiarTextoPDF(p))
    .filter(Boolean);
  const listaPersonas = personasLimpias.length > 0 ? personasLimpias : [clienteLimpio];

  const numPersonas = listaPersonas.length;
  const totalUSD = datos.precioPorPersona * numPersonas;
  const pagosConfirmados = Math.max(0, Number(datos.pagosConfirmados) || 0);
  const saldoPendiente = Math.max(0, totalUSD - pagosConfirmados);
  const fechaHoy = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const [logoOficialBase64, corazonBase64] = await Promise.all([
    cargarImagenBase64('/LOGO_ACF1.jpg'),
    cargarImagenBase64('/Feliz_ACF.jpeg'),
  ]);

  // 1. Franja superior azul marino (#00006a)
  doc.setFillColor(0, 0, 106);
  doc.rect(0, 0, ancho, 6, 'F');

  // 2. Encabezado corporativo
  if (logoOficialBase64) {
    doc.addImage(logoOficialBase64, 'JPEG', margen, 10, 24, 24);
  }

  const xMarca = logoOficialBase64 ? margen + 28 : margen;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(250, 1, 1);
  doc.text('AMOR', xMarca, 19.5);

  doc.setFontSize(12.5);
  doc.setTextColor(0, 0, 106);
  doc.text('CRUZANDO FRONTERAS', xMarca, 25.8);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Uniendo familias más allá de las fronteras', xMarca, 30.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('PROPUESTA COMERCIAL', ancho - margen, 17, { align: 'right' });
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 106);
  doc.text(referenciaLimpia, ancho - margen, 22.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Emitida: ${fechaHoy}`, ancho - margen, 28, { align: 'right' });

  // 3. Banner principal azul marino
  let y = 39;
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 11, 2.5, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text('COTIZACIÓN DE SERVICIOS', ancho / 2, y + 7.2, { align: 'center' });

  // 4. Datos del cliente
  y += 16;
  const colIzqX = margen + 5;
  const anchoColIzq = 104;
  const colDerX = margen + 118;
  const anchoColDer = anchoUtil - 123;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const lineasCliente = doc.splitTextToSize(clienteLimpio, anchoColIzq);
  const lineasServicio = doc.splitTextToSize(servicioLimpio, anchoColIzq);
  const lineasRef = doc.splitTextToSize(referenciaLimpia, anchoColDer);

  const altoLinea = 4.8;
  const altoBloqueCliente = Math.max(1, lineasCliente.length) * altoLinea;
  const altoBloqueServicio = Math.max(1, lineasServicio.length, lineasRef.length) * altoLinea;

  const yFila1Label = y + 6.5;
  const yFila1Valor = yFila1Label + 4.8;
  const yFila2Label = yFila1Valor + altoBloqueCliente + 4;
  const yFila2Valor = yFila2Label + 4.8;
  const altoCajaDatos = Math.max(32, yFila2Valor + altoBloqueServicio + 4 - y);

  doc.setFillColor(241, 245, 255);
  doc.setDrawColor(219, 228, 255);
  doc.roundedRect(margen, y, anchoUtil, altoCajaDatos, 3, 3, 'FD');

  doc.setDrawColor(203, 213, 225);
  doc.line(margen + 112.5, y + 5, margen + 112.5, y + altoCajaDatos - 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 106);
  doc.text('Cliente:', colIzqX, yFila1Label);
  doc.text('Servicio:', colIzqX, yFila2Label);
  doc.text('Fecha:', colDerX, yFila1Label);
  doc.text('Referencia:', colDerX, yFila2Label);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(lineasCliente, colIzqX, yFila1Valor);
  doc.text(lineasServicio, colIzqX, yFila2Valor);
  doc.text(fechaHoy, colDerX, yFila1Valor);
  doc.text(lineasRef, colDerX, yFila2Valor);

  // 5. Solicitantes incluidos
  y += altoCajaDatos + 8;
  doc.setFillColor(250, 1, 1);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('SOLICITANTES INCLUIDOS', margen + 4, y + 5.7);

  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);

  listaPersonas.forEach((persona, indice) => {
    const textoPersona = `${indice + 1}. ${persona}`;
    const lineasPersona = doc.splitTextToSize(textoPersona, anchoUtil - 8);
    if (y + lineasPersona.length * 5.2 > altoPagina - 36) {
      doc.addPage();
      y = 20;
    }
    doc.text(lineasPersona, margen + 4, y);
    y += lineasPersona.length * 5.2 + 1.5;
  });

  if (y > altoPagina - 118) {
    doc.addPage();
    y = 20;
  }

  // 6. Resumen de cotización
  y += 3;
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('RESUMEN DE COTIZACIÓN', margen + 4, y + 5.7);

  y += 12.5;
  doc.setFillColor(241, 245, 255);
  doc.setDrawColor(219, 228, 255);
  doc.roundedRect(margen, y, anchoUtil, 32, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Tarifa oficial ACF por persona', margen + 5, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(0, 0, 106);
  doc.text(formatoUSD(datos.precioPorPersona), margen + 5, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Solicitantes incluidos: ${numPersonas}`, margen + 5, y + 24.5);

  const cajaTotalX = margen + anchoUtil * 0.49;
  const cajaTotalW = anchoUtil * 0.48;
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(cajaTotalX, y + 5, cajaTotalW, 22, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(220, 38, 38);
  doc.text('TOTAL DE SERVICIOS', cajaTotalX + 5, y + 11.5);

  doc.setFontSize(15.5);
  doc.setTextColor(250, 1, 1);
  doc.text(formatoUSD(totalUSD), cajaTotalX + 5, y + 21);

  // 7. Esquema de pagos ACF
  y += 39;
  const anchoBloque = datos.montoGestion ? (anchoUtil - 6) / 2 : anchoUtil * 0.56;

  // Bloque Pago inicial
  doc.setFillColor(250, 1, 1);
  doc.roundedRect(margen, y, anchoBloque, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('PAGO INICIAL REQUERIDO', margen + 4, y + 5.7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(0, 0, 106);
  doc.text(formatoUSD(datos.pagoInicial), margen + 4, y + 16.5);

  // Bloque Monto requerido para gestionar (si existe)
  if (datos.montoGestion) {
    const xDer = margen + anchoBloque + 6;
    doc.setFillColor(0, 0, 106);
    doc.roundedRect(xDer, y, anchoBloque, 8.5, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('MONTO PARA GESTIONAR', xDer + 4, y + 5.7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(0, 0, 106);
    doc.text(formatoUSD(datos.montoGestion), xDer + 4, y + 16.5);
  }

  y += 24;
  if (pagosConfirmados > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `Pagos confirmados: ${formatoUSD(pagosConfirmados)}   |   Saldo pendiente: ${formatoUSD(
        saldoPendiente
      )}`,
      margen + 4,
      y
    );
    y += 7;
  }

  // 8. Condiciones y observaciones
  doc.setFillColor(0, 0, 106);
  doc.roundedRect(margen, y, anchoUtil, 8.5, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('CONDICIONES Y OBSERVACIONES', margen + 4, y + 5.7);

  y += 12.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const lineasCondiciones = doc.splitTextToSize(condicionesLimpias, anchoUtil - 10);
  const altoCondiciones = Math.max(14, lineasCondiciones.length * 5 + 8);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margen, y, anchoUtil, altoCondiciones, 2.5, 2.5, 'FD');
  doc.text(lineasCondiciones, margen + 5, y + 6.5);

  // 9. Pie de página oficial
  doc.setDrawColor(226, 232, 240);
  doc.line(margen, altoPagina - 26, ancho - margen, altoPagina - 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 106);
  doc.text(`Asesor: ${asesorLimpio}`, margen, altoPagina - 20.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Teléfonos y WhatsApp Oficial ACF:', margen, altoPagina - 15.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'México: +52 1 55 4443 1120   |   EE. UU.: +1 (513) 623-0678   |   Guatemala: +502 3328 7346',
    margen,
    altoPagina - 11
  );

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'Amor Cruzando Fronteras • Documento informativo de cotización',
    margen,
    altoPagina - 6.5
  );

  if (corazonBase64) {
    doc.addImage(corazonBase64, 'JPEG', ancho - margen - 17, altoPagina - 23.5, 17, 17);
  }

  doc.setFillColor(250, 1, 1);
  doc.rect(0, altoPagina - 3, ancho, 3, 'F');

  const nombreSeguro = clienteLimpio
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);

  const nombreArchivo = `Cotizacion_ACF_${nombreSeguro || 'Cliente'}.pdf`;

  doc.setProperties({
    title: nombreArchivo,
    subject: `Cotización de Servicios - ${servicioLimpio}`,
    author: 'Amor Cruzando Fronteras',
  });

  return { doc, nombreArchivo };
}

export async function descargarCotizacionPDF(datos: DatosCotizacionPDF): Promise<void> {
  const { doc, nombreArchivo } = await construirDocumentoPDF(datos);
  doc.save(nombreArchivo);
}

export async function abrirVistaPreviaPDF(datos: DatosCotizacionPDF): Promise<void> {
  const ventana = window.open('', '_blank');
  const { doc, nombreArchivo } = await construirDocumentoPDF(datos);
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);

  if (ventana) {
    ventana.document.open();
    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <title>${nombreArchivo}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
            body { display: flex; flex-direction: column; height: 100vh; background: #1e293b; overflow: hidden; }
            .barra { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: #00006a; color: #fff; gap: 12px; }
            .titulo { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .btn { background: #fa0101; color: #fff; text-decoration: none; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 700; white-space: nowrap; }
            .btn:hover { background: #dc2626; }
            iframe { flex: 1; width: 100%; border: none; }
          </style>
        </head>
        <body>
          <div class="barra">
            <span class="titulo">${nombreArchivo}</span>
            <a class="btn" href="${url}" download="${nombreArchivo}">Descargar PDF</a>
          </div>
          <iframe src="${url}"></iframe>
        </body>
      </html>
    `);
    ventana.document.close();
  } else {
    doc.save(nombreArchivo);
  }

  setTimeout(() => URL.revokeObjectURL(url), 180_000);
}