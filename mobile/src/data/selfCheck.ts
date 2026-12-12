import { buildDeck } from './deck';
import { buildIntroEmail, buildMailto, MAILTO_URL_LIMIT, mailtoUrl } from './email';
import { buildResumePdf, resumeSections } from './resumePdf';
import { emptyRecruiting, formatGpa } from './format';
import { academicBand, catalogOptions, passesFilters, readMatch, reasonLine } from './matches';
import { needsFollowUp, normalizeSaved } from './outreach';
import { profileCompleteness } from './completeness';
import { buildQuickProfile } from './quickProfile';
import { comparableGpa, FIT_FACTORS, scoreProgram } from './fitScore';
import { instagramProfileUrl } from './poster';
import { canonicalHeight, splitHeight } from './height';
import { ageOn, draftFromProfile, profileFromDraft, togglePosition, validateDraft, type ProfileDraft } from './profileDraft';
import { regionForState } from './regions';
import { leagueNameList, migrateGender, programMatchesAthlete, resolveOpenToAll, sportSetup, wantsLevel } from './sports';
import { REAL_PROGRAMS } from './providers/realCatalog';
import { featuredLeague, leagueBadge, matchSchool, socialCard } from './socialCard';
import { approveBio, bioStatus, previewBio, publicBio, publishBio, TOKEN_TTL_MS, unpublishBio } from '../server/bio';
import { createMemoryRepo, removeCommands, saveCommands } from '../server/bioRepo';
import { renderPreview, renderPrivacyPage, renderPublicBio, ROBOT_TAG, ROBOTS_TXT } from '../server/pages';
import { emailProviderError, recordingEmailProvider } from '../server/email';
import { applyUsage, emptyUsage, parseUsage, passwordsMatch, usageReport } from '../server/usage';
import { SAMPLE_PROGRAMS } from './samplePrograms';
import { SAMPLE_SPONSORS } from './sponsored';
import { DIVISIONS, POSITIONS, SOCCER_POSITIONS, type PlayerProfile } from './types';

const failures: string[] = [];

function check(condition: boolean, message: string) {
  if (!condition) failures.push(message);
}

check(SAMPLE_PROGRAMS.length === 40, `expected 40 programs, got ${SAMPLE_PROGRAMS.length}`);
check(new Set(SAMPLE_PROGRAMS.map((program) => program.id)).size === 40, 'program ids are not unique');

for (const division of DIVISIONS) {
  const count = SAMPLE_PROGRAMS.filter((program) => program.division === division).length;
  const expected = { 'NCAA D1': 10, 'NCAA D2': 8, 'NCAA D3': 10, NAIA: 6, NJCAA: 6 }[division];
  check(count === expected, `${division} count ${count} !== ${expected}`);
}

