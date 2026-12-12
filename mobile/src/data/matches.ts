import { comparableGpa } from './fitScore';
import { schoolSizeFromEnrollment } from './format';
import { ADJACENT_REGIONS, stateName } from './regions';
import { programMatchesAthlete, wantsLevel } from './sports';
import {
  DIVISIONS,
  REGIONS,
  type Division,
  type PlayerProfile,
  type Program,
  type Region,
  type SchoolSize,
} from './types';

/**
 * A short match score for the Best fits list.
 *
 * It averages only the comparisons that have data: region, a division the
 * player asked for, campus size when enrollment is published and they have a
 * preference, and academics when both sides share a number. Missing pieces
 * are left out. They are not scored as zero.
 *
 * The swipe deck still uses the six-part fit score. This one is the plain
 * explanation on the list.
 */
export const MATCH_SCORE_NOTE =
  'Best fit averages only what we can compare: your region, a division you asked for, campus size when you have a preference and the school publishes enrollment, and academics when both sides have a number. Anything missing is left out.';

export type AcademicBand = 'strong' | 'fit' | 'stretch';

export type AcademicFilter = 'any' | AcademicBand | 'in-range';

export type MatchSort = 'fit' | 'name' | 'division';

export type MatchFilters = {
  divisions: Division[];
  regions: Region[];
  states: string[];
  sizes: SchoolSize[];
  academic: AcademicFilter;
};

export type MatchRead = {
  score: number;
  reasons: string[];
  academic: AcademicBand | null;
  size: SchoolSize | null;
};

export const EMPTY_MATCH_FILTERS: MatchFilters = {
  divisions: [],
  regions: [],
  states: [],
  sizes: [],
  academic: 'any',
};

const DIVISION_RANK: Record<Division, number> = {
  'NCAA D1': 0,
  'NCAA D2': 1,
  'NCAA D3': 2,
  NAIA: 3,
  NJCAA: 4,
};

const SIZE_ORDER: SchoolSize[] = ['small', 'medium', 'large'];

export function divisionShort(division: Division): string {
  if (division === 'NCAA D1') return 'D1';
  if (division === 'NCAA D2') return 'D2';
  if (division === 'NCAA D3') return 'D3';
  if (division === 'NJCAA') return 'JUCO';
  return 'NAIA';
}

export function reasonLine(read: MatchRead): string {
  return read.reasons.join(' · ');
}

function bandFromGap(player: number, school: number, strongSlack: number, fitSlack: number): AcademicBand {
  if (player + 0.0001 >= school - strongSlack) return 'strong';
  if (player + 0.0001 >= school - fitSlack) return 'fit';
  return 'stretch';
}

/**
 * GPA only when the school publishes a typical GPA.
 * SAT or ACT only when both the player and the school have that test.
 * No conversion between GPA and a test score.
 * When more than one pair exists, the weaker one is kept.
 */
export function academicBand(profile: PlayerProfile, program: Program): AcademicBand | null {
  const bands: AcademicBand[] = [];
  if (profile.gpa != null && program.academics.avgGpa != null) {
    bands.push(bandFromGap(comparableGpa(profile.gpa, profile.gpaWeighted), program.academics.avgGpa, 0.15, 0.45));
  }
  if (profile.sat != null && program.academics.avgSat != null) {
    bands.push(bandFromGap(profile.sat, program.academics.avgSat, 40, 120));
  }
  if (profile.act != null && program.academics.avgAct != null) {
    bands.push(bandFromGap(profile.act, program.academics.avgAct, 1, 3));
  }
  if (bands.length === 0) return null;
  const rank: Record<AcademicBand, number> = { stretch: 0, fit: 1, strong: 2 };
  return bands.reduce((weaker, next) => (rank[next] < rank[weaker] ? next : weaker));
}

function academicLabel(band: AcademicBand): string {
  if (band === 'strong') return 'strong academic fit';
  if (band === 'fit') return 'academic fit';
  return 'academic stretch';
}

export function readMatch(profile: PlayerProfile, program: Program): MatchRead {
  const parts: number[] = [];
  const reasons: string[] = [];
  const region = scoreRegion(profile, program);
  parts.push(region.points);
  if (region.label) reasons.push(region.label);

  const askedForLevel = !profile.openToAllLevels && profile.levels.length > 0;
  if (askedForLevel) parts.push(wantsLevel(profile, program) ? 100 : 30);
  reasons.push(divisionShort(program.division));

  const size = sizeFromProgram(program);
  if (profile.schoolSizePreference !== 'any' && size) {
    if (profile.schoolSizePreference === size) {
      parts.push(100);
      reasons.push(`${size} campus`);
    } else {
      const wanted = SIZE_ORDER.indexOf(profile.schoolSizePreference);
      const actual = SIZE_ORDER.indexOf(size);
      parts.push(Math.abs(wanted - actual) === 1 ? 55 : 25);
    }
  }

  const academic = academicBand(profile, program);
  if (academic) {
    parts.push(academic === 'strong' ? 100 : academic === 'fit' ? 70 : 35);
    reasons.push(academicLabel(academic));
  }

  const score = parts.length === 0 ? 0 : Math.round(parts.reduce((sum, part) => sum + part, 0) / parts.length);
  return { score, reasons, academic, size };
}

