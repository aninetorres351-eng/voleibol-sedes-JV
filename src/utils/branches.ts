import type { BranchFilter, BranchId } from '../types/club';

export const BRANCH_IDS: readonly BranchId[] = [
  'SAN_MIGUEL',
  'REBAZA_ACOSTA',
  'HUAYCAN',
] as const;

export const DEFAULT_BRANCH: BranchId = 'SAN_MIGUEL';

export const BRANCH_LABELS: Record<BranchId, string> = {
  SAN_MIGUEL: 'Sede San Miguel',
  REBAZA_ACOSTA: 'Sede Rebaza Acosta',
  HUAYCAN: 'Sede Huaycán',
};

export const BRANCH_SHORT_LABELS: Record<BranchId, string> = {
  SAN_MIGUEL: 'San Miguel',
  REBAZA_ACOSTA: 'Rebaza Acosta',
  HUAYCAN: 'Huaycán',
};

export const BRANCH_SLUGS: Record<BranchId, string> = {
  SAN_MIGUEL: 'Sede_San_Miguel',
  REBAZA_ACOSTA: 'Sede_Rebaza_Acosta',
  HUAYCAN: 'Sede_Huaycan',
};

export function sanitizeBranchId(raw: unknown): BranchId {
  if (raw === 'SAN_MIGUEL' || raw === 'REBAZA_ACOSTA' || raw === 'HUAYCAN') {
    return raw;
  }
  return DEFAULT_BRANCH;
}

export function sanitizeBranchFilter(raw: unknown): BranchFilter {
  if (raw === 'ALL') return 'ALL';
  return sanitizeBranchId(raw);
}

export function getBranchLabel(branch?: BranchId): string {
  return BRANCH_LABELS[sanitizeBranchId(branch)];
}

export function getBranchShortLabel(branch?: BranchId): string {
  return BRANCH_SHORT_LABELS[sanitizeBranchId(branch)];
}

export function getBranchFilterLabel(filter: BranchFilter): string {
  if (filter === 'ALL') {
    return 'Todas las Sedes (Consolidado Admin)';
  }
  return BRANCH_LABELS[filter];
}

export function getBranchFilterSlug(filter: BranchFilter): string {
  if (filter === 'ALL') {
    return 'Todas_las_Sedes_Consolidado';
  }
  return BRANCH_SLUGS[filter];
}

export const JV_CLUB_LOGO_PATH = '/assets/aistudio/jv-_c228b888.jpeg';
export const REBAZA_ACOSTA_LOGO_PATH = '/assets/aistudio/rebaza_273db809.jpeg';

export const BRANCH_LOGOS: Record<BranchId, string> = {
  SAN_MIGUEL: JV_CLUB_LOGO_PATH,
  REBAZA_ACOSTA: REBAZA_ACOSTA_LOGO_PATH,
  HUAYCAN: JV_CLUB_LOGO_PATH,
};

export function getBranchLogo(branch?: BranchFilter): string {
  if (!branch || branch === 'ALL') return JV_CLUB_LOGO_PATH;
  return BRANCH_LOGOS[branch] ?? JV_CLUB_LOGO_PATH;
}

export function getBranchBadgeClasses(branch?: BranchId): string {
  const b = sanitizeBranchId(branch);
  if (b === 'SAN_MIGUEL') {
    return 'bg-sky-50 text-sky-900 border-sky-200';
  }
  if (b === 'REBAZA_ACOSTA') {
    return 'bg-violet-50 text-violet-900 border-violet-200';
  }
  return 'bg-teal-50 text-teal-900 border-teal-200';
}
