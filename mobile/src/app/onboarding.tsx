import { Ionicons } from '@expo/vector-icons';
import { router, useGlobalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Image, ImageBackground, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoon } from '../components/ComingSoon';
import { DateField } from '../components/DateField';
import { StateSelect } from '../components/StateSelect';
import { WELCOME_SHOWCASE, welcomeImage } from '../components/welcomeImages';
import { AppText, Button, Chip, FieldLabel, ProgressBar, Screen, TextField } from '../components/ui';
import { PLAYMAKERS, PRIVACY_LINE } from '../copy';
import { pickProfilePhoto } from '../data/pickPhoto';
import { saveLocalPhoto } from '../data/publishClient';
import { formatHeight } from '../data/height';
import { birthdayClassError, GRAD_YEARS, togglePosition } from '../data/profileDraft';
import { buildQuickProfile } from '../data/quickProfile';
import { regionForState, stateName } from '../data/regions';
import { comingSoonSports, GENDER_OPTIONS, offeredSports, positionSlash, sportSetup } from '../data/sports';
import { rememberBioSource } from '../data/source';
import { trackProfileCompleted } from '../data/usage';
import { LEVEL_LABEL, LEVEL_PREFS, POSITION_LABEL, REGIONS, type AthleteGender, type LeagueId, type LevelPref, type Position, type ProgramSide, type Region, type Sport } from '../data/types';
import type { BioPhoto } from '../data/photo';
import { openPrivacyPolicy } from '../lib/links';
import { expoGoToolsClearance } from '../lib/expoGo';
import { useAppState } from '../state/AppState';
import { colors, radius } from '../theme';

const FLOW = ['you', 'sport', 'position', 'year', 'levels', 'place', 'club', 'gpa', 'photo'] as const;
type FlowStep = (typeof FLOW)[number];
type Step = 'welcome' | FlowStep | 'board' | 'comingSoon';

const OPTIONAL = new Set<Step>(['gpa', 'photo']);

