import ExcelJS from 'exceljs';
import type {
  BranchFilter,
  Modality,
  MonthIndex,
  MovementRecord,
  YearLedgerData,
} from '../types/club';
import { getMonthDays, MONTH_NAMES } from './calendar';
import {
  getBranchFilterLabel,
  getBranchFilterSlug,
  getBranchLogo,
  getBranchShortLabel,
  sanitizeBranchId,
} from './branches';
import {
  createEmptyMonthLedger,
  getAnnualSummary,
  getExpenseRowTotal,
  getMonthlyExpenseSummary,
  getMonthlyIncomeSummary,
  getStudentDebt,
  getStudentTotalPaid,
} from './calculations';

const SOLES_FORMAT = '"S/ "#,##0.00';

function getColLetter(colNum: number): string {
  let temp = '';
  let n = colNum;
  while (n > 0) {
    const rem = (n - 1) % 26;
    temp = String.fromCharCode(65 + rem) + temp;
    n = Math.floor((n - 1) / 26);
  }
  return temp;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  } catch {
    return null;
  }
}

function applySheetTitleBanner(
  sheet: ExcelJS.Worksheet,
  lastColLetter: string,
  text: string,
  fillArgb: string,
  logoImageId: number | null,
  logoSize: { width: number; height: number }
): void {
  if (logoImageId !== null) {
    const logoCell = sheet.getCell('A1');
    logoCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFFFFFF' },
    };
    logoCell.border = THIN_BORDER;

    sheet.mergeCells(`B1:${lastColLetter}1`);
    const titleCell = sheet.getCell('B1');
    titleCell.value = text;
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillArgb },
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 44;

    sheet.addImage(logoImageId, {
      tl: { col: 0.12, row: 0.08 },
      ext: logoSize,
    });
  } else {
    sheet.mergeCells(`A1:${lastColLetter}1`);
    const titleCell = sheet.getCell('A1');
    titleCell.value = text;
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: fillArgb },
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 28;
  }
}

