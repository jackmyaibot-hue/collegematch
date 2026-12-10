import { isIsoDate } from './format';
import { formatHeight, splitHeight } from './height';
import { formatUsPhone, normalizeUsPhone } from './phone';
import { BIRTHDATE_MAX, BIRTHDATE_MIN } from './sports';
import type {
  AthleteGender,
  CampusLife,
  DominantSide,
  HonorsProfile,
  LeagueId,
  LevelPref,
  PlayerProfile,
  Position,
  ProgramSide,
  Region,
  SchoolSizePreference,
  Sport,
} from './types';

/**
 * First pick becomes primary. Tapping a selected spot removes it.
 * If that spot was primary, the next one takes over.
 */
export function togglePosition(
  draft: { positions: Position[]; primaryPosition: Position | null },
  position: Position,
): { positions: Position[]; primaryPosition: Position | null } {
  const has = draft.positions.includes(position);
  const positions = has ? draft.positions.filter((item) => item !== position) : [...draft.positions, position];
  let primary = draft.primaryPosition;
  if (!has && positions.length === 1) primary = position;
  if (has && primary === position) primary = positions[0] ?? null;
  if (primary && !positions.includes(primary)) primary = positions[0] ?? null;
  return { positions, primaryPosition: primary };
}

export const FIELD_ORDER: (keyof ProfileDraft)[] = [
  'sport',
  'sportSide',
  'name',
  'birthdate',
  'gender',
  'gradYear',
  'homeState',
  'positions',
  'primaryPosition',
  'clubTeam',
  'leagues',
  'otherLeague',
  'highlightVideoUrl',
  'dominantSide',
  'yearsAtLevel',
  'fortyYard',
  'shuttle',
  'vertical',
  'jerseyNumber',
  'heightFeet',
  'heightInches',
  'clubCoachName',
  'clubCoachEmail',
  'clubCoachPhone',
  'highSchoolCoachName',
  'highSchoolCoachEmail',
  'highSchoolCoachPhone',
  'gpa',
  'sat',
  'act',
  'ncaaId',
  'intendedMajors',
  'customMajor',
  'asbRole',
  'apCourses',
  'honorsCourses',
  'scholarAthlete',
  'serviceHours',
  'otherAchievement',
  'proudOf',
  'funFact',
  'levels',
  'preferredRegions',
  'schoolSizePreference',
  'budgetId',
  'parentEmail',
  'parentPhone',
];

export const BUDGET_OPTIONS = [
  { id: 'under-15', label: 'Under $15k', min: 0, max: 15000 },
  { id: '15-30', label: '$15–30k', min: 15000, max: 30000 },
  { id: '30-45', label: '$30–45k', min: 30000, max: 45000 },
  { id: '45-plus', label: '$45k and up', min: 45000, max: 70000 },
  { id: 'unsure', label: 'Not sure yet', min: 0, max: 80000 },
] as const;

export const GRAD_YEARS = [2026, 2027, 2028, 2029, 2030, 2031];

export const MAJOR_SUGGESTIONS = [
  'Biology',
  'Business',
  'Psychology',
  'Nursing',
  'Kinesiology',
  'Communications',
  'Education',
  'Computer Science',
  'Undeclared',
];

