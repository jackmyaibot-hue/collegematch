import { formatGpa } from './format';
import { regionForState, stateName } from './regions';
import {
  dominantSideDisplay,
  highSchoolName,
  leagueById,
  resolveOpenToAll,
  positionSlash,
  showsForty,
  sideStatLabel,
  sportChoiceLabel,
} from './sports';
import { LEVEL_LABEL, type HonorsProfile, type LeagueId, type PlayerProfile } from './types';

/** The public site. Social images link here, not to a player's bio. */
export const SOCIAL_SITE = 'https://collegematch.expo.app';

export type SocialNameStyle = 'full' | 'first' | 'initial';

export const SOCIAL_STAMPS = [
  { id: 'uncommitted', label: 'Uncommitted', lines: ['UNCOMMITTED'] },
  { id: 'id-camp', label: 'ID Camp Ready', lines: ['ID CAMP', 'READY'] },
  { id: 'offers', label: 'Open to Offers', lines: ['OPEN TO', 'OFFERS'] },
  { id: 'committed', label: 'Committed', lines: ['COMMITTED'] },
  { id: 'signed', label: 'Signed', lines: ['SIGNED'] },
] as const;

export type SocialStampId = (typeof SOCIAL_STAMPS)[number]['id'];

export type SocialStatIcon = 'jersey' | 'years' | 'height' | 'gpa' | 'foot';

export type SocialCard = {
  name: string;
  sport: string;
  position: string;
  gradYear: number;
  club: string;
  highSchool: string;
  jerseyNumber: number | null;
  league: { id: LeagueId; badge: string } | null;
  /** Every league badge, featured one first. Empty when she has none. */
  leagues: string[];
  /** Specific levels she asked for. Empty when she is open to all. */
  levelBadges: string[];
  stats: { label: string; value: string; icon: SocialStatIcon }[];
  honors: string[];
  majors: string;
  home: string;
  /** Proud-of line, or the fun fact when that is all she wrote. */
  quote: string;
  /** Fun fact, when the quote is already the proud-of line. */
  aside: string;
  gpa: string | null;
  stamp: SocialStampId | null;
  schoolName: string | null;
  schoolColors: [string, string] | null;
  /** Brand site. The QR uses the public bio, then the highlight, then this. */
  site: string;
  bioUrl: string | null;
  highlightUrl: string | null;
  bioLink: string | null;
  filmLink: string | null;
};

const LEAGUE_BADGE: Record<LeagueId, string> = {
  ecnl: 'ECNL',
  'ecnl-rl': 'ECNL RL',
  ga: 'GA',
  nal: 'NAL',
  usys: 'USYS',
  'nwsl-academy': 'NWSL',
  'usl-academy': 'USL',
  other: 'HIGH SCHOOL',
  'ff-hs': 'HIGH SCHOOL',
  'ff-nfl': 'NFL FLAG',
  'ff-usa': 'USA FB',
  'ff-7v7': '7V7',
  'ff-other': 'CLUB',
  'lax-hs': 'HIGH SCHOOL',
  'lax-club': 'CLUB',
  'lax-ua': 'UA',
  'lax-ua150': 'UA150',
  'lax-adrenaline': 'ADRENALINE',
  'lax-select': 'SELECT',
  'lax-other': 'CLUB',
  'mlax-hs': 'HIGH SCHOOL',
  'mlax-club': 'CLUB',
  'mlax-ua': 'UA',
  'mlax-adrenaline': 'ADRENALINE',
  'mlax-primetime': 'PRIMETIME',
  'mlax-other': 'CLUB',
};

/** Short badge for a saved league id. */
export function leagueBadge(id: LeagueId): string {
  return LEAGUE_BADGE[id] ?? leagueById(id)?.short ?? id;
}

/** The strongest saved league, which is the one the card features. */
export function featuredLeague(leagues: LeagueId[]): LeagueId | null {
  if (leagues.length === 0) return null;
  return leagues.reduce((best, id) => ((leagueById(id)?.level ?? 0) > (leagueById(best)?.level ?? 0) ? id : best));
}

