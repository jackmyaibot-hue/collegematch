import AsyncStorage from '@react-native-async-storage/async-storage';
import { canonicalHeight } from '../height';
import { emptyRecruiting, isIsoDate } from '../format';
import { normalizeSaved } from '../outreach';
import { migrateGender, resolveOpenToAll } from '../sports';
import {
  CAMPUS_LIFE,
  LEAGUE_IDS,
  LEVEL_PREFS,
  POSITIONS,
  SPORTS,
  type AthleteGender,
  type DominantSide,
  type LeagueId,
  type CampusLife,
  type HonorsProfile,
  type LevelPref,
  type PersonContact,
  type PlayerProfile,
  type PlayerStats,
  type Position,
  type RecruitingState,
  type Sport,
} from '../types';
import type { PlayerStore, RecruitingStore } from './types';

const PROFILE_KEY = 'collegematch.profile.v1';
const RECRUITING_KEY = 'collegematch.recruiting.v1';

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function isSport(value: unknown): value is Sport {
  return typeof value === 'string' && (SPORTS as readonly string[]).includes(value);
}

function isLeagueId(value: unknown): value is LeagueId {
  return typeof value === 'string' && (LEAGUE_IDS as readonly string[]).includes(value);
}

function emptyContact(): PersonContact {
  return { name: '', email: '', phone: '' };
}

function readContact(value: unknown): PersonContact {
  if (!value || typeof value !== 'object') return emptyContact();
  const row = value as Partial<PersonContact>;
  return {
    name: typeof row.name === 'string' ? row.name : '',
    email: typeof row.email === 'string' ? row.email : '',
    phone: typeof row.phone === 'string' ? row.phone : '',
  };
}

function readSide(value: unknown): DominantSide | null {
  return value === 'left' || value === 'right' || value === 'both' ? value : null;
}

/** Older profiles stored goals and games. Those fields are ignored. */
function readStats(raw: PlayerProfile): PlayerStats {
  const stats = raw.stats;
  const years = stats && typeof stats.yearsAtLevel === 'number' && Number.isFinite(stats.yearsAtLevel) ? Math.max(0, Math.round(stats.yearsAtLevel)) : 0;
  const jersey = stats && typeof stats.jerseyNumber === 'number' && Number.isFinite(stats.jerseyNumber) ? Math.round(stats.jerseyNumber) : null;
  return {
    yearsAtLevel: years,
    dominantSide: readSide(stats?.dominantSide),
    jerseyNumber: jersey,
    fortyYard: readMeasurable(stats?.fortyYard, 4, 8),
    shuttle: readMeasurable(stats?.shuttle, 3.5, 7),
    vertical: readMeasurable(stats?.vertical, 10, 50),
    height: canonicalHeight(typeof stats?.height === 'string' ? stats.height : ''),
    clubCoach: readContact(stats?.clubCoach),
    highSchoolCoach: readContact(stats?.highSchoolCoach),
  };
}

function readMeasurable(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return null;
  return Math.round(value * 100) / 100;
}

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

function readHonors(value: unknown): HonorsProfile {
  const base = emptyHonors();
  if (!value || typeof value !== 'object') return base;
  const row = value as Partial<HonorsProfile>;
  return {
    asb: row.asb === true,
    asbRole: typeof row.asbRole === 'string' ? row.asbRole : '',
    valedictorian: row.valedictorian === true,
    salutatorian: row.valedictorian === true ? false : row.salutatorian === true,
    honorRoll: row.honorRoll === true,
    nationalHonorSociety: row.nationalHonorSociety === true,
    apCourses: typeof row.apCourses === 'string' ? row.apCourses : '',
    honorsCourses: typeof row.honorsCourses === 'string' ? row.honorsCourses : '',
    teamCaptain: row.teamCaptain === true,
    scholarAthlete: typeof row.scholarAthlete === 'string' ? row.scholarAthlete : '',
    serviceHours: typeof row.serviceHours === 'string' ? row.serviceHours : '',
    otherAchievement: typeof row.otherAchievement === 'string' ? row.otherAchievement : '',
  };
}

function readLevels(value: unknown): LevelPref[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is LevelPref => typeof item === 'string' && (LEVEL_PREFS as readonly string[]).includes(item));
}

function readCampusLife(value: unknown): CampusLife[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CampusLife => typeof item === 'string' && (CAMPUS_LIFE as readonly string[]).includes(item));
}

function readMajors(raw: PlayerProfile & { intendedMajor?: string }): string[] {
  if (Array.isArray(raw.intendedMajors)) {
    const majors = raw.intendedMajors.filter((major): major is string => typeof major === 'string' && major.trim().length >= 2);
    if (majors.length > 0) return majors;
  }
  if (typeof raw.intendedMajor === 'string' && raw.intendedMajor.trim().length >= 2) return [raw.intendedMajor.trim()];
  return [];
}