export type ProfileDraft = {
  name: string;
  birthdate: string;
  gender: AthleteGender | null;
  sport: Sport | null;
  /** Women's or men's lacrosse. Empty for every other sport. */
  sportSide: ProgramSide | null;
  gradYear: number | null;
  positions: Position[];
  primaryPosition: Position | null;
  clubTeam: string;
  leagues: LeagueId[];
  otherLeague: string;
  yearsAtLevel: string;
  fortyYard: string;
  shuttle: string;
  vertical: string;
  dominantSide: DominantSide | null;
  jerseyNumber: string;
  heightFeet: string;
  heightInches: string;
  clubCoachName: string;
  clubCoachEmail: string;
  clubCoachPhone: string;
  highSchoolCoachName: string;
  highSchoolCoachEmail: string;
  highSchoolCoachPhone: string;
  highlightVideoUrl: string;
  gpa: string;
  /** False is unweighted, the default. */
  gpaWeighted: boolean;
  sat: string;
  act: string;
  homeState: string;
  preferredRegions: Region[];
  openToAllLevels: boolean;
  levels: LevelPref[];
  campusLife: CampusLife[];
  schoolSizePreference: SchoolSizePreference | null;
  intendedMajors: string[];
  /** Typed into "add your own" and merged when it is long enough to keep. */
  customMajor: string;
  asb: boolean;
  asbRole: string;
  valedictorian: boolean;
  salutatorian: boolean;
  honorRoll: boolean;
  nationalHonorSociety: boolean;
  apCourses: string;
  honorsCourses: string;
  teamCaptain: boolean;
  scholarAthlete: string;
  serviceHours: string;
  otherAchievement: string;
  proudOf: string;
  funFact: string;
  budgetId: string | null;
  parentEmail: string;
  parentPhone: string;
  ncaaId: string;
};

export type FieldErrors = Partial<Record<keyof ProfileDraft, string>>;

export function emptyDraft(): ProfileDraft {
  return {
    name: '',
    birthdate: '',
    gender: null,
    sport: null,
    sportSide: null,
    gradYear: null,
    positions: [],
    primaryPosition: null,
    clubTeam: '',
    leagues: [],
    otherLeague: '',
    yearsAtLevel: '',
    fortyYard: '',
    shuttle: '',
    vertical: '',
    dominantSide: null,
    jerseyNumber: '',
    heightFeet: '',
    heightInches: '',
    clubCoachName: '',
    clubCoachEmail: '',
    clubCoachPhone: '',
    highSchoolCoachName: '',
    highSchoolCoachEmail: '',
    highSchoolCoachPhone: '',
    highlightVideoUrl: '',
    gpa: '',
    gpaWeighted: false,
    sat: '',
    act: '',
    homeState: '',
    preferredRegions: [],
    openToAllLevels: false,
    levels: [],
    campusLife: [],
    schoolSizePreference: null,
    intendedMajors: [],
    customMajor: '',
    asb: false,
    asbRole: '',
    valedictorian: false,
    salutatorian: false,
    honorRoll: false,
    nationalHonorSociety: false,
    apCourses: '',
    honorsCourses: '',
    teamCaptain: false,
    scholarAthlete: '',
    serviceHours: '',
    otherAchievement: '',
    proudOf: '',
    funFact: '',
    budgetId: null,
    parentEmail: '',
    parentPhone: '',
    ncaaId: '',
  };
}