const blockedNames = ['Stanford', 'Duke', 'UCLA', 'Alabama', 'Notre Dame', 'Florida State'];
for (const program of SAMPLE_PROGRAMS) {
  check(program.sample === true, `${program.id} is not marked sample`);
  check(Boolean(regionForState(program.state)), `${program.id} has an unknown state`);
  check(program.coaches.length >= 2, `${program.id} needs two coaches`);
  for (const coach of program.coaches) {
    check(
      coach.email != null && /^[a-z0-9.]+@[a-z0-9-]+\.example\.com$/.test(coach.email),
      `${program.id} coach email is not a fictional example.com address: ${coach.email}`,
    );
  }
  for (const url of [program.questionnaireUrl, program.admissionsUrl, program.costUrl, program.athleticsUrl]) {
    check(url != null && url.startsWith('https://example.com/'), `${program.id} url is not example.com: ${url}`);
  }
  check(program.roster.length === SOCCER_POSITIONS.length, `${program.id} roster is missing positions`);
  for (const spot of program.roster) {
    check(spot.graduating <= spot.count && spot.graduating >= 0, `${program.id} ${spot.position} roster is invalid`);
  }
  check(!blockedNames.some((name) => program.schoolName.includes(name)), `${program.schoolName} looks like a real school`);
  check(program.campusLife.length >= 2, `${program.id} needs campus life traits`);
  if (program.division === 'NJCAA') {
    check(program.jucoDivision === 'D1' || program.jucoDivision === 'D2' || program.jucoDivision === 'D3', `${program.id} needs a JUCO tier`);
  } else {
    check(program.jucoDivision === null, `${program.id} should not have a JUCO tier`);
  }
  check(
    program.instagramHandle != null && /^cm[a-z0-9]+$/.test(program.instagramHandle),
    `${program.id} instagram handle is not a fictional cm handle`,
  );
  check(
    program.instagramHandle != null &&
      instagramProfileUrl(program.instagramHandle) === `https://www.instagram.com/${program.instagramHandle}/`,
    `${program.id} instagram url is not an instagram.com profile`,
  );
  check(program.mascot != null && program.mascot.length >= 3, `${program.id} needs a mascot`);
  check(
    program.colors.length === 2 && program.colors.every((color) => /^#[0-9A-Fa-f]{6}$/.test(color)),
    `${program.id} colors should be two hex values`,
  );
  check(program.record != null && program.record.wins >= 0 && program.record.losses >= 0 && program.record.ties >= 0, `${program.id} record is invalid`);
  check(program.record != null && program.record.wins + program.record.losses + program.record.ties > 0, `${program.id} record is empty`);
  check(
    program.conferenceFinish != null && program.conferenceFinish.length > 0 && program.postseason != null && program.postseason.length > 0,
    `${program.id} needs a season story`,
  );
  check(program.funFact != null && program.funFact.length > 0 && program.funFact.length <= 80, `${program.id} fun fact should stay one short line`);
  check(program.headCoachYears != null && program.headCoachYears >= 1 && program.headCoachYears <= 40, `${program.id} coach years look wrong`);
  check(program.coachPortrait != null && program.coachPortrait >= 0 && program.coachPortrait < 4, `${program.id} coach portrait index`);
  check(program.photoSet != null && program.photoSet >= 0 && program.photoSet < 4, `${program.id} photo set index`);
  check(program.rosterOrigin != null && (program.rosterOrigin.byState[program.state] ?? 0) >= 1, `${program.id} should have players from its state`);
  check(program.rosterOrigin != null && (program.rosterOrigin.byLeague.ecnl ?? 0) >= 1, `${program.id} should list ECNL players`);
}

const handles = SAMPLE_PROGRAMS.map((program) => program.instagramHandle);
check(new Set(handles).size === 40, 'instagram handles are not unique');
check(handles.includes('cmnorthwind') && handles.includes('cmbayfern'), 'expected sample instagram handles');

for (const sponsor of SAMPLE_SPONSORS) {
  check(sponsor.label === 'Sponsored', 'sponsor missing Sponsored label');
  check(sponsor.url.startsWith('https://example.com/'), 'sponsor url is not example.com');
  check(sponsor.placeholder, 'sponsor placeholder flag is off');
}

const weightSum = FIT_FACTORS.reduce((sum, factor) => sum + factor.weight, 0);
check(Math.abs(weightSum - 1) < 0.0001, `weights sum to ${weightSum}`);

const strong: PlayerProfile = {
  id: 'test-strong',
  name: 'Maya Chen',
  birthdate: '2010-04-12',
  gender: 'female',
  sport: 'soccer',
  gradYear: 2028,
  positions: ['CB'],
  primaryPosition: 'CB',
  clubTeam: 'Valley United',
  leagues: ['ecnl'],
  stats: {
    yearsAtLevel: 3,
    dominantSide: 'left',
    jerseyNumber: 4,
    height: '',
    clubCoach: { name: 'Jordan Lee', email: 'jordan@club.example.com', phone: '503-555-0142' },
    highSchoolCoach: { name: 'Pat Nguyen', email: 'pat@school.example.com', phone: '503-555-0199' },
  },
  highlightVideoUrl: 'https://video.example.com/maya-chen',
  gpa: 3.6,
  gpaWeighted: false,
  sat: 1200,
  act: null,
  homeState: 'OR',
  preferredRegions: ['West'],
  openToAllLevels: true,
  levels: [],
  campusLife: [],
  schoolSizePreference: 'large',
  intendedMajors: ['Biology', 'Business'],
  honors: {
    asb: true,
    asbRole: 'President',
    valedictorian: false,
    salutatorian: false,
    honorRoll: true,
    nationalHonorSociety: true,
    apCourses: '4',
    honorsCourses: '',
    teamCaptain: true,
    scholarAthlete: '',
    serviceHours: '80',
    otherAchievement: '',
  },
  proudOf: 'sticking with my club through a hard season',
  funFact: 'I bake bread for the team bus',
  budget: { id: '15-30', label: '$15–30k', min: 15000, max: 30000 },
  parentEmail: 'parent@example.com',
  parentPhone: '+15035550148',
  ncaaId: '',
  updatedAt: '2026-10-09T00:00:00.000Z',
};

const northwind = SAMPLE_PROGRAMS.find((program) => program.id === 'northwind');
const amber = SAMPLE_PROGRAMS.find((program) => program.id === 'amber-plains');
const harbor = SAMPLE_PROGRAMS.find((program) => program.id === 'harbor-pine');
const cinder = SAMPLE_PROGRAMS.find((program) => program.id === 'cinder-valley');
if (!northwind || !amber || !harbor || !cinder) {
  failures.push('missing fixture schools');
} else {
  const best = scoreProgram(strong, northwind);
  const far = scoreProgram(strong, amber);
  check(best.total > far.total, `expected Northwind (${best.total}) to outrank Amber Plains (${far.total})`);
  check(best.total >= 0 && best.total <= 100 && far.total >= 0 && far.total <= 100, 'fit score out of range');
  check(best.why.length > 10, 'missing why line');
  check(best.factors.length === 6, 'expected 6 fit factors');

  const stretch: PlayerProfile = { ...strong, gpa: 2.7, sat: 980, homeState: 'AZ', preferredRegions: ['Southwest'] };
  const hard = scoreProgram(stretch, harbor);
  const open = scoreProgram(stretch, cinder);
  const hardAcademics = hard.factors.find((factor) => factor.key === 'academics')?.score ?? 0;
  const openAcademics = open.factors.find((factor) => factor.key === 'academics')?.score ?? 0;
  check(hardAcademics < openAcademics, 'selective school should score lower academically for a 2.7 GPA');

  const deck = buildDeck(SAMPLE_PROGRAMS, strong, emptyRecruiting(), SAMPLE_SPONSORS);
  check(deck.some((card) => card.type === 'sponsored'), 'deck is missing a sponsored card');
  check(deck[3]?.type === 'sponsored', 'first sponsored card should sit at index 3');
  const passedThree = emptyRecruiting();
  deck
    .filter((card) => card.type === 'program')
    .slice(0, 3)
    .forEach((card) => {
      if (card.type === 'program') passedThree.passed[card.program.id] = { at: '2026-10-09T00:00:00.000Z' };
    });
  const afterThree = buildDeck(SAMPLE_PROGRAMS, strong, passedThree, SAMPLE_SPONSORS);
  check(afterThree[0]?.type === 'sponsored', 'sponsored card should reach the top after 3 passes');
  const programCards = deck.filter((card) => card.type === 'program');
  check(programCards.length === 40, 'sponsored cards should not replace programs');
  if (programCards[0]?.type === 'program' && programCards[1]?.type === 'program') {
    check(
      programCards[0].fit.total >= programCards[1].fit.total,
      'deck programs are not ranked by fit',
    );
  }

  const email = buildIntroEmail(strong, northwind, northwind.coaches[0], '2026-10-09');
  check(email.subject.includes('Maya Chen'), 'subject missing player name');
  check(email.body.includes('Northwind University'), 'body missing school');
  check(email.body.includes('https://video.example.com/maya-chen'), 'body missing highlight');
  check(email.body.includes("I'm left-footed"), 'body missing dominant foot');
  check(email.body.includes('#4'), 'body missing jersey number');
  check(email.body.includes('3 years'), 'body missing years at league level');
  check(email.body.includes('Jordan Lee'), 'body missing club coach');
  check(email.body.includes('Pat Nguyen'), 'body missing high school coach');
  check(!/goals|assists|clean sheets|save percentage/i.test(email.body), 'body should not mention scoring stats');
  check(email.body.includes('Biology') && email.body.includes('Business'), 'body should name every intended major');
  check(email.body.includes('National Honor Society'), 'body should mention a standout honor');
  check(email.body.includes('team captain'), 'body should mention team captain');
  check(email.body.includes('80 community service hours'), 'body should mention service hours');
  check(email.body.includes("I'm proud of sticking with my club through a hard season"), 'body should include what they are proud of');
  check(email.body.includes('Fun fact: I bake bread for the team bus'), 'body should include the fun fact');
  check(email.body.includes('2028'), 'body missing grad year');
  check(!email.body.includes('NCAA Eligibility Center'), 'email should omit a blank NCAA ID');
  const withNcaa = buildIntroEmail({ ...strong, ncaaId: '1234567890' }, northwind, northwind.coaches[0], '2026-10-09');
  check(withNcaa.body.includes('NCAA Eligibility Center ID: 1234567890'), 'email should include a filled NCAA ID');
  const blankResume = resumeSections(strong);
  check(!blankResume.sections.some((section) => section.rows.some((item) => item.label === 'Height')), 'CV should omit a blank height');
  check(!blankResume.sections.some((section) => section.rows.some((item) => item.label === 'NCAA ID')), 'CV should omit a blank NCAA ID');
  const academy = resumeSections({ ...strong, stats: { ...strong.stats, height: '5\'7"' }, ncaaId: '1234567890', leagues: ['ecnl', 'nwsl-academy', 'usl-academy'] });
  const academyRows = academy.sections.flatMap((section) => section.rows);
  check(academyRows.some((item) => item.label === 'Height' && item.value === '5\'7"'), 'CV should show height when it is present');
  check(academyRows.some((item) => item.label === 'NCAA ID' && item.value === '1234567890'), 'CV should show the NCAA ID');
  check(academyRows.some((item) => item.label === 'Academy' && item.value.includes('NWSL Academy') && item.value.includes('USL Academy')), 'CV should label NWSL and USL Academy');
  check(email.to.endsWith('.example.com'), 'email recipient is not example.com');
  check(email.cc === 'parent@example.com', 'parent email should be copied');
  check(email.body.includes("I'd love to learn more about the program"), 'email should be in the player voice');
  check(!/your gpa|typical admit|you'd also get|fit score/i.test(email.body), 'email should not quote the fit card');
  const drawn = buildIntroEmail(
    { ...strong, campusLife: ['game-days', 'mountains', 'close-knit'] },
    northwind,
    northwind.coaches[0],
    '2026-10-09',
  );
  check(
    drawn.body.includes("I'm drawn to your big-time game days and your mountains and the outdoors"),
    'email should mention matching campus life in first person',
  );
  check(!/your gpa|typical admit|you'd also get/i.test(drawn.body), 'campus-life email should not quote the fit card');
  const url = mailtoUrl(email);
  check(url.startsWith('mailto:'), 'mailto url missing scheme');
  check(url.includes(encodeURIComponent(email.subject)), 'mailto missing subject');
  const shortLink = buildMailto(email, MAILTO_URL_LIMIT);
  check(shortLink.includedBody && shortLink.url.length <= MAILTO_URL_LIMIT, 'a normal intro should fit in a mail link');
  const longLink = buildMailto({ ...email, body: 'Hello there. '.repeat(400) }, MAILTO_URL_LIMIT);
  check(!longLink.includedBody, 'a very long message should leave the body out of the mail link');
  check(longLink.url.length <= MAILTO_URL_LIMIT, 'a trimmed mail link should stay under the Safari limit');
  check(longLink.url.startsWith(`mailto:${email.to}?`) && longLink.url.includes('subject='), 'a trimmed mail link should still open the address');
  check(!longLink.url.includes('body='), 'a trimmed mail link should not carry the long body');
}

check(regionForState('OR') === 'West', 'Oregon should map to West');
check(
  leagueNameList(['ecnl', 'other']) === 'Elite Clubs National League (ECNL), Other / High school',
  'league names should use the proper labels',
);
check(!leagueNameList(['ecnl', 'other']).toLowerCase().includes('ecnl, high school'), 'league list should not use the short high school form');

const due = normalizeSaved(
  {
    programId: 'northwind',
    savedAt: '2026-10-01T00:00:00.000Z',
    status: 'emailed',
    contactedOn: '2026-10-01',
    followUpDate: null,
    note: '',
    coachId: null,
    subject: null,
    body: null,
  },
  'northwind',
);
check(needsFollowUp(due, '2026-10-11'), 'an email from 10 days ago should need a follow-up');
check(!needsFollowUp(due, '2026-10-10'), '9 days should stay off the follow-up list');

const stillWaiting = normalizeSaved(
  {
    programId: 'northwind',
    savedAt: '2026-10-01T00:00:00.000Z',
    status: 'emailed',
    contactedOn: '2026-10-05',
    followUpDate: null,
    note: 'Sent the film link',
    coachId: null,
    subject: null,
    body: null,
  },
  'northwind',
);
check(!needsFollowUp(stillWaiting, '2026-10-09'), 'a fresh email should stay emailed');
check(stillWaiting.note === 'Sent the film link', 'outreach notes should be kept');

const replied = normalizeSaved(
  {
    programId: 'northwind',
    savedAt: '2026-10-01T00:00:00.000Z',
    status: 'replied',
    contactedOn: '2026-10-01',
    followUpDate: '2026-10-01',
    note: '',
    coachId: null,
    subject: null,
    body: null,
  },
  'northwind',
);
check(!needsFollowUp(replied, '2026-10-20'), 'a reply should not be nudged as a follow-up');

const legacy = normalizeSaved(
  {
    programId: 'northwind',
    savedAt: '2026-10-01T00:00:00.000Z',
    status: 'follow_up_due' as never,
    followUpDate: '2026-10-08',
    coachId: null,
    subject: null,
    body: null,
  },
  'northwind',
);
check(legacy.status === 'emailed' && legacy.contactedOn === '2026-10-01', 'an old follow-up reminder should become an emailed date');
check(needsFollowUp(legacy, '2026-10-11'), 'that legacy email should be due after 10 days');

const draft: ProfileDraft = {
  name: 'Maya Chen',
  birthdate: '2010-04-12',
  gender: 'female',
  sport: 'soccer',
  sportSide: null,
  gradYear: 2028,
  positions: ['CB', 'GK'],
  primaryPosition: 'CB',
  clubTeam: 'Valley United',
  leagues: ['ecnl', 'ga'],
  otherLeague: '',
  yearsAtLevel: '3',
  fortyYard: '',
  shuttle: '',
  vertical: '',
  dominantSide: 'left',
  jerseyNumber: '4',
  heightFeet: '',
  heightInches: '',
  clubCoachName: 'Jordan Lee',
  clubCoachEmail: 'jordan@club.example.com',
  clubCoachPhone: '503-555-0142',
  highSchoolCoachName: '',
  highSchoolCoachEmail: '',
  highSchoolCoachPhone: '',
  highlightVideoUrl: 'https://video.example.com/maya',
  gpa: '3.6',
  gpaWeighted: false,
  sat: '',
  act: '',
  homeState: 'OR',
  preferredRegions: ['West'],
  openToAllLevels: true,
  levels: [],
  campusLife: [],
  schoolSizePreference: 'large',
  intendedMajors: ['Biology', 'Business'],
  customMajor: 'Sports medicine',
  asb: true,
  asbRole: 'President',
  valedictorian: false,
  salutatorian: false,
  honorRoll: true,
  nationalHonorSociety: true,
  apCourses: '4',
  honorsCourses: '',
  teamCaptain: true,
  scholarAthlete: '',
  serviceHours: '80',
  otherAchievement: '',
  proudOf: 'sticking with my club through a hard season',
  funFact: 'I bake bread for the team bus',
  budgetId: '15-30',
  parentEmail: 'parent@example.com',
  parentPhone: '(503) 555-0148',
  ncaaId: '',
};
check(Object.keys(validateDraft(draft)).length === 0, `draft should be valid: ${JSON.stringify(validateDraft(draft))}`);
const profile = profileFromDraft(draft, 'player-1');
check(profile.stats.dominantSide === 'left', 'dominant foot should be kept');
check(profile.stats.jerseyNumber === 4, 'jersey number should be kept');
check(profile.stats.yearsAtLevel === 3, 'years at league level should be kept');
check(profile.stats.clubCoach.email === 'jordan@club.example.com', 'club coach email should be kept');
check(profile.stats.highSchoolCoach.name === '', 'blank high school coach should stay blank');

const noCoaches: ProfileDraft = {
  ...draft,
  clubCoachName: '',
  clubCoachEmail: '',
  clubCoachPhone: '',
  highSchoolCoachName: '',
  highSchoolCoachEmail: '',
  highSchoolCoachPhone: '',
};
check(Object.keys(validateDraft(noCoaches)).length === 0, `coach step should allow every field to stay blank: ${JSON.stringify(validateDraft(noCoaches))}`);
const nameOnly: ProfileDraft = { ...noCoaches, highSchoolCoachName: 'Pat Nguyen' };
check(
  validateDraft(nameOnly).highSchoolCoachEmail == null && validateDraft(nameOnly).highSchoolCoachName == null,
  'a high school coach name should not require an email',
);
check(Boolean(validateDraft({ ...noCoaches, clubCoachEmail: 'not-an-email' }).clubCoachEmail), 'a filled-in coach email should be checked');
check(Boolean(validateDraft({ ...noCoaches, clubCoachPhone: '12' }).clubCoachPhone), 'a filled-in coach phone should be checked');
check(!validateDraft({ ...noCoaches, clubCoachEmail: 'coach@club.example.com' }).clubCoachEmail, 'a real-looking coach email should pass');
if (northwind) {
  const skipped = profileFromDraft(noCoaches, 'player-skip');
  const skippedEmail = buildIntroEmail(skipped, northwind, northwind.coaches[0], '2026-10-09');
  check(!/club coach|high school coach/i.test(skippedEmail.body), 'email should omit coach references when none were added');
  const namedOnly = profileFromDraft(nameOnly, 'player-hs');
  const namedEmail = buildIntroEmail(namedOnly, northwind, northwind.coaches[0], '2026-10-09');
  check(namedEmail.body.includes('My high school coach is Pat Nguyen.'), 'email should name a coach who has no email');
  check(!namedEmail.body.toLowerCase().includes('club coach'), 'email should omit the club coach when that contact is empty');
}
check(profile.sat === null, 'blank SAT should be null');
check(profile.gpaWeighted === false, 'GPA should default to unweighted');
const weightedDraft: ProfileDraft = { ...draft, gpa: '4.3', gpaWeighted: true };
check(Object.keys(validateDraft(weightedDraft)).length === 0, `weighted GPA 4.3 should be valid: ${JSON.stringify(validateDraft(weightedDraft))}`);
check(Object.keys(validateDraft({ ...draft, gpa: '6' })).length === 0, 'GPA 6.0 should be valid');
check(Boolean(validateDraft({ ...draft, gpa: '6.01' }).gpa), 'GPA above 6.0 should be rejected');
check(Boolean(validateDraft({ ...draft, gpa: '3.555' }).gpa), 'GPA with more than two decimals should be rejected');
check(formatGpa(4.3, true) === '4.3 weighted', 'weighted GPA should read 4.3 weighted');
if (northwind) {
  const weightedProfile = profileFromDraft(weightedDraft, 'player-gpa');
  const weightedEmail = buildIntroEmail(weightedProfile, northwind, northwind.coaches[0], '2026-10-09');
  check(weightedEmail.body.includes('GPA: 4.3 weighted'), 'coach email should show a weighted GPA');
  const outside = buildIntroEmail(
    { ...strong, positions: ['OB'], primaryPosition: 'OB' },
    northwind,
    northwind.coaches[0],
    '2026-10-09',
  );
  check(outside.body.toLowerCase().includes('outside back'), 'email should name Outside Back');
  check(!/fullback/i.test(outside.body) && outside.subject.includes('OB'), 'email should use OB, not Fullback');
  const unweightedFour = scoreProgram({ ...strong, gpa: 4, gpaWeighted: false }, northwind);
  const weightedHigh = scoreProgram({ ...strong, gpa: 4.3, gpaWeighted: true }, northwind);
  const unweightedAcademics = unweightedFour.factors.find((factor) => factor.key === 'academics')?.score ?? -1;
  const weightedAcademics = weightedHigh.factors.find((factor) => factor.key === 'academics')?.score ?? -1;
  check(
    weightedAcademics >= unweightedAcademics && comparableGpa(4.3, true) === 4,
    'a weighted GPA from 4.0 to 5.0 should compare as a 4.0, not a penalty',
  );
}
check(profile.leagues.includes('ecnl') && profile.leagues.includes('ga'), 'both leagues should be kept');
check(profile.primaryPosition === 'CB', 'primary position should be kept');
check(
  profile.intendedMajors.includes('Biology') &&
    profile.intendedMajors.includes('Business') &&
    profile.intendedMajors.includes('Sports medicine'),
  'selected majors and a custom major should be kept',
);
check(profile.honors.asbRole === 'President' && profile.honors.teamCaptain, 'honors should be kept');
check(profile.proudOf.includes('hard season') && profile.funFact.includes('bread'), 'personal notes should be kept');

const multi: PlayerProfile = { ...strong, positions: ['CB', 'ST'], primaryPosition: 'ST', leagues: ['ecnl', 'ga'] };
if (northwind) {
  const onlyCb = scoreProgram({ ...strong, positions: ['CB'], primaryPosition: 'CB' }, northwind);
  const onlySt = scoreProgram({ ...strong, positions: ['ST'], primaryPosition: 'ST' }, northwind);
  const both = scoreProgram(multi, northwind);
  const cbRoster = onlyCb.factors.find((factor) => factor.key === 'roster')?.score ?? -1;
  const stRoster = onlySt.factors.find((factor) => factor.key === 'roster')?.score ?? -1;
  const bothRoster = both.factors.find((factor) => factor.key === 'roster')?.score ?? -1;
  check(bothRoster === Math.max(cbRoster, stRoster), 'fit score should use the stronger of the selected positions');
  const multiEmail = buildIntroEmail(multi, northwind, northwind.coaches[0], '2026-10-09');
  check(multiEmail.body.toLowerCase().includes('center back'), 'email should name every selected position');
  check(multiEmail.body.toLowerCase().includes('striker'), 'email should name the second position');
  check(multiEmail.body.includes('ECNL') && multiEmail.body.includes('GA'), 'email should name every selected league');
  check(multiEmail.subject.startsWith('2028 ST/CB'), 'primary position should lead the subject');
}
const maleDeck = buildDeck(
  SAMPLE_PROGRAMS,
  { ...strong, gender: 'male' },
  emptyRecruiting(),
  SAMPLE_SPONSORS,
);
check(maleDeck.length === 0, 'male soccer should not show the women\'s sample deck');
check(migrateGender('girls') === 'female' && migrateGender('women') === 'female', 'girls and women should become Female');
check(migrateGender('boys') === 'male' && migrateGender('men') === 'male', 'boys and men should become Male');
check(migrateGender('unspecified') === null && migrateGender('Prefer not to say') === null, 'prefer not to say should ask for a choice');
if (northwind) {
  check(programMatchesAthlete(northwind, { sport: 'soccer', gender: 'female' }), 'Female should match a women\'s program');
  check(!programMatchesAthlete(northwind, { sport: 'soccer', gender: 'male' }), 'Male should not match a women\'s program');
  check(!programMatchesAthlete(northwind, { sport: 'soccer', gender: null }), 'a missing gender should not match a program');
}
check(SAMPLE_PROGRAMS.every((program) => program.sport === 'soccer' && program.side === 'women'), 'sample programs should be women\'s soccer');

const naiaDeck = buildDeck(
  SAMPLE_PROGRAMS,
  { ...strong, openToAllLevels: false, levels: ['NAIA'] },
  emptyRecruiting(),
  SAMPLE_SPONSORS,
);
const naiaPrograms = naiaDeck.filter((card) => card.type === 'program');
check(naiaPrograms.length === 6, `NAIA-only deck should have 6 programs, got ${naiaPrograms.length}`);
check(
  naiaPrograms.every((card) => card.type === 'program' && card.program.division === 'NAIA'),
  'level filter should drop other divisions',
);

if (northwind) {
  const lively = scoreProgram({ ...strong, campusLife: ['game-days', 'mountains'] }, northwind);
  check(lively.why.toLowerCase().includes('game days'), 'why line should mention a campus-life match');
  check(lively.total >= scoreProgram(strong, northwind).total, 'a campus-life match should not lower the score');
}

const missingParent = validateDraft({ ...draft, parentEmail: '' });
check(!missingParent.parentEmail, 'a blank parent email should still save');
check(Boolean(validateDraft({ ...draft, parentEmail: 'not-an-email' }).parentEmail), 'a bad parent email should be rejected');
check(Boolean(validateDraft({ ...draft, name: '' }).name), 'a blank name should be rejected');
check(Boolean(validateDraft({ ...draft, birthdate: '' }).birthdate), 'a blank birthday should be rejected');
check(Boolean(validateDraft({ ...draft, birthdate: '1990-01-01' }).birthdate), 'a birthday outside high school should be rejected');
check(Boolean(validateDraft({ ...draft, birthdate: '2004-01-01' }).birthdate), 'a birthday that misses the class year should be rejected');
check(!validateDraft({ ...draft, leagues: [] }).leagues, 'a blank league list should still save');
check(Boolean(validateDraft({ ...draft, clubTeam: '' }).clubTeam), 'a blank club should be rejected');
check(Boolean(validateDraft({ ...draft, jerseyNumber: '' }).jerseyNumber), 'a blank jersey should be rejected');
check(Boolean(validateDraft({ ...draft, dominantSide: null }).dominantSide), 'a blank dominant side should be rejected');
check(Boolean(validateDraft({ ...draft, gpa: '' }).gpa), 'a blank GPA should be rejected in the editor');
check(Boolean(validateDraft({ ...draft, intendedMajors: [], customMajor: '' }).intendedMajors), 'majors should be required in the editor');
const badParent = validateDraft({ ...draft, parentEmail: 'not-an-email' });
check(Boolean(badParent.parentEmail), 'parent email should be validated');
const missingPhone = validateDraft({ ...draft, parentPhone: '' });
check(!missingPhone.parentPhone, 'parent phone should be optional');
const badPhone = validateDraft({ ...draft, parentPhone: '123' });
check(Boolean(badPhone.parentPhone), 'a partial parent phone should be rejected');
check(profileFromDraft({ ...draft, parentPhone: '' }, 'player-1').parentPhone === '', 'a blank parent phone should stay blank');
const savedHeight = splitHeight(`5'6"`);
check(savedHeight.feet === '5' && savedHeight.inches === '6', 'a saved height with quote marks should split into feet and inches');
check(canonicalHeight('170 cm') === `5'7"`, 'a saved centimeter height should become feet and inches');
check(splitHeight(`5'6`).feet === '5' && splitHeight(`5'6`).inches === '6', 'a height without the inch mark should still migrate');
const withHeight = profileFromDraft({ ...draft, heightFeet: '5', heightInches: '6' }, 'player-1');
check(withHeight.stats.height === `5'6"`, 'feet and inches should be stored in the display format');
const badFeet = validateDraft({ ...draft, heightFeet: '8', heightInches: '2' });
check(Boolean(badFeet.heightFeet), 'feet above 7 should be rejected');
const badInches = validateDraft({ ...draft, heightFeet: '5', heightInches: '12' });
check(Boolean(badInches.heightInches), 'inches above 11 should be rejected');
const blankHeight = validateDraft({ ...draft, heightFeet: '', heightInches: '' });
check(!blankHeight.heightFeet && !blankHeight.heightInches, 'height should stay optional');
const flagDraft: ProfileDraft = {
  ...draft,
  sport: 'flag-football',
  positions: ['QB', 'WR'],
  primaryPosition: 'QB',
  leagues: ['ff-nfl', 'ff-other'],
  otherLeague: 'City flag',
  dominantSide: 'right',
  fortyYard: '4.95',
  shuttle: '',
  vertical: '24',
};
check(Object.keys(validateDraft(flagDraft)).length === 0, 'a flag football profile should validate');
const laxDraft: ProfileDraft = {
  ...draft,
  sport: 'lacrosse',
  sportSide: 'women',
  positions: ['ATT', 'DS'],
  primaryPosition: 'ATT',
  leagues: ['lax-club', 'lax-other'],
  otherLeague: 'City sticks',
  dominantSide: 'left',
  fortyYard: '5.10',
  shuttle: '',
  vertical: '',
};
check(Object.keys(validateDraft(laxDraft)).length === 0, 'a lacrosse profile should validate');
const laxProfile = profileFromDraft(laxDraft, 'player-lax');
check(laxProfile.stats.dominantSide === 'left' && laxProfile.stats.fortyYard === 5.1, 'lacrosse hand and 40 should be kept');
check(laxProfile.otherLeague === 'City sticks' && laxProfile.positions.includes('DS'), 'lacrosse other club and draw specialist should be kept');
check(!laxProfile.stats.shuttle && !laxProfile.stats.vertical, 'lacrosse should not keep flag-only measurables');
const flagProfile = profileFromDraft(flagDraft, 'player-flag');
check(flagProfile.stats.fortyYard === 4.95 && flagProfile.stats.vertical === 24, 'flag measurables should be kept');
check(flagProfile.stats.dominantSide === 'right' && flagProfile.otherLeague === 'City flag', 'throwing hand and other league should be kept');
check(Boolean(validateDraft({ ...flagDraft, fortyYard: '2' }).fortyYard), 'an impossible 40 should be rejected');
if (northwind) {
  check(
    buildIntroEmail(flagProfile, northwind, northwind.coaches[0], '2026-11-28').body.includes('quarterback'),
    'a flag email should name the position',
  );
}
check(draftFromProfile({ ...strong, stats: { ...strong.stats, height: `5'6"` } }).heightInches === '6', 'editing a saved height should fill inches');

check(REAL_PROGRAMS.length >= 90, `expected at least 90 real programs, got ${REAL_PROGRAMS.length}`);
check(new Set(REAL_PROGRAMS.map((program) => program.id)).size === REAL_PROGRAMS.length, 'real program ids are not unique');
for (const division of DIVISIONS) {
  const count = REAL_PROGRAMS.filter((program) => program.division === division).length;
  const minimum = division === 'NJCAA' ? 15 : 18;
  check(count >= minimum, `${division} real count ${count} is below ${minimum}`);
}
const emailPattern = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
for (const program of REAL_PROGRAMS) {
  check(program.sample === false, `${program.id} should not be marked sample`);
  check(program.photoSet == null && program.coachPortrait == null, `${program.id} should not use stock photos or illustrated coaches`);
  if (program.colorsVerified) {
    check(
      (program.colorSource === 'athletics-css' || program.colorSource === 'brand-guide') &&
        program.colors.every((color) => /^#[0-9A-Fa-f]{6}$/.test(color)),
      `${program.id} colors are marked verified without a source`,
    );
  }
  check(program.funFact == null && program.headCoachYears == null && program.rosterOrigin == null, `${program.id} has a fictional poster field`);
  check(Boolean(program.lastVerified && program.sources && program.sources.length > 0), `${program.id} needs a source and last-verified date`);
  check(Boolean(regionForState(program.state)), `${program.id} has an unknown state`);
  for (const coach of program.coaches) {
    check(coach.email == null || (emailPattern.test(coach.email) && !coach.email.endsWith('.example.com')), `${program.id} coach email is not a published address`);
  }
  for (const url of [program.athleticsUrl, program.questionnaireUrl, program.admissionsUrl, program.costUrl]) {
    check(url == null || url.startsWith('https://'), `${program.id} link is not https: ${url}`);
  }
  if (program.instagramHandle) {
    check(
      /^[A-Za-z0-9._]{2,30}$/.test(program.instagramHandle) &&
        instagramProfileUrl(program.instagramHandle) === `https://www.instagram.com/${program.instagramHandle}/`,
      `${program.id} instagram handle is not a profile`,
    );
    check(
      program.instagramKind === 'team' || program.instagramKind === 'athletics' || program.instagramKind === 'school',
      `${program.id} instagram needs a team, athletics, or school label`,
    );
    check(
      Boolean(program.instagramConfirmation?.url?.startsWith('https://') && program.instagramConfirmation.note),
      `${program.id} instagram needs a confirmation note`,
    );
  }
  if (program.record) {
    check(program.record.wins >= 0 && program.record.losses >= 0 && program.record.ties >= 0, `${program.id} record is invalid`);
  }
  for (const spot of program.roster) {
    check(POSITIONS.includes(spot.position) && spot.graduating <= spot.count && spot.graduating >= 0, `${program.id} roster row is invalid`);
  }
  if (program.division === 'NJCAA' && program.sport === 'soccer') {
    check(program.jucoDivision === 'D1' || program.jucoDivision === 'D2' || program.jucoDivision === 'D3', `${program.id} needs a JUCO tier`);
  }
  if (program.sport === 'flag-football') {
    check(program.side === 'women', `${program.id} flag football should be a women's program`);
    check(Boolean(program.athleticsUrl), `${program.id} flag football needs an athletics page`);
  }
}
const flagPrograms = REAL_PROGRAMS.filter((program) => program.sport === 'flag-football');
check(flagPrograms.length >= 200, `expected a flag football catalog, got ${flagPrograms.length}`);
check(flagPrograms.some((program) => program.division === 'NCAA D1'), 'flag football should include NCAA D1');
check(flagPrograms.every((program) => !program.ranking), 'flag football should not carry a poll rank without a dated official poll');
const laxPrograms = REAL_PROGRAMS.filter((program) => program.sport === 'lacrosse');
check(laxPrograms.length >= 500, `expected a women's lacrosse catalog, got ${laxPrograms.length}`);
check(laxPrograms.filter((program) => program.division === 'NCAA D1').length >= 120, 'lacrosse should include the Division I field');
check(laxPrograms.filter((program) => program.division === 'NCAA D2').length >= 100, 'lacrosse should include the Division II field');
check(laxPrograms.filter((program) => program.division === 'NCAA D3').length >= 250, 'lacrosse should include the Division III field');
check(laxPrograms.some((program) => program.division === 'NAIA'), 'lacrosse should include NAIA');
check(laxPrograms.every((program) => program.division !== 'NJCAA'), 'lacrosse should not include a JUCO tier');
check(
  !laxPrograms.some((program) => wantsLevel({ openToAllLevels: false, levels: ['NJCAA D1'] }, program)) &&
    laxPrograms.some((program) => wantsLevel({ openToAllLevels: false, levels: ['NCAA D1'] }, program)) &&
    flagPrograms.some((program) => wantsLevel({ openToAllLevels: true, levels: [] }, program)),
  'JUCO-only lacrosse matches nothing, D1 lacrosse still matches, and open to all keeps flag football',
);
check(laxPrograms.every((program) => (program.side === 'women' || program.side === 'men') && program.athleticsUrl), 'each lacrosse program needs an athletics page');
const mensLacrosse = laxPrograms.filter((program) => program.side === 'men');
check(mensLacrosse.length >= 300, `expected a men's lacrosse catalog, got ${mensLacrosse.length}`);
check(mensLacrosse.some((program) => program.division === 'NCAA D1'), "men's lacrosse should include Division I");
check(mensLacrosse.some((program) => program.division === 'NAIA'), "men's lacrosse should include NAIA");
check(laxPrograms.every((program) => !program.ranking && !program.record), 'lacrosse should not carry a poll rank or another sport record');
const floridaState = REAL_PROGRAMS.find((program) => program.id === 'florida-state');
check(Boolean(floridaState && floridaState.city === 'Tallahassee' && floridaState.state === 'FL'), 'Florida State location should come from Scorecard');
check(floridaState?.instagramHandle === 'nolesoccer', 'Florida State Instagram should be the handle on the athletics page');
check(
  floridaState?.ranking?.rank === 10 &&
    floridaState.ranking.poll === 'United Soccer Coaches NCAA Division I Women' &&
    floridaState.ranking.date === '2026-11-03' &&
    floridaState.nationalRank === 10,
  'Florida State should carry the November 3, 2026 coaches poll rank',
);
const vanderbilt = REAL_PROGRAMS.find((program) => program.id === 'vanderbilt');
check(vanderbilt?.ranking?.rank === 1, 'Vanderbilt should be number 1 in the current Division I poll');
const tcu = REAL_PROGRAMS.find((program) => program.id === 'tcu');
check(tcu?.ranking == null && tcu?.nationalRank == null, 'TCU is outside the current Top 25 and should not keep a rank');
check(
  Boolean(floridaState?.coaches.some((coach) => coach.email?.endsWith('@fsu.edu'))),
  'Florida State should keep a published fsu.edu coach email',
);
const stanford = REAL_PROGRAMS.find((program) => program.id === 'stanford');
check(stanford?.instagramHandle === 'stanfordwsoc', 'Stanford Instagram should be the handle in the women\'s soccer menu');
check(
  Boolean(stanford?.coaches.some((coach) => coach.email?.endsWith('@stanford.edu'))),
  'Stanford should keep a published stanford.edu coach email',
);

const install = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const parsed = parseUsage({
  id: install,
  name: 'profile',
  sport: 'soccer',
  levels: ['NCAA D1', 'open'],
  email: 'maya@example.com',
  athlete: 'Maya Chen',
});
check(parsed?.sport === 'soccer' && parsed.levels.join(',') === 'NCAA D1,open', 'usage profile event should keep sport and level');
check(!JSON.stringify(parsed).includes('maya@example.com') && !JSON.stringify(parsed).includes('Maya'), 'usage events should drop personal fields');
check(parseUsage({ id: 'not-a-uuid', name: 'open' }) == null, 'usage events need a random install id');
check(parseUsage({ id: install, name: 'location' }) == null, 'unknown usage events should be rejected');
let usage = emptyUsage();
usage = applyUsage(usage, { id: install, name: 'open', sport: null, levels: [], gender: null, side: null }, '2026-10-29');
usage = applyUsage(usage, { id: install, name: 'open', sport: null, levels: [], gender: null, side: null }, '2026-10-29');
usage = applyUsage(usage, { id: other, name: 'open', sport: null, levels: [], gender: null, side: null }, '2026-10-28');
if (parsed) {
  usage = applyUsage(usage, parsed, '2026-10-29');
  usage = applyUsage(usage, parsed, '2026-10-29');
}
const report = usageReport(usage, '2026-10-29');
check(report.totals.open === 3 && report.active.day === 1 && report.active.week === 2, 'opens count every time and people count once a day');
const bioView = parseUsage({ id: install, name: 'bio_view', nameOnPage: 'Maya Chen', slug: 'secret-slug' });
check(bioView?.name === 'bio_view' && !JSON.stringify(bioView).includes('Maya') && !JSON.stringify(bioView).includes('secret'), 'a bio view should be a count with no name or slug');
const fromBio = applyUsage(usage, { id: install, name: 'bio_signup', sport: null, levels: [], gender: null, side: null }, '2026-10-29');
check(fromBio.totals.bio_signup === 1 && fromBio.totals.bio_view === 0, 'a signup from a bio should count once');
check(report.totals.profile === 1 && report.sports.soccer === 1 && report.levels['NCAA D1'] === 1, 'a profile should count once, with sport and level totals');
const laxCount = parseUsage({ id: other, name: 'profile', sport: 'lacrosse', side: 'men', gender: 'male', levels: ['NCAA D1'] });
const laxUsage = laxCount ? applyUsage(emptyUsage(), laxCount, '2026-10-29') : emptyUsage();
check(laxUsage.sports['lacrosse:men'] === 1 && laxUsage.genders.male === 1, 'a lacrosse profile should count the side and the gender');
check(!JSON.stringify(laxUsage).includes('Maya'), 'a lacrosse count should not keep a name');
const notify = parseUsage({ id: install, name: 'notify', sport: 'lacrosse', email: 'parent@example.com' });
check(notify?.name === 'notify' && notify.sport === 'lacrosse' && !JSON.stringify(notify).includes('parent@'), 'a notify tap should keep the sport and drop the email');
const nudged = notify ? applyUsage(emptyUsage(), notify, '2026-11-29') : emptyUsage();
check(nudged.notify.lacrosse === 1 && nudged.totals.notify === 1 && Object.keys(nudged.days).length === 0, 'notify should count the sport and skip the install id');
check(parseUsage({ id: install, name: 'notify' }) == null, 'a notify tap without a sport should be ignored');
check(passwordsMatch('correct horse', 'correct horse') && !passwordsMatch('correct horse', 'wrong'), 'stats password should match exactly');

function bytesToBase64(bytes: number[]): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function checkPublishing(): Promise<void> {
  const repo = createMemoryRepo();
  const mail = recordingEmailProvider();
  const now = Date.parse('2026-11-22T12:00:00.000Z');
  const secret = 'secret-secret-secret-secret';
  const body = {
    playerId: 'player-1710000000000',
    secret,
    parentEmail: 'Parent@Example.com',
    name: 'Maya Chen',
    sport: 'soccer',
    positions: ['CB'],
    primaryPosition: 'CB',
    gradYear: 2028,
    club: 'Valley United',
    leagues: ['ecnl'],
    jerseyNumber: 4,
    dominantSide: 'left',
    yearsAtLevel: 3,
    height: "5'7\"",
    gpa: '3.6',
    homeState: 'OR',
    majors: ['Biology'],
    honors: 'Team captain',
    proudOf: 'a hard season',
    funFact: 'I bake bread',
    highlightUrl: 'https://video.example.com/maya',
    colleges: [{ name: 'Northwind College', division: 'NCAA D1', city: 'Portland', state: 'OR' }],
    birthdate: '2010-04-12',
    photo: null,
  };
  const published = await publishBio({ repo, email: mail, body, origin: 'https://collegematch.test', now });
  const token = published.mockApprovalUrl?.split('/approve/')[1] ?? '';
  const sent = mail.messages[0];
  check(published.delivery === 'mock' && token.length > 20, 'publish should return a one-time mock approval link');
  check(sent?.to === 'parent@example.com' && sent.text.includes(token) && sent.html.includes(token), 'the email should contain the approval link');
  check(sent?.html.includes('>Approve<') && sent.text.includes('72 hours') && sent.text.includes('works once'), 'the email should have an approve button, a 72-hour expiry, and a single use');
  check(sent?.text.toLowerCase().includes('ignore this email'), 'the email should say to ignore an unrecognized request');
  check(Boolean(sent) && !sent.text.includes('2010-04-12'), 'the email should not include the birthday');
  check((await publicBio(repo, published.slug)) == null, 'a pending bio should not be public');
  const preview = await previewBio(repo, token, now);
  check(preview?.snapshot.name === 'Maya Chen' && preview.snapshot.gradYear === 2028, 'the parent preview should show the bio');
  check(preview?.snapshot.position === 'Center back', 'the preview should show the position');
  check(preview?.snapshot.colleges[0]?.name === 'Northwind College', 'the preview should list a watched college');
  const snapshotJson = JSON.stringify(preview?.snapshot);
  check(!snapshotJson.includes('2010-04-12') && !snapshotJson.includes('parent@example.com'), 'the snapshot should drop birthday and parent email');
  check(!snapshotJson.includes('555'), 'the snapshot should not include the parent phone');
  const previewPage = preview ? renderPreview(preview, token) : '';
  check(previewPage.includes('noindex, nofollow') && previewPage.includes('Approve and publish'), 'the approval page should be a noindex preview with an approve button');
  check(!previewPage.includes('555-0148') && !previewPage.includes('parent@example.com'), 'the approval page should hide the parent phone and email');
  const tooSoon = await publishBio({ repo, email: mail, body, origin: 'https://collegematch.test', now: now + 1000 }).catch((error: unknown) => error);
  check(tooSoon instanceof Error && /minute/i.test(tooSoon.message), 'a second email inside a minute should be refused');
  check((await publicBio(repo, published.slug)) == null, 'a refused update should leave the bio unpublished');
  check((await approveBio(repo, token, now + TOKEN_TTL_MS + 1)) == null, 'an expired token should not approve');
  const approved = await approveBio(repo, token, now + 1000);
  check(approved?.status === 'approved', 'a parent approve should publish the bio');
  check((await approveBio(repo, token, now + 2000)) == null, 'the approval token should work once');
  const live = await publicBio(repo, published.slug);
  check(live?.snapshot.jersey === '#4' && live.snapshot.foot === 'Left foot', 'the public bio should show stats');
  const livePage = live ? renderPublicBio(live) : '';
  check(livePage.includes('name="robots" content="noindex, nofollow"') && livePage.includes('Class of 2028'), 'the public page should stay out of search results');
  check(livePage.includes('/brand/logo.svg') && livePage.includes('/?ref=bio') && livePage.includes('Get recruited.'), 'the public bio should carry the logo and a signup link');
  check(livePage.includes('og:title') && livePage.includes('twitter:card') && livePage.includes('/brand/og.png'), 'a shared bio link should have a preview card');
  check(!livePage.includes('parent@example.com'), 'the public bio card should not include the parent email');
  check(!previewPage.includes('og:image'), 'the approval link should not advertise a share card');
  const wrong = await publishBio({
    repo,
    email: mail,
    body: { ...body, secret: 'another-secret-secret-secret' },
    origin: 'https://collegematch.test',
    now: now + 120_000,
  }).catch((error: unknown) => error);
  check(wrong instanceof Error && wrong.message.includes('cannot change'), 'another device should not replace the bio');
  check((await publicBio(repo, published.slug))?.status === 'approved', 'a rejected publish should leave the approved page up');
  await unpublishBio(repo, { playerId: body.playerId, secret });
  check((await publicBio(repo, published.slug)) == null, 'unpublish should delete the public bio');
  check((await bioStatus(repo, { playerId: body.playerId, secret })).state === 'none', 'status after unpublish should be none');

  const jpeg = bytesToBase64([0xff, 0xd8, 0xff, 0xd9]);
  const withPhoto = await publishBio({
    repo,
    email: mail,
    body: { ...body, photo: { data: jpeg } },
    origin: 'https://collegematch.test',
    now: now + 180_000,
  });
  const stored = await repo.getByPlayer(body.playerId);
  check(withPhoto.state === 'pending' && stored?.photo?.contentType === 'image/jpeg', 'a jpeg should be stored while the bio is still private');
  check((await publicBio(repo, withPhoto.slug)) == null, 'a photo should not be public before approval');
  const commands = stored ? saveCommands(stored, null, now + 180_000) : [];
  const playerCommand = commands.find((command) => String(command[1]).startsWith('cm:bio:p:'));
  check(String(playerCommand?.[2]).includes('"status":"pending"'), 'the stored record should stay pending until approval');
  check(commands.some((command) => command[0] === 'SET' && String(command[1]).startsWith('cm:bio:pic:')), 'photo bytes should be stored apart from the bio');
  check(
    commands.some((command) => command[0] === 'SET' && String(command[1]).startsWith('cm:bio:tok:') && command.includes('EX')),
    'approval tokens should expire in Redis',
  );
  check(
    stored != null && removeCommands(stored).some((command) => command[0] === 'DEL' && String(command[1]).startsWith('cm:bio:pic:')),
    'unpublish should delete the photo',
  );
  const gif = bytesToBase64([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
  const badPhoto = await publishBio({
    repo,
    email: mail,
    body: { ...body, photo: { data: gif } },
    origin: 'https://collegematch.test',
    now: now + 300_000,
  }).catch((error: unknown) => error);
  check(badPhoto instanceof Error && badPhoto.message.includes('JPEG'), 'a gif should be rejected');
  check((await repo.getByPlayer(body.playerId))?.photo?.contentType === 'image/jpeg', 'a rejected photo should not replace the stored jpeg');

  const privacy = renderPrivacyPage();
  check(!privacy.includes('name="robots"'), 'the privacy policy page itself should not send noindex');
  check(
    privacy.toLowerCase().includes('parent') &&
      privacy.toLowerCase().includes('photo') &&
      privacy.includes('Unpublish') &&
      privacy.toLowerCase().includes('only the player'),
    'the privacy policy should cover the parent phone, photos, approval, and player-only deletion',
  );
  check(
    ROBOTS_TXT.includes('Disallow: /bio/') && ROBOTS_TXT.includes('Disallow: /approve/'),
    'robots.txt should disallow the bio and approval routes',
  );
  check(ROBOT_TAG === 'noindex, nofollow', 'bio responses should send noindex, nofollow');
  check(
    emailProviderError({ provider: 'resend' })?.includes('No email was sent') === true &&
      emailProviderError({ provider: 'resend', key: 're_test' })?.includes('No email was sent') === true &&
      emailProviderError({ provider: 'resend', key: 're_test', from: 'CollegeMatch <approve@example.com>' }) == null,
    'resend should refuse to send until both the key and the from address are set',
  );
  check(emailProviderError({}) == null, 'the email provider should default to the mock sender');
  const quiet = socialCard(strong, { nameStyle: 'first', includeGpa: false });
  const named = socialCard({ ...strong, ncaaId: '1234567890' }, { nameStyle: 'initial', includeGpa: true });
  const full = socialCard(strong, { nameStyle: 'full', includeGpa: true, bioUrl: 'https://collegematch.expo.app/bio/maya' });
  const quietJson = JSON.stringify(quiet);
  check(quiet.name === 'Maya' && named.name === 'Maya C.' && full.name === 'Maya Chen', 'the social name can be full, a first name, or a last initial');
  check(quiet.gpa == null && named.gpa === '3.6' && !quiet.stats.some((stat) => stat.label === 'GPA'), 'GPA stays off the social image unless the player opts in');
  check(
    !quietJson.includes('parent@') &&
      !quietJson.includes('555') &&
      !quietJson.includes('2010-04-12') &&
      !quietJson.includes('jordan@') &&
      !JSON.stringify(named).includes('1234567890'),
    'the social image should hide birthday, email, phone, parent contact, and the NCAA ID',
  );
  check(
    quiet.home.includes('Oregon') && quiet.club === 'Valley United' && quiet.stats.some((stat) => stat.value === '#4'),
    'the social image keeps the club, jersey, and home state, not a street address',
  );
  check(quiet.site === 'https://collegematch.expo.app' && quiet.bioUrl == null, 'without a published bio the card keeps the CollegeMatch site');
  check(
    full.bioUrl === 'https://collegematch.expo.app/bio/maya' &&
      full.bioLink === 'collegematch.expo.app/bio/maya' &&
      full.filmLink === 'video.example.com/maya-chen',
    'the card should link the public bio and the highlight video',
  );
  check(quiet.stats.some((stat) => stat.label === 'SAT' && stat.value === '1200'), 'a test score should be on the card');
  check(quiet.honors.includes('Captain') && quiet.majors.includes('Biology') && quiet.quote.includes('hard season'), 'honors, majors, and the proud line should be on the card');
  check(quiet.position === 'Center back' && quiet.sport === "Women's Soccer", 'the card should name the sport and the position');
  check(quiet.league?.badge === 'ECNL' && quiet.jerseyNumber === 4 && quiet.stamp == null && quiet.levelBadges.length === 0, 'the social card should feature the saved league and jersey');
  const d1Card = socialCard({ ...strong, openToAllLevels: false, levels: ['NCAA D1', 'NJCAA D1'] }, { nameStyle: 'full', includeGpa: false });
  check(
    d1Card.levelBadges.join(',') === 'NCAA D1,NJCAA / JUCO D1' && !JSON.stringify(d1Card).includes('parent@') && !JSON.stringify(d1Card).includes('1234567890'),
    'a chosen level should appear on the flyer without contact details',
  );
  check(featuredLeague(['ga', 'ecnl']) === 'ecnl' && leagueBadge('other') === 'HIGH SCHOOL', 'the featured league should be the strongest saved one');
  check(socialCard({ ...strong, leagues: [] }, { nameStyle: 'first', includeGpa: false, leagueId: null }).league == null, 'a missing league should stay off the card until she picks one');
  const stamped = socialCard(strong, {
    nameStyle: 'first',
    includeGpa: false,
    stamp: 'committed',
    schoolName: 'Florida International University',
    schoolColors: ['#FFCC00', '#081E3F'],
  });
  check(
    stamped.stamp === 'committed' &&
      stamped.schoolName === 'Florida International University' &&
      stamped.majors.includes('Biology') &&
      !JSON.stringify(stamped).includes('parent@'),
    'a committed stamp can name one school without copying parent contact',
  );
  check(
    matchSchool('Florida International', [
      { schoolName: 'Florida International University', colors: ['#FFCC00', '#081E3F'], colorsVerified: true },
    ]).colors?.[0] === '#FFCC00' &&
      matchSchool('Somewhere Else', [
        { schoolName: 'Florida International University', colors: ['#FFCC00', '#081E3F'], colorsVerified: true },
      ]).colors == null,
    'school colors should come only from a verified program match',
  );
}

if (northwind) {
  const explained = readMatch(strong, northwind);
  check(explained.reasons.includes('Your state'), 'a home-state school should say so');
  check(explained.reasons.includes('D1'), 'the division should be named');
  check(explained.reasons.includes('strong academic fit'), 'GPA near the school average should be a strong fit');
  check(explained.reasons.includes('large campus'), 'a matching size should be named');
  check(reasonLine(explained).includes(' · '), 'reasons should read as a short line');
  const bare = {
    ...northwind,
    schoolSize: null,
    enrollment: null,
    academics: { avgGpa: null, avgSat: null, avgAct: null },
  };
  const gpaOnly = { ...strong, sat: null, act: null, gpa: 3.8, schoolSizePreference: 'any' as const };
  const quiet = readMatch(gpaOnly, bare);
  check(quiet.academic == null && academicBand(gpaOnly, bare) == null, 'a GPA should not be compared when the school has no GPA');
  check(!quiet.reasons.some((reason) => /academic|campus/i.test(reason)), 'missing size and GPA should stay out of the reason line');
  check(
    !passesFilters(gpaOnly, bare, { divisions: [], regions: [], states: [], sizes: ['large'], academic: 'any' }),
    'a size filter should hide schools with no enrollment',
  );
  check(
    passesFilters(strong, northwind, { divisions: ['NCAA D1'], regions: ['West'], states: ['OR'], sizes: ['large'], academic: 'strong' }),
    'Northwind should pass a D1, West, Oregon, large, strong filter',
  );
}
check(REAL_PROGRAMS.every((program) => program.academics.avgGpa == null), 'the real catalog should not invent a typical GPA');
check(
  REAL_PROGRAMS.some((program) => program.academics.avgSat != null || program.academics.avgAct != null),
  'the real catalog should keep Scorecard test averages',
);
check(
  REAL_PROGRAMS.every(
    (program) => program.enrollment == null || program.schoolSize != null,
  ),
  'enrollment should be the source of school size',
);
const firstSpot = togglePosition({ positions: [], primaryPosition: null }, 'CB');
check(firstSpot.positions[0] === 'CB' && firstSpot.primaryPosition === 'CB', 'the first position pick should become primary');
const secondSpot = togglePosition(firstSpot, 'ST');
check(
  secondSpot.positions.join(',') === 'CB,ST' && secondSpot.primaryPosition === 'CB',
  'another position should stay secondary',
);
const droppedPrimary = togglePosition(secondSpot, 'CB');
check(droppedPrimary.primaryPosition === 'ST' && droppedPrimary.positions.join(',') === 'ST', 'removing the primary should promote the next spot');
check(sportSetup('soccer').positions.length > 1, 'soccer should offer more than one position');
check(sportSetup('flag-football').positions.length > 1, 'flag football should offer more than one position');
check(sportSetup('lacrosse', 'women').positions.length > 1, "women's lacrosse should offer more than one position");
check(
  sportSetup('lacrosse', 'men').positions.some((item) => item.id === 'FOGO') && sportSetup('lacrosse', 'men').positions.length > 1,
  "men's lacrosse should offer faceoff and more than one position",
);
const quick = buildQuickProfile({
  name: 'Alex Rivera',
  birthdate: '2011-03-04',
  gender: 'male',
  sport: 'lacrosse',
  sportSide: 'men',
  positions: ['FOGO', 'MID'],
  primaryPosition: 'FOGO',
  gradYear: 2029,
  homeState: 'CA',
  regions: [],
  openToAllLevels: false,
  levels: ['NCAA D1', 'NJCAA D2'],
  gpa: null,
  clubTeam: 'Prime Stick',
  bio: '',
});
check(
  quick.name === 'Alex Rivera' &&
    quick.birthdate === '2011-03-04' &&
    quick.gender === 'male' &&
    quick.sportSide === 'men' &&
    quick.primaryPosition === 'FOGO' &&
    quick.positions.join(',') === 'FOGO,MID' &&
    quick.clubTeam === 'Prime Stick',
  'a men’s lacrosse setup should keep the name, birthday, club, positions, and primary',
);
check(quick.gpa == null && quick.leagues.length === 0, 'skipped GPA and league should stay empty');
check(ageOn('2010-04-12', '2028-06-01') === 18, 'age should count the birthday');
check(quick.preferredRegions.includes('West'), 'a home state should set the region');
check(
  !quick.openToAllLevels && quick.levels.join(',') === 'NCAA D1,NJCAA D2',
  'setup should keep the levels she picked, including a JUCO tier',
);
check(
  wantsLevel(quick, { division: 'NCAA D1', jucoDivision: null }) &&
    wantsLevel(quick, { division: 'NJCAA', jucoDivision: 'D2' }) &&
    !wantsLevel(quick, { division: 'NCAA D2', jucoDivision: null }) &&
    !wantsLevel(quick, { division: 'NAIA', jucoDivision: null }),
  'the first swipe should only include the levels she picked',
);
check(
  wantsLevel({ openToAllLevels: false, levels: [] }, { division: 'NAIA', jucoDivision: null }) &&
    resolveOpenToAll(false, 0) &&
    !resolveOpenToAll(false, 1),
  'a short setup saved with no levels should stay open to all',
);
check(!validateDraft(draftFromProfile(quick)).levels, 'picked levels should satisfy the editor');
const d1Options = catalogOptions(SAMPLE_PROGRAMS, { ...strong, openToAllLevels: false, levels: ['NCAA D1'] });
check(d1Options.divisions.length === 1 && d1Options.divisions[0] === 'NCAA D1', 'a D1-only player should only see D1 in the Discover filter');
const board = profileCompleteness(quick, false);
check(board.items.find((item) => item.id === 'sport')?.done === true, 'sport should count as done');
check(board.items.find((item) => item.id === 'gpa')?.done === false, 'a skipped GPA should stay open on the profile');
check(board.done < board.total, 'a short setup should not pretend the profile is full');
const gaps = validateDraft(draftFromProfile(quick));
check(Boolean(gaps.jerseyNumber && gaps.dominantSide && gaps.gpa && gaps.intendedMajors), 'the editor should highlight fields the short setup left empty');
check(!gaps.name && !gaps.birthdate && !gaps.clubTeam && !gaps.leagues && !gaps.parentEmail, 'name, birthday, and club should pass, and leagues plus parent email stay optional');

void (async () => {
  await checkPublishing();
  const pdf = await buildResumePdf({ ...strong, ncaaId: '1234567890', stats: { ...strong.stats, height: '5\'7"' } });
  const pdfText = new TextDecoder().decode(pdf);
  check(pdf[0] === 0x25 && pdfText.startsWith('%PDF'), 'CV should be a PDF');
  check(pdfText.includes('/Count 1'), 'CV should be one page');
  check(pdfText.includes('Maya Chen') && pdfText.includes('1234567890') && pdfText.includes("5'7"), 'CV should include the player, NCAA ID, and height');
  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log(
    `Catalog OK: ${SAMPLE_PROGRAMS.length} sample programs, ${REAL_PROGRAMS.length} real programs, fit score and email checks passed.`,
  );
})();
