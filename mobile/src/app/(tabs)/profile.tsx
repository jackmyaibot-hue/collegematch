import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { FormScroll, revealFields } from '../../components/formScroll';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AboutFields,
  AcademicFields,
  CoachFields,
  GameFields,
  IdentityFields,
  PreferenceFields,
  SoccerFields,
} from '../../components/ProfileFields';
import { DownloadCvButton } from '../../components/DownloadCvButton';
import { PublishBio } from '../../components/PublishBio';
import { AppText, Button, SampleBanner } from '../../components/ui';
import { PRIVACY_LINE } from '../../copy';
import { openPrivacyPolicy } from '../../lib/links';
import { FIT_FACTORS } from '../../data/fitScore';
import { formatGpa, formatLongDate, joinLabels } from '../../data/format';
import { draftFromProfile, FIELD_ORDER, profileFromDraft, validateDraft, type ProfileDraft } from '../../data/profileDraft';
import {
  dominantSideDisplay,
  GENDER_LABEL,
  leagueNameList,
  positionSlash,
  programMatchesAthlete,
  sideStatLabel,
  SPORT_LABEL,
  sportChoiceLabel,
  yearsStatLabel,
} from '../../data/sports';
import { CAMPUS_LIFE_LABEL, LEVEL_LABEL, SPORTS, type HonorsProfile, type Sport } from '../../data/types';
import { stateName } from '../../data/regions';
import { useAppState } from '../../state/AppState';
import { colors, radius } from '../../theme';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { profile, programs, recruiting, saveProfile, clearAll, resetPasses } = useAppState();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft | null>(profile ? draftFromProfile(profile) : null);
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileDraft, string>>>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  if (!profile || !draft) return null;
  const passed = Object.keys(recruiting.passed).length;
  const saved = Object.keys(recruiting.saved).length;

  function patch(next: Partial<ProfileDraft>) {
    setDraft((current) => (current ? { ...current, ...next } : current));
    setErrors((current) => {
      const cleared = { ...current };
      for (const key of Object.keys(next) as (keyof ProfileDraft)[]) delete cleared[key];
      return cleared;
    });
  }

  async function save() {
    const found = validateDraft(draft!);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      revealFields(FIELD_ORDER.filter((field) => found[field]));
      return;
    }
    await saveProfile(profileFromDraft(draft!, profile!.id));
    setErrors({});
    setEditing(false);
  }

  function erase() {
    if (!confirmReset) {
      setConfirmReset(true);
      setResetError(null);
      return;
    }
    clearAll().catch((caught: unknown) => {
      setConfirmReset(false);
      setResetError(caught instanceof Error ? caught.message : 'Could not erase the profile.');
    });
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <FormScroll
        style={styles.flex}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        <AppText variant="title">{profile.name}</AppText>
        <AppText variant="body" style={styles.lead}>
          Class of {profile.gradYear} · {profile.sport === 'lacrosse' && profile.sportSide === 'men' ? "Men's lacrosse" : SPORT_LABEL[profile.sport]} ·{' '}
          {positionSlash(profile.positions, profile.primaryPosition)} · {profile.clubTeam}
        </AppText>
        {dominantSideDisplay(profile.sport, profile.stats.dominantSide) ? (
          <View style={[styles.mark, profile.stats.dominantSide === 'left' && styles.markLeft]}>
            <AppText variant="label">{dominantSideDisplay(profile.sport, profile.stats.dominantSide)}</AppText>
            <AppText variant="headline">
              #{profile.stats.jerseyNumber ?? '—'} · {profile.stats.yearsAtLevel}{' '}
              {profile.stats.yearsAtLevel === 1 ? 'year' : 'years'}{' '}
              {profile.sport === 'flag-football' || profile.sport === 'lacrosse' ? 'playing' : 'at this level'}
            </AppText>
          </View>
        ) : null}
        <SampleBanner />
        <View style={styles.stats}>
          <Stat label="Saved" value={String(saved)} />
          <Stat label="Passed" value={String(passed)} />
          <Stat label="Home" value={stateName(profile.homeState)} />
        </View>

        {editing ? (
          <View style={styles.form}>
            <IdentityFields
              draft={draft}
              onChange={patch}
              errors={errors}
              openSports={SPORTS.filter((sport: Sport) =>
                programs.some((program) => programMatchesAthlete(program, { sport, gender: draft.gender, sportSide: draft.sportSide })),
              )}
            />
            <SoccerFields draft={draft} onChange={patch} errors={errors} />
            <GameFields draft={draft} onChange={patch} errors={errors} />
            <CoachFields draft={draft} onChange={patch} errors={errors} />
            <AcademicFields draft={draft} onChange={patch} errors={errors} />
            <AboutFields draft={draft} onChange={patch} errors={errors} />
            <PreferenceFields draft={draft} onChange={patch} errors={errors} />
            <Button label="Save profile" onPress={save} />
            <Button
              label="Cancel"
              kind="ghost"
              onPress={() => {
                setDraft(draftFromProfile(profile));
                setErrors({});
                setEditing(false);
              }}
            />
          </View>
        ) : (
          <View style={styles.summary}>
            <Row label="Birthday" value={formatLongDate(profile.birthdate)} />
            <Row label="Gender" value={profile.gender ? GENDER_LABEL[profile.gender] : 'Choose Female or Male'} />
            <Row label="Sport" value={sportChoiceLabel(profile.sport, profile.sportSide)} />
            <Row label="Positions" value={positionSlash(profile.positions, profile.primaryPosition)} />
            <Row label={sideStatLabel(profile.sport)} value={dominantSideDisplay(profile.sport, profile.stats.dominantSide) || 'Not added'} />
            <Row label="Jersey" value={profile.stats.jerseyNumber == null ? 'Not added' : `#${profile.stats.jerseyNumber}`} />
            {profile.sport === 'lacrosse' ? (
              <Row label="40" value={profile.stats.fortyYard == null ? 'Not added' : String(profile.stats.fortyYard)} />
            ) : null}
            {profile.sport === 'flag-football' ? (
              <>
                <Row label="40" value={profile.stats.fortyYard == null ? 'Not added' : String(profile.stats.fortyYard)} />
                <Row label="Shuttle" value={profile.stats.shuttle == null ? 'Not added' : String(profile.stats.shuttle)} />
                <Row label="Vertical" value={profile.stats.vertical == null ? 'Not added' : `${profile.stats.vertical}"`} />
              </>
            ) : null}
            <Row label={yearsStatLabel(profile.sport)} value={String(profile.stats.yearsAtLevel)} />
            <Row label="Club coach" value={contactSummary(profile.stats.clubCoach)} />
            <Row label="High school coach" value={contactSummary(profile.stats.highSchoolCoach)} />
            <Row label="Leagues" value={leagueNameList(profile.leagues, profile.otherLeague ?? '')} />
            <Row label="GPA" value={formatGpa(profile.gpa, profile.gpaWeighted)} />
            <Row label="Tests" value={tests(profile.sat, profile.act)} />
            <Row label="Majors" value={joinLabels(profile.intendedMajors)} />
            <Row label="Honors" value={honorSummary(profile)} />
            <Row label="Proud of" value={profile.proudOf || 'Not added'} />
            <Row label="Fun fact" value={profile.funFact || 'Not added'} />
            <Row
              label="Level"
              value={profile.openToAllLevels ? 'Open to all' : profile.levels.map((level) => LEVEL_LABEL[level]).join(', ')}
            />
            <Row label="Regions" value={profile.preferredRegions.join(', ')} />
            <Row
              label="Campus life"
              value={
                profile.campusLife.length > 0
                  ? profile.campusLife.map((life) => CAMPUS_LIFE_LABEL[life]).join(', ')
                  : 'Not added'
              }
            />
            <Row label="Budget" value={profile.budget.label} />
            <Row label="Highlight" value={profile.highlightVideoUrl || 'Not added'} />
            <Row label="Height" value={profile.stats.height || 'Not added'} />
            <Row label="NCAA ID" value={profile.ncaaId || 'Not added'} />
            <Row label="Parent email" value={profile.parentEmail || 'Not added'} />
            <Button label="Edit profile" onPress={() => setEditing(true)} />
            <Button label="Social Profile" kind="ghost" icon="image-outline" onPress={() => router.push('/social')} />
            <DownloadCvButton />
            <PublishBio profile={profile} recruiting={recruiting} programs={programs} />
          </View>
        )}

        <View style={styles.how}>
          <AppText variant="headline">How the fit score works</AppText>
          <AppText variant="body">
            Each school gets a 0–100 score from six pieces. The card’s “why this fits” line is the strongest piece.
          </AppText>
          {FIT_FACTORS.map((factor) => (
            <AppText key={factor.key} variant="caption" color={colors.inkSoft}>
              {factor.label} · {Math.round(factor.weight * 100)}% — {factor.blurb}
            </AppText>
          ))}
        </View>

        {passed > 0 ? <Button label="Put passed schools back" kind="ghost" onPress={resetPasses} /> : null}
        <Button label={confirmReset ? 'Tap again to erase profile' : 'Start over'} kind="danger" onPress={erase} />
        {resetError ? (
          <AppText variant="caption" color={colors.rose}>
            {resetError}
          </AppText>
        ) : null}
        <AppText variant="caption" style={styles.privacy}>
          {PRIVACY_LINE}
        </AppText>
        <Pressable accessibilityRole="link" onPress={openPrivacyPolicy} hitSlop={8}>
          <AppText variant="caption" color={colors.green}>
            Privacy policy
          </AppText>
        </Pressable>
      </FormScroll>
    </KeyboardAvoidingView>
  );
}

