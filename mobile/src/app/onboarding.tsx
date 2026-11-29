import { Ionicons } from '@expo/vector-icons';
import { router, useGlobalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoon } from '../components/ComingSoon';
import {
  AboutFields,
  AcademicFields,
  CoachFields,
  GameFields,
  IdentityFields,
  PreferenceFields,
  SoccerFields,
} from '../components/ProfileFields';
import { revealFields } from '../components/formScroll';
import { AppText, Button, ProgressBar, Screen } from '../components/ui';
import { PLAYMAKERS, PRIVACY_LINE } from '../copy';
import { openPrivacyPolicy } from '../lib/links';
import { formatGpa, joinLabels } from '../data/format';
import { formatHeight } from '../data/height';
import { emptyDraft, majorsFromDraft, profileFromDraft, validateDraft, type ProfileDraft } from '../data/profileDraft';
import { rememberBioSource } from '../data/source';
import { trackProfileCompleted } from '../data/usage';
import { stateName } from '../data/regions';
import { WELCOME_SHOWCASE, welcomeImage } from '../components/welcomeImages';
import {
  dominantSideDisplay,
  GENDER_LABEL,
  leagueNameList,
  positionSlash,
  programMatchesAthlete,
  sideStatLabel,
  sportChoiceLabel,
  sportHeading,
  yearsStatLabel,
} from '../data/sports';
import { CAMPUS_LIFE_LABEL, LEVEL_LABEL } from '../data/types';
import { SPORTS, type Sport } from '../data/types';
import { expoGoToolsClearance } from '../lib/expoGo';
import { useAppState } from '../state/AppState';
import { colors, radius } from '../theme';

const STEPS = ['welcome', 'you', 'soccer', 'game', 'coaches', 'academics', 'about', 'preferences', 'review', 'comingSoon'] as const;
type Step = (typeof STEPS)[number];

const STEP_FIELDS: Record<Step, (keyof ProfileDraft)[]> = {
  welcome: [],
  comingSoon: [],
  you: ['sport', 'sportSide', 'name', 'birthdate', 'gender', 'gradYear', 'homeState'],
  soccer: ['positions', 'primaryPosition', 'clubTeam', 'leagues'],
  game: ['highlightVideoUrl', 'dominantSide', 'yearsAtLevel', 'jerseyNumber', 'heightFeet', 'heightInches'],
  coaches: [
    'clubCoachName',
    'clubCoachEmail',
    'clubCoachPhone',
    'highSchoolCoachName',
    'highSchoolCoachEmail',
    'highSchoolCoachPhone',
  ],
  academics: [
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
  ],
  about: ['proudOf', 'funFact'],
  preferences: ['levels', 'preferredRegions', 'schoolSizePreference', 'budgetId', 'parentEmail', 'campusLife'],
  review: [],
};

const TITLES: Record<'you' | 'game' | 'coaches' | 'academics' | 'about' | 'preferences', string> = {
  you: 'About you',
  game: 'Your game',
  coaches: 'Your coaches',
  academics: 'Academics',
  about: 'About me',
  preferences: "Where you'll thrive",
};