export function draftFromProfile(profile: PlayerProfile): ProfileDraft {
  return {
    name: profile.name,
    birthdate: profile.birthdate,
    gender: profile.gender,
    sport: profile.sport,
    sportSide: profile.sport === 'lacrosse' ? (profile.sportSide ?? (profile.gender === 'male' ? 'men' : 'women')) : null,
    gradYear: profile.gradYear,
    positions: [...profile.positions],
    primaryPosition: profile.primaryPosition,
    clubTeam: profile.clubTeam,
    leagues: [...profile.leagues],
    otherLeague: profile.otherLeague ?? '',
    yearsAtLevel: String(profile.stats.yearsAtLevel ?? 0),
    fortyYard: profile.stats.fortyYard == null ? '' : String(profile.stats.fortyYard),
    shuttle: profile.stats.shuttle == null ? '' : String(profile.stats.shuttle),
    vertical: profile.stats.vertical == null ? '' : String(profile.stats.vertical),
    dominantSide: profile.stats.dominantSide ?? null,
    jerseyNumber: profile.stats.jerseyNumber == null ? '' : String(profile.stats.jerseyNumber),
    heightFeet: splitHeight(profile.stats.height ?? '').feet,
    heightInches: splitHeight(profile.stats.height ?? '').inches,
    clubCoachName: profile.stats.clubCoach?.name ?? '',
    clubCoachEmail: profile.stats.clubCoach?.email ?? '',
    clubCoachPhone: profile.stats.clubCoach?.phone ?? '',
    highSchoolCoachName: profile.stats.highSchoolCoach?.name ?? '',
    highSchoolCoachEmail: profile.stats.highSchoolCoach?.email ?? '',
    highSchoolCoachPhone: profile.stats.highSchoolCoach?.phone ?? '',
    highlightVideoUrl: profile.highlightVideoUrl,
    gpa: profile.gpa == null ? '' : String(profile.gpa),
    gpaWeighted: profile.gpaWeighted === true,
    sat: profile.sat == null ? '' : String(profile.sat),
    act: profile.act == null ? '' : String(profile.act),
    homeState: profile.homeState,
    preferredRegions: [...profile.preferredRegions],
    openToAllLevels: profile.openToAllLevels ?? false,
    levels: [...(profile.levels ?? [])],
    campusLife: [...(profile.campusLife ?? [])],
    schoolSizePreference: profile.schoolSizePreference,
    intendedMajors: [...(profile.intendedMajors ?? [])],
    customMajor: '',
    asb: profile.honors?.asb ?? false,
    asbRole: profile.honors?.asbRole ?? '',
    valedictorian: profile.honors?.valedictorian ?? false,
    salutatorian: profile.honors?.salutatorian ?? false,
    honorRoll: profile.honors?.honorRoll ?? false,
    nationalHonorSociety: profile.honors?.nationalHonorSociety ?? false,
    apCourses: profile.honors?.apCourses ?? '',
    honorsCourses: profile.honors?.honorsCourses ?? '',
    teamCaptain: profile.honors?.teamCaptain ?? false,
    scholarAthlete: profile.honors?.scholarAthlete ?? '',
    serviceHours: profile.honors?.serviceHours ?? '',
    otherAchievement: profile.honors?.otherAchievement ?? '',
    proudOf: profile.proudOf ?? '',
    funFact: profile.funFact ?? '',
    budgetId: profile.budget.id,
    parentEmail: profile.parentEmail,
    parentPhone: profile.parentPhone ? formatUsPhone(profile.parentPhone) : '',
    ncaaId: profile.ncaaId ?? '',
  };
}

export function majorsFromDraft(draft: ProfileDraft): string[] {
  const majors = draft.intendedMajors.map((major) => major.trim()).filter((major) => major.length >= 2);
  const custom = draft.customMajor.trim();
  if (custom.length >= 2 && !majors.some((major) => major.toLowerCase() === custom.toLowerCase())) {
    majors.push(custom);
  }
  return majors;
}

function honorsFromDraft(draft: ProfileDraft): HonorsProfile {
  return {
    asb: draft.asb,
    asbRole: draft.asb ? draft.asbRole.trim() : '',
    valedictorian: draft.valedictorian,
    salutatorian: draft.valedictorian ? false : draft.salutatorian,
    honorRoll: draft.honorRoll,
    nationalHonorSociety: draft.nationalHonorSociety,
    apCourses: draft.apCourses.trim(),
    honorsCourses: draft.honorsCourses.trim(),
    teamCaptain: draft.teamCaptain,
    scholarAthlete: draft.scholarAthlete.trim(),
    serviceHours: draft.serviceHours.trim(),
    otherAchievement: draft.otherAchievement.trim(),
  };
}

