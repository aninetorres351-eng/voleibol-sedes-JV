import type { DayColumnInfo, MonthIndex } from '../types/club';

export const MONTH_NAMES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SETIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
] as const;

export const MONTH_NAMES_TITLE = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Setiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const DAY_NAMES_FULL = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

export const DAY_NAMES_SHORT = [
  'Dom',
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
] as const;

export function getDaysInMonth(year: number, monthIndex: MonthIndex): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getMonthDays(year: number, monthIndex: MonthIndex): DayColumnInfo[] {
  const count = getDaysInMonth(year, monthIndex);
  const days: DayColumnInfo[] = [];

  for (let day = 1; day <= count; day++) {
    const date = new Date(year, monthIndex, day);
    const weekdayIndex = date.getDay();
    days.push({
      day,
      weekdayIndex,
      weekdayShort: DAY_NAMES_SHORT[weekdayIndex],
      weekdayFull: DAY_NAMES_FULL[weekdayIndex],
      isWeekend: weekdayIndex === 0 || weekdayIndex === 6,
    });
  }

  return days;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatSoles(value: number): string {
  const safe = Number.isFinite(value) ? roundCurrency(value) : 0;
  const absFormatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-S/ ${absFormatted}` : `S/ ${absFormatted}`;
}

export function formatCompactNumber(value: number): string {
  const safe = Number.isFinite(value) ? roundCurrency(value) : 0;
  if (safe === 0) return '';
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export const APP_START_YEAR = 2026;

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function getCurrentMonthIndex(): MonthIndex {
  return new Date().getMonth() as MonthIndex;
}

export function getAvailableYearsUpToCurrent(
  startYear: number = APP_START_YEAR
): number[] {
  const currentYear = getCurrentYear();
  const effectiveStart = Math.min(startYear, currentYear);
  const years: number[] = [];
  for (let yr = effectiveStart; yr <= currentYear; yr++) {
    years.push(yr);
  }
  return years;
}

export function clampYearToCurrent(year: number | undefined | null): number {
  const currentYear = getCurrentYear();
  if (typeof year !== 'number' || !Number.isFinite(year) || year <= 0) {
    return currentYear;
  }
  return year > currentYear ? currentYear : Math.trunc(year);
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateString(
  year: number,
  monthIndex: MonthIndex,
  day: number
): string {
  const safeMax = getDaysInMonth(year, monthIndex);
  const safeDay = Math.min(Math.max(1, Math.trunc(day)), safeMax);
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(safeDay).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function parseIsoDateString(dateStr: string): {
  year: number;
  monthIndex: MonthIndex;
  day: number;
} {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const [y, m, d] = parts;
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const monthIndex = (m - 1) as MonthIndex;
      const safeDay = Math.min(Math.max(1, d), getDaysInMonth(y, monthIndex));
      return { year: y, monthIndex, day: safeDay };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIndex: now.getMonth() as MonthIndex,
    day: now.getDate(),
  };
}

export function formatDateLabel(
  year: number,
  monthIndex: MonthIndex,
  day: number
): string {
  const dd = String(day).padStart(2, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  return `${dd}/${mm}/${year}`;
}

export function formatExactTimeLabel(date: Date = new Date()): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${minutes} ${period}`;
}
