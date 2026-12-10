import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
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
import { ProfileCompleteness } from '../../components/ProfileCompleteness';
import { PublishBio } from '../../components/PublishBio';
import { AppText, Button, SampleBanner } from '../../components/ui';
import { PRIVACY_LINE } from '../../copy';
import { openPrivacyPolicy } from '../../lib/links';
import { shareResume } from '../../lib/shareResume';
import { FIT_FACTORS } from '../../data/fitScore';
import { formatGpa, formatLongDate, joinLabels } from '../../data/format';
import { loadLocalPhoto, saveLocalPhoto } from '../../data/publishClient';
import { pickProfilePhoto } from '../../data/pickPhoto';
import type { BioPhoto } from '../../data/photo';
import { draftFromProfile, FIELD_ORDER, profileFromDraft, validateDraft, type ProfileDraft } from '../../data/profileDraft';
import {
  dominantSideDisplay,
  GENDER_LABEL,
  leagueNameList,
  positionSlash,
  programMatchesAthlete,
  showsForty,
  sideStatLabel,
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
  const [photo, setPhoto] = useState<BioPhoto | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [cvBusy, setCvBusy] = useState(false);
  const [cvNote, setCvNote] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    loadLocalPhoto(profile.id)
      .then((stored) => {
        if (!cancelled) setPhoto(stored);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [profile]);

  if (!profile || !draft) return null;
  const passed = Object.keys(recruiting.passed).length;
  const saved = Object.keys(recruiting.saved).length;
  const side = dominantSideDisplay(profile.sport, profile.stats.dominantSide);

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

  function cancelEdit() {
    setDraft(draftFromProfile(profile!));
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

  async function changePhoto() {
    setPhotoError(null);
    try {
      const next = await pickProfilePhoto();
      if (!next) return;
      setPhoto(next);
      await saveLocalPhoto(profile!.id, next);
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : 'That photo could not be added.');
    }
  }

  async function removePhoto() {
    setPhoto(null);
    setPhotoError(null);
    await saveLocalPhoto(profile!.id, null);
  }

  async function downloadCv() {
    if (cvBusy) return;
    setCvBusy(true);
    setCvNote(null);
    try {
      await shareResume(profile!);
      setCvNote('Your CV stayed on this device. Save or share the PDF from there.');
    } catch {
      setCvNote('Could not create the CV. Try again.');
    } finally {
      setCvBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'android' ? undefined : 'padding'}>
      <View style={[styles.actions, { paddingTop: insets.top + 8 }]}>
        {editing ? (
          <>
            <Action icon="checkmark" label="Save profile" tone="strong" onPress={save} />
            <Action icon="close" label="Cancel" onPress={cancelEdit} />
          </>
        ) : (
          <>
            <Action icon="share-social-outline" label="Share on social" tone="strong" onPress={() => router.push('/social')} />
            <Action icon="create-outline" label="Edit profile" onPress={() => setEditing(true)} />
            <Action icon="download-outline" label={cvBusy ? 'Preparing CV…' : 'Download my CV'} onPress={downloadCv} />
          </>
        )}
      </View>
      <FormScroll
        style={styles.flex}
        contentContainerStyle={{ paddingTop: 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {cvNote ? <AppText variant="caption">{cvNote}</AppText> : null}
        {photoError ? (
          <AppText variant="caption" color={colors.rose}>
            {photoError}
          </AppText>
        ) : null}
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Change photo' : 'Add a photo'} onPress={changePhoto}>
            {photo ? (
              <Image source={{ uri: `data:${photo.contentType};base64,${photo.data}` }} style={styles.portrait} />
            ) : (
              <View style={styles.portraitEmpty}>
                <AppText variant="headline" color="#F4F1EA">
                  {initials(profile.name)}
                </AppText>
                <AppText variant="caption" color="#D5E6DC">
                  Add photo
                </AppText>
              </View>
            )}
          </Pressable>
          <View style={styles.headerCopy}>
            <AppText variant="title">{profile.name.trim() || 'Your profile'}</AppText>
            <AppText variant="body">
              {sportChoiceLabel(profile.sport, profile.sportSide)} · {positionSlash(profile.positions, profile.primaryPosition)}
            </AppText>
            <AppText variant="headline">Class of {profile.gradYear}</AppText>
            {photo ? (
              <Pressable accessibilityRole="button" onPress={() => removePhoto().catch(() => undefined)} hitSlop={8}>
                <AppText variant="caption" color={colors.green}>
                  Remove photo
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
        <ProfileCompleteness profile={profile} />

        {editing ? (
          <View style={styles.form}>
            <AppText variant="headline">You</AppText>
            <IdentityFields
              draft={draft}
              onChange={patch}
              errors={errors}
              openSports={SPORTS.filter((sport: Sport) =>
                programs.some((program) =>
                  programMatchesAthlete(program, { sport, gender: draft.gender ?? profile.gender, sportSide: draft.sportSide }),
                ),
              )}
            />
            <AppText variant="headline">Positions and club</AppText>
            <SoccerFields draft={draft} onChange={patch} errors={errors} />
            <AppText variant="headline">Measurables and film</AppText>
            <GameFields draft={draft} onChange={patch} errors={errors} />
            <AppText variant="headline">Coaches</AppText>
            <CoachFields draft={draft} onChange={patch} errors={errors} />
            <AppText variant="headline">Academics</AppText>
            <AcademicFields draft={draft} onChange={patch} errors={errors} />
            <AppText variant="headline">Your story</AppText>
            <AboutFields draft={draft} onChange={patch} errors={errors} />
            <AppText variant="headline">Where you want to play</AppText>
            <PreferenceFields draft={draft} onChange={patch} errors={errors} />
          </View>
        ) : (
          <View style={styles.summary}>
            <PublishBio profile={profile} recruiting={recruiting} programs={programs} photo={photo} compact />
            <SampleBanner />

            <Section
              title="The numbers coaches look for"
              rows={[
                { label: 'Height', value: profile.stats.height },
                { label: 'Jersey', value: profile.stats.jerseyNumber == null ? '' : `#${profile.stats.jerseyNumber}` },
                { label: sideStatLabel(profile.sport), value: side || '' },
                ...(showsForty(profile.sport)
                  ? [{ label: '40', value: profile.stats.fortyYard == null ? '' : String(profile.stats.fortyYard) }]
                  : []),
                ...(profile.sport === 'flag-football'
                  ? [
                      { label: 'Shuttle', value: profile.stats.shuttle == null ? '' : String(profile.stats.shuttle) },
                      { label: 'Vertical', value: profile.stats.vertical == null ? '' : `${profile.stats.vertical}"` },
                    ]
                  : []),
                {
                  label: yearsStatLabel(profile.sport),
                  value: `${profile.stats.yearsAtLevel} ${profile.stats.yearsAtLevel === 1 ? 'year' : 'years'}`,
                },
                { label: 'Positions', value: positionSlash(profile.positions, profile.primaryPosition) },
              ]}
            />
            <Section
              title="Academics"
              rows={[
                { label: 'GPA', value: formatGpa(profile.gpa, profile.gpaWeighted) },
                { label: 'Tests', value: tests(profile.sat, profile.act) },
                { label: 'Majors', value: joinLabels(profile.intendedMajors) },
                { label: 'Honors', value: honorSummary(profile) },
                { label: 'NCAA ID', value: profile.ncaaId },
              ]}
            />
            <Section
              title="Club and high school"
              rows={[
                { label: 'Club', value: profile.clubTeam },
                { label: 'Leagues', value: leagueNameList(profile.leagues, profile.otherLeague ?? '') },
                { label: 'From', value: stateName(profile.homeState) },
                { label: 'Club coach', value: contactSummary(profile.stats.clubCoach) },
                { label: 'High school coach', value: contactSummary(profile.stats.highSchoolCoach) },
              ]}
            />
            <Section
              title="Film and the story"
              hint="A coach opens the film first."
              rows={[
                { label: 'Highlight', value: profile.highlightVideoUrl },
                { label: 'Proud of', value: profile.proudOf },
                { label: 'Fun fact', value: profile.funFact },
              ]}
              empty="Add a highlight link when you have film. The rest can wait."
            />
            <Section
              title="Who to reach"
              rows={[
                { label: 'Parent email', value: profile.parentEmail },
                { label: 'Gender', value: profile.gender ? GENDER_LABEL[profile.gender] : '' },
                { label: 'Birthday', value: formatLongDate(profile.birthdate) },
              ]}
            />
            <Section
              title="Where you want to play"
              rows={[
                {
                  label: 'Level',
                  value: profile.openToAllLevels ? 'Open to all' : profile.levels.map((level) => LEVEL_LABEL[level]).join(', '),
                },
                { label: 'Regions', value: profile.preferredRegions.join(', ') },
                {
                  label: 'Campus life',
                  value: profile.campusLife.map((life) => CAMPUS_LIFE_LABEL[life]).join(', '),
                },
                { label: 'Budget', value: profile.budget.label },
              ]}
            />

            <View style={styles.section}>
              <AppText variant="headline">Trading card</AppText>
              <View style={styles.sectionCard}>
                <AppText variant="body">
                  Share on social builds a card you can post. It uses your first name, photo, and the stats above. It leaves
                  out your email, phone, parent contact, and NCAA ID.
                </AppText>
                <View style={styles.stats}>
                  <Stat label="Saved" value={String(saved)} />
                  <Stat label="Passed" value={String(passed)} />
                </View>
              </View>
            </View>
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

function Action({
  icon,
  label,
  onPress,
  tone = 'quiet',
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: 'strong' | 'quiet';
}) {
  const ink = tone === 'strong' ? '#F4F1EA' : colors.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, tone === 'strong' && styles.actionStrong, pressed && styles.actionPressed]}
    >
      <Ionicons name={icon} size={18} color={ink} />
      <AppText variant="caption" color={ink} style={styles.actionLabel} numberOfLines={2}>
        {label}
      </AppText>
    </Pressable>
  );
}

function Section({
  title,
  hint,
  rows,
  empty = 'Nothing here yet. Add it when you edit.',
}: {
  title: string;
  hint?: string;
  rows: { label: string; value: string }[];
  empty?: string;
}) {
  const shown = rows.filter((row) => row.value.trim() && row.value !== 'Not added');
  return (
    <View style={styles.section}>
      <AppText variant="headline">{title}</AppText>
      {hint ? <AppText variant="caption">{hint}</AppText> : null}
      <View style={styles.sectionCard}>
        {shown.length > 0 ? (
          shown.map((row) => <Row key={row.label} label={row.label} value={row.value} />)
        ) : (
          <AppText variant="body">{empty}</AppText>
        )}
      </View>
    </View>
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
  return bits.length > 0 ? joinLabels(bits) : '';
}

function contactSummary(person: { name: string; email: string; phone: string }): string {
  const bits = [person.name, person.email, person.phone].map((part) => part.trim()).filter(Boolean);
  return bits.length > 0 ? bits.join(' · ') : '';
}

function tests(sat: number | null, act: number | null): string {
  const parts = [sat != null ? `SAT ${sat}` : null, act != null ? `ACT ${act}` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '';
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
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
  actions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  action: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  actionStrong: { backgroundColor: colors.greenDark, borderColor: colors.greenDark },
  actionPressed: { opacity: 0.86 },
  actionLabel: { textAlign: 'center', fontFamily: 'Outfit_600SemiBold' },
  header: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 14,
    marginBottom: 12,
  },
  headerCopy: { flex: 1, gap: 4, justifyContent: 'center' },
  portrait: { width: 96, height: 120, borderRadius: radius.md, backgroundColor: colors.line },
  portraitEmpty: {
    width: 96,
    height: 120,
    borderRadius: radius.md,
    backgroundColor: colors.greenDark,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  summary: { marginTop: 16, gap: 18 },
  section: { gap: 8 },
  sectionCard: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 14, gap: 12 },
  row: { gap: 2 },
  form: { marginTop: 18, gap: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.bg, borderRadius: radius.md, padding: 12 },
  statLabel: { marginBottom: 4 },
  how: { marginTop: 28, marginBottom: 18, gap: 8 },
  privacy: { marginTop: 16 },
});