/** School name the player typed, plus verified program colors when the catalog has them. */
export function matchSchool(
  name: string,
  programs: { schoolName: string; colors: [string, string]; colorsVerified?: boolean }[],
): { name: string; colors: [string, string] | null } {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { name: '', colors: null };
  const exact = programs.find((program) => program.schoolName.toLowerCase() === trimmed.toLowerCase());
  const hit =
    exact ??
    programs.find((program) => program.schoolName.toLowerCase().startsWith(trimmed.toLowerCase()) && trimmed.length >= 4);
  if (!hit) return { name: trimmed, colors: null };
  const colors = hit.colorsVerified ? hit.colors : null;
  return { name: hit.schoolName, colors };
}

/** Full name, first name, or first name plus a last initial. */
export function socialName(fullName: string, style: SocialNameStyle): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Player';
  if (style === 'full') return parts.join(' ');
  const first = parts[0];
  if (style === 'first' || parts.length < 2) return first;
  return `${first} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** A scannable link trimmed for the card. The QR still encodes the full URL. */
export function shortLink(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.host.replace(/^www\./, '');
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
    const text = `${host}${path}`;
    return text.length > 36 ? `${text.slice(0, 34)}…` : text;
  } catch {
    return '';
  }
}

function httpUrl(value: string): string | null {
  const trimmed = value.trim();
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : null;
}

/** Short honor badges. Contact fields are not part of this list. */
export function honorBadges(honors: HonorsProfile): string[] {
  return [
    honors.valedictorian ? 'Valedictorian' : null,
    honors.salutatorian ? 'Salutatorian' : null,
    honors.nationalHonorSociety ? 'NHS' : null,
    honors.honorRoll ? "Principal's list" : null,
    honors.asb ? (honors.asbRole.trim() ? `ASB ${honors.asbRole.trim()}` : 'ASB') : null,
    honors.teamCaptain ? 'Captain' : null,
    honors.apCourses.trim() ? `${honors.apCourses.trim()} AP` : null,
    honors.honorsCourses.trim() ? honors.honorsCourses.trim() : null,
    honors.scholarAthlete.trim() || null,
    honors.serviceHours.trim() ? `${honors.serviceHours.trim()} service hrs` : null,
    honors.otherAchievement.trim() || null,
  ]
    .filter((item): item is string => Boolean(item))
    .slice(0, 8);
}

function seconds(value: number): string {
  return value.toFixed(2).replace(/\.?0+$/, '');
}

/**
 * The only fields a social image may show. Email, phone, birthday, parent or
 * guardian contact, NCAA ID, and street address are not copied onto this object.
 * A college name appears only when she types one for a Committed or Signed stamp.
 */
export function socialCard(
  profile: PlayerProfile,
  options: {
    nameStyle: SocialNameStyle;
    includeGpa: boolean;
    stamp?: SocialStampId | null;
    schoolName?: string;
    schoolColors?: [string, string] | null;
    leagueId?: LeagueId | null;
    /** Parent-approved public bio. Omitted when she has not published. */
    bioUrl?: string | null;
  },
): SocialCard {
  const stats: SocialCard['stats'] = [];
  const add = (label: string, value: string, icon: SocialStatIcon) => {
    const text = value.trim();
    if (text) stats.push({ label, value: text, icon });
  };
  add('Height', profile.stats.height, 'height');
  if (profile.stats.jerseyNumber != null) add('Jersey', `#${profile.stats.jerseyNumber}`, 'jersey');
  const foot = dominantSideDisplay(profile.sport, profile.stats.dominantSide);
  if (foot) add(sideStatLabel(profile.sport), foot, 'foot');
  const years = profile.stats.yearsAtLevel;
  if (years > 0) add(years === 1 ? 'Year' : 'Years', years === 1 ? '1' : String(years), 'years');
  if (showsForty(profile.sport) && profile.stats.fortyYard != null) add('40', seconds(profile.stats.fortyYard), 'height');
  if (profile.sport === 'flag-football' && profile.stats.shuttle != null) add('Shuttle', seconds(profile.stats.shuttle), 'height');
  if (profile.sport === 'flag-football' && profile.stats.vertical != null) add('Vertical', `${profile.stats.vertical}"`, 'height');
  const gpa = options.includeGpa && profile.gpa != null ? formatGpa(profile.gpa, profile.gpaWeighted) : null;
  if (gpa) add('GPA', gpa, 'gpa');
  if (profile.sat != null) add('SAT', String(profile.sat), 'gpa');
  if (profile.act != null) add('ACT', String(profile.act), 'gpa');
  const state = profile.homeState ? stateName(profile.homeState) : '';
  const region = profile.homeState ? regionForState(profile.homeState) : undefined;
  const home = state && state !== profile.homeState ? (region ? `${state} · ${region}` : state) : '';
  if (home) add('Home', home, 'height');

  const stamp = options.stamp ?? null;
  const schoolName = stamp === 'committed' || stamp === 'signed' ? (options.schoolName?.trim() ?? '') : '';
  const leagueId = options.leagueId === undefined ? featuredLeague(profile.leagues) : options.leagueId;
  const leagueIds = options.leagueId === null ? [] : [...profile.leagues];
  if (leagueId && !leagueIds.includes(leagueId)) leagueIds.unshift(leagueId);
  const orderedLeagues = leagueId ? [leagueId, ...leagueIds.filter((id) => id !== leagueId)] : leagueIds;
  const proud = profile.proudOf.trim();
  const fact = profile.funFact.trim();
  const bioUrl = httpUrl(options.bioUrl ?? '');
  const highlightUrl = httpUrl(profile.highlightVideoUrl);
  const majors = profile.intendedMajors.map((major) => major.trim()).filter(Boolean).slice(0, 4);
  return {
    name: socialName(profile.name, options.nameStyle),
    sport: sportChoiceLabel(profile.sport, profile.sportSide),
    position: positionSlash(profile.positions, profile.primaryPosition),
    gradYear: profile.gradYear,
    club: profile.clubTeam.trim(),
    highSchool: highSchoolName(profile.leagues, profile.otherLeague ?? ''),
    jerseyNumber: profile.stats.jerseyNumber,
    league: leagueId ? { id: leagueId, badge: leagueBadge(leagueId) } : null,
    leagues: orderedLeagues.map((id) => leagueBadge(id)),
    levelBadges: resolveOpenToAll(profile.openToAllLevels, profile.levels.length)
      ? []
      : profile.levels.map((level) => LEVEL_LABEL[level]),
    stats,
    honors: honorBadges(profile.honors),
    majors: majors.join(' · '),
    home,
    quote: proud || fact,
    aside: proud && fact ? fact : '',
    gpa,
    stamp,
    schoolName: schoolName || null,
    schoolColors: schoolName && options.schoolColors ? options.schoolColors : null,
    site: SOCIAL_SITE,
    bioUrl,
    highlightUrl,
    bioLink: bioUrl ? shortLink(bioUrl) : null,
    filmLink: highlightUrl ? shortLink(highlightUrl) : null,
  };
}

/** QR modules for SOCIAL_SITE, error correction M. */
export const SITE_QR = [
  '11111110001010011101101111111',
  '10000010001100000010101000001',
  '10111010100000101010101011101',
  '10111010110100001100001011101',
  '10111010110011110001101011101',
  '10000010110001111010001000001',
  '11111110101010101010101111111',
  '00000000110011010011100000000',
  '10111110011000110101001111100',
  '11111100100010011111011110001',
  '11000011011100000100000010000',
  '11011100011100101000000101010',
  '11100111001100001111000001100',
  '11011101011101110111111110001',
  '00000110000101111100100011100',
  '10011001111101010011001100010',
  '11101010000010110100000001100',
  '10111001011110011011111110101',
  '10000110111000000010000100100',
  '10100001000000101000100100010',
  '10011110101010001100111110111',
  '00000000101111110001100011111',
  '11111110000001111011101011100',
  '10000010101111010011100010000',
  '10111010101000110100111110101',
  '10111010110100011001000001100',
  '10111010101011000010011111110',
  '10000010001011101010101101010',
  '11111110110011000011000010100',
].join('');