function readGender(raw: object, hadField: boolean): AthleteGender | null {
  if (!hadField) return 'female';
  return migrateGender((raw as { gender?: unknown }).gender);
}

function readPositions(value: unknown, sport: Sport): Position[] {
  const fallback: Position = sport === 'flag-football' ? 'ATH' : sport === 'lacrosse' ? 'MID' : 'CB';
  if (!Array.isArray(value)) return [fallback];
  const mapped = value.map((item) => (item === 'FB' ? 'OB' : item));
  const positions = mapped.filter(
    (item): item is Position => typeof item === 'string' && (POSITIONS as readonly string[]).includes(item),
  );
  return positions.length > 0 ? positions : [fallback];
}

/** Older profiles stored one league string and no sport, birthday, or gender. */
function readGpa(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 6) return null;
  return Math.round(value * 100) / 100;
}

function normalizeProfile(raw: PlayerProfile & { league?: string; intendedMajor?: string }): PlayerProfile {
  const legacy = raw.league;
  const fromLegacy: LeagueId[] =
    legacy === 'ECNL' ? ['ecnl'] : legacy === 'Girls Academy' ? ['ga'] : legacy === 'other' ? ['other'] : [];
  const sport = isSport(raw.sport) ? raw.sport : 'soccer';
  const leagues: LeagueId[] = Array.isArray(raw.leagues)
    ? raw.leagues.filter(isLeagueId)
    : fromLegacy.length > 0
      ? fromLegacy
      : sport === 'soccer'
        ? ['other']
        : [];
  const positions = readPositions(raw.positions, sport);
  const storedPrimary = String(raw.primaryPosition) === 'FB' ? 'OB' : raw.primaryPosition;
  const primary = positions.includes(storedPrimary) ? storedPrimary : positions[0];
  const levels = readLevels(raw.levels);
  return {
    ...raw,
    sport,
    sportSide:
      raw.sportSide === 'men' || raw.sportSide === 'women'
        ? raw.sportSide
        : sport === 'lacrosse'
          ? readGender(raw, 'gender' in raw) === 'male'
            ? 'men'
            : 'women'
          : null,
    gender: readGender(raw, 'gender' in raw),
    birthdate: raw.birthdate === '' ? '' : isIsoDate(raw.birthdate) ? raw.birthdate : '2010-06-15',
    leagues,
    gpa: readGpa(raw.gpa),
    otherLeague: typeof raw.otherLeague === 'string' ? raw.otherLeague : '',
    positions,
    primaryPosition: primary,
    gpaWeighted: raw.gpaWeighted === true,
    stats: readStats(raw),
    intendedMajors: readMajors(raw),
    honors: readHonors(raw.honors),
    proudOf: typeof raw.proudOf === 'string' ? raw.proudOf : '',
    funFact: typeof raw.funFact === 'string' ? raw.funFact : '',
    ncaaId: typeof raw.ncaaId === 'string' ? raw.ncaaId.trim().replace(/\s+/g, '') : '',
    parentPhone: typeof raw.parentPhone === 'string' ? raw.parentPhone : '',
    levels,
    openToAllLevels: resolveOpenToAll(raw.openToAllLevels, levels.length),
    campusLife: readCampusLife(raw.campusLife),
  };
}

export const localPlayerStore: PlayerStore = {
  async load() {
    const stored = await readJson<PlayerProfile & { league?: string; gender?: unknown }>(PROFILE_KEY);
    if (!stored) return null;
    const profile = normalizeProfile(stored);
    if (profile.gender && stored.gender !== profile.gender) {
      await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify({ ...stored, gender: profile.gender }));
    }
    return profile;
  },
  async save(profile) {
    await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  },
  async clear() {
    await AsyncStorage.removeItem(PROFILE_KEY);
  },
};

export const localRecruitingStore: RecruitingStore = {
  async load() {
    const stored = await readJson<RecruitingState>(RECRUITING_KEY);
    if (!stored || !stored.saved || !stored.passed || !stored.sponsors) return emptyRecruiting();
    const saved: RecruitingState['saved'] = {};
    for (const [id, row] of Object.entries(stored.saved)) {
      if (!row || typeof row !== 'object') continue;
      saved[id] = normalizeSaved(row, id);
    }
    return { saved, passed: stored.passed, sponsors: stored.sponsors };
  },
  async save(state) {
    await AsyncStorage.setItem(RECRUITING_KEY, JSON.stringify(state));
  },
  async clear() {
    await AsyncStorage.removeItem(RECRUITING_KEY);
  },
};