export default function OnboardingScreen() {
  const { saveProfile } = useAppState();
  const params = useGlobalSearchParams<{ ref?: string }>();
  useEffect(() => {
    if (params.ref === 'bio') void rememberBioSource();
  }, [params.ref]);
  const insets = useSafeAreaInsets();
  const toolsClearance = expoGoToolsClearance();
  const [step, setStep] = useState<Step>('welcome');
  const [welcomeFrame, setWelcomeFrame] = useState(0);
  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [gender, setGender] = useState<AthleteGender | null>(null);
  const [sport, setSport] = useState<Sport | null>(null);
  const [sportSide, setSportSide] = useState<ProgramSide | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [primary, setPrimary] = useState<Position | null>(null);
  const [gradYear, setGradYear] = useState<number | null>(null);
  const [openToAllLevels, setOpenToAllLevels] = useState(false);
  const [levelPicks, setLevelPicks] = useState<LevelPref[]>([]);
  const [homeState, setHomeState] = useState('');
  const [regions, setRegions] = useState<Region[]>([]);
  const [gpaText, setGpaText] = useState('');
  const [club, setClub] = useState('');
  const [leagues, setLeagues] = useState<LeagueId[]>([]);
  const [heightFeet, setHeightFeet] = useState('');
  const [heightInches, setHeightInches] = useState('');
  const [coachName, setCoachName] = useState('');
  const [coachEmail, setCoachEmail] = useState('');
  const [highlight, setHighlight] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [bio, setBio] = useState('');
  const [photo, setPhoto] = useState<BioPhoto | null>(null);
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sport) return;
    const timer = setInterval(() => setWelcomeFrame((frame) => (frame + 1) % WELCOME_SHOWCASE.length), 3200);
    return () => clearInterval(timer);
  }, [sport]);

  const flowIndex = FLOW.indexOf(step as FlowStep);
  const positionChoices = sport ? sportSetup(sport, sportSide).positions : [];

  function go(next: Step) {
    setError('');
    setStep(next);
  }

  function back() {
    setError('');
    if (step === 'comingSoon') {
      go('sport');
      return;
    }
    if (step === 'board') {
      go('photo');
      return;
    }
    if (flowIndex <= 0) {
      go('welcome');
      return;
    }
    go(FLOW[flowIndex - 1]);
  }

  function chooseSport(next: Sport) {
    const side: ProgramSide | null = next === 'lacrosse' ? (gender === 'male' ? 'men' : 'women') : null;
    setSport(next);
    setSportSide(side);
    setPositions([]);
    setPrimary(null);
    setError('');
  }

  function pickSpot(id: Position) {
    const next = togglePosition({ positions, primaryPosition: primary }, id);
    setPositions(next.positions);
    setPrimary(next.primaryPosition);
    setError('');
  }

  function chooseState(code: string) {
    setHomeState(code);
    const region = regionForState(code);
    setRegions((current) => (region && !current.includes(region) ? [...current, region] : current));
    setError('');
  }

  function toggleRegion(region: Region) {
    setRegions((current) => (current.includes(region) ? current.filter((item) => item !== region) : [...current, region]));
  }

  function parsedGpa(): number | null | 'bad' {
    const text = gpaText.trim();
    if (!text) return null;
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(text)) return 'bad';
    const value = Number(text);
    if (!Number.isFinite(value) || value < 0 || value > 6) return 'bad';
    return Math.round(value * 100) / 100;
  }

  function forward(skip = false) {
    if (step === 'you') {
      if (name.trim().length < 2) {
        setError('Add your full name.');
        return;
      }
      const birthdayError = birthdayClassError(birthdate, null);
      if (birthdayError) {
        setError(birthdayError);
        return;
      }
      if (!gender) {
        setError('Pick Female or Male.');
        return;
      }
      go('sport');
      return;
    }
    if (step === 'sport') {
      if (!sport) {
        setError('Pick the sport you play.');
        return;
      }
      if (gender === 'male' && (sport === 'soccer' || sport === 'flag-football')) {
        go('comingSoon');
        return;
      }
      go('position');
      return;
    }
    if (step === 'position') {
      if (positions.length === 0 || !primary) {
        setError('Pick at least one spot. Your first pick is your main one.');
        return;
      }
      go('year');
      return;
    }
    if (step === 'year') {
      if (!gradYear) {
        setError('Pick your class year.');
        return;
      }
      const birthdayError = birthdayClassError(birthdate, gradYear);
      if (birthdayError) {
        setError(birthdayError);
        return;
      }
      go('levels');
      return;
    }
    if (step === 'levels') {
      if (!openToAllLevels && levelPicks.length === 0) {
        setError('Pick at least one level, or Open to all.');
        return;
      }
      go('place');
      return;
    }
    if (step === 'place') {
      if (!homeState) {
        setError('Pick your home state so we can start with your region.');
        return;
      }
      go('club');
      return;
    }
    if (step === 'club') {
      if (club.trim().length < 2) {
        setError('Add your club or high school team.');
        return;
      }
      const heightStarted = heightFeet.trim() || heightInches.trim();
      if (heightStarted && !formatHeight(heightFeet, heightInches)) {
        setError('Height uses feet from 4 to 7 and inches from 0 to 11, or leave both blank.');
        return;
      }
      if (coachEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(coachEmail.trim())) {
        setError('That club coach email does not look right, or leave it blank.');
        return;
      }
      go('gpa');
      return;
    }
    if (step === 'gpa') {
      if (skip) {
        setGpaText('');
        go('photo');
        return;
      }
      if (parsedGpa() === 'bad') {
        setError('Use a GPA from 0 to 6.0, or skip it.');
        return;
      }
      go('photo');
      return;
    }
    if (step === 'photo') {
      if (parentEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail.trim())) {
        setError('That parent email does not look right, or leave it blank for now.');
        return;
      }
      if (skip) {
        setPhoto(null);
        setBio('');
      }
      go('board');
    }
  }

  async function addPhoto() {
    setPhotoError('');
    try {
      const picked = await pickProfilePhoto();
      if (picked) setPhoto(picked);
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : 'That photo could not be read.');
    }
  }

  async function finish() {
    if (!sport || !gender || !primary || positions.length === 0 || !gradYear || !homeState || name.trim().length < 2 || saving) return;
    if (birthdayClassError(birthdate, gradYear) || club.trim().length < 2) return;
    const gpa = parsedGpa();
    setSaving(true);
    try {
      const profile = buildQuickProfile({
        name,
        birthdate,
        gender,
        sport,
        sportSide: sport === 'lacrosse' ? (gender === 'male' ? 'men' : 'women') : null,
        positions,
        primaryPosition: primary,
        gradYear,
        homeState,
        regions,
        openToAllLevels,
        levels: openToAllLevels ? [] : levelPicks,
        gpa: gpa === 'bad' ? null : gpa,
        clubTeam: club,
        leagues,
        height: formatHeight(heightFeet, heightInches),
        clubCoachName: coachName,
        clubCoachEmail: coachEmail,
        highlightUrl: highlight.trim(),
        parentEmail,
        bio,
      });
      if (photo) await saveLocalPhoto(profile.id, photo);
      await saveProfile(profile);
      trackProfileCompleted(
        profile.sport,
        profile.openToAllLevels ? ['open'] : profile.levels,
        profile.gender,
        profile.sportSide,
      );
      router.replace('/(tabs)');
    } finally {
      setSaving(false);
    }
  }

  if (step === 'welcome') {
    return (
      <ImageBackground
        source={sport ? welcomeImage(sport) : welcomeImage(WELCOME_SHOWCASE[welcomeFrame])}
        style={styles.welcome}
        imageStyle={styles.welcomeImage}
      >
        <StatusBar style="light" />
        <View style={styles.scrim} />
        <View style={styles.scrimBottom} />
        <View style={[styles.welcomeBody, { paddingTop: insets.top + 28 + toolsClearance }]}>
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
            A two-minute setup, then your matches. {PLAYMAKERS[0].toUpperCase()}
            {PLAYMAKERS.slice(1)} find where they fit.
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
            <Button label="Let's get you on the board" kind="lime" onPress={() => go('you')} />
          </View>
        </View>
      </ImageBackground>
    );
  }

  if (step === 'comingSoon') {
    return (
      <Screen extraTop={toolsClearance}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <ComingSoon sport={sport ?? 'soccer'} onTrySoccer={() => go('sport')} />
      </Screen>
    );
  }

  if (step === 'board' && sport && gender && primary && positions.length > 0 && gradYear) {
    const gpa = parsedGpa();
    const place = stateName(homeState);
    return (
      <Screen
        extraTop={toolsClearance + 24}
        footer={<Button label={saving ? 'Saving…' : 'Start swiping'} onPress={() => void finish()} disabled={saving} />}
      >
        <View style={styles.boardMark}>
          <AppText variant="label" color={colors.greenDark} style={styles.fitLabel}>
            You're in
          </AppText>
          <AppText variant="display" style={styles.boardTitle}>
            You're on the board.
          </AppText>
        </View>
        <AppText variant="body">
          {name.trim()} · class of {gradYear}
          {place ? ` · ${place}` : ''} · {positionSlash(positions, primary)} ·{' '}
          {openToAllLevels ? 'open to every level' : levelPicks.map((level) => LEVEL_LABEL[level]).join(', ')}. Your best
          fits are at the front of the deck.
        </AppText>
        <View style={styles.review}>
          <AppText variant="headline">{sportSetup(sport, sportSide).choiceLabel}</AppText>
          <AppText variant="caption">
            {[gpa == null || gpa === 'bad' ? 'GPA later' : `GPA ${gpa}`, club.trim() || 'Club later', bio.trim() || 'Bio later']
              .join(' · ')}
          </AppText>
        </View>
        <AppText variant="caption">
          {gpa == null || gpa === 'bad' || !photo
            ? `Add ${[photo ? null : 'a photo', gpa == null || gpa === 'bad' ? 'GPA' : null].filter(Boolean).join(' and ')} on your profile whenever you want. This stays on your phone.`
            : 'This stays on your phone. Add anything else on your profile whenever you want.'}
        </AppText>
      </Screen>
    );
  }

  const progress = flowIndex < 0 ? 0 : (flowIndex + 1) / FLOW.length;
  const homeRegion = homeState ? regionForState(homeState) : undefined;

  return (
    <Screen
      scroll
      extraTop={toolsClearance}
      footer={
        <View style={styles.footer}>
          <Button label={step === 'photo' ? 'Looks good' : 'Continue'} onPress={() => forward(false)} />
          {OPTIONAL.has(step) ? <Button label="Skip for now" kind="ghost" onPress={() => forward(true)} /> : null}
        </View>
      }
    >
      <View style={styles.stepHead}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.ink} />
        </Pressable>
        <View style={styles.progress}>
          <ProgressBar value={progress} />
        </View>
        <AppText variant="caption">{flowIndex + 1}/{FLOW.length}</AppText>
      </View>
      {error ? (
        <AppText variant="caption" color={colors.rose}>
          {error}
        </AppText>
      ) : null}

      {step === 'you' ? (
        <>
          <AppText variant="title">Let's start with you</AppText>
          <AppText variant="body" style={styles.blurb}>
            Your name and birthday stay on this phone. Coaches see the name. The birthday just keeps your class year honest.
          </AppText>
          <TextField
            label="Full name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setError('');
            }}
            placeholder="Maya Chen"
            autoCapitalize="words"
          />
          <DateField
            label="Birthday"
            value={birthdate}
            onChange={(value) => {
              setBirthdate(value);
              setError('');
            }}
            hint="Stays on this phone."
          />
          <AppText variant="label">Gender</AppText>
          <AppText variant="caption" style={styles.regionNote}>
            Female matches women's programs. Male matches men's. Lacrosse follows this, so we won't ask again.
          </AppText>
          <View style={styles.chips}>
            {GENDER_OPTIONS.map((option) => (
              <Chip
                key={option.id}
                label={option.label}
                selected={gender === option.id}
                onPress={() => {
                  setGender(option.id);
                  setSport(null);
                  setSportSide(null);
                  setPositions([]);
                  setPrimary(null);
                  setError('');
                }}
              />
            ))}
          </View>
        </>
      ) : null}

      {step === 'sport' ? (
        <>
          <AppText variant="title">What do you play?</AppText>
          <AppText variant="body" style={styles.blurb}>
            {gender === 'male'
              ? "Men's lacrosse is ready. Men's soccer and flag football are still on the way."
              : "Women's soccer, flag football, and lacrosse are ready to swipe."}
          </AppText>
          <View style={styles.choices}>
            {offeredSports().map((item) => {
              const selected = sport === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => chooseSport(item.id)}
                  style={[styles.choice, selected && styles.choiceOn]}
                >
                  <AppText variant="headline" color={selected ? '#F4F1EA' : colors.ink}>
                    {item.choiceLabel}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {sport === 'lacrosse' && sportSide ? (
            <AppText variant="caption" style={styles.regionNote}>
              {sportSide === 'men' ? "Men's lacrosse, from the gender you picked." : "Women's lacrosse, from the gender you picked."}
            </AppText>
          ) : null}
          <Pressable accessibilityRole="button" onPress={() => go('comingSoon')} hitSlop={8}>
            <AppText variant="caption" color={colors.green}>
              {comingSoonSports().map((item) => item.label).slice(0, 3).join(', ')} and more are on the way
            </AppText>
          </Pressable>
        </>
      ) : null}

      {step === 'position' ? (
        <>
          <AppText variant="title">Where do you play?</AppText>
          <AppText variant="body" style={styles.blurb}>
            Pick every spot you play. Your first pick is your main one.
          </AppText>
          <View style={styles.chips}>
            {positionChoices.map((item) => {
              const id = item.id as Position;
              const selected = positions.includes(id);
              return (
                <Chip
                  key={item.id}
                  label={item.label}
                  selected={selected}
                  badge={selected && primary === id ? 'Primary' : undefined}
                  onPress={() => pickSpot(id)}
                />
              );
            })}
          </View>
          {positions.length > 1 ? (
            <>
              <AppText variant="label">Main spot</AppText>
              <AppText variant="caption" style={styles.regionNote}>
                Tap one to make it your main spot. It is listed first.
              </AppText>
              <View style={styles.chips}>
                {positions.map((id) => (
                  <Chip
                    key={`primary-${id}`}
                    label={POSITION_LABEL[id]}
                    selected={primary === id}
                    onPress={() => {
                      setPrimary(id);
                      setError('');
                    }}
                  />
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : null}

      {step === 'year' ? (
        <>
          <AppText variant="title">What year do you graduate?</AppText>
          <AppText variant="body" style={styles.blurb}>
            Coaches sort by class year first.
          </AppText>
          <View style={styles.chips}>
            {GRAD_YEARS.map((year) => (
              <Chip key={year} label={String(year)} selected={gradYear === year} onPress={() => { setGradYear(year); setError(''); }} />
            ))}
          </View>
        </>
      ) : null}

      {step === 'levels' ? (
        <>
          <AppText variant="title">Where do you see yourself playing?</AppText>
          <AppText variant="body" style={styles.blurb}>
            Pick every level you'd say yes to. Choosing a few is the smart move.
          </AppText>
          <View style={styles.chips}>
            {LEVEL_PREFS.map((level) => (
              <Chip
                key={level}
                label={LEVEL_LABEL[level]}
                selected={!openToAllLevels && levelPicks.includes(level)}
                onPress={() => {
                  setOpenToAllLevels(false);
                  setLevelPicks((current) =>
                    current.includes(level) ? current.filter((item) => item !== level) : [...current, level],
                  );
                  setError('');
                }}
              />
            ))}
            <Chip
              label="Open to all"
              selected={openToAllLevels}
              onPress={() => {
                setOpenToAllLevels((current) => !current);
                setLevelPicks([]);
                setError('');
              }}
            />
          </View>
        </>
      ) : null}

      {step === 'place' ? (
        <>
          <AppText variant="title">Where's home?</AppText>
          <AppText variant="body" style={styles.blurb}>
            We'll start with your region. Add more if you're open to the road.
          </AppText>
          <StateSelect label="Home state" value={homeState} onChange={chooseState} />
          {homeRegion ? <AppText variant="caption" style={styles.regionNote}>That puts you in the {homeRegion}.</AppText> : null}
          <FieldLabel label="Regions" tag="Optional" />
          <View style={styles.chips}>
            {REGIONS.map((region) => (
              <Chip key={region} label={region} selected={regions.includes(region)} onPress={() => toggleRegion(region)} />
            ))}
          </View>
        </>
      ) : null}

      {step === 'gpa' ? (
        <>
          <AppText variant="title">What's your GPA?</AppText>
          <AppText variant="body" style={styles.blurb}>
            Optional. Unweighted is fine. Skip it and academic fit waits until you add a number.
          </AppText>
          <TextField
            label="GPA"
            tag="Optional"
            value={gpaText}
            onChangeText={(value) => {
              setGpaText(value);
              setError('');
            }}
            keyboardType="decimal-pad"
            placeholder="3.70"
            hint="0 to 6.0. You can mark a weighted GPA later."
          />
        </>
      ) : null}

      {step === 'club' ? (
        <>
          <AppText variant="title">What club are you with?</AppText>
          <AppText variant="body" style={styles.blurb}>
            High school team counts. Coaches look for this on every intro.
          </AppText>
          <TextField
            label="Club or team"
            value={club}
            onChangeText={(value) => {
              setClub(value);
              setError('');
            }}
            placeholder="Valley United"
            autoCapitalize="words"
          />
          <FieldLabel label="League" tag="Optional" />
          <AppText variant="caption" style={styles.regionNote}>
            Optional here. You need one before a parent can approve a public bio.
          </AppText>
          <View style={styles.chips}>
            {sportSetup(sport ?? 'soccer', sportSide).leagues.map((league) => (
              <Chip
                key={league.id}
                label={league.short}
                selected={leagues.includes(league.id)}
                onPress={() =>
                  setLeagues((current) =>
                    current.includes(league.id) ? current.filter((id) => id !== league.id) : [...current, league.id],
                  )
                }
              />
            ))}
          </View>
          <FieldLabel label="Height" tag="Optional" />
          <AppText variant="caption" style={styles.regionNote}>
            Optional. Feet 4–7 and inches 0–11. Coaches look for this first.
          </AppText>
          <View style={styles.photoRow}>
            <View style={styles.half}>
              <TextField
                label="Feet"
              tag="Required if you add height"
                value={heightFeet}
                onChangeText={setHeightFeet}
                keyboardType="number-pad"
                placeholder="5"
              />
            </View>
            <View style={styles.half}>
              <TextField
                label="Inches"
              tag="Required if you add height"
                value={heightInches}
                onChangeText={setHeightInches}
                keyboardType="number-pad"
                placeholder="6"
              />
            </View>
          </View>
          <FieldLabel label="Club coach" tag="Optional" />
          <AppText variant="caption" style={styles.regionNote}>
            Optional. A college coach sees this on your public bio after a parent approves. Your parent email stays off that page.
          </AppText>
          <TextField label="Coach name" tag="Optional" value={coachName} onChangeText={setCoachName} placeholder="Jordan Lee" autoCapitalize="words" />
          <TextField
            label="Coach email"
            tag="Optional"
            value={coachEmail}
            onChangeText={setCoachEmail}
            placeholder="coach@club.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </>
      ) : null}

      {step === 'photo' ? (
        <>
          <AppText variant="title">A face and a line.</AppText>
          <AppText variant="body" style={styles.blurb}>
            Optional. A photo stays on this phone until you publish a bio. One line is plenty.
          </AppText>
          <FieldLabel label="Photo" tag="Optional" />
          <View style={styles.photoRow}>
            {photo ? (
              <Image source={{ uri: `data:${photo.contentType};base64,${photo.data}` }} style={styles.photo} />
            ) : (
              <View style={styles.photoEmpty}>
                <Ionicons name="camera-outline" size={28} color={colors.muted} />
              </View>
            )}
            <Button label={photo ? 'Change photo' : 'Add a photo'} kind="ghost" onPress={() => void addPhoto()} />
          </View>
          {photoError ? (
            <AppText variant="caption" color={colors.rose}>
              {photoError}
            </AppText>
          ) : null}
          <TextField
            label="One line for a coach"
            tag="Optional"
            value={bio}
            onChangeText={setBio}
            placeholder="I play with my left and I don't get rattled."
            multiline
            style={{ minHeight: 88 }}
          />
          <TextField
            label="Highlight link"
            tag="Optional"
            value={highlight}
            onChangeText={setHighlight}
            placeholder="https://"
            autoCapitalize="none"
            keyboardType="url"
            hint="Optional. Coaches open this first."
          />
          <TextField
            label="Parent email"
            tag="Required to publish"
            value={parentEmail}
            onChangeText={setParentEmail}
            placeholder="parent@email.com"
            autoCapitalize="none"
            keyboardType="email-address"
            hint="A parent approves the public page. This address is never shown on it. You can finish setup without it."
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, width: '100%', backgroundColor: colors.greenDark, overflow: 'hidden' },
  welcomeImage: { resizeMode: 'cover' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(6, 24, 18, 0.55)' },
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
  fanCard: { position: 'absolute', width: 150, height: 120, borderRadius: 22 },
  fanLeft: { backgroundColor: '#145C40', left: 18, top: 28, transform: [{ rotate: '-10deg' }] },
  fanRight: { backgroundColor: '#1C6B4A', right: 18, top: 22, transform: [{ rotate: '8deg' }] },
  fanFront: { backgroundColor: colors.lime, left: 78, top: 18, padding: 14, justifyContent: 'center' },
  fitLabel: { marginBottom: 0 },
  fitNumber: { fontSize: 36, lineHeight: 40 },
  welcomeCopy: { marginTop: 14, marginBottom: 16 },
  welcomeButton: { marginTop: 'auto' },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  progress: { flex: 1 },
  blurb: { marginTop: 8, marginBottom: 16 },
  choices: { gap: 10, marginBottom: 14 },
  choice: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.line },
  choiceOn: { backgroundColor: colors.greenDark, borderColor: colors.greenDark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  footer: { gap: 8 },
  photoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  half: { flex: 1, minWidth: 0 },
  photo: { width: 84, height: 84, borderRadius: 42 },
  photoEmpty: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  boardMark: { gap: 8, marginBottom: 12 },
  boardTitle: { fontSize: 40, lineHeight: 46 },
  review: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 16, gap: 6, marginVertical: 16 },
  regionNote: { marginBottom: 8 },
  regionLabel: { marginTop: 8 },
});
