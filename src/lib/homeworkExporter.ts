import JSZip from 'jszip';
import { NATTON_BRAND_LOGO_URL } from '../data/studioDefaults.ts';
import { ensureStudyDeckFields } from './promptEngine.ts';
import type { HomeworkPack, HomeworkQuestionItem } from '../types/studio.ts';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function safeSlug(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'NATTON_Homework'
  );
}

function wParagraph(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    sizeHalfPt?: number;
    colorHex?: string;
    spaceAfter?: number;
    spaceBefore?: number;
    fillHex?: string;
  }
): string {
  const rPr = [
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>`,
    opts?.bold ? `<w:b/>` : '',
    opts?.italic ? `<w:i/>` : '',
    opts?.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : '',
    `<w:sz w:val="${opts?.sizeHalfPt ?? 22}"/>`,
  ]
    .filter(Boolean)
    .join('');

  const pPr = [
    `<w:spacing w:before="${opts?.spaceBefore ?? 60}" w:after="${opts?.spaceAfter ?? 120}"/>`,
    opts?.fillHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fillHex}"/>` : '',
  ]
    .filter(Boolean)
    .join('');

  return `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export async function buildHomeworkDocxBlob(
  pack: HomeworkPack,
  includeAnswers = true
): Promise<Blob> {
  const zip = new JSZip();

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );

  const mcqs = pack.items.filter((i) => i.type === 'mcq');
  const blanks = pack.items.filter((i) => i.type === 'fill_blank');
  const qas = pack.items.filter((i) => i.type === 'short_qa');

  const bodyParts: string[] = [];

  bodyParts.push(
    wParagraph(
      includeAnswers
        ? `NATTON SkillX Junior — Assignment Questions & Answer Key (${pack.items.length} Questions)`
        : `NATTON SkillX Junior — Student Assignment Worksheet (Questions Only · ${pack.items.length} Questions)`,
      {
        bold: true,
        sizeHalfPt: 34,
        colorHex: '071B4D',
        spaceAfter: 80,
        fillHex: 'F0F9FF',
      }
    )
  );
  bodyParts.push(
    wParagraph(`Main Chapter Topic: ${pack.mainTopic}`, {
      bold: true,
      sizeHalfPt: 26,
      colorHex: '071B4D',
      spaceAfter: 60,
    })
  );
  bodyParts.push(
    wParagraph(
      `Sub-Topics: ${pack.subTopics.join(', ')} | Age Group: ${pack.ageGroup} | Language: ${pack.language}`,
      { sizeHalfPt: 20, colorHex: '334155', spaceAfter: 60 }
    )
  );
  bodyParts.push(
    wParagraph(`Teacher & Student Cast: ${pack.teacherName} & ${pack.studentName}`, {
      sizeHalfPt: 20,
      colorHex: '334155',
      spaceAfter: 60,
    })
  );
  if (pack.previousTopic) {
    bodyParts.push(
      wParagraph(`Linked Revision Chapter: ${pack.previousTopic} -> ${pack.mainTopic}`, {
        bold: true,
        sizeHalfPt: 20,
        colorHex: '0F766E',
        spaceAfter: 100,
      })
    );
  }
  bodyParts.push(
    wParagraph(`Student Name: ______________________________    Date: _______________`, {
      sizeHalfPt: 21,
      colorHex: '071B4D',
      spaceBefore: 80,
      spaceAfter: 160,
    })
  );

  bodyParts.push(
    wParagraph('Lesson Summary', {
      bold: true,
      sizeHalfPt: 24,
      colorHex: '071B4D',
      fillHex: 'E0F2FE',
      spaceBefore: 120,
      spaceAfter: 80,
    })
  );
  bodyParts.push(
    wParagraph(pack.lessonSummary, { sizeHalfPt: 21, colorHex: '1E293B', spaceAfter: 180 })
  );

  const appendQuestionList = (heading: string, list: HomeworkQuestionItem[], startNum: number) => {
    if (list.length === 0) return startNum;
    bodyParts.push(
      wParagraph(heading, {
        bold: true,
        sizeHalfPt: 24,
        colorHex: 'FFFFFF',
        fillHex: '071B4D',
        spaceBefore: 160,
        spaceAfter: 100,
      })
    );
    let qNum = startNum;
    for (const item of list) {
      bodyParts.push(
        wParagraph(`Q${qNum}. [${item.subTopic}] ${item.question}`, {
          bold: true,
          sizeHalfPt: 22,
          colorHex: '071B4D',
          spaceBefore: 100,
          spaceAfter: 60,
        })
      );
      if (item.options && item.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D'];
        item.options.forEach((opt, oIdx) => {
          bodyParts.push(
            wParagraph(`    (${letters[oIdx] || String(oIdx + 1)}) ${opt}`, {
              sizeHalfPt: 21,
              colorHex: '334155',
              spaceBefore: 20,
              spaceAfter: 40,
            })
          );
        });
      }
      if (item.type === 'short_qa') {
        bodyParts.push(
          wParagraph('    Student Response: ____________________________________________________', {
            sizeHalfPt: 20,
            colorHex: '64748B',
            spaceBefore: 40,
            spaceAfter: 100,
          })
        );
      }
      if (includeAnswers) {
        bodyParts.push(
          wParagraph(`    Answer: ${item.answer}  (${item.explanation})`, {
            bold: true,
            sizeHalfPt: 20,
            colorHex: '065F46',
            fillHex: 'ECFDF5',
            spaceBefore: 40,
            spaceAfter: 140,
          })
        );
      }
      qNum += 1;
    }
    return qNum;
  };

  let nextNum = 1;
  nextNum = appendQuestionList('Section A — Multiple Choice Quiz', mcqs, nextNum);
  nextNum = appendQuestionList('Section B — Fill in the Blanks', blanks, nextNum);
  appendQuestionList('Section C — Short Questions & Answers', qas, nextNum);

  if (pack.researchSources && pack.researchSources.length > 0) {
    bodyParts.push(
      wParagraph('Verified Google & Web Reference Sources', {
        bold: true,
        sizeHalfPt: 22,
        colorHex: '071B4D',
        fillHex: 'F0F9FF',
        spaceBefore: 160,
        spaceAfter: 60,
      })
    );
    pack.researchSources.forEach((src) => {
      bodyParts.push(
        wParagraph(`- ${src.title ? `${src.title}: ` : ''}${src.url}`, {
          sizeHalfPt: 18,
          colorHex: '334155',
          spaceBefore: 20,
          spaceAfter: 30,
        })
      );
    });
  }

  bodyParts.push(
    wParagraph(
      'Generated by NATTON SkillX Junior Studio · juniornattonskillx@gmail.com',
      {
        italic: true,
        sizeHalfPt: 18,
        colorHex: '64748B',
        spaceBefore: 200,
        spaceAfter: 80,
      }
    )
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/>
    </w:sectPr>
  </w:body>
</w:document>`
  );

  const uint8 = await zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  return new Blob([uint8 as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export async function downloadHomeworkDocx(
  pack: HomeworkPack,
  includeAnswers = true
): Promise<void> {
  const blob = await buildHomeworkDocxBlob(pack, includeAnswers);
  const suffix = includeAnswers ? 'Assignment_Questions_And_Answers' : 'Assignment_Questions_Only';
  triggerBlobDownload(blob, `${safeSlug(pack.mainTopic)}_${suffix}.docx`);
}

function escapePdfText(raw: string): string {
  // Replace non-Latin-1 punctuation cleanly so Helvetica WinAnsiEncoding never outputs broken glyphs
  const normalized = raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/->/g, '->')
    .replace(/[^\x20-\x7E]/g, ' ');
  return normalized.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapPdfLines(text: string, maxChars: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!w) continue;
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 0 ? lines : [''];
}

export function buildHomeworkPdfBlob(
  pack: HomeworkPack,
  includeAnswers = true
): Blob {
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 48;
  const contentWidth = pageWidth - marginX * 2;

  const pages: string[] = [];
  let cmds: string[] = [];
  let y = pageHeight - 52;

  const startNewPage = () => {
    if (cmds.length > 0) {
      pages.push(cmds.join('\n'));
    }
    cmds = [];
    y = pageHeight - 52;
  };

  const ensureSpace = (neededPx: number) => {
    if (y - neededPx < 54) {
      startNewPage();
    }
  };

  const drawTextLine = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number]; indent?: number; lineStep?: number }
  ) => {
    const size = opts?.size ?? 10.5;
    const lineStep = opts?.lineStep ?? size + 4;
    const color = opts?.color ?? [0.09, 0.14, 0.24];
    const indent = opts?.indent ?? 0;
    const font = opts?.bold ? '/F2' : '/F1';
    ensureSpace(lineStep + 2);
    cmds.push(
      `BT ${font} ${size} Tf ${color[0]} ${color[1]} ${color[2]} rg ${marginX + indent} ${y.toFixed(1)} Td (${escapePdfText(text)}) Tj ET`
    );
    y -= lineStep;
  };

  const drawBanner = (title: string, bg: [number, number, number], fg: [number, number, number]) => {
    ensureSpace(28);
    const h = 22;
    cmds.push(`${bg[0]} ${bg[1]} ${bg[2]} rg ${marginX} ${(y - h + 6).toFixed(1)} ${contentWidth} ${h} re f`);
    cmds.push(
      `BT /F2 11 Tf ${fg[0]} ${fg[1]} ${fg[2]} rg ${marginX + 8} ${(y - 11).toFixed(1)} Td (${escapePdfText(title)}) Tj ET`
    );
    y -= h + 10;
  };

  // Top Header Box
  cmds.push(`0.027 0.106 0.302 rg ${marginX} ${(y - 44).toFixed(1)} ${contentWidth} 48 re f`);
  cmds.push(
    `BT /F2 13.5 Tf 1 1 1 rg ${marginX + 12} ${(y - 14).toFixed(1)} Td (${escapePdfText(
      includeAnswers
        ? `NATTON SkillX Junior — Assignment Questions & Answer Key (${pack.items.length} Qs)`
        : `NATTON SkillX Junior — Assignment Worksheet (Questions Only · ${pack.items.length} Qs)`
    )}) Tj ET`
  );
  cmds.push(
    `BT /F1 9.5 Tf 0.37 0.92 0.83 rg ${marginX + 12} ${(y - 31).toFixed(1)} Td (${escapePdfText(`Chapter: ${pack.mainTopic}  |  Teacher: ${pack.teacherName}  |  Student: ${pack.studentName}`)}) Tj ET`
  );
  y -= 60;

  for (const ln of wrapPdfLines(`Sub-Topics: ${pack.subTopics.join(', ')}`, 86)) {
    drawTextLine(ln, { bold: true, size: 10, color: [0.03, 0.11, 0.3] });
  }
  if (pack.previousTopic) {
    drawTextLine(`Linked Previous Revision: ${pack.previousTopic} -> ${pack.mainTopic}`, {
      bold: true,
      size: 9.5,
      color: [0.06, 0.46, 0.43],
    });
  }
  drawTextLine('Student Name: ____________________________   Date: _______________', {
    size: 10,
    color: [0.2, 0.25, 0.33],
    lineStep: 18,
  });

  drawBanner('Lesson Summary', [0.88, 0.95, 1], [0.03, 0.11, 0.3]);
  for (const ln of wrapPdfLines(pack.lessonSummary, 88)) {
    drawTextLine(ln, { size: 10, color: [0.12, 0.16, 0.23] });
  }
  y -= 6;

  const renderSection = (title: string, items: HomeworkQuestionItem[], startNum: number): number => {
    if (items.length === 0) return startNum;
    drawBanner(title, [0.027, 0.106, 0.302], [1, 1, 1]);
    let qNum = startNum;
    for (const item of items) {
      const qLines = wrapPdfLines(`Q${qNum}. [${item.subTopic}] ${item.question}`, 84);
      ensureSpace(qLines.length * 14 + 34);
      for (const qLn of qLines) {
        drawTextLine(qLn, { bold: true, size: 10.5, color: [0.03, 0.11, 0.3] });
      }
      if (item.options && item.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D'];
        item.options.forEach((opt, idx) => {
          for (const oLn of wrapPdfLines(`(${letters[idx] || idx + 1}) ${opt}`, 80)) {
            drawTextLine(oLn, { size: 9.8, indent: 14, color: [0.2, 0.25, 0.33] });
          }
        });
      }
      if (item.type === 'short_qa') {
        drawTextLine('Student Response: _______________________________________________________', {
          size: 9.5,
          indent: 14,
          color: [0.45, 0.5, 0.58],
        });
      }
      if (includeAnswers) {
        for (const aLn of wrapPdfLines(`Answer: ${item.answer} (${item.explanation})`, 78)) {
          drawTextLine(aLn, { bold: true, size: 9.6, indent: 14, color: [0.02, 0.42, 0.28] });
        }
      }
      y -= 5;
      qNum += 1;
    }
    return qNum;
  };

  let n = 1;
  n = renderSection(
    'Section A — Multiple Choice Quiz',
    pack.items.filter((i) => i.type === 'mcq'),
    n
  );
  n = renderSection(
    'Section B — Fill in the Blanks',
    pack.items.filter((i) => i.type === 'fill_blank'),
    n
  );
  renderSection(
    'Section C — Questions & Answers',
    pack.items.filter((i) => i.type === 'short_qa'),
    n
  );

  if (cmds.length > 0) {
    pages.push(cmds.join('\n'));
  }

  // Assemble deterministic PDF 1.4 object tree
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: F1 Helvetica, Obj 4: F2 Helvetica-Bold
  // For each page i: Page obj = 5 + i*2, Content stream obj = 6 + i*2
  const objects: string[] = [];
  const pageObjNums = pages.map((_, idx) => 5 + idx * 2);

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((num) => `${num} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`;

  pages.forEach((streamText, idx) => {
    const pageNum = 5 + idx * 2;
    const contentNum = 6 + idx * 2;
    objects[pageNum] =
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`;
    objects[contentNum] =
      `${contentNum} 0 obj\n<< /Length ${streamText.length} >>\nstream\n${streamText}\nendstream\nendobj\n`;
  });

  let pdfBody = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = pdfBody.length;
    pdfBody += objects[id];
  }
  const xrefStart = pdfBody.length;
  pdfBody += `xref\n0 ${objects.length}\n`;
  pdfBody += `0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdfBody += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdfBody += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new Blob([pdfBody], { type: 'application/pdf' });
}

export function downloadHomeworkPdf(pack: HomeworkPack, includeAnswers = true): void {
  const blob = buildHomeworkPdfBlob(pack, includeAnswers);
  const suffix = includeAnswers ? 'Assignment_Questions_And_Answers' : 'Assignment_Questions_Only';
  triggerBlobDownload(blob, `${safeSlug(pack.mainTopic)}_${suffix}.pdf`);
}

function assembleDeterministicPdf(pages: string[], pageWidth = 612, pageHeight = 792): Blob {
  const objects: string[] = [];
  const pageObjNums = pages.map((_, idx) => 5 + idx * 2);

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((num) => `${num} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n`;

  pages.forEach((streamText, idx) => {
    const pageNum = 5 + idx * 2;
    const contentNum = 6 + idx * 2;
    objects[pageNum] =
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`;
    objects[contentNum] =
      `${contentNum} 0 obj\n<< /Length ${streamText.length} >>\nstream\n${streamText}\nendstream\nendobj\n`;
  });

  let pdfBody = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = pdfBody.length;
    pdfBody += objects[id];
  }
  const xrefStart = pdfBody.length;
  pdfBody += `xref\n0 ${objects.length}\n`;
  pdfBody += `0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdfBody += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdfBody += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new Blob([pdfBody], { type: 'application/pdf' });
}

export function buildStudyDeckPdfBlob(
  rawPack: HomeworkPack,
  includeAnswers = true
): Blob {
  const pack = ensureStudyDeckFields(rawPack);
  const pageWidth = 612;
  const pageHeight = 792;
  const marginX = 46;
  const contentWidth = pageWidth - marginX * 2;

  const pages: string[] = [];
  let cmds: string[] = [];
  let y = pageHeight - 50;

  const startNewPage = () => {
    if (cmds.length > 0) pages.push(cmds.join('\n'));
    cmds = [];
    y = pageHeight - 50;
  };

  const ensureSpace = (neededPx: number) => {
    if (y - neededPx < 54) startNewPage();
  };

  const drawTextLine = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number]; indent?: number; lineStep?: number }
  ) => {
    const size = opts?.size ?? 10.2;
    const lineStep = opts?.lineStep ?? size + 4.2;
    const color = opts?.color ?? [0.09, 0.14, 0.24];
    const indent = opts?.indent ?? 0;
    const font = opts?.bold ? '/F2' : '/F1';
    ensureSpace(lineStep + 2);
    cmds.push(
      `BT ${font} ${size} Tf ${color[0]} ${color[1]} ${color[2]} rg ${marginX + indent} ${y.toFixed(1)} Td (${escapePdfText(text)}) Tj ET`
    );
    y -= lineStep;
  };

  const drawBanner = (title: string, bg: [number, number, number], fg: [number, number, number]) => {
    ensureSpace(28);
    const h = 22;
    cmds.push(`${bg[0]} ${bg[1]} ${bg[2]} rg ${marginX} ${(y - h + 6).toFixed(1)} ${contentWidth} ${h} re f`);
    cmds.push(
      `BT /F2 11 Tf ${fg[0]} ${fg[1]} ${fg[2]} rg ${marginX + 8} ${(y - 11).toFixed(1)} Td (${escapePdfText(title)}) Tj ET`
    );
    y -= h + 10;
  };

  // Hero Cover Banner
  cmds.push(`0.027 0.106 0.302 rg ${marginX} ${(y - 54).toFixed(1)} ${contentWidth} 58 re f`);
  cmds.push(`0.145 0.725 0.902 rg ${marginX} ${(y - 54).toFixed(1)} 7 58 re f`);
  cmds.push(
    `BT /F2 14.5 Tf 1 1 1 rg ${marginX + 18} ${(y - 15).toFixed(1)} Td (${escapePdfText(`NATTON SkillX Junior — Study Companion & Practice PDF`)}) Tj ET`
  );
  cmds.push(
    `BT /F2 11.5 Tf 0.37 0.92 0.83 rg ${marginX + 18} ${(y - 33).toFixed(1)} Td (${escapePdfText(`Chapter: ${pack.mainTopic}`)}) Tj ET`
  );
  cmds.push(
    `BT /F1 9.2 Tf 0.85 0.93 1 rg ${marginX + 18} ${(y - 47).toFixed(1)} Td (${escapePdfText(`Teacher: ${pack.teacherName}  |  Student: ${pack.studentName}  |  Age: ${pack.ageGroup}  |  Language: ${pack.language}`)}) Tj ET`
  );
  y -= 70;

  if (pack.previousTopic) {
    drawTextLine(`Revision Continuity Link: Revised "${pack.previousTopic}" -> Connected to "${pack.mainTopic}"`, {
      bold: true,
      size: 9.8,
      color: [0.06, 0.46, 0.43],
    });
  }

  for (const ln of wrapPdfLines(`Sub-Topics Covered: ${pack.subTopics.join(' | ')}`, 86)) {
    drawTextLine(ln, { bold: true, size: 10, color: [0.03, 0.11, 0.3] });
  }
  y -= 4;

  // Topic Definition & Summary
  drawBanner('1. Topic Definition, Intro Examples & Summary', [0.88, 0.95, 1], [0.03, 0.11, 0.3]);
  if (pack.topicDefinition) {
    for (const ln of wrapPdfLines(`Definition: ${pack.topicDefinition}`, 88)) {
      drawTextLine(ln, { bold: true, size: 10, color: [0.03, 0.11, 0.3] });
    }
  }
  (pack.topicIntroExamples || []).forEach((ex, i) => {
    for (const ln of wrapPdfLines(`Intro Example ${i + 1}: ${ex}`, 86)) {
      drawTextLine(ln, { size: 9.8, color: [0.06, 0.46, 0.43] });
    }
  });
  for (const ln of wrapPdfLines(pack.lessonSummary, 88)) {
    drawTextLine(ln, { size: 10 });
  }
  y -= 6;

  // Core Concept Study Notes & Multiple Examples
  if (pack.studyConceptNotes && pack.studyConceptNotes.length > 0) {
    drawBanner('2. Sub-Topic Definitions, Concepts & Multiple Examples', [0.027, 0.106, 0.302], [1, 1, 1]);
    pack.studyConceptNotes.forEach((note, idx) => {
      ensureSpace(74);
      drawTextLine(`${idx + 1}. ${note.subTopic}  [${note.keyPoint}]`, {
        bold: true,
        size: 10.8,
        color: [0.03, 0.11, 0.3],
      });
      if (note.definition) {
        for (const ln of wrapPdfLines(`Definition: ${note.definition}`, 84)) {
          drawTextLine(ln, { bold: true, size: 9.8, indent: 12, color: [0.05, 0.25, 0.48] });
        }
      }
      for (const ln of wrapPdfLines(`Concept Explanation: ${note.teacherExplanation}`, 84)) {
        drawTextLine(ln, { size: 9.8, indent: 12 });
      }
      for (const ln of wrapPdfLines(`Example 1: ${note.realWorldExample}`, 84)) {
        drawTextLine(ln, { size: 9.6, indent: 12, color: [0.06, 0.46, 0.43] });
      }
      if (note.secondExample) {
        for (const ln of wrapPdfLines(`Example 2: ${note.secondExample}`, 84)) {
          drawTextLine(ln, { size: 9.6, indent: 12, color: [0.76, 0.25, 0.05] });
        }
      }
      y -= 4;
    });
  }

  // Vocabulary Glossary
  if (pack.studyVocabulary && pack.studyVocabulary.length > 0) {
    drawBanner('3. Key Vocabulary & Definitions', [0.95, 0.98, 1], [0.03, 0.11, 0.3]);
    for (const v of pack.studyVocabulary) {
      for (const ln of wrapPdfLines(`- ${v.term}: ${v.meaning}`, 86)) {
        drawTextLine(ln, { size: 9.8, indent: 6 });
      }
    }
    y -= 4;
  }

  // Fun Fact & Hands-On Activity
  if (pack.studyFunFact || pack.studyActivity) {
    drawBanner('4. Discovery Spotlight & Hands-On Classroom Activity', [0.96, 0.48, 0.2], [1, 1, 1]);
    if (pack.studyFunFact) {
      for (const ln of wrapPdfLines(pack.studyFunFact, 86)) {
        drawTextLine(ln, { bold: true, size: 9.8, color: [0.03, 0.11, 0.3] });
      }
    }
    if (pack.studyActivity) {
      for (const ln of wrapPdfLines(pack.studyActivity, 86)) {
        drawTextLine(ln, { size: 9.8, color: [0.09, 0.14, 0.24] });
      }
    }
    y -= 6;
  }

  // Fresh Practice Challenges (Different Quiz, Fill-in-the-Blanks, Q&A)
  const practiceItems = pack.studyPracticeItems || pack.items;
  const renderPracticeSection = (title: string, items: HomeworkQuestionItem[], startNum: number): number => {
    if (items.length === 0) return startNum;
    drawBanner(title, [0.027, 0.106, 0.302], [1, 1, 1]);
    let qNum = startNum;
    for (const item of items) {
      const qLines = wrapPdfLines(`Q${qNum}. [${item.subTopic}] ${item.question}`, 84);
      ensureSpace(qLines.length * 14 + 34);
      for (const qLn of qLines) {
        drawTextLine(qLn, { bold: true, size: 10.2, color: [0.03, 0.11, 0.3] });
      }
      if (item.options && item.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D'];
        item.options.forEach((opt, oIdx) => {
          for (const oLn of wrapPdfLines(`(${letters[oIdx] || oIdx + 1}) ${opt}`, 80)) {
            drawTextLine(oLn, { size: 9.6, indent: 14, color: [0.2, 0.25, 0.33] });
          }
        });
      }
      if (item.type === 'short_qa') {
        drawTextLine('Your Reflection: ________________________________________________________', {
          size: 9.4,
          indent: 14,
          color: [0.45, 0.5, 0.58],
        });
      }
      if (includeAnswers) {
        for (const aLn of wrapPdfLines(`Answer: ${item.answer} (${item.explanation})`, 78)) {
          drawTextLine(aLn, { bold: true, size: 9.5, indent: 14, color: [0.02, 0.42, 0.28] });
        }
      }
      y -= 4;
      qNum += 1;
    }
    return qNum;
  };

  let pNum = 1;
  pNum = renderPracticeSection(
    '5. Fresh Practice Quiz (Different Video-Companion Questions)',
    practiceItems.filter((i) => i.type === 'mcq'),
    pNum
  );
  pNum = renderPracticeSection(
    '6. Fresh Fill in the Blanks Challenge',
    practiceItems.filter((i) => i.type === 'fill_blank'),
    pNum
  );
  renderPracticeSection(
    '7. Deep-Thinking Questions & Answers',
    practiceItems.filter((i) => i.type === 'short_qa'),
    pNum
  );

  if (cmds.length > 0) pages.push(cmds.join('\n'));
  return assembleDeterministicPdf(pages, pageWidth, pageHeight);
}

export function downloadStudyDeckPdf(pack: HomeworkPack, includeAnswers = true): void {
  const blob = buildStudyDeckPdfBlob(pack, includeAnswers);
  const suffix = includeAnswers ? 'Study_Deck_PDF' : 'Study_Deck_Worksheet_PDF';
  triggerBlobDownload(blob, `${safeSlug(pack.mainTopic)}_${suffix}.pdf`);
}

interface PptShapeSpec {
  id: number;
  x: number;
  y: number;
  cx: number;
  cy: number;
  fillHex?: string;
  lineHex?: string;
  paragraphs: Array<{
    text: string;
    sizePt?: number;
    bold?: boolean;
    colorHex?: string;
    spaceAfterPt?: number;
  }>;
  valign?: 't' | 'ctr';
}

interface PptPictureSpec {
  id: number;
  rId: string;
  name: string;
  x: number;
  y: number;
  cx: number;
  cy: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripMascotNamesForPpt(raw: string, pack: HomeworkPack): string {
  let text = String(raw || '');
  if (!text) return '';

  // Remove intro sentence phrasing that lists mascot actors
  text = text.replace(
    /In\s+"([^"]+)",\s+[^,.]+\s+and\s+[^,.]+\s+explored\s+/gi,
    'In "$1", this lesson covers '
  );
  text = text.replace(/Classroom Mentors:\s*[^\n]+/gi, '');

  const mascotNames = Array.from(
    new Set(
      [
        'Chiku 2.0',
        'Chiku',
        'Anaya',
        'Ajji',
        pack.teacherName?.split('(')[0].trim(),
        pack.studentName?.split('(')[0].trim(),
      ].filter((v): v is string => Boolean(v && v.trim().length > 1))
    )
  ).sort((a, b) => b.length - a.length);

  for (const name of mascotNames) {
    const esc = escapeRegExp(name);
    text = text.replace(new RegExp(`\\b${esc}['’]s\\s+kitchen\\b`, 'gi'), 'a home kitchen');
    text = text.replace(new RegExp(`\\b${esc}['’]s\\s+explanation\\b`, 'gi'), 'Concept Explanation');
    text = text.replace(new RegExp(`\\b${esc}['’]s\\b`, 'gi'), 'the lesson’s');
    text = text.replace(
      new RegExp(`\\b(?:Teacher|Student|Mentor|Host)?\\s*${esc}\\b`, 'gi'),
      'this concept'
    );
  }

  return text
    .replace(/\bthis concept and this concept\b/gi, 'this lesson')
    .replace(/\bwith this concept\b/gi, 'step by step')
    .replace(/\bask this concept\b/gi, 'check')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
}

function splitIntoContentBullets(raw: string, maxBullets = 4): string[] {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  if (sentences.length <= 1) return [clean];
  return sentences.slice(0, maxBullets);
}

async function loadLogoPngBytes(): Promise<Uint8Array | null> {
  try {
    if (typeof fetch === 'function' && typeof window !== 'undefined') {
      const res = await fetch(NATTON_BRAND_LOGO_URL);
      if (res.ok) {
        return new Uint8Array(await res.arrayBuffer());
      }
    }
  } catch {
    // Fallback below if running outside browser
  }
  try {
    const pathMod = await import(/* @vite-ignore */ 'node:path');
    const fsMod = await import(/* @vite-ignore */ 'node:fs');
    const cleanRel = NATTON_BRAND_LOGO_URL.replace(/^\/+/, '');
    const candidate = pathMod.resolve(process.cwd(), 'public', cleanRel);
    if (fsMod.existsSync(candidate)) {
      return new Uint8Array(fsMod.readFileSync(candidate));
    }
  } catch {
    // Browser bundle without node:fs cleanly ignores this branch
  }
  return null;
}

function buildPptSlideXml(
  bgHex: string,
  shapes: PptShapeSpec[],
  pictures: PptPictureSpec[] = []
): string {
  const spXml = shapes
    .map((s) => {
      const fill = s.fillHex
        ? `<a:solidFill><a:srgbClr val="${s.fillHex}"/></a:solidFill>`
        : `<a:noFill/>`;
      const ln = s.lineHex
        ? `<a:ln w="19050"><a:solidFill><a:srgbClr val="${s.lineHex}"/></a:solidFill></a:ln>`
        : `<a:ln><a:noFill/></a:ln>`;
      const paras = s.paragraphs
        .map((p) => {
          const sz = Math.round((p.sizePt ?? 15) * 100);
          const color = p.colorHex || '071B4D';
          const spc = Math.round((p.spaceAfterPt ?? 6) * 100);
          return `<a:p><a:pPr spcAft="${spc}"/><a:r><a:rPr lang="en-US" sz="${sz}" b="${p.bold ? '1' : '0'}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${escapeXml(p.text)}</a:t></a:r></a:p>`;
        })
        .join('');
      return `<p:sp>
        <p:nvSpPr><p:cNvPr id="${s.id}" name="Box ${s.id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="${s.x}" y="${s.y}"/><a:ext cx="${s.cx}" cy="${s.cy}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
          ${fill}
          ${ln}
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" lIns="137160" rIns="137160" tIns="91440" bIns="91440" anchor="${s.valign || 't'}"/>
          <a:lstStyle/>
          ${paras}
        </p:txBody>
      </p:sp>`;
    })
    .join('\n      ');

  const picXml = pictures
    .map(
      (pic) => `<p:pic>
        <p:nvPicPr>
          <p:cNvPr id="${pic.id}" name="${escapeXml(pic.name)}"/>
          <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="${pic.rId}"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="${pic.x}" y="${pic.y}"/><a:ext cx="${pic.cx}" cy="${pic.cy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>`
    )
    .join('\n      ');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${spXml}
      ${picXml}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

export async function buildStudyDeckPptxBlob(
  rawPack: HomeworkPack,
  includeAnswers = true
): Promise<Blob> {
  const pack = ensureStudyDeckFields(rawPack);
  const logoBytes = await loadLogoPngBytes();
  const cleanTitle = stripMascotNamesForPpt(pack.mainTopic, pack) || pack.mainTopic;
  const cleanSubTopics = pack.subTopics.map((st) => stripMascotNamesForPpt(st, pack) || st);
  const cleanPrevTopic = pack.previousTopic
    ? stripMascotNamesForPpt(pack.previousTopic, pack)
    : undefined;
  const cleanSummary = stripMascotNamesForPpt(pack.lessonSummary, pack);

  const slides: Array<{
    bgHex: string;
    shapes: PptShapeSpec[];
    pictures?: PptPictureSpec[];
  }> = [];

  const buildFooterShape = (id: number, slideNum: number): PptShapeSpec => ({
    id,
    x: 600000,
    y: 6350000,
    cx: 10992000,
    cy: 340000,
    valign: 'ctr',
    paragraphs: [
      {
        text: `NATTON SkillX Junior   |   Created by: nattonskillxjunior   |   Slide ${slideNum}`,
        sizePt: 10.5,
        bold: true,
        colorHex: '64748B',
        spaceAfterPt: 0,
      },
    ],
  });

  // Slide 1: Cover Slide — Logo Image + Brand Name + Title + Created by: nattonskillxjunior (ZERO mascot names)
  slides.push({
    bgHex: '071B4D',
    shapes: [
      {
        id: 2,
        x: 0,
        y: 0,
        cx: 260000,
        cy: 6858000,
        fillHex: '25B9E6',
        paragraphs: [{ text: '' }],
      },
      {
        id: 3,
        x: 840000,
        y: 520000,
        cx: 2960000,
        cy: 1500000,
        fillHex: 'FFFFFF',
        lineHex: '25B9E6',
        paragraphs: logoBytes
          ? [{ text: '' }]
          : [
              {
                text: 'NATTON SkillX Junior',
                sizePt: 20,
                bold: true,
                colorHex: '071B4D',
                spaceAfterPt: 0,
              },
            ],
      },
      {
        id: 4,
        x: 4100000,
        y: 660000,
        cx: 7300000,
        cy: 1220000,
        valign: 'ctr',
        paragraphs: [
          {
            text: 'NATTON SkillX Junior',
            sizePt: 28,
            bold: true,
            colorHex: 'FFFFFF',
            spaceAfterPt: 4,
          },
          {
            text: 'Concept & Visual Presentation Deck',
            sizePt: 14,
            bold: true,
            colorHex: '25B9E6',
            spaceAfterPt: 0,
          },
        ],
      },
      {
        id: 5,
        x: 840000,
        y: 2420000,
        cx: 10560000,
        cy: 1950000,
        paragraphs: [
          {
            text: cleanTitle,
            sizePt: 38,
            bold: true,
            colorHex: 'FFFFFF',
            spaceAfterPt: 14,
          },
          {
            text: `Topics Covered: ${cleanSubTopics.join('  •  ')}`,
            sizePt: 16,
            colorHex: 'BAE6FD',
            spaceAfterPt: 0,
          },
        ],
      },
      {
        id: 6,
        x: 840000,
        y: 4720000,
        cx: 10560000,
        cy: 1450000,
        fillHex: '0B245C',
        lineHex: 'F47B32',
        valign: 'ctr',
        paragraphs: [
          {
            text: 'Created by: nattonskillxjunior',
            sizePt: 18,
            bold: true,
            colorHex: 'FDE047',
            spaceAfterPt: 8,
          },
          {
            text: `Target Level: Age ${pack.ageGroup}   |   Language: ${pack.language}${
              cleanPrevTopic ? `   |   Builds Upon: ${cleanPrevTopic}` : ''
            }`,
            sizePt: 13.5,
            colorHex: 'E2E8F0',
            spaceAfterPt: 0,
          },
        ],
      },
    ],
    pictures: logoBytes
      ? [
          {
            id: 7,
            rId: 'rId2',
            name: 'NATTON SkillX Junior Logo',
            x: 1020000,
            y: 620000,
            cx: 2600000,
            cy: 1300000,
          },
        ]
      : [],
  });

  // Slide 2: Topic Definition, Early Child-Friendly Examples & Sub-Topics Overview
  const cleanTopicDef = stripMascotNamesForPpt(pack.topicDefinition || '', pack) || cleanSummary;
  const cleanIntroExamples = (pack.topicIntroExamples || [])
    .map((ex) => stripMascotNamesForPpt(ex, pack))
    .filter(Boolean);

  slides.push({
    bgHex: 'F5FAFD',
    shapes: [
      {
        id: 2,
        x: 600000,
        y: 420000,
        cx: 10992000,
        cy: 860000,
        fillHex: '071B4D',
        valign: 'ctr',
        paragraphs: [
          {
            text: `Topic Introduction: Definition & Everyday Examples — ${cleanTitle}`,
            sizePt: 20,
            bold: true,
            colorHex: 'FFFFFF',
            spaceAfterPt: 0,
          },
        ],
      },
      {
        id: 3,
        x: 600000,
        y: 1480000,
        cx: 5250000,
        cy: 4660000,
        fillHex: 'FFFFFF',
        lineHex: '25B9E6',
        paragraphs: [
          {
            text: 'Topic Definition',
            sizePt: 16.5,
            bold: true,
            colorHex: '071B4D',
            spaceAfterPt: 8,
          },
          {
            text: cleanTopicDef,
            sizePt: 13.5,
            colorHex: '1E293B',
            spaceAfterPt: 14,
          },
          {
            text: 'Sub-Topics Covered',
            sizePt: 15.5,
            bold: true,
            colorHex: '071B4D',
            spaceAfterPt: 8,
          },
          ...cleanSubTopics.map((sub, i) => ({
            text: `${i + 1}. ${sub}`,
            sizePt: 13.5,
            bold: true,
            colorHex: '0E7490',
            spaceAfterPt: 7,
          })),
        ],
      },
      {
        id: 4,
        x: 6150000,
        y: 1480000,
        cx: 5442000,
        cy: 4660000,
        fillHex: 'ECFDF5',
        lineHex: '10B981',
        paragraphs: [
          {
            text: 'Intro Examples for Young Learners',
            sizePt: 16.5,
            bold: true,
            colorHex: '065F46',
            spaceAfterPt: 10,
          },
          ...(cleanIntroExamples.length > 0
            ? cleanIntroExamples.map((ex, i) => ({
                text: `Example ${i + 1}: ${ex}`,
                sizePt: 13.5,
                colorHex: '1E293B',
                spaceAfterPt: 12,
              }))
            : [
                {
                  text: cleanSummary,
                  sizePt: 13.5,
                  colorHex: '1E293B',
                  spaceAfterPt: 12,
                },
              ]),
          {
            text: stripMascotNamesForPpt(pack.studyMemoryTip || '', pack) || 'Step-by-step definitions, multiple examples, quizzes & fill-in-the-blanks follow.',
            sizePt: 12.5,
            bold: true,
            colorHex: 'C2410C',
            spaceAfterPt: 0,
          },
        ],
      },
      buildFooterShape(5, slides.length + 1),
    ],
  });

  // Slide 3 (Optional): Prior-Knowledge Revision Bridge
  if (cleanPrevTopic) {
    slides.push({
      bgHex: 'F5FAFD',
      shapes: [
        {
          id: 2,
          x: 600000,
          y: 420000,
          cx: 10992000,
          cy: 860000,
          fillHex: '071B4D',
          valign: 'ctr',
          paragraphs: [
            {
              text: `Revision Link: Connecting "${cleanPrevTopic}" to "${cleanTitle}"`,
              sizePt: 20,
              bold: true,
              colorHex: 'FFFFFF',
              spaceAfterPt: 0,
            },
          ],
        },
        {
          id: 3,
          x: 600000,
          y: 1520000,
          cx: 5300000,
          cy: 4620000,
          fillHex: 'FFFFFF',
          lineHex: '25B9E6',
          paragraphs: [
            {
              text: 'Previous Chapter Recap',
              sizePt: 18,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 10,
            },
            {
              text: `Topic: ${cleanPrevTopic}`,
              sizePt: 15,
              bold: true,
              colorHex: '0E7490',
              spaceAfterPt: 10,
            },
            {
              text: 'Review foundational concepts and prior practice checkpoints before building today’s new topic.',
              sizePt: 14,
              colorHex: '334155',
            },
          ],
        },
        {
          id: 4,
          x: 6292000,
          y: 1520000,
          cx: 5300000,
          cy: 4620000,
          fillHex: 'FFFFFF',
          lineHex: 'F47B32',
          paragraphs: [
            {
              text: 'New Chapter Progression',
              sizePt: 18,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 10,
            },
            {
              text: `Topic: ${cleanTitle}`,
              sizePt: 15,
              bold: true,
              colorHex: 'C2410C',
              spaceAfterPt: 10,
            },
            {
              text: `Sub-topics covered today (${cleanSubTopics.join(', ')}) expand directly on the earlier foundation.`,
              sizePt: 14,
              colorHex: '334155',
            },
          ],
        },
        buildFooterShape(5, slides.length + 1),
      ],
    });
  }

  // Concept Slides: Definition + Core Concept Information + Multiple Examples (No Mascot Names)
  (pack.studyConceptNotes || []).forEach((note, idx) => {
    const cleanSub = stripMascotNamesForPpt(note.subTopic, pack) || note.subTopic;
    const cleanKey = stripMascotNamesForPpt(note.keyPoint, pack) || note.keyPoint;
    const cleanDef = stripMascotNamesForPpt(
      note.definition || `Definition: ${cleanSub} is an essential building block inside ${cleanTitle}.`,
      pack
    );
    const cleanExp = stripMascotNamesForPpt(note.teacherExplanation, pack);
    const cleanEx1 = stripMascotNamesForPpt(note.realWorldExample, pack);
    const cleanEx2 = stripMascotNamesForPpt(
      note.secondExample ||
        `Everyday school or kitchen observation showing ${cleanSub} clearly in daily life.`,
      pack
    );
    const bullets = splitIntoContentBullets(cleanExp, 3);

    slides.push({
      bgHex: 'F5FAFD',
      shapes: [
        {
          id: 2,
          x: 600000,
          y: 380000,
          cx: 10992000,
          cy: 800000,
          fillHex: '071B4D',
          valign: 'ctr',
          paragraphs: [
            {
              text: `${idx + 1}. ${cleanSub}`,
              sizePt: 20,
              bold: true,
              colorHex: 'FFFFFF',
              spaceAfterPt: 2,
            },
            {
              text: `Core Key: ${cleanKey}  ·  ${cleanTitle}`,
              sizePt: 12,
              bold: true,
              colorHex: 'FDE047',
              spaceAfterPt: 0,
            },
          ],
        },
        {
          id: 3,
          x: 600000,
          y: 1300000,
          cx: 10992000,
          cy: 1120000,
          fillHex: 'E0F2FE',
          lineHex: '0284C7',
          paragraphs: [
            {
              text: 'Definition',
              sizePt: 13.5,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 4,
            },
            {
              text: cleanDef,
              sizePt: 13,
              bold: true,
              colorHex: '0F172A',
              spaceAfterPt: 0,
            },
          ],
        },
        {
          id: 4,
          x: 600000,
          y: 2540000,
          cx: 10992000,
          cy: 1620000,
          fillHex: 'FFFFFF',
          lineHex: '25B9E6',
          paragraphs: [
            {
              text: 'How It Works (Concept Breakdown)',
              sizePt: 14,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 6,
            },
            ...bullets.map((b) => ({
              text: `• ${b}`,
              sizePt: 13,
              colorHex: '1E293B',
              spaceAfterPt: 5,
            })),
          ],
        },
        {
          id: 5,
          x: 600000,
          y: 4280000,
          cx: 5360000,
          cy: 1920000,
          fillHex: 'ECFDF5',
          lineHex: '10B981',
          paragraphs: [
            {
              text: 'Example 1 (Everyday Action)',
              sizePt: 14,
              bold: true,
              colorHex: '065F46',
              spaceAfterPt: 6,
            },
            {
              text: cleanEx1,
              sizePt: 12.5,
              colorHex: '1E293B',
            },
          ],
        },
        {
          id: 6,
          x: 6232000,
          y: 4280000,
          cx: 5360000,
          cy: 1920000,
          fillHex: 'FFF7ED',
          lineHex: 'F47B32',
          paragraphs: [
            {
              text: 'Example 2 (Further Illustration)',
              sizePt: 14,
              bold: true,
              colorHex: 'C2410C',
              spaceAfterPt: 6,
            },
            {
              text: cleanEx2,
              sizePt: 12.5,
              colorHex: '1E293B',
            },
          ],
        },
        buildFooterShape(7, slides.length + 1),
      ],
    });
  });

  // Vocabulary, Discovery & Activity Slide
  slides.push({
    bgHex: 'F5FAFD',
    shapes: [
      {
        id: 2,
        x: 600000,
        y: 420000,
        cx: 10992000,
        cy: 860000,
        fillHex: '071B4D',
        valign: 'ctr',
        paragraphs: [
          {
            text: `Key Vocabulary, Insights & Activity — ${cleanTitle}`,
            sizePt: 20,
            bold: true,
            colorHex: 'FFFFFF',
            spaceAfterPt: 0,
          },
        ],
      },
      {
        id: 3,
        x: 600000,
        y: 1520000,
        cx: 5800000,
        cy: 4620000,
        fillHex: 'FFFFFF',
        lineHex: '25B9E6',
        paragraphs: [
          {
            text: 'Key Terms & Definitions',
            sizePt: 17,
            bold: true,
            colorHex: '071B4D',
            spaceAfterPt: 10,
          },
          ...(pack.studyVocabulary || []).map((v) => ({
            text: `• ${stripMascotNamesForPpt(v.term, pack)}: ${stripMascotNamesForPpt(v.meaning, pack)}`,
            sizePt: 13.5,
            colorHex: '1E293B',
            spaceAfterPt: 8,
          })),
        ],
      },
      {
        id: 4,
        x: 6680000,
        y: 1520000,
        cx: 4912000,
        cy: 2180000,
        fillHex: 'FFF7ED',
        lineHex: 'F47B32',
        paragraphs: [
          { text: 'Key Insight', sizePt: 16, bold: true, colorHex: 'C2410C', spaceAfterPt: 8 },
          {
            text: stripMascotNamesForPpt(pack.studyFunFact || '', pack),
            sizePt: 13.5,
            colorHex: '1E293B',
          },
        ],
      },
      {
        id: 5,
        x: 6680000,
        y: 3920000,
        cx: 4912000,
        cy: 2220000,
        fillHex: 'ECFDF5',
        lineHex: '10B981',
        paragraphs: [
          {
            text: 'Practical Learning Activity',
            sizePt: 16,
            bold: true,
            colorHex: '065F46',
            spaceAfterPt: 8,
          },
          {
            text: stripMascotNamesForPpt(pack.studyActivity || '', pack),
            sizePt: 13.5,
            colorHex: '1E293B',
          },
        ],
      },
      buildFooterShape(6, slides.length + 1),
    ],
  });

  const practiceItems = pack.studyPracticeItems || pack.items;
  const mcqs = practiceItems.filter((i) => i.type === 'mcq');
  const blanks = practiceItems.filter((i) => i.type === 'fill_blank');
  const qas = practiceItems.filter((i) => i.type === 'short_qa');

  // Paginated Practice Quiz Slides (up to 9 MCQs, 3 per slide)
  for (let start = 0; start < Math.min(mcqs.length, 9); start += 3) {
    const chunk = mcqs.slice(start, start + 3);
    const pageIdx = Math.floor(start / 3) + 1;
    const totalQuizPages = Math.ceil(Math.min(mcqs.length, 9) / 3);
    slides.push({
      bgHex: 'F5FAFD',
      shapes: [
        {
          id: 2,
          x: 600000,
          y: 420000,
          cx: 10992000,
          cy: 860000,
          fillHex: '071B4D',
          valign: 'ctr',
          paragraphs: [
            {
              text: `Knowledge Check Quiz${totalQuizPages > 1 ? ` (Part ${pageIdx})` : ''} — ${cleanTitle}`,
              sizePt: 20.5,
              bold: true,
              colorHex: 'FFFFFF',
              spaceAfterPt: 0,
            },
          ],
        },
        {
          id: 3,
          x: 600000,
          y: 1500000,
          cx: 10992000,
          cy: 4650000,
          fillHex: 'FFFFFF',
          lineHex: '25B9E6',
          paragraphs: chunk.flatMap((q, i) => [
            {
              text: `Q${start + i + 1}. [${stripMascotNamesForPpt(q.subTopic, pack)}] ${stripMascotNamesForPpt(q.question, pack)}`,
              sizePt: 14,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 4,
            },
            {
              text: (q.options || [])
                .map(
                  (opt, oi) =>
                    `(${String.fromCharCode(65 + oi)}) ${stripMascotNamesForPpt(opt, pack)}`
                )
                .join('   |   '),
              sizePt: 12.2,
              colorHex: '334155',
              spaceAfterPt: 11,
            },
          ]),
        },
        buildFooterShape(4, slides.length + 1),
      ],
    });
  }

  // Paginated Fill-in-the-Blanks & Short Review Questions Slides (up to 10 blanks across 2 slides)
  for (let start = 0; start < Math.max(1, Math.min(blanks.length, 10)); start += 5) {
    const blankChunk = blanks.slice(start, start + 5);
    const pageIdx = Math.floor(start / 5) + 1;
    const qaSlice = pageIdx === 1 ? qas.slice(0, 3) : qas.slice(3, 6);
    slides.push({
      bgHex: 'F5FAFD',
      shapes: [
        {
          id: 2,
          x: 600000,
          y: 420000,
          cx: 10992000,
          cy: 860000,
          fillHex: '071B4D',
          valign: 'ctr',
          paragraphs: [
            {
              text: `Fill in the Blanks${blanks.length > 5 ? ` (Part ${pageIdx})` : ''} & Concept Review`,
              sizePt: 20.5,
              bold: true,
              colorHex: 'FFFFFF',
              spaceAfterPt: 0,
            },
          ],
        },
        {
          id: 3,
          x: 600000,
          y: 1500000,
          cx: 5600000,
          cy: 4650000,
          fillHex: 'FFFFFF',
          lineHex: 'F47B32',
          paragraphs: [
            {
              text: 'Fill in the Blanks',
              sizePt: 15.5,
              bold: true,
              colorHex: 'C2410C',
              spaceAfterPt: 8,
            },
            ...blankChunk.map((b, i) => ({
              text: `${start + i + 1}. ${stripMascotNamesForPpt(b.question, pack)}`,
              sizePt: 12.2,
              colorHex: '1E293B',
              spaceAfterPt: 9,
            })),
          ],
        },
        {
          id: 4,
          x: 6420000,
          y: 1500000,
          cx: 5172000,
          cy: 4650000,
          fillHex: 'FFFFFF',
          lineHex: '25B9E6',
          paragraphs: [
            {
              text: qaSlice.length > 0 ? 'Short Concept Questions' : 'Real-World Takeaways',
              sizePt: 15.5,
              bold: true,
              colorHex: '071B4D',
              spaceAfterPt: 8,
            },
            ...(qaSlice.length > 0
              ? qaSlice.map((q, i) => ({
                  text: `${i + 1}. ${stripMascotNamesForPpt(q.question, pack)}`,
                  sizePt: 12.5,
                  colorHex: '1E293B',
                  spaceAfterPt: 10,
                }))
              : [
                  {
                    text: stripMascotNamesForPpt(pack.studyApplications || cleanSummary, pack),
                    sizePt: 13,
                    colorHex: '1E293B',
                    spaceAfterPt: 10,
                  },
                ]),
          ],
        },
        buildFooterShape(5, slides.length + 1),
      ],
    });
  }

  // Paginated Answer Key Slides (when includeAnswers is enabled)
  if (includeAnswers) {
    const keyItems = [...mcqs.slice(0, 9), ...blanks.slice(0, 10), ...qas.slice(0, 4)];
    for (let start = 0; start < keyItems.length; start += 8) {
      const chunk = keyItems.slice(start, start + 8);
      const pageIdx = Math.floor(start / 8) + 1;
      slides.push({
        bgHex: 'F5FAFD',
        shapes: [
          {
            id: 2,
            x: 600000,
            y: 420000,
            cx: 10992000,
            cy: 860000,
            fillHex: '065F46',
            valign: 'ctr',
            paragraphs: [
              {
                text: `Answer Key & Explanations${keyItems.length > 8 ? ` (Part ${pageIdx})` : ''} — ${cleanTitle}`,
                sizePt: 20.5,
                bold: true,
                colorHex: 'FFFFFF',
                spaceAfterPt: 0,
              },
            ],
          },
          {
            id: 3,
            x: 600000,
            y: 1500000,
            cx: 10992000,
            cy: 4650000,
            fillHex: 'FFFFFF',
            lineHex: '10B981',
            paragraphs: chunk.map((item, idx) => ({
              text: `${start + idx + 1}. [${
                item.type === 'mcq' ? 'Quiz' : item.type === 'fill_blank' ? 'Blank' : 'Q&A'
              }] ${stripMascotNamesForPpt(item.answer, pack)} — ${stripMascotNamesForPpt(
                item.explanation,
                pack
              )}`,
              sizePt: 11.5,
              colorHex: '064E3B',
              spaceAfterPt: 6,
            })),
          },
          buildFooterShape(4, slides.length + 1),
        ],
      });
    }
  }

  // Final Summary Slide
  slides.push({
    bgHex: '071B4D',
    shapes: [
      {
        id: 2,
        x: 820000,
        y: 860000,
        cx: 10500000,
        cy: 860000,
        paragraphs: [
          {
            text: `Chapter Summary: ${cleanTitle}`,
            sizePt: 28,
            bold: true,
            colorHex: '25B9E6',
            spaceAfterPt: 8,
          },
        ],
      },
      {
        id: 3,
        x: 820000,
        y: 1960000,
        cx: 10500000,
        cy: 2700000,
        fillHex: '0B245C',
        lineHex: '25B9E6',
        paragraphs: [
          { text: cleanSummary, sizePt: 17, colorHex: 'FFFFFF', spaceAfterPt: 12 },
          {
            text: `Topics Covered: ${cleanSubTopics.join('  •  ')}`,
            sizePt: 14,
            bold: true,
            colorHex: '6EE7B7',
          },
        ],
      },
      {
        id: 4,
        x: 820000,
        y: 5120000,
        cx: 10500000,
        cy: 920000,
        fillHex: 'F47B32',
        valign: 'ctr',
        paragraphs: [
          {
            text: 'NATTON SkillX Junior   |   Created by: nattonskillxjunior',
            sizePt: 17,
            bold: true,
            colorHex: 'FFFFFF',
            spaceAfterPt: 2,
          },
          {
            text: 'Review the practice worksheet and prepare for the next chapter revision.',
            sizePt: 12.5,
            colorHex: 'FFF7ED',
            spaceAfterPt: 0,
          },
        ],
      },
    ],
  });

  // Assemble deterministic PPTX OpenXML ZIP archive
  const zip = new JSZip();

  if (logoBytes) {
    zip.file('ppt/media/logo.png', logoBytes);
  }

  const slideOverrides = slides
    .map(
      (_, i) =>
        `  <Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    )
    .join('\n');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${logoBytes ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
${slideOverrides}
</Types>`
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`
  );

  const sldIdList = slides
    .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join('');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>${sldIdList}</p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`
  );

  const presSlideRels = slides
    .map(
      (_, i) =>
        `  <Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`
    )
    .join('\n');

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
${presSlideRels}
</Relationships>`
  );

  zip.file(
    'ppt/theme/theme1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="NATTON Theme">
  <a:themeElements>
    <a:clrScheme name="NATTON">
      <a:dk1><a:srgbClr val="071B4D"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="0B245C"/></a:dk2>
      <a:lt2><a:srgbClr val="F5FAFD"/></a:lt2>
      <a:accent1><a:srgbClr val="25B9E6"/></a:accent1>
      <a:accent2><a:srgbClr val="F47B32"/></a:accent2>
      <a:accent3><a:srgbClr val="10B981"/></a:accent3>
      <a:accent4><a:srgbClr val="FDE047"/></a:accent4>
      <a:accent5><a:srgbClr val="0E7490"/></a:accent5>
      <a:accent6><a:srgbClr val="334155"/></a:accent6>
      <a:hlink><a:srgbClr val="25B9E6"/></a:hlink>
      <a:folHlink><a:srgbClr val="0B245C"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Calibri"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme>
    <a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme>
  </a:themeElements>
</a:theme>`
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`
  );

  slides.forEach((s, i) => {
    zip.file(`ppt/slides/slide${i + 1}.xml`, buildPptSlideXml(s.bgHex, s.shapes, s.pictures || []));
    const hasLogoPic = (s.pictures || []).some((p) => p.rId === 'rId2');
    zip.file(
      `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  ${
    hasLogoPic && logoBytes
      ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>'
      : ''
  }
</Relationships>`
    );
  });

  const uint8 = await zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
  return new Blob([uint8 as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

export async function downloadStudyDeckPptx(
  pack: HomeworkPack,
  includeAnswers = true
): Promise<void> {
  const blob = await buildStudyDeckPptxBlob(pack, includeAnswers);
  const suffix = includeAnswers ? 'Study_Presentation' : 'Study_Worksheet_Presentation';
  triggerBlobDownload(blob, `${safeSlug(pack.mainTopic)}_${suffix}.pptx`);
}