function honorSummary(profile: { honors: HonorsProfile }): string {
  const honors = profile.honors;
  const bits = [
    honors.valedictorian ? 'Valedictorian' : null,
    honors.salutatorian ? 'Salutatorian' : null,
    honors.nationalHonorSociety ? 'National Honor Society' : null,
    honors.honorRoll ? "Principal's list" : null,
    honors.asb ? (honors.asbRole ? `ASB, ${honors.asbRole}` : 'ASB') : null,
    honors.teamCaptain ? 'Team captain' : null,
    honors.apCourses ? `${honors.apCourses} AP` : null,
    honors.scholarAthlete || null,
    honors.serviceHours ? `${honors.serviceHours} service hours` : null,
    honors.otherAchievement || null,
  ].filter((item): item is string => Boolean(item));
  return bits.length > 0 ? joinLabels(bits) : 'Not added';
}

function contactSummary(person: { name: string; email: string; phone: string }): string {
  const bits = [person.name, person.email, person.phone].map((part) => part.trim()).filter(Boolean);
  return bits.length > 0 ? bits.join(' · ') : 'Not added';
}

function tests(sat: number | null, act: number | null): string {
  const parts = [sat != null ? `SAT ${sat}` : null, act != null ? `ACT ${act}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Not added';
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="label" style={styles.statLabel}>
        {label}
      </AppText>
      <AppText variant="headline" numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="caption">{label}</AppText>
      <AppText variant="body" color={colors.ink}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  lead: { marginTop: 6, marginBottom: 12 },
  mark: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
    marginBottom: 4,
  },
  markLeft: { backgroundColor: colors.lime },
  stats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  stat: { flex: 1, backgroundColor: colors.white, borderRadius: radius.md, padding: 12 },
  statLabel: { marginBottom: 4 },
  summary: { marginTop: 18, gap: 12 },
  row: { gap: 2 },
  form: { marginTop: 18, gap: 8 },
  how: { marginTop: 28, marginBottom: 18, gap: 8 },
  privacy: { marginTop: 16 },
});