export async function exportClubYearToExcel(
  year: number,
  yearData: YearLedgerData | undefined,
  modality: Modality,
  movements: MovementRecord[] = [],
  branchFilter: BranchFilter = 'ALL'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Club de Voleibol de Alto Rendimiento';
  workbook.created = new Date();
  const branchTitle = getBranchFilterLabel(branchFilter);

  const branchLogoUrl = getBranchLogo(branchFilter);
  const logoSize =
    branchFilter === 'REBAZA_ACOSTA'
      ? { width: 50, height: 48 }
      : { width: 48, height: 48 };
  let logoImageId: number | null = null;
  if (branchLogoUrl) {
    const base64 = await loadImageAsBase64(branchLogoUrl);
    if (base64) {
      const extension: 'jpeg' | 'png' = branchLogoUrl.toLowerCase().endsWith('.png')
        ? 'png'
        : 'jpeg';
      logoImageId = workbook.addImage({ base64, extension });
    }
  }

  // Create 12 monthly sheets
  for (let m = 0; m < 12; m++) {
    const monthIndex = m as MonthIndex;
    const monthName = MONTH_NAMES[monthIndex];
    const ledger = yearData?.[m] ?? createEmptyMonthLedger();
    const days = getMonthDays(year, monthIndex);
    const daysInMonth = days.length;

    const sheet = workbook.addWorksheet(monthName, {
      views: [{ state: 'frozen', xSplit: 3, ySplit: 5 }],
    });

    const firstDayCol = 6; // F
    const lastDayCol = firstDayCol + daysInMonth - 1;
    const totalPaidCol = lastDayCol + 1;
    const lastColLetter = getColLetter(totalPaidCol);

    // Title Banner
    applySheetTitleBanner(
      sheet,
      lastColLetter,
      `CLUB DE VOLEIBOL DE ALTO RENDIMIENTO [${modality} · ${branchTitle}] - CONTROL DE INGRESOS Y EGRESOS (${monthName} ${year})`,
      'FF0F172A',
      logoImageId,
      logoSize
    );

    // Income Section Header
    sheet.mergeCells(`A3:${lastColLetter}3`);
    const incBanner = sheet.getCell('A3');
    incBanner.value = `INGRESOS - COBROS DE PENSIONES (${monthName} ${year})`;
    incBanner.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    incBanner.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    };
    sheet.getRow(3).height = 22;

    // Income Table Headers (Rows 4 & 5)
    const row4 = sheet.getRow(4);
    const row5 = sheet.getRow(5);
    row4.height = 18;
    row5.height = 20;

    const fixedIncomeHeaders = [
      { col: 1, title: 'ITEM', width: 7 },
      { col: 2, title: 'BOLETAS / DETALLE', width: 22 },
      { col: 3, title: 'NOMBRE Y APELLIDO', width: 32 },
      { col: 4, title: 'PENSION', width: 13 },
      { col: 5, title: 'ADEUDA', width: 14 },
    ];

    for (const fh of fixedIncomeHeaders) {
      sheet.mergeCells(4, fh.col, 5, fh.col);
      const c = sheet.getCell(4, fh.col);
      c.value = fh.title;
      c.font = { bold: true, size: 10, color: { argb: 'FF1E293B' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      c.alignment = {
        vertical: 'middle',
        horizontal: fh.col >= 4 ? 'right' : fh.col === 1 ? 'center' : 'left',
      };
      c.border = THIN_BORDER;
      sheet.getCell(5, fh.col).border = THIN_BORDER;
      sheet.getColumn(fh.col).width =
        fh.col === 1 && logoImageId !== null ? 9 : fh.width;
    }

    // Day Headers
    days.forEach((d, idx) => {
      const col = firstDayCol + idx;
      const c4 = sheet.getCell(4, col);
      const c5 = sheet.getCell(5, col);
      c4.value = d.weekdayShort;
      c5.value = d.day;

      c4.font = {
        bold: true,
        size: 9,
        color: { argb: d.isWeekend ? 'FF881337' : 'FF475569' },
      };
      c5.font = {
        bold: true,
        size: 10,
        color: { argb: d.isWeekend ? 'FF881337' : 'FF0F172A' },
      };

      const bgColor = d.isWeekend ? 'FFFCE7F3' : 'FFF1F5F9';
      c4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      c5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
      c4.alignment = { vertical: 'middle', horizontal: 'center' };
      c5.alignment = { vertical: 'middle', horizontal: 'center' };
      c4.border = THIN_BORDER;
      c5.border = THIN_BORDER;
      sheet.getColumn(col).width = 8;
    });

    // TOTAL PAGADO header
    sheet.mergeCells(4, totalPaidCol, 5, totalPaidCol);
    const tpHead = sheet.getCell(4, totalPaidCol);
    tpHead.value = 'TOTAL PAGADO';
    tpHead.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    tpHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    tpHead.alignment = { vertical: 'middle', horizontal: 'right' };
    tpHead.border = THIN_BORDER;
    sheet.getCell(5, totalPaidCol).border = THIN_BORDER;
    sheet.getColumn(totalPaidCol).width = 16;

    // Student Rows
    const incomeStartRow = 6;
    const students = ledger.students;
    const incomeSummary = getMonthlyIncomeSummary(students, daysInMonth);
    const firstDayLetter = getColLetter(firstDayCol);
    const lastDayLetter = getColLetter(lastDayCol);
    const totalPaidLetter = getColLetter(totalPaidCol);

    students.forEach((stu, idx) => {
      const rNum = incomeStartRow + idx;
      const row = sheet.getRow(rNum);
      row.height = 20;
      const isEven = idx % 2 === 1;
      const rowFill = isEven ? 'FFF8FAFC' : 'FFFFFFFF';

      const totalPaid = getStudentTotalPaid(stu, daysInMonth);
      const debt = getStudentDebt(stu, daysInMonth);

      const stuBranch = sanitizeBranchId(stu.branch);
      const stuReceipts = movements
        .filter(
          (mv) =>
            mv.type === 'INGRESO' &&
            mv.modality === modality &&
            mv.year === year &&
            mv.monthIndex === monthIndex &&
            sanitizeBranchId(mv.branch) === stuBranch &&
            ((mv.studentId && mv.studentId === stu.id) ||
              mv.subject.trim().toLowerCase() === stu.fullName.trim().toLowerCase())
        )
        .map((mv) => (mv.receiptNumber ?? '').trim())
        .filter((r) => r.length > 0);
      const boletaSummary =
        stuReceipts.length > 0 ? stuReceipts.join(', ') : stu.boleta;

      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(2).value = boletaSummary;
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };

      row.getCell(3).value =
        branchFilter === 'ALL' && stu.branch
          ? `${stu.fullName} [${getBranchShortLabel(stu.branch)}]`
          : stu.fullName;
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'left' };

      row.getCell(4).value = stu.pension;
      row.getCell(4).numFmt = SOLES_FORMAT;
      row.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };

      row.getCell(5).value = {
        formula: `MAX(0, D${rNum}-${totalPaidLetter}${rNum})`,
        result: debt,
      };
      row.getCell(5).numFmt = SOLES_FORMAT;
      row.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(5).font = {
        bold: true,
        color: { argb: debt > 0 ? 'FFBE123C' : 'FF15803D' },
      };

      for (let c = 1; c <= 5; c++) {
        row.getCell(c).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: rowFill },
        };
        row.getCell(c).border = THIN_BORDER;
      }

      days.forEach((d, dIdx) => {
        const col = firstDayCol + dIdx;
        const cell = row.getCell(col);
        const val = stu.dailyPayments[d.day] || 0;
        cell.value = val > 0 ? val : null;
        cell.numFmt = '#,##0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: d.isWeekend ? 'FFFDF2F8' : rowFill },
        };
        cell.border = THIN_BORDER;
      });

      const tpCell = row.getCell(totalPaidCol);
      tpCell.value = {
        formula: `SUM(${firstDayLetter}${rNum}:${lastDayLetter}${rNum})`,
        result: totalPaid,
      };
      tpCell.numFmt = SOLES_FORMAT;
      tpCell.font = { bold: true };
      tpCell.alignment = { vertical: 'middle', horizontal: 'right' };
      tpCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' },
      };
      tpCell.border = THIN_BORDER;
    });

    // INGRESOS DIARIOS Footer Row
    const incomeFooterRowNum = incomeStartRow + students.length;
    const incFooterRow = sheet.getRow(incomeFooterRowNum);
    incFooterRow.height = 22;

    sheet.mergeCells(incomeFooterRowNum, 1, incomeFooterRowNum, 3);
    incFooterRow.getCell(1).value = 'INGRESOS DIARIOS';
    incFooterRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const hasStudents = students.length > 0;
    const incEndDataRow = incomeFooterRowNum - 1;

    incFooterRow.getCell(4).value = hasStudents
      ? {
          formula: `SUM(D${incomeStartRow}:D${incEndDataRow})`,
          result: incomeSummary.totalPensionExpected,
        }
      : 0;
    incFooterRow.getCell(4).numFmt = SOLES_FORMAT;

    incFooterRow.getCell(5).value = hasStudents
      ? {
          formula: `SUM(E${incomeStartRow}:E${incEndDataRow})`,
          result: incomeSummary.totalDebt,
        }
      : 0;
    incFooterRow.getCell(5).numFmt = SOLES_FORMAT;

    for (let c = 1; c <= 5; c++) {
      const cell = incFooterRow.getCell(c);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      cell.border = THIN_BORDER;
    }

    days.forEach((d, dIdx) => {
      const col = firstDayCol + dIdx;
      const colL = getColLetter(col);
      const cell = incFooterRow.getCell(col);
      cell.value = hasStudents
        ? {
            formula: `SUM(${colL}${incomeStartRow}:${colL}${incEndDataRow})`,
            result: incomeSummary.dailyTotals[d.day] || 0,
          }
        : 0;
      cell.numFmt = '#,##0.00';
      cell.font = { bold: true, color: { argb: 'FF6EE7B7' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: d.isWeekend ? 'FF4C0519' : 'FF0F172A' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
      cell.border = THIN_BORDER;
    });

    const incGrandCell = incFooterRow.getCell(totalPaidCol);
    incGrandCell.value = hasStudents
      ? {
          formula: `SUM(${totalPaidLetter}${incomeStartRow}:${totalPaidLetter}${incEndDataRow})`,
          result: incomeSummary.totalPaid,
        }
      : 0;
    incGrandCell.numFmt = SOLES_FORMAT;
    incGrandCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    incGrandCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
    incGrandCell.alignment = { vertical: 'middle', horizontal: 'right' };
    incGrandCell.border = THIN_BORDER;

    // Expenses Section
    const expSectionRow = incomeFooterRowNum + 3;
    const expLastCol = 2 + daysInMonth + 1;
    const expLastColLetter = getColLetter(expLastCol);

    sheet.mergeCells(`A${expSectionRow}:${expLastColLetter}${expSectionRow}`);
    const expBanner = sheet.getCell(`A${expSectionRow}`);
    expBanner.value = `EGRESOS MES DE ${monthName} (${year})`;
    expBanner.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF881337' } };
    expBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFE4E6' } };
    sheet.getRow(expSectionRow).height = 22;

    const expHeadRow1 = expSectionRow + 1;
    const expHeadRow2 = expSectionRow + 2;
    sheet.getRow(expHeadRow1).height = 18;
    sheet.getRow(expHeadRow2).height = 20;

    sheet.mergeCells(expHeadRow1, 1, expHeadRow2, 1);
    sheet.getCell(expHeadRow1, 1).value = 'ITEM';
    sheet.getCell(expHeadRow1, 1).alignment = { vertical: 'middle', horizontal: 'center' };

    sheet.mergeCells(expHeadRow1, 2, expHeadRow2, 3);
    sheet.getCell(expHeadRow1, 2).value = 'CONCEPTO / DESCRIPCIÓN DEL GASTO';
    sheet.getCell(expHeadRow1, 2).alignment = { vertical: 'middle', horizontal: 'left' };

    for (let c = 1; c <= 3; c++) {
      sheet.getCell(expHeadRow1, c).font = { bold: true, size: 10, color: { argb: 'FF1E293B' } };
      sheet.getCell(expHeadRow1, c).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF1F5F9' },
      };
      sheet.getCell(expHeadRow1, c).border = THIN_BORDER;
      sheet.getCell(expHeadRow2, c).border = THIN_BORDER;
    }

    const expFirstDayCol = 4; // Align expenses daily columns cleanly from D
    const expLastDayCol = expFirstDayCol + daysInMonth - 1;
    const expTotalCol = expLastDayCol + 1;
    const expFirstDayLetter = getColLetter(expFirstDayCol);
    const expLastDayLetter = getColLetter(expLastDayCol);
    const expTotalLetter = getColLetter(expTotalCol);

    days.forEach((d, idx) => {
      const col = expFirstDayCol + idx;
      const c1 = sheet.getCell(expHeadRow1, col);
      const c2 = sheet.getCell(expHeadRow2, col);
      c1.value = d.weekdayShort;
      c2.value = d.day;
      const bg = d.isWeekend ? 'FFFCE7F3' : 'FFF1F5F9';
      c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c1.font = { bold: true, size: 9, color: { argb: d.isWeekend ? 'FF881337' : 'FF475569' } };
      c2.font = { bold: true, size: 10, color: { argb: d.isWeekend ? 'FF881337' : 'FF0F172A' } };
      c1.alignment = { vertical: 'middle', horizontal: 'center' };
      c2.alignment = { vertical: 'middle', horizontal: 'center' };
      c1.border = THIN_BORDER;
      c2.border = THIN_BORDER;
    });

    sheet.mergeCells(expHeadRow1, expTotalCol, expHeadRow2, expTotalCol);
    const expTotalHead = sheet.getCell(expHeadRow1, expTotalCol);
    expTotalHead.value = 'TOTAL';
    expTotalHead.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    expTotalHead.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF881337' } };
    expTotalHead.alignment = { vertical: 'middle', horizontal: 'right' };
    expTotalHead.border = THIN_BORDER;
    sheet.getCell(expHeadRow2, expTotalCol).border = THIN_BORDER;

    const expStartRow = expHeadRow2 + 1;
    const expenses = ledger.expenses;
    const expSummary = getMonthlyExpenseSummary(expenses, daysInMonth);

    expenses.forEach((exp, idx) => {
      const rNum = expStartRow + idx;
      const row = sheet.getRow(rNum);
      row.height = 20;
      const rowFill = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      const rowTotal = getExpenseRowTotal(exp, daysInMonth);

      row.getCell(1).value = idx + 1;
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

      sheet.mergeCells(rNum, 2, rNum, 3);
      row.getCell(2).value =
        branchFilter === 'ALL' && exp.branch
          ? `${exp.concept} [${getBranchShortLabel(exp.branch)}]`
          : exp.concept;
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };

      for (let c = 1; c <= 3; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFill } };
        row.getCell(c).border = THIN_BORDER;
      }

      days.forEach((d, dIdx) => {
        const col = expFirstDayCol + dIdx;
        const cell = row.getCell(col);
        const val = exp.dailyAmounts[d.day] || 0;
        cell.value = val > 0 ? val : null;
        cell.numFmt = '#,##0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: d.isWeekend ? 'FFFDF2F8' : rowFill },
        };
        cell.border = THIN_BORDER;
      });

      const tCell = row.getCell(expTotalCol);
      tCell.value = {
        formula: `SUM(${expFirstDayLetter}${rNum}:${expLastDayLetter}${rNum})`,
        result: rowTotal,
      };
      tCell.numFmt = SOLES_FORMAT;
      tCell.font = { bold: true, color: { argb: 'FF881337' } };
      tCell.alignment = { vertical: 'middle', horizontal: 'right' };
      tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      tCell.border = THIN_BORDER;
    });

    // EGRESOS DIARIOS Footer Row
    const expFooterRowNum = expStartRow + expenses.length;
    const expFooterRow = sheet.getRow(expFooterRowNum);
    expFooterRow.height = 22;

    sheet.mergeCells(expFooterRowNum, 1, expFooterRowNum, 3);
    expFooterRow.getCell(1).value = 'EGRESOS DIARIOS';
    expFooterRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    const hasExpenses = expenses.length > 0;
    const expEndDataRow = expFooterRowNum - 1;

    for (let c = 1; c <= 3; c++) {
      expFooterRow.getCell(c).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      expFooterRow.getCell(c).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' },
      };
      expFooterRow.getCell(c).border = THIN_BORDER;
    }

    days.forEach((d, dIdx) => {
      const col = expFirstDayCol + dIdx;
      const colL = getColLetter(col);
      const cell = expFooterRow.getCell(col);
      cell.value = hasExpenses
        ? {
            formula: `SUM(${colL}${expStartRow}:${colL}${expEndDataRow})`,
            result: expSummary.dailyTotals[d.day] || 0,
          }
        : 0;
      cell.numFmt = '#,##0.00';
      cell.font = { bold: true, color: { argb: 'FFFDA4AF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: d.isWeekend ? 'FF4C0519' : 'FF1E293B' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
      cell.border = THIN_BORDER;
    });

    const expGrandCell = expFooterRow.getCell(expTotalCol);
    expGrandCell.value = hasExpenses
      ? {
          formula: `SUM(${expTotalLetter}${expStartRow}:${expTotalLetter}${expEndDataRow})`,
          result: expSummary.totalExpenses,
        }
      : 0;
    expGrandCell.numFmt = SOLES_FORMAT;
    expGrandCell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    expGrandCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9F1239' } };
    expGrandCell.alignment = { vertical: 'middle', horizontal: 'right' };
    expGrandCell.border = THIN_BORDER;
  }

  // Final Sheet: INGRESOS Y EGRESOS TOTAL
  const totalSheet = workbook.addWorksheet('INGRESOS Y EGRESOS TOTAL');
  applySheetTitleBanner(
    totalSheet,
    'G',
    `CLUB DE VOLEIBOL DE ALTO RENDIMIENTO [${modality} · ${branchTitle}] - RESUMEN ANUAL ${year}`,
    'FF1E3A8A',
    logoImageId,
    logoSize
  );

  const headers = [
    { title: 'MES', width: 16, align: 'left' as const },
    { title: 'ALUMNOS', width: 12, align: 'right' as const },
    { title: 'PENSIONES PACTADAS', width: 22, align: 'right' as const },
    { title: 'TOTAL INGRESOS', width: 20, align: 'right' as const },
    { title: 'POR COBRAR (ADEUDA)', width: 22, align: 'right' as const },
    { title: 'TOTAL EGRESOS', width: 20, align: 'right' as const },
    { title: 'SALDO NETO', width: 20, align: 'right' as const },
  ];

  const headRow = totalSheet.getRow(3);
  headRow.height = 24;
  headers.forEach((h, i) => {
    const col = i + 1;
    const cell = headRow.getCell(col);
    cell.value = h.title;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: h.align };
    cell.border = THIN_BORDER;
    totalSheet.getColumn(col).width = h.width;
  });

  const annual = getAnnualSummary(yearData, year);
  annual.rows.forEach((r, idx) => {
    const rNum = 4 + idx;
    const row = totalSheet.getRow(rNum);
    row.height = 20;
    const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

    row.getCell(1).value = r.monthName;
    row.getCell(1).font = { bold: true };
    row.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

    row.getCell(2).value = r.studentCount;
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };

    row.getCell(3).value = r.totalExpected;
    row.getCell(3).numFmt = SOLES_FORMAT;

    row.getCell(4).value = r.totalIncome;
    row.getCell(4).numFmt = SOLES_FORMAT;
    row.getCell(4).font = { bold: true, color: { argb: 'FF047857' } };

    row.getCell(5).value = r.totalDebt;
    row.getCell(5).numFmt = SOLES_FORMAT;

    row.getCell(6).value = r.totalExpenses;
    row.getCell(6).numFmt = SOLES_FORMAT;
    row.getCell(6).font = { bold: true, color: { argb: 'FFBE123C' } };

    row.getCell(7).value = {
      formula: `D${rNum}-F${rNum}`,
      result: r.netBalance,
    };
    row.getCell(7).numFmt = SOLES_FORMAT;
    row.getCell(7).font = {
      bold: true,
      color: { argb: r.netBalance >= 0 ? 'FF1E3A8A' : 'FFBE123C' },
    };

    for (let c = 1; c <= 7; c++) {
      row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      row.getCell(c).border = THIN_BORDER;
    }
  });

  const grandRow = totalSheet.getRow(16);
  grandRow.height = 24;
  grandRow.getCell(1).value = `TOTAL ANUAL ${year}`;
  grandRow.getCell(2).value = '';
  grandRow.getCell(3).value = { formula: 'SUM(C4:C15)', result: annual.totalExpected };
  grandRow.getCell(4).value = { formula: 'SUM(D4:D15)', result: annual.totalIncome };
  grandRow.getCell(5).value = { formula: 'SUM(E4:E15)', result: annual.totalDebt };
  grandRow.getCell(6).value = { formula: 'SUM(F4:F15)', result: annual.totalExpenses };
  grandRow.getCell(7).value = { formula: 'D16-F16', result: annual.totalNetBalance };

  for (let c = 1; c <= 7; c++) {
    const cell = grandRow.getCell(c);
    if (c >= 3) cell.numFmt = SOLES_FORMAT;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: c === 7 ? 'FF1E3A8A' : 'FF0F172A' },
    };
    cell.border = THIN_BORDER;
  }

  // Additional Sheet: Historial_Movimientos
  const historySheet = workbook.addWorksheet('Historial_Movimientos');
  applySheetTitleBanner(
    historySheet,
    'J',
    `CLUB DE VOLEIBOL DE ALTO RENDIMIENTO [${modality} · ${branchTitle}] - HISTORIAL DE MOVIMIENTOS (${year})`,
    'FF0F172A',
    logoImageId,
    logoSize
  );

  const historyHeaders = [
    { title: 'FECHA', width: 14, align: 'center' as const },
    { title: 'HORA EXACTA', width: 14, align: 'center' as const },
    { title: 'SEDE', width: 18, align: 'center' as const },
    { title: 'TIPO', width: 12, align: 'center' as const },
    { title: 'MODALIDAD', width: 15, align: 'center' as const },
    { title: 'MÉTODO DE PAGO', width: 18, align: 'center' as const },
    { title: 'N° DE BOLETA', width: 18, align: 'left' as const },
    { title: 'ALUMNO O CONCEPTO', width: 34, align: 'left' as const },
    { title: 'REGISTRADO POR', width: 22, align: 'left' as const },
    { title: 'MONTO (S/)', width: 16, align: 'right' as const },
  ];

  const hHeadRow = historySheet.getRow(3);
  hHeadRow.height = 24;
  historyHeaders.forEach((h, i) => {
    const col = i + 1;
    const cell = hHeadRow.getCell(col);
    cell.value = h.title;
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: h.align };
    cell.border = THIN_BORDER;
    historySheet.getColumn(col).width = h.width;
  });

  const scopedMovements = movements
    .filter(
      (m) =>
        m.modality === modality &&
        m.year === year &&
        (branchFilter === 'ALL' || sanitizeBranchId(m.branch) === branchFilter)
    )
    .sort((a, b) => b.recordedAtMs - a.recordedAtMs);

  let totalHistoryIncome = 0;
  let totalHistoryExpense = 0;

  if (scopedMovements.length === 0) {
    historySheet.mergeCells('A4:J4');
    const emptyCell = historySheet.getCell('A4');
    emptyCell.value = `Sin movimientos registrados para ${modality} (${branchTitle}) en ${year}.`;
    emptyCell.font = { italic: true, size: 10, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    historySheet.getRow(4).height = 24;
  } else {
    scopedMovements.forEach((mov, idx) => {
      const rNum = 4 + idx;
      const row = historySheet.getRow(rNum);
      row.height = 20;
      const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      const isIncome = mov.type === 'INGRESO';

      if (isIncome) totalHistoryIncome += mov.amount;
      else totalHistoryExpense += mov.amount;

      row.getCell(1).value = mov.dateLabel;
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(2).value = mov.timeLabel;
      row.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(3).value = getBranchShortLabel(mov.branch);
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(4).value = isIncome ? 'Ingreso' : 'Egreso';
      row.getCell(4).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(4).font = {
        bold: true,
        color: { argb: isIncome ? 'FF047857' : 'FFBE123C' },
      };

      row.getCell(5).value = mov.modality;
      row.getCell(5).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(6).value = mov.paymentMethod || '—';
      row.getCell(6).alignment = { vertical: 'middle', horizontal: 'center' };

      row.getCell(7).value = mov.receiptNumber || '';
      row.getCell(7).alignment = { vertical: 'middle', horizontal: 'left' };

      row.getCell(8).value = mov.subject;
      row.getCell(8).alignment = { vertical: 'middle', horizontal: 'left' };

      row.getCell(9).value = mov.recordedBy || '—';
      row.getCell(9).alignment = { vertical: 'middle', horizontal: 'left' };

      row.getCell(10).value = mov.amount;
      row.getCell(10).numFmt = SOLES_FORMAT;
      row.getCell(10).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(10).font = {
        bold: true,
        color: { argb: isIncome ? 'FF047857' : 'FFBE123C' },
      };

      for (let c = 1; c <= 10; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        row.getCell(c).border = THIN_BORDER;
      }
    });

    const summaryStart = 4 + scopedMovements.length + 1;
    const lastDataRow = 3 + scopedMovements.length;

    const incRow = historySheet.getRow(summaryStart);
    incRow.height = 22;
    historySheet.mergeCells(summaryStart, 1, summaryStart, 9);
    incRow.getCell(1).value = 'TOTAL INGRESOS EN HISTORIAL';
    incRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };
    incRow.getCell(10).value = {
      formula: `SUMIF(D4:D${lastDataRow},"Ingreso",J4:J${lastDataRow})`,
      result: totalHistoryIncome,
    };
    incRow.getCell(10).numFmt = SOLES_FORMAT;
    for (let c = 1; c <= 10; c++) {
      incRow.getCell(c).font = { bold: true, color: { argb: 'FF047857' } };
      incRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      incRow.getCell(c).border = THIN_BORDER;
    }

    const expRow = historySheet.getRow(summaryStart + 1);
    expRow.height = 22;
    historySheet.mergeCells(summaryStart + 1, 1, summaryStart + 1, 9);
    expRow.getCell(1).value = 'TOTAL EGRESOS EN HISTORIAL';
    expRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };
    expRow.getCell(10).value = {
      formula: `SUMIF(D4:D${lastDataRow},"Egreso",J4:J${lastDataRow})`,
      result: totalHistoryExpense,
    };
    expRow.getCell(10).numFmt = SOLES_FORMAT;
    for (let c = 1; c <= 10; c++) {
      expRow.getCell(c).font = { bold: true, color: { argb: 'FFBE123C' } };
      expRow.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } };
      expRow.getCell(c).border = THIN_BORDER;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Club_Voleibol_Alto_Rendimiento_${getBranchFilterSlug(branchFilter)}_${modality}_${year}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