export default function OnboardingScreen() {
  const { saveProfile, programs } = useAppState();
  const params = useGlobalSearchParams<{ ref?: string }>();
  useEffect(() => {
    if (params.ref === 'bio') void rememberBioSource();
  }, [params.ref]);
  const insets = useSafeAreaInsets();
  const toolsClearance = expoGoToolsClearance();
  const [step, setStep] = useState<Step>('welcome');
  const [draft, setDraft] = useState<ProfileDraft>(emptyDraft());
  const [welcomeFrame, setWelcomeFrame] = useState(0);

  useEffect(() => {
    if (draft.sport) return;
    const timer = setInterval(() => {
      setWelcomeFrame((frame) => (frame + 1) % WELCOME_SHOWCASE.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [draft.sport]);
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileDraft, string>>>({});
  const index = STEPS.indexOf(step);

  function patch(next: Partial<ProfileDraft>) {
    setDraft((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const cleared = { ...current };
      for (const key of Object.keys(next) as (keyof ProfileDraft)[]) delete cleared[key];
      return cleared;
    });
  }

  function sportOpen(sport: Sport): boolean {
    if (!draft.gender) return programs.some((program) => program.sport === sport);
    return programs.some((program) =>
      programMatchesAthlete(program, { sport, gender: draft.gender, sportSide: draft.sportSide }),
    );
  }

  function back() {
    setErrors({});
    if (step === 'comingSoon') {
      setStep('you');
      return;
    }
    if (index <= 0) return;
    setStep(STEPS[index - 1]);
  }

  async function forward() {
    const fields = STEP_FIELDS[step];
    const found = validateDraft(draft);
    const visible = Object.fromEntries(fields.filter((field) => found[field]).map((field) => [field, found[field]]));
    if (Object.keys(visible).length > 0) {
      setErrors(visible);
      revealFields(fields.filter((field) => visible[field]));
      return;
    }
    setErrors({});
    if (step === 'you') {
      const open = draft.sport != null && draft.gender != null && sportOpen(draft.sport);
      setStep(open ? 'soccer' : 'comingSoon');
      return;
    }
    if (step === 'review') {
      const all = validateDraft(draft);
      if (Object.keys(all).length > 0) {
        const order: Step[] = ['you', 'soccer', 'game', 'coaches', 'academics', 'about', 'preferences'];
        const next = order.find((item) => STEP_FIELDS[item].some((field) => all[field]));
        setErrors(all);
        if (next) {
          setStep(next);
          revealFields(STEP_FIELDS[next].filter((field) => all[field]));
        }
        return;
      }
      const profile = profileFromDraft(draft);
      await saveProfile(profile);
      trackProfileCompleted(profile.sport, profile.openToAllLevels ? ['open'] : profile.levels, profile.gender, profile.sportSide);
      router.replace('/(tabs)');
      return;
    }
    setStep(STEPS[index + 1]);
  }

  if (step === 'welcome') {
    return (
      <ImageBackground
        source={draft.sport ? welcomeImage(draft.sport) : welcomeImage(WELCOME_SHOWCASE[welcomeFrame])}
        style={[styles.welcome, { paddingTop: insets.top + 28 }]}
        imageStyle={styles.welcomeImage}
      >
        <StatusBar style="light" />
        <View style={styles.scrim} />
        <View style={styles.scrimBottom} />
        <View style={styles.welcomeBody}>
          <View style={styles.fan}>
            <View style={[styles.fanCard, styles.fanLeft]} />
            <View style={[styles.fanCard, styles.fanRight]} />
            <View style={[styles.fanCard, styles.fanFront]}>
              <AppText variant="label" color={colors.ink} style={styles.fitLabel}>
                Fit
              </AppText>
              <AppText variant="title" style={styles.fitNumber}>
                91
              </AppText>
              <AppText variant="caption" color={colors.ink}>
                Your next campus
              </AppText>
            </View>
          </View>
          <AppText variant="display" color="#F4F1EA">
            College{'\n'}
            <AppText variant="displayItalic" color={colors.lime}>
              Match
            </AppText>
          </AppText>
          <AppText variant="title" color="#F4F1EA" style={styles.welcomeLead}>
            You've got this.
          </AppText>
          <AppText variant="body" color="#E7F3EC" style={styles.welcomeCopy}>
            {PLAYMAKERS[0].toUpperCase()}
            {PLAYMAKERS.slice(1)} find where they fit, one swipe at a time.
          </AppText>
          <AppText variant="caption" color="#D5E6DC">
            {PRIVACY_LINE}
          </AppText>
          <Pressable accessibilityRole="link" onPress={openPrivacyPolicy} hitSlop={8}>
            <AppText variant="caption" color={colors.lime}>
              Privacy policy
            </AppText>
          </Pressable>
          <View style={styles.welcomeButton}>
            <Button label="Build my profile" kind="lime" onPress={forward} />
          </View>
        </View>
      </ImageBackground>
    );
  }

  if (step === 'comingSoon' && draft.sport) {
    return (
      <Screen extraTop={toolsClearance}>
        <StatusBar style="dark" />
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <ComingSoon
          sport={draft.sport}
          detail={
            draft.gender === 'male' && (draft.sport === 'soccer' || draft.sport === 'flag-football')
              ? `Men's ${draft.sport === 'flag-football' ? 'flag football' : 'soccer'} is coming soon. We'll let you know when those programs are ready to swipe.`
              : undefined
          }
          actionLabel={
            draft.sport === 'flag-football'
              ? "Show women's flag football"
              : draft.sport === 'lacrosse'
                ? "Show women's lacrosse"
                : "Try women's soccer"
          }
          onTrySoccer={() => {
            setDraft((current) => ({
              ...current,
              sport: draft.sport === 'flag-football' || draft.sport === 'lacrosse' ? draft.sport : 'soccer',
              gender: 'female',
            }));
            setStep('you');
          }}
        />
      </Screen>
    );
  }

  const formProgress = step === 'review' ? 1 : index / 7;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <StatusBar style="dark" />
      <Screen
        scroll
        footer={
          <View style={step === 'coaches' ? styles.footerStack : undefined}>
            <Button label={step === 'review' ? 'Show my matches' : 'Continue'} onPress={forward} />
            {step === 'coaches' ? <Button label="Skip for now" kind="ghost" onPress={forward} /> : null}
          </View>
        }
      >
        <View style={[styles.stepHead, toolsClearance ? { paddingRight: toolsClearance } : null]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={colors.ink} />
          </Pressable>
          <View style={styles.progress}>
            <ProgressBar value={formProgress} />
          </View>
        </View>
        {step === 'review' ? (
          <Review draft={draft} />
        ) : (
          <>
            <AppText variant="title" style={styles.stepTitle}>
              {step === 'soccer'
                ? sportHeading(draft.sport ?? 'soccer')
                : step === 'you' ||
                    step === 'game' ||
                    step === 'coaches' ||
                    step === 'academics' ||
                    step === 'about' ||
                    step === 'preferences'
                  ? TITLES[step]
                  : ''}
            </AppText>
            {step === 'you' ? (
              <IdentityFields
                draft={draft}
                onChange={patch}
                errors={errors}
                openSports={SPORTS.filter((sport) => sportOpen(sport))}
              />
            ) : null}
            {step === 'soccer' ? <SoccerFields draft={draft} onChange={patch} errors={errors} /> : null}
            {step === 'game' ? <GameFields draft={draft} onChange={patch} errors={errors} /> : null}
            {step === 'coaches' ? (
              <CoachFields draft={draft} onChange={patch} errors={errors} showLaterNote />
            ) : null}
            {step === 'academics' ? <AcademicFields draft={draft} onChange={patch} errors={errors} /> : null}
            {step === 'about' ? <AboutFields draft={draft} onChange={patch} errors={errors} /> : null}
            {step === 'preferences' ? <PreferenceFields draft={draft} onChange={patch} errors={errors} /> : null}
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Review({ draft }: { draft: ProfileDraft }) {
  const foot = draft.sport ? dominantSideDisplay(draft.sport, draft.dominantSide) : null;
  const hs = draft.highSchoolCoachName.trim();
  return (
    <View>
      <AppText variant="title">Look right?</AppText>
      <AppText variant="body" style={styles.reviewLead}>
        We'll use this to rank schools for {PLAYMAKERS}. You can edit it anytime.
      </AppText>
      <View style={styles.reviewCard}>
        <Line label="Name" value={`${draft.name} · ${draft.gradYear}`} />
        <Line label="Birthday" value={draft.birthdate} />
        <Line label="Gender" value={draft.gender ? GENDER_LABEL[draft.gender] : ''} />
        <Line label="Sport" value={draft.sport ? sportChoiceLabel(draft.sport, draft.sportSide) : ''} />
        <Line label="From" value={stateName(draft.homeState)} />
        <Line label="Positions" value={positionSlash(draft.positions, draft.primaryPosition)} />
        <Line label="Club" value={draft.clubTeam} />
        <Line label="Leagues" value={leagueNameList(draft.leagues, draft.otherLeague)} />
        <Line label={draft.sport ? sideStatLabel(draft.sport) : 'Foot'} value={foot ?? 'Not added'} />
        <Line label="Jersey" value={draft.jerseyNumber ? `#${draft.jerseyNumber}` : ''} />
        {draft.sport === 'flag-football' || draft.sport === 'lacrosse' ? <Line label="40" value={draft.fortyYard || 'Not added'} /> : null}
        {draft.sport === 'flag-football' ? <Line label="Shuttle" value={draft.shuttle || 'Not added'} /> : null}
        {draft.sport === 'flag-football' ? <Line label="Vertical" value={draft.vertical ? `${draft.vertical}"` : 'Not added'} /> : null}
        <Line label="Height" value={formatHeight(draft.heightFeet, draft.heightInches) || 'Not added'} />
        <Line label="NCAA ID" value={draft.ncaaId.trim() || 'Not added'} />
        <Line label={draft.sport ? yearsStatLabel(draft.sport) : 'Years at level'} value={draft.yearsAtLevel} />
        <Line label="Club coach" value={draft.clubCoachName.trim() || 'Not added'} />
        <Line label="High school coach" value={hs || 'Not added'} />
        <Line label="Highlight" value={draft.highlightVideoUrl || 'Not added'} />
        <Line label="GPA" value={draft.gpa.trim() ? formatGpa(Number(draft.gpa), draft.gpaWeighted) : ''} />
        <Line label="Majors" value={joinLabels(majorsFromDraft(draft))} />
        <Line label="Honors" value={honorLine(draft)} />
        <Line label="Proud of" value={draft.proudOf.trim() || 'Not added'} />
        <Line label="Fun fact" value={draft.funFact.trim() || 'Not added'} />
        <Line
          label="Level"
          value={draft.openToAllLevels ? 'Open to all' : draft.levels.map((level) => LEVEL_LABEL[level]).join(', ')}
        />
        <Line label="Regions" value={draft.preferredRegions.join(', ')} />
        <Line
          label="Campus life"
          value={
            draft.campusLife.length > 0
              ? draft.campusLife.map((life) => CAMPUS_LIFE_LABEL[life]).join(', ')
              : 'Not added'
          }
        />
        <Line label="Parent email" value={draft.parentEmail} />
      </View>
    </View>
  );
}

function honorLine(draft: ProfileDraft): string {
  const bits = [
    draft.valedictorian ? 'Valedictorian' : null,
    draft.salutatorian ? 'Salutatorian' : null,
    draft.nationalHonorSociety ? 'National Honor Society' : null,
    draft.honorRoll ? "Principal's list" : null,
    draft.asb ? (draft.asbRole.trim() ? `ASB, ${draft.asbRole.trim()}` : 'ASB') : null,
    draft.teamCaptain ? 'Team captain' : null,
    draft.apCourses.trim() ? `${draft.apCourses.trim()} AP` : null,
    draft.serviceHours.trim() ? `${draft.serviceHours.trim()} service hours` : null,
    draft.otherAchievement.trim() || null,
  ].filter((item): item is string => Boolean(item));
  return bits.length > 0 ? joinLabels(bits) : 'Not added';
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText variant="caption">{label}</AppText>
      <AppText variant="headline">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  welcome: {
    flex: 1,
    backgroundColor: colors.greenDark,
  },
  welcomeImage: { resizeMode: 'cover' },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 24, 18, 0.55)',
  },
  scrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '58%',
    backgroundColor: 'rgba(6, 24, 18, 0.5)',
  },
  welcomeBody: { flex: 1, paddingHorizontal: 24, paddingBottom: 28 },
  welcomeLead: { marginTop: 16, fontSize: 28, lineHeight: 34 },
  fan: { height: 170, marginBottom: 28 },
  fanCard: {
    position: 'absolute',
    width: 150,
    height: 120,
    borderRadius: 22,
  },
  fanLeft: { backgroundColor: '#145C40', left: 18, top: 28, transform: [{ rotate: '-10deg' }] },
  fanRight: { backgroundColor: '#1C6B4A', right: 18, top: 22, transform: [{ rotate: '8deg' }] },
  fanFront: {
    backgroundColor: colors.lime,
    left: 78,
    top: 18,
    padding: 14,
    justifyContent: 'center',
  },
  fitLabel: { marginBottom: 0 },
  fitNumber: { fontSize: 36, lineHeight: 40 },
  welcomeCopy: { marginTop: 14, marginBottom: 16 },
  welcomeButton: { marginTop: 'auto' },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  progress: { flex: 1 },
  stepTitle: { marginBottom: 18 },
  footerStack: { gap: 4 },
  reviewLead: { marginTop: 8, marginBottom: 16 },
  reviewCard: {
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 16,
    gap: 12,
  },
  line: { gap: 2 },
});
