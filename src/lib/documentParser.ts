import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedDocumentSection {
  heading: string;
  content: string;
}

export interface ParsedDocument {
  fileName: string;
  fileType: 'PDF' | 'PowerPoint' | 'Word' | 'Text';
  title: string;
  summaryText: string;
  sections: ParsedDocumentSection[];
  wordCount: number;
  pageOrSlideCount: number;
}

function cleanText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function deriveTitleFromFileName(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Uploaded Educational Lesson'
  );
}

function splitParagraphsIntoSections(
  text: string,
  fallbackTitle: string
): ParsedDocumentSection[] {
  const blocks = cleanText(text)
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 15);

  if (blocks.length === 0) {
    return [{ heading: fallbackTitle, content: cleanText(text) || fallbackTitle }];
  }

  const sections: ParsedDocumentSection[] = [];
  for (let i = 0; i < Math.min(16, blocks.length); i++) {
    const lines = blocks[i]
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const first = lines[0] || '';
    const isShortHeading = first.length > 2 && first.length <= 72 && lines.length > 1;
    const heading = isShortHeading
      ? first.replace(/[:#*-]+$/, '').trim()
      : `${fallbackTitle} - Part ${i + 1}`;
    const content = isShortHeading ? lines.slice(1).join(' ') : lines.join(' ');
    if (content.trim()) {
      sections.push({
        heading: heading.slice(0, 80),
        content: content.trim().slice(0, 650),
      });
    }
  }

  return sections.length > 0
    ? sections
    : [{ heading: fallbackTitle, content: cleanText(text).slice(0, 650) }];
}

async function parsePdfFile(file: File): Promise<ParsedDocument> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 40);
  const pageSections: ParsedDocumentSection[] = [];
  const allTexts: string[] = [];

  for (let p = 1; p <= maxPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    const pageRaw = strings.join(' ').replace(/\s+/g, ' ').trim();
    if (pageRaw.length > 10) {
      allTexts.push(pageRaw);
      const sentences = pageRaw.split(/(?<=[.!?])\s+/);
      const heading =
        sentences[0] && sentences[0].length <= 68
          ? sentences[0].replace(/[.!?]+$/, '')
          : `Page ${p} Key Concept`;
      pageSections.push({
        heading: heading.slice(0, 75),
        content: pageRaw.slice(0, 650),
      });
    }
  }

  const combined = allTexts.join('\n\n').trim();
  if (!combined) {
    throw new Error(
      'No readable text found in this PDF. Please upload a text-based PDF or enter a topic.'
    );
  }

  const baseTitle = deriveTitleFromFileName(file.name);
  const title =
    pageSections[0]?.heading && pageSections[0].heading.length >= 4 && !pageSections[0].heading.startsWith('Page 1')
      ? pageSections[0].heading
      : baseTitle;

  return {
    fileName: file.name,
    fileType: 'PDF',
    title: title.slice(0, 80),
    summaryText: combined.slice(0, 4000),
    sections: pageSections.slice(0, 16),
    wordCount: combined.split(/\s+/).filter(Boolean).length,
    pageOrSlideCount: pdf.numPages,
  };
}

async function parsePptxFile(file: File): Promise<ParsedDocument> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number.parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = Number.parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('Could not find slides in this PPTX file.');
  }

  const parser = new DOMParser();
  const sections: ParsedDocumentSection[] = [];
  const allTexts: string[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const xmlStr = await zip.files[slidePaths[i]].async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const paragraphs = Array.from(doc.getElementsByTagName('a:p'))
      .map((p) =>
        Array.from(p.getElementsByTagName('a:t'))
          .map((t) => t.textContent || '')
          .join('')
          .trim()
      )
      .filter(Boolean);

    if (paragraphs.length > 0) {
      const heading = paragraphs[0].slice(0, 75);
      const content =
        paragraphs.length > 1
          ? paragraphs.slice(1).join('. ').slice(0, 650)
          : paragraphs[0].slice(0, 650);
      sections.push({ heading, content });
      allTexts.push(paragraphs.join('. '));
    }
  }

  const combined = allTexts.join('\n\n').trim();
  if (!combined) {
    throw new Error('No readable text found inside the PowerPoint slides.');
  }

  return {
    fileName: file.name,
    fileType: 'PowerPoint',
    title: sections[0]?.heading || deriveTitleFromFileName(file.name),
    summaryText: combined.slice(0, 4000),
    sections: sections.slice(0, 16),
    wordCount: combined.split(/\s+/).filter(Boolean).length,
    pageOrSlideCount: slidePaths.length,
  };
}