function scoreRegion(profile: PlayerProfile, program: Program): { points: number; label: string | null } {
  if (profile.homeState && program.state === profile.homeState) return { points: 100, label: 'Your state' };
  if (profile.preferredRegions.includes(program.region)) return { points: 92, label: 'Your region' };
  const adjacent = profile.preferredRegions.some((region) => ADJACENT_REGIONS[region].includes(program.region));
  if (adjacent) return { points: 58, label: 'Nearby region' };
  return { points: 22, label: null };
}

export function passesFilters(profile: PlayerProfile, program: Program, filters: MatchFilters): boolean {
  if (filters.divisions.length > 0 && !filters.divisions.includes(program.division)) return false;
  if (filters.regions.length > 0 && !filters.regions.includes(program.region)) return false;
  if (filters.states.length > 0 && !filters.states.includes(program.state)) return false;
  if (filters.sizes.length > 0) {
    const size = sizeFromProgram(program);
    if (!size || !filters.sizes.includes(size)) return false;
  }
  if (filters.academic !== 'any') {
    const band = academicBand(profile, program);
    if (!band) return false;
    if (filters.academic === 'in-range') {
      if (band === 'stretch') return false;
    } else if (band !== filters.academic) return false;
  }
  return true;
}

export function activeFilterCount(filters: MatchFilters): number {
  return (
    filters.divisions.length +
    filters.regions.length +
    filters.states.length +
    filters.sizes.length +
    (filters.academic === 'any' ? 0 : 1)
  );
}

export type CatalogOptions = {
  divisions: Division[];
  regions: Region[];
  states: string[];
  hasSize: boolean;
  missingSize: boolean;
  academicReady: boolean;
};

/**
 * Filter choices are limited to programs at her profile levels. An empty Discover
 * filter does not override those levels. Tapping a chip only narrows further.
 * Open to all leaves the full catalog available.
 */
export function catalogOptions(programs: Program[], profile: PlayerProfile): CatalogOptions {
  const mine = programs.filter((program) => programMatchesAthlete(program, profile) && wantsLevel(profile, program));
  return {
    divisions: DIVISIONS.filter((division) => mine.some((program) => program.division === division)),
    regions: REGIONS.filter((region) => mine.some((program) => program.region === region)),
    states: [...new Set(mine.map((program) => program.state))].sort((left, right) =>
      stateName(left).localeCompare(stateName(right)),
    ),
    hasSize: mine.some((program) => sizeFromProgram(program) != null),
    missingSize: mine.some((program) => sizeFromProgram(program) == null),
    academicReady: mine.some((program) => academicBand(profile, program) != null),
  };
}

/** Shown when a typical GPA is not in the catalog, or the player has nothing to compare. */
export function academicNote(programs: Program[], profile: PlayerProfile): string | null {
  const mine = programs.filter((program) => programMatchesAthlete(program, profile));
  const schoolGpa = mine.some((program) => program.academics.avgGpa != null);
  const schoolTest = mine.some((program) => program.academics.avgSat != null || program.academics.avgAct != null);
  const playerTest = profile.sat != null || profile.act != null;
  if (schoolGpa && (profile.gpa != null || playerTest)) return null;
  if (!schoolGpa && !schoolTest) {
    return 'These programs don’t publish a GPA or test averages, so academic fit stays off.';
  }
  if (!schoolGpa && !playerTest) {
    return 'This catalog doesn’t publish a typical GPA. It does have SAT and ACT averages. Add a test score on your profile to turn academic fit on. Your GPA is saved for when a school GPA is in the catalog.';
  }
  if (!schoolGpa && playerTest) {
    return 'Academic fit uses SAT or ACT where the school publishes one. A typical GPA isn’t in this catalog, so GPA isn’t compared.';
  }
  return null;
}

export function sizeNote(programs: Program[], profile: PlayerProfile): string | null {
  const mine = programs.filter((program) => programMatchesAthlete(program, profile));
  const known = mine.some((program) => sizeFromProgram(program) != null);
  const missing = mine.some((program) => sizeFromProgram(program) == null);
  if (!known) return 'Enrollment isn’t published here, so the size filter stays off.';
  const scale = 'Small is under 3,000 students, medium is 3,000–10,000, and large is 10,000 or more. That comes from enrollment.';
  if (missing) return `${scale} Schools with no enrollment number are hidden while a size is selected.`;
  return scale;
}

/** Enrollment is the only size source. Null enrollment stays unknown. */
export function sizeFromProgram(program: Pick<Program, 'schoolSize' | 'enrollment'>): SchoolSize | null {
  if (program.schoolSize) return program.schoolSize;
  if (program.enrollment == null) return null;
  return schoolSizeFromEnrollment(program.enrollment);
}

export function sortMatches<T extends { program: Program; match: MatchRead }>(rows: T[], sort: MatchSort): T[] {
  const copy = [...rows];
  copy.sort((left, right) => {
    if (sort === 'name') return left.program.schoolName.localeCompare(right.program.schoolName);
    if (sort === 'division') {
      const byDivision = DIVISION_RANK[left.program.division] - DIVISION_RANK[right.program.division];
      if (byDivision !== 0) return byDivision;
      return left.program.schoolName.localeCompare(right.program.schoolName);
    }
    if (right.match.score !== left.match.score) return right.match.score - left.match.score;
    return left.program.schoolName.localeCompare(right.program.schoolName);
  });
  return copy;
}