function parseDecimal(value: string): number | null {
  const text = value.trim();
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function parseIntField(value: string): number | null {
  if (value.trim() === '') return null;
  if (!/^\d+$/.test(value.trim())) return null;
  return Number(value.trim());
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function validPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function applyContactErrors(
  errors: FieldErrors,
  prefix: 'clubCoach' | 'highSchoolCoach',
  draft: ProfileDraft,
) {
  const email = draft[`${prefix}Email`];
  const phone = draft[`${prefix}Phone`];
  if (email.trim() && !validEmail(email)) errors[`${prefix}Email`] = 'That email does not look right.';
  if (phone.trim() && !validPhone(phone)) {
    errors[`${prefix}Phone`] = 'Use a phone number with at least 7 digits.';
  }
}

/** Age on an exact calendar day. Null when either date is not a real day. */
export function ageOn(birthdate: string, on: string): number | null {
  if (!isIsoDate(birthdate) || !isIsoDate(on)) return null;
  const [birthYear, birthMonth, birthDay] = birthdate.split('-').map(Number);
  const [onYear, onMonth, onDay] = on.split('-').map(Number);
  let age = onYear - birthYear;
  if (onMonth < birthMonth || (onMonth === birthMonth && onDay < birthDay)) age -= 1;
  return age;
}

/**
 * The editor's high-school window, then a class-year check.
 * On June 1 of the grad year, a high school athlete is usually 15 to 20.
 */
export function birthdayClassError(birthdate: string, gradYear: number | null): string | null {
  if (!birthdate.trim() || !isIsoDate(birthdate)) return 'Add your birthday.';
  if (birthdate < BIRTHDATE_MIN || birthdate > BIRTHDATE_MAX) {
    return 'Use a birthday that fits a high school athlete.';
  }
  if (gradYear == null) return null;
  const age = ageOn(birthdate, `${gradYear}-06-01`);
  if (age == null || age < 15 || age > 20) {
    return `That birthday doesn't line up with the class of ${gradYear}. Most athletes in that class are 15 to 20.`;
  }
  return null;
}

export function validateDraft(draft: ProfileDraft): FieldErrors {
  const errors: FieldErrors = {};
  const name = draft.name.trim();
  if (name.length < 2) errors.name = 'Add your name.';
  const birthdayError = birthdayClassError(draft.birthdate, draft.gradYear);
  if (birthdayError) errors.birthdate = birthdayError;
  if (!draft.gender) errors.gender = 'Pick Female or Male.';
  if (!draft.sport) errors.sport = 'Pick your sport.';
  if (!draft.gradYear) errors.gradYear = 'Pick your grad year.';
  if (draft.positions.length === 0) errors.positions = 'Pick at least one position.';
  if (draft.primaryPosition && !draft.positions.includes(draft.primaryPosition)) {
    errors.primaryPosition = 'Pick a primary from the positions you selected.';
  }
  if (!draft.primaryPosition && draft.positions.length > 0) {
    errors.primaryPosition = 'Mark one position as primary.';
  }
  if (draft.clubTeam.trim().length < 2) errors.clubTeam = 'Add your club team.';
  if (draft.sport === 'lacrosse' && draft.sportSide !== 'women' && draft.sportSide !== 'men') {
    errors.sportSide = "Pick Women's or Men's.";
  }
  if (
    (draft.leagues.includes('ff-other') || draft.leagues.includes('lax-other') || draft.leagues.includes('mlax-other')) &&
    draft.otherLeague.trim().length < 2
  ) {
    errors.otherLeague = 'Name that other league or club, or pick a different one.';
  }
  if (draft.otherLeague.trim().length > 80) errors.otherLeague = 'Keep the other league to a short name.';

  const years = parseIntField(draft.yearsAtLevel);
  if (years == null || years > 15) {
    errors.yearsAtLevel =
      draft.sport === 'flag-football' || draft.sport === 'lacrosse'
        ? "Use a whole number from 0 to 15. 0 means this is your first year playing."
        : 'Use a whole number from 0 to 15. 0 means this is your first year at this level.';
  }
  if ((draft.sport === 'soccer' || draft.sport === 'lacrosse') && !draft.dominantSide) {
    errors.dominantSide = 'Pick Left, Right, or Both.';
  }
  if (draft.sport === 'flag-football' && draft.dominantSide !== 'left' && draft.dominantSide !== 'right') {
    errors.dominantSide = 'Pick Left or Right.';
  }
  const forty = parseDecimal(draft.fortyYard);
  if (draft.fortyYard.trim() && (forty == null || forty < 4 || forty > 8)) {
    errors.fortyYard = 'Use a 40 time from 4.00 to 8.00 seconds, or leave it blank.';
  }
  const shuttle = parseDecimal(draft.shuttle);
  if (draft.shuttle.trim() && (shuttle == null || shuttle < 3.5 || shuttle > 7)) {
    errors.shuttle = 'Use a shuttle from 3.50 to 7.00 seconds, or leave it blank.';
  }
  const vertical = parseDecimal(draft.vertical);
  if (draft.vertical.trim() && (vertical == null || vertical < 10 || vertical > 50)) {
    errors.vertical = 'Use a vertical from 10 to 50 inches, or leave it blank.';
  }
  const jersey = parseIntField(draft.jerseyNumber);
  if (jersey == null || jersey > 99) errors.jerseyNumber = 'Use a jersey number from 0 to 99.';
  const feetBlank = !draft.heightFeet.trim();
  const inchesBlank = !draft.heightInches.trim();
  if (!feetBlank || !inchesBlank) {
    const feet = /^\d+$/.test(draft.heightFeet.trim()) ? Number(draft.heightFeet) : NaN;
    const inches = /^\d+$/.test(draft.heightInches.trim()) ? Number(draft.heightInches) : NaN;
    if (feetBlank || feet < 4 || feet > 7) errors.heightFeet = 'Enter feet from 4 to 7.';
    if (inchesBlank || inches < 0 || inches > 11) errors.heightInches = 'Enter inches from 0 to 11.';
  }
  const ncaaId = (draft.ncaaId ?? '').trim().replace(/\s+/g, '');
  if (ncaaId && !/^\d{8,12}$/.test(ncaaId)) {
    errors.ncaaId = 'Use the digits from your NCAA Eligibility Center ID, or leave it blank.';
  }
  applyContactErrors(errors, 'clubCoach', draft);
  applyContactErrors(errors, 'highSchoolCoach', draft);

  const highlight = draft.highlightVideoUrl.trim();
  if (highlight && !/^https?:\/\//i.test(highlight)) {
    errors.highlightVideoUrl = 'Start the link with http:// or https://, or leave it blank.';
  }

  const gpaText = draft.gpa.trim();
  const gpa = Number(gpaText);
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(gpaText) || !Number.isFinite(gpa) || gpa < 0 || gpa > 6) {
    errors.gpa = 'Enter a GPA from 0 to 6.0, with up to two decimals.';
  }
  if (draft.sat.trim() !== '') {
    const sat = parseIntField(draft.sat);
    if (sat == null || sat < 400 || sat > 1600) errors.sat = 'SAT scores run from 400 to 1600.';
  }
  if (draft.act.trim() !== '') {
    const act = parseIntField(draft.act);
    if (act == null || act < 1 || act > 36) errors.act = 'ACT scores run from 1 to 36.';
  }
  if (!draft.homeState) errors.homeState = 'Pick your home state.';
  if (!draft.openToAllLevels && draft.levels.length === 0) {
    errors.levels = 'Pick at least one level, or Open to all.';
  }
  if (draft.preferredRegions.length === 0) errors.preferredRegions = 'Pick at least one region.';
  if (!draft.schoolSizePreference) errors.schoolSizePreference = 'Pick a campus size.';
  if (majorsFromDraft(draft).length === 0) {
    errors.intendedMajors = 'Pick at least one major, or add your own.';
  }
  if (draft.customMajor.trim().length === 1) {
    errors.customMajor = 'Add a little more, or clear this box.';
  }
  for (const [key, label] of [
    ['apCourses', 'AP courses'],
    ['honorsCourses', 'honors courses'],
    ['scholarAthlete', 'scholar-athlete awards'],
    ['serviceHours', 'community service'],
    ['otherAchievement', 'the other achievement'],
    ['asbRole', 'the role'],
    ['proudOf', 'what you are proud of'],
    ['funFact', 'the fun fact'],
  ] as const) {
    if (draft[key].trim().length > 240) errors[key] = `Keep ${label} to a sentence or two.`;
  }
  if (!draft.budgetId) errors.budgetId = 'Pick a budget range.';
  if (draft.parentEmail.trim() && !validEmail(draft.parentEmail)) {
    errors.parentEmail = 'That email does not look right.';
  }
  if (draft.parentPhone.trim() && !normalizeUsPhone(draft.parentPhone)) {
    errors.parentPhone = 'Use a US mobile number, like (415) 555-0134, or leave it blank.';
  }
  return errors;
}

export function profileFromDraft(draft: ProfileDraft, existingId?: string): PlayerProfile {
  const errors = validateDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error('Profile draft is incomplete.');
  }
  const budget = BUDGET_OPTIONS.find((option) => option.id === draft.budgetId);
  if (
    !budget ||
    !draft.gradYear ||
    !draft.gender ||
    !draft.sport ||
    !draft.primaryPosition ||
    !draft.schoolSizePreference
  ) {
    throw new Error('Profile draft is incomplete.');
  }
  return {
    id: existingId ?? `player-${Date.now()}`,
    name: draft.name.trim(),
    birthdate: draft.birthdate,
    gender: draft.gender,
    sport: draft.sport,
    sportSide: draft.sport === 'lacrosse' ? draft.sportSide : null,
    gradYear: draft.gradYear,
    positions: [...draft.positions],
    primaryPosition: draft.primaryPosition,
    clubTeam: draft.clubTeam.trim(),
    leagues: [...draft.leagues],
    otherLeague:
      draft.leagues.includes('ff-other') || draft.leagues.includes('lax-other') || draft.leagues.includes('mlax-other')
        ? draft.otherLeague.trim()
        : '',
    stats: {
      yearsAtLevel: Number(draft.yearsAtLevel),
      dominantSide:
        draft.sport === 'soccer' || draft.sport === 'flag-football' || draft.sport === 'lacrosse'
          ? draft.dominantSide
          : null,
      fortyYard:
        (draft.sport === 'flag-football' || draft.sport === 'lacrosse') && draft.fortyYard.trim()
          ? Number(draft.fortyYard)
          : null,
      shuttle: draft.sport === 'flag-football' && draft.shuttle.trim() ? Number(draft.shuttle) : null,
      vertical: draft.sport === 'flag-football' && draft.vertical.trim() ? Number(draft.vertical) : null,
      jerseyNumber: Number(draft.jerseyNumber),
      height: formatHeight(draft.heightFeet, draft.heightInches),
      clubCoach: {
        name: draft.clubCoachName.trim(),
        email: draft.clubCoachEmail.trim(),
        phone: draft.clubCoachPhone.trim(),
      },
      highSchoolCoach: {
        name: draft.highSchoolCoachName.trim(),
        email: draft.highSchoolCoachEmail.trim(),
        phone: draft.highSchoolCoachPhone.trim(),
      },
    },
    highlightVideoUrl: draft.highlightVideoUrl.trim(),
    gpa: Math.round(Number(draft.gpa) * 100) / 100,
    gpaWeighted: draft.gpaWeighted,
    sat: draft.sat.trim() === '' ? null : Number(draft.sat),
    act: draft.act.trim() === '' ? null : Number(draft.act),
    homeState: draft.homeState,
    preferredRegions: [...draft.preferredRegions],
    openToAllLevels: draft.openToAllLevels,
    levels: draft.openToAllLevels ? [] : [...draft.levels],
    campusLife: [...draft.campusLife],
    schoolSizePreference: draft.schoolSizePreference,
    intendedMajors: majorsFromDraft(draft),
    honors: honorsFromDraft(draft),
    proudOf: draft.proudOf.trim(),
    funFact: draft.funFact.trim(),
    budget: { id: budget.id, label: budget.label, min: budget.min, max: budget.max },
    parentEmail: draft.parentEmail.trim(),
    parentPhone: normalizeUsPhone(draft.parentPhone) ?? '',
    ncaaId: draft.ncaaId.trim().replace(/\s+/g, ''),
    updatedAt: new Date().toISOString(),
  };
}
