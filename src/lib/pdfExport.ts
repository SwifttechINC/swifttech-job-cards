import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';

export interface GeneratePdfOptions {
  filename?: string;
  quality?: number;
  scale?: number;
  margin?: number; // margin in mm (default 6mm for narrow borders)
}

/**
 * Builds and returns a jsPDF instance for an array of elements.
 */
export async function buildElementsPdfDocument(
  elements: HTMLElement[],
  options: GeneratePdfOptions = {}
): Promise<jsPDF> {
  const {
    scale = 3, // 3x pixel ratio for crisp 300 DPI equivalent print resolution
    margin = 6, // 6mm narrow borders on A4
  } = options;

  if (!elements || elements.length === 0) {
    throw new Error('No elements provided to generate PDF');
  }

  // Initialize standard A4 Portrait PDF (210mm x 297mm)
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pdfPageWidth = 210;
  const pdfPageHeight = 297;

  // Narrow margins: 6mm side, top & bottom borders
  const contentWidth = pdfPageWidth - margin * 2; // 198mm
  const pageHeightUsable = pdfPageHeight - margin * 2; // 285mm

  for (let i = 0; i < elements.length; i++) {
    const element = elements[i];
    if (i > 0) {
      pdf.addPage();
    }

    // Generate high-resolution PNG using browser's native rendering engine
    const imgData = await toPng(element, {
      pixelRatio: scale,
      backgroundColor: '#ffffff',
      cacheBust: true,
      style: {
        boxShadow: 'none',
        borderRadius: '0',
        margin: '0',
      },
    });

    const imgProps = pdf.getImageProperties(imgData);
    const imgRatio = imgProps.width / imgProps.height;
    const targetRatio = contentWidth / pageHeightUsable;

    let renderWidth = contentWidth;
    let renderHeight = pageHeightUsable;
    let x = margin;
    let y = margin;

    if (imgRatio > targetRatio) {
      renderWidth = contentWidth;
      renderHeight = contentWidth / imgRatio;
      y = margin + (pageHeightUsable - renderHeight) / 2;
    } else {
      renderHeight = pageHeightUsable;
      renderWidth = pageHeightUsable * imgRatio;
      x = margin + (contentWidth - renderWidth) / 2;
    }

    // Render onto A4 page with crisp narrow borders
    pdf.addImage(imgData, 'PNG', x, y, renderWidth, renderHeight, undefined, 'FAST');
  }

  return pdf;
}

/**
 * Captures an array of HTML elements where each element represents a distinct A4 page,
 * and downloads them as a multi-page A4 formatted PDF with narrow borders.
 */
export async function downloadElementsAsPdf(
  elements: HTMLElement[],
  options: GeneratePdfOptions = {}
): Promise<void> {
  const { filename = 'Job_Card.pdf' } = options;
  try {
    const pdf = await buildElementsPdfDocument(elements, options);
    pdf.save(filename);
  } catch (error) {
    console.error('Error generating PDF with html-to-image/jsPDF:', error);
    window.print();
    throw error;
  }
}

/**
 * Generates a Blob representing the PDF for uploading (e.g. to Google Drive).
 */
export async function generateElementsPdfBlob(
  elements: HTMLElement[],
  options: GeneratePdfOptions = {}
): Promise<Blob> {
  const pdf = await buildElementsPdfDocument(elements, options);
  return pdf.output('blob');
}

/**
 * Captures a single HTML element and downloads it as an A4 formatted PDF with narrow borders.
 */
export async function downloadElementAsPdf(
  element: HTMLElement,
  options: GeneratePdfOptions = {}
): Promise<void> {
  return downloadElementsAsPdf([element], options);
}


