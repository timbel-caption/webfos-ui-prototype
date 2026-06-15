import ExcelJS from 'exceljs';
import { parse as sbsSportsParse } from './sbsSports';

export const PARSERS = {
  sbs_sports: { label: 'SBS스포츠', filePrefix: ['SBS스포츠', 'SBS스포츠편성표'], parse: sbsSportsParse },
};

export function detectParser(fileName) {
  const baseName = fileName.replace(/\.[^.]+$/, '')
  const firstWord = baseName.split(/[\s_\-]+/)[0]
  for (const [key, parser] of Object.entries(PARSERS)) {
    if (parser.filePrefix.some(p => p === firstWord)) return key
  }
  const supported = Object.values(PARSERS).map(p => p.filePrefix[0]).join(', ')
  throw new Error(`지원하지 않는 파일 형식입니다. 파일명이 다음 중 하나로 시작해야 합니다: ${supported}`)
}

export async function parseScheduleFile(file, parserKey, year) {
  const parser = PARSERS[parserKey];
  if (!parser) throw new Error(`알 수 없는 파서: ${parserKey}`);

  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  return parser.parse(workbook, year);
}
