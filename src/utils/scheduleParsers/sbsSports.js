/**
 * SBS스포츠 편성표 파서
 *
 * Excel 구조:
 * - B열=시(hour), 12행/시간 (2행=10분)
 * - 요일별 2열씩: D-E(월), F-G(화), H-I(수), J-K(목), L-M(금), O-P(토), Q-R(일)
 * - BOLD 셀 = 송출 대상 프로그램
 * - 배경색 없음/흰색 = 재방송
 * - 시간 순서: 3→...→24→25(1)→26(2)→27(3)
 */

const DAY_COLUMNS = [4, 6, 8, 10, 12, 15, 17];

function buildHourMap(worksheet) {
  const hourMap = {};
  let found24 = false;
  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const cell = row.getCell(2); // B열
    const val = cell.value;
    if (typeof val === 'number') {
      let h = Math.floor(val);
      if (h === 24) found24 = true;
      if (found24 && h <= 3) h += 24;
      hourMap[rowNumber] = h;
    }
  });
  return hourMap;
}

function buildSortedHours(hourMap) {
  return Object.entries(hourMap)
    .map(([row, hour]) => [parseInt(row), hour])
    .sort((a, b) => a[0] - b[0]);
}

function rowToTime(row, sortedHours) {
  let hour = null;
  let baseRow = null;
  for (const [sr, h] of sortedHours) {
    if (row >= sr) {
      hour = h;
      baseRow = sr;
    } else {
      break;
    }
  }
  if (hour === null) return null;
  const offset = row - baseRow;
  const minutes = Math.floor(offset / 2) * 10 + (offset % 2) * 5;
  return `${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseDates(worksheet, year) {
  const dateMap = {};
  for (const colIdx of DAY_COLUMNS) {
    const cell = worksheet.getCell(3, colIdx);
    const val = cell.value;
    if (val) {
      const match = String(val).match(/(\d+)\.\s*(\d+)/);
      if (match) {
        const month = parseInt(match[1]);
        const day = parseInt(match[2]);
        dateMap[colIdx] = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
  }
  return dateMap;
}

function isRerun(cell) {
  const fill = cell.fill;
  if (!fill || !fill.type || fill.type === 'none') return true;
  if (fill.type === 'pattern' && (!fill.pattern || fill.pattern === 'none')) return true;

  const fg = fill.fgColor;
  if (!fg) return true;

  if (fg.argb) {
    const rgb = fg.argb.slice(-6).toUpperCase();
    if (rgb === 'FFFFFF' || rgb === '000000') return true;
  }
  if (fg.theme === 0 && (!fg.tint || fg.tint === 0)) return true;

  return false;
}

function hasTopBorder(cell) {
  const border = cell.border;
  if (!border || !border.top) return false;
  const style = border.top.style;
  return style && style !== 'hair';
}

function getMergeEndRow(worksheet, row, col) {
  const cell = worksheet.getCell(row, col);
  if (!cell.isMerged) return row;
  const maxRow = worksheet.rowCount;
  for (let r = row + 1; r <= maxRow; r++) {
    const c = worksheet.getCell(r, col);
    if (c.isMerged && c.master.row === row && c.master.col === col) {
      continue;
    } else {
      return r - 1;
    }
  }
  return maxRow;
}

function findRegionEndRow(worksheet, colIdx, startRow) {
  let lastBorderedRow = startRow;
  const maxRow = worksheet.rowCount;

  // Check primary column LEFT border
  for (let r = startRow; r <= maxRow; r++) {
    const cell = worksheet.getCell(r, colIdx);
    const border = cell.border;
    if (border && border.left && border.left.style) {
      lastBorderedRow = r;
    } else {
      break;
    }
  }

  // Also check secondary column RIGHT border
  const nextCol = colIdx + 1;
  for (let r = startRow; r <= maxRow; r++) {
    const cell = worksheet.getCell(r, nextCol);
    const border = cell.border;
    if (border && border.right && border.right.style) {
      if (r > lastBorderedRow) lastBorderedRow = r;
    } else {
      break;
    }
  }

  return lastBorderedRow + 1;
}

export function parse(workbook, year) {
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const hourMap = buildHourMap(worksheet);
  const sortedHours = buildSortedHours(hourMap);
  const dateMap = parseDates(worksheet, year);

  const allPrograms = [];

  for (const colIdx of DAY_COLUMNS) {
    const date = dateMap[colIdx];
    if (!date) continue;

    // Collect bold cells
    const boldCells = [];
    const maxRow = worksheet.rowCount;
    for (let r = 4; r <= maxRow; r++) {
      const cell = worksheet.getCell(r, colIdx);
      // 병합셀의 slave 셀 건너뛰기 (master만 처리)
      if (cell.isMerged) {
        const master = cell.master;
        if (master.row !== r || master.col !== colIdx) continue;
      }
      const val = cell.value;
      if (val && cell.font && cell.font.bold) {
        const text = String(val).replace(/\n/g, ' ').trim();
        const time = rowToTime(r, sortedHours);
        const rerun = isRerun(cell);
        const topBorder = hasTopBorder(cell);
        const mergeEndRow = getMergeEndRow(worksheet, r, colIdx);
        boldCells.push({ row: r, mergeEndRow, text, time, rerun, topBorder });
      }
    }

    // Group by TOP border
    const groups = [];
    let currentGroup = [];
    for (const item of boldCells) {
      if (item.topBorder && currentGroup.length > 0) {
        groups.push(currentGroup);
        currentGroup = [];
      }
      currentGroup.push(item);
    }
    if (currentGroup.length > 0) groups.push(currentGroup);

    const allBoldRows = boldCells.map((c) => c.row);

    // Build output
    for (const group of groups) {
      let startTime, programName, rerunVal, lastRow;

      if (group.length === 1) {
        const item = group[0];
        startTime = item.time;
        programName = item.text;
        rerunVal = item.rerun;
        lastRow = item.mergeEndRow;
      } else {
        // Multi-row: skip header text, use header time, merge remaining texts
        startTime = group[0].time;
        const bodyItems = group.slice(1);
        programName = bodyItems.map((item) => item.text).join(' ');
        rerunVal = bodyItems[0].rerun;
        lastRow = bodyItems[bodyItems.length - 1].mergeEndRow;
      }

      // End time: next bold cell's time or region end
      let endTime = null;
      for (const br of allBoldRows) {
        if (br > lastRow) {
          endTime = rowToTime(br, sortedHours);
          break;
        }
      }
      if (!endTime) {
        const endRow = findRegionEndRow(worksheet, colIdx, lastRow);
        endTime = rowToTime(endRow, sortedHours) || '';
      }

      allPrograms.push({
        date,
        startTime: startTime || '',
        endTime: endTime || '',
        programName,
        isRerun: rerunVal,
      });
    }
  }

  allPrograms.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  return allPrograms;
}
