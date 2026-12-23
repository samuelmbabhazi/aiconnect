// A PDF for a model that does not read PDFs: pdf.js reads it in the page, its text goes as a text file
// under the PDF's name, and each page without text, such as a scan, goes as an image when the model reads
// images, as does a scan with a line of text over it. pdf.js loads only when such a PDF is sent (pdfModule.ts).

import { encodeBase64Text } from '../chatContent.ts';
import type { ContentPart } from '../types.ts';
import { blobDataUrl, encodedImage, fittedSize } from './imagePrep.ts';
import { loadPdfJs } from './pdfModule.ts';

// The pages read from one PDF, and the scanned pages sent as images.
const MAX_PAGES = 200;
const MAX_SCANNED_PAGES = 20;

// A page holding fewer characters than this is read as a scan.
const SCAN_TEXT_LENGTH = 16;

// A page holding fewer characters than this, most of it covered by an image, is a scan with a text over it: the
// header a court stamps on a filing, a number per page, the mark of a scanning app.
const STAMP_TEXT_LENGTH = 300;

const IMAGE_OPERATIONS = ['paintImageXObject', 'paintInlineImageXObject', 'paintImageMaskXObject'] as const;

type PdfLoading = ReturnType<typeof import('pdfjs-dist').getDocument>;
type PdfPage = Awaited<ReturnType<Awaited<PdfLoading['promise']>['getPage']>>;

async function loadPdf(bytes: ArrayBuffer): Promise<PdfLoading> {
  const pdfjs = await loadPdfJs();
  return pdfjs.getDocument({ data: new Uint8Array(bytes) });
}

async function pageText(page: PdfPage): Promise<string> {
  const content = await page.getTextContent();
  return content.items
    .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ''}` : ''))
    .join('')
    .trim();
}

// Whether images cover half of the page or more. An image fills the unit square of the space it is painted in, so the
// area it covers is the product of the scales of the transforms around it.
async function isMostlyImage(page: PdfPage): Promise<boolean> {
  const { OPS } = await loadPdfJs();
  const { fnArray, argsArray } = await page.getOperatorList();
  const areaScale = ([a, b, c, d]: number[]) => Math.abs(a * d - b * c);
  const saved: number[] = [];
  let scale = 1;
  let covered = 0;
  fnArray.forEach((operation, index) => {
    const args = argsArray[index];
    if (operation === OPS.save) {
      saved.push(scale);
    } else if (operation === OPS.paintFormXObjectBegin) {
      saved.push(scale);
      scale *= args[0] ? areaScale(args[0]) : 1;
    } else if (operation === OPS.restore || operation === OPS.paintFormXObjectEnd) {
      scale = saved.pop() ?? 1;
    } else if (operation === OPS.transform) {
      scale *= areaScale(args);
    } else if (IMAGE_OPERATIONS.some((name) => operation === OPS[name])) {
      covered += scale;
    }
  });
  const [left, bottom, right, top] = page.view;
  return covered >= ((right - left) * (top - bottom)) / 2;
}

async function pageImage(page: PdfPage): Promise<ContentPart> {
  const base = page.getViewport({ scale: 1 });
  const { width } = fittedSize(base.width, base.height);
  const viewport = page.getViewport({ scale: width / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport, background: '#fff' }).promise;
  return { type: 'image', url: await blobDataUrl(await encodedImage(canvas, canvas.width, canvas.height)) };
}

export interface ReadPdf {
  parts: ContentPart[];
  // Pages the model will not see: scans for a model without images, and pages past the limits.
  unread: number;
}

export async function readPdf(file: Blob, name: string, readsImages: boolean): Promise<ReadPdf> {
  const loading = await loadPdf(await file.arrayBuffer());
  const pdf = await loading.promise;
  const texts: string[] = [];
  const scans: number[] = [];
  const stampedScans: number[] = [];
  const images: ContentPart[] = [];
  let unread = Math.max(0, pdf.numPages - MAX_PAGES);
  try {
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number += 1) {
      const page = await pdf.getPage(number);
      const text = await pageText(page);
      const hasText = text.length >= SCAN_TEXT_LENGTH;
      if (hasText) {
        texts.push(`[Page ${number}]\n${text}`);
      }
      if (!hasText) {
        scans.push(number);
      } else if (text.length < STAMP_TEXT_LENGTH && (await isMostlyImage(page))) {
        stampedScans.push(number);
      }
      page.cleanup();
    }
    // A page without text reaches the model by its image alone, so it takes its place before a page whose text goes.
    const drawn = readsImages ? [...scans, ...stampedScans].slice(0, MAX_SCANNED_PAGES).sort((a, b) => a - b) : [];
    for (const number of drawn) {
      const page = await pdf.getPage(number);
      images.push(await pageImage(page));
      page.cleanup();
    }
    unread += scans.length + stampedScans.length - drawn.length;
  } finally {
    await loading.destroy();
  }
  const text: ContentPart[] = texts.length
    ? [{ type: 'file', name, url: `data:text/plain;base64,${encodeBase64Text(texts.join('\n\n'))}` }]
    : [];
  return { parts: [...text, ...images], unread };
}