async function parseDocxFile(file: File): Promise<ParsedDocument> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('Could not read document body in this DOCX file.');
  }

  const xmlStr = await docFile.async('string');
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('w:p'));

  const sections: ParsedDocumentSection[] = [];
  let currentHeading = deriveTitleFromFileName(file.name);
  let currentLines: string[] = [];
  const allTexts: string[] = [];

  for (const p of paragraphs) {
    const text = Array.from(p.getElementsByTagName('w:t'))
      .map((t) => t.textContent || '')
      .join('')
      .trim();
    if (!text) continue;
    allTexts.push(text);

    const pStyle = p.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '';
    const looksLikeHeading =
      /heading|title/i.test(pStyle) || (text.length <= 64 && !/[.!?]$/.test(text));

    if (looksLikeHeading && currentLines.length > 0) {
      sections.push({
        heading: currentHeading.slice(0, 75),
        content: currentLines.join(' ').slice(0, 650),
      });
      currentHeading = text;
      currentLines = [];
    } else if (looksLikeHeading && currentLines.length === 0) {
      currentHeading = text;
    } else {
      currentLines.push(text);
    }
  }

  if (currentLines.length > 0) {
    sections.push({
      heading: currentHeading.slice(0, 75),
      content: currentLines.join(' ').slice(0, 650),
    });
  }

  const combined = allTexts.join('\n\n').trim();
  if (!combined) {
    throw new Error('No readable text found inside this Word document.');
  }

  const finalSections =
    sections.length > 0 ? sections : splitParagraphsIntoSections(combined, deriveTitleFromFileName(file.name));

  return {
    fileName: file.name,
    fileType: 'Word',
    title: finalSections[0]?.heading || deriveTitleFromFileName(file.name),
    summaryText: combined.slice(0, 4000),
    sections: finalSections.slice(0, 16),
    wordCount: combined.split(/\s+/).filter(Boolean).length,
    pageOrSlideCount: finalSections.length,
  };
}

function extractReadableBinaryText(bytes: Uint8Array): string {
  // Decode clean ASCII runs + UTF-16LE runs for legacy binary .doc/.ppt files
  const chunks: string[] = [];
  let asciiRun = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13) {
      asciiRun += String.fromCharCode(b);
    } else {
      if (asciiRun.trim().length >= 20 && /[a-zA-Z]{3,}/.test(asciiRun)) {
        chunks.push(asciiRun.trim());
      }
      asciiRun = '';
    }
  }
  if (asciiRun.trim().length >= 20) chunks.push(asciiRun.trim());

  const decoder = new TextDecoder('utf-16le', { fatal: false });
  const utf16 = decoder
    .decode(bytes)
    .replace(/[^\x20-\x7E\u0C80-\u0CFF\n]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const merged = [chunks.join('\n'), utf16]
    .join('\n')
    .replace(/[^\x20-\x7E\u0C80-\u0CFF\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return merged;
}

export async function extractDocumentContent(file: File): Promise<ParsedDocument> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.pdf')) {
    return parsePdfFile(file);
  }
  if (name.endsWith('.pptx')) {
    return parsePptxFile(file);
  }
  if (name.endsWith('.docx')) {
    return parseDocxFile(file);
  }
  if (name.endsWith('.ppt') || name.endsWith('.doc')) {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const raw = extractReadableBinaryText(buffer);
    const title = deriveTitleFromFileName(file.name);
    if (raw.length < 25) {
      throw new Error(
        `Legacy binary ${name.endsWith('.ppt') ? '.ppt' : '.doc'} format had minimal extractable text. Saving as .pptx or .docx gives best results.`
      );
    }
    const sections = splitParagraphsIntoSections(raw, title);
    return {
      fileName: file.name,
      fileType: name.endsWith('.ppt') ? 'PowerPoint' : 'Word',
      title,
      summaryText: raw.slice(0, 4000),
      sections,
      wordCount: raw.split(/\s+/).filter(Boolean).length,
      pageOrSlideCount: sections.length,
    };
  }

  // Fallback for .txt / .md
  const text = await file.text();
  const title = deriveTitleFromFileName(file.name);
  const sections = splitParagraphsIntoSections(text, title);
  return {
    fileName: file.name,
    fileType: 'Text',
    title,
    summaryText: cleanText(text).slice(0, 4000),
    sections,
    wordCount: cleanText(text).split(/\s+/).filter(Boolean).length,
    pageOrSlideCount: sections.length,
  };
}
