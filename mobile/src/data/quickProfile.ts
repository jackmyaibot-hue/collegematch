import { BUDGET_OPTIONS } from './profileDraft';
import { regionForState } from './regions';
import type {
  AthleteGender,
  HonorsProfile,
  LeagueId,
  LevelPref,
  PlayerProfile,
  Position,
  ProgramSide,
  Region,
  Sport,
} from './types';

export type QuickSetup = {
  name: string;
  birthdate: string;
  gender: AthleteGender;
  sport: Sport;
  sportSide: ProgramSide | null;
  positions: Position[];
  primaryPosition: Position;
  gradYear: number;
  homeState: string;
  regions: Region[];
  openToAllLevels: boolean;
  levels: LevelPref[];
  gpa: number | null;
  clubTeam: string;
  leagues?: LeagueId[];
  height?: string;
  clubCoachName?: string;
  clubCoachEmail?: string;
  highlightUrl?: string;
  parentEmail?: string;
  bio: string;
};

function emptyHonors(): HonorsProfile {
  return {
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
  };
}

/**
 * A profile from the short setup. Name, birthday, gender, sport, positions,
 * grad year, the levels she wants, home, and club are collected. GPA can be skipped.
 * League, jersey, dominant side, and majors stay empty until the full editor.
 * Open to all, or at least one level, is required. Budget stays "not sure."
 */
export function buildQuickProfile(setup: QuickSetup): PlayerProfile {
  const homeRegion = regionForState(setup.homeState);
  const preferredRegions = [...new Set([...(homeRegion ? [homeRegion] : []), ...setup.regions])];
  const budget = BUDGET_OPTIONS.find((option) => option.id === 'unsure') ?? BUDGET_OPTIONS[BUDGET_OPTIONS.length - 1];
  const side: ProgramSide | null = setup.sport === 'lacrosse' ? (setup.gender === 'male' ? 'men' : 'women') : null;
  return {
    id: `player-${Date.now()}`,
    name: setup.name.trim(),
    birthdate: setup.birthdate,
    gender: setup.gender,
    sport: setup.sport,
    sportSide: side,
    gradYear: setup.gradYear,
    positions: setup.positions.includes(setup.primaryPosition)
      ? [...setup.positions]
      : [setup.primaryPosition, ...setup.positions],
    primaryPosition: setup.primaryPosition,
    clubTeam: setup.clubTeam.trim(),
    leagues: setup.leagues ?? [],
    otherLeague: '',
    stats: {
      yearsAtLevel: 0,
      dominantSide: null,
      jerseyNumber: null,
      fortyYard: null,
      shuttle: null,
      vertical: null,
      height: setup.height ?? '',
      clubCoach: { name: setup.clubCoachName?.trim() ?? '', email: setup.clubCoachEmail?.trim() ?? '', phone: '' },
      highSchoolCoach: { name: '', email: '', phone: '' },
    },
    highlightVideoUrl: setup.highlightUrl?.trim() ?? '',
    gpa: setup.gpa,
    gpaWeighted: false,
    sat: null,
    act: null,
    homeState: setup.homeState,
    preferredRegions,
    openToAllLevels: setup.openToAllLevels,
    levels: setup.openToAllLevels ? [] : [...setup.levels],
    campusLife: [],
    schoolSizePreference: 'any',
    intendedMajors: [],
    honors: emptyHonors(),
    proudOf: setup.bio.trim(),
    funFact: '',
    budget: { id: budget.id, label: budget.label, min: budget.min, max: budget.max },
    parentEmail: setup.parentEmail?.trim() ?? '',
    parentPhone: '',
    ncaaId: '',
    updatedAt: new Date().toISOString(),
  };
}
