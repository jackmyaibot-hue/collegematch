import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoon } from '../../components/ComingSoon';
import { MatchControls } from '../../components/MatchControls';
import { MatchList } from '../../components/MatchList';
import { SwipeDeck } from '../../components/SwipeDeck';
import { AppText, Button, SampleBanner } from '../../components/ui';
import { buildDeck, type DeckCard } from '../../data/deck';
import { EMPTY_MATCH_FILTERS, MATCH_SCORE_NOTE, passesFilters, type MatchFilters, type MatchSort } from '../../data/matches';
import { playerFirstName } from '../../data/format';
import { trackUsage } from '../../data/usage';
import { programMatchesAthlete, SPORT_LABEL, wantsLevel } from '../../data/sports';
import { useAppState } from '../../state/AppState';
import { colors, radius } from '../../theme';

type BrowseMode = 'deck' | 'list' | 'fits';

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const { profile, programs, sponsors, recruiting, saveProfile, saveProgram, passProgram, saveSponsor, dismissSponsor, resetPasses, undo, canUndo } =
    useAppState();
  const [mode, setMode] = useState<BrowseMode>('deck');
  const [filters, setFilters] = useState<MatchFilters>(EMPTY_MATCH_FILTERS);
  const [sort, setSort] = useState<MatchSort>('fit');

  const filtered = useMemo(() => {
    if (!profile) return [];
    return programs.filter(
      (program) =>
        programMatchesAthlete(program, profile) &&
        wantsLevel(profile, program) &&
        passesFilters(profile, program, filters),
    );
  }, [profile, programs, filters]);

  const deck = useMemo(
    () => (profile ? buildDeck(filtered, profile, recruiting, sponsors) : []),
    [profile, filtered, recruiting, sponsors],
  );

  if (!profile) return null;

  const hasCatalog = programs.some((program) => programMatchesAthlete(program, profile));
  if (!hasCatalog) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 16 }]}>
        <AppText variant="title" style={styles.wordmark}>
          CollegeMatch
        </AppText>
        <ComingSoon
          sport={profile.sport}
          detail={`${SPORT_LABEL[profile.sport]} programs that match your profile are coming soon. We'll let you know when you can swipe them.`}
          onTrySoccer={() => saveProfile({ ...profile, sport: 'soccer', gender: 'female', sportSide: null })}
        />
      </View>
    );
  }

  async function onSwipe(direction: 'left' | 'right', item: DeckCard) {
    if (item.type === 'sponsored') {
      if (direction === 'right') await saveSponsor(item.placement.id);
      else await dismissSponsor(item.placement.id);
      return;
    }
    trackUsage('swipe');
    if (direction === 'right') await saveProgram(item.program.id);
    else await passProgram(item.program.id);
  }

  const remaining = deck.filter((card) => card.type === 'program').length;
  const passed = Object.keys(recruiting.passed).length;
  const levelBlocked = !programs.some((program) => programMatchesAthlete(program, profile) && wantsLevel(profile, program));
  const header = (
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <AppText variant="title" style={styles.wordmark}>
            CollegeMatch
          </AppText>
          {canUndo && mode === 'deck' ? (
            <Pressable accessibilityRole="button" onPress={undo} hitSlop={8}>
              <AppText variant="caption" color={colors.green} style={styles.undo}>
                Undo
              </AppText>
            </Pressable>
          ) : null}
        </View>
        <AppText variant="caption">
          {profile.name.trim() ? `${playerFirstName(profile.name)}, ` : ''}
          {mode === 'deck' ? `${remaining} programs left` : 'Your schools'} · best fits first
        </AppText>
        <View style={styles.modes}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'deck' }}
            onPress={() => setMode('deck')}
            style={[styles.mode, mode === 'deck' && styles.modeOn]}
          >
            <AppText variant="caption" color={mode === 'deck' ? '#F4F1EA' : colors.ink} style={styles.modeLabel}>
              Deck
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setMode('list')} hitSlop={6}>
            <AppText variant="caption" color={mode === 'list' ? colors.greenDark : colors.muted} style={styles.modeQuiet}>
              List
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setMode('fits')} hitSlop={6}>
            <AppText variant="caption" color={mode === 'fits' ? colors.greenDark : colors.muted} style={styles.modeQuiet}>
              Best fits
            </AppText>
          </Pressable>
        </View>
        <MatchControls
          profile={profile}
          programs={programs}
          filters={filters}
          onChange={setFilters}
          sort={sort}
          onSort={setSort}
          showSort={mode === 'list'}
        />
        {mode === 'fits' ? <AppText variant="caption">{MATCH_SCORE_NOTE}</AppText> : null}
        <SampleBanner />
      </View>
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      {mode === 'deck' ? header : null}
      {mode === 'deck' ? (
        deck.length === 0 ? (
          <View style={styles.empty}>
            {levelBlocked ? (
              <>
                <AppText variant="title">No schools at those levels.</AppText>
                <AppText variant="body">
                  This deck doesn't have a program for every level you picked. Add a level, or choose Open to all, on your profile.
                </AppText>
              </>
            ) : filtered.length === 0 ? (
              <>
                <AppText variant="title">No schools with those filters.</AppText>
                <AppText variant="body">Clear a filter and the deck fills back in.</AppText>
                <Button label="Clear filters" kind="ghost" onPress={() => setFilters(EMPTY_MATCH_FILTERS)} />
              </>
            ) : (
              <>
                <AppText variant="title">You’re through the deck.</AppText>
                <AppText variant="body">Every program is saved or passed. Saved schools are ready for a coach email.</AppText>
                {passed > 0 ? <Button label="Put passes back in the deck" kind="ghost" onPress={resetPasses} /> : null}
              </>
            )}
          </View>
        ) : (
          <View style={styles.deck}>
            <SwipeDeck items={deck} profile={profile} onSwipe={onSwipe} />
          </View>
        )
      ) : (
        <MatchList
          profile={profile}
          programs={filtered}
          recruiting={recruiting}
          filters={EMPTY_MATCH_FILTERS}
          sort={sort}
          explain={mode === 'fits'}
          header={header}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16 },
  header: { gap: 8, marginBottom: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wordmark: { fontSize: 28, lineHeight: 32 },
  undo: { fontFamily: 'Outfit_700Bold' },
  modes: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  mode: { borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  modeOn: { backgroundColor: colors.greenDark, borderColor: colors.greenDark },
  modeLabel: { fontFamily: 'Outfit_700Bold' },
  modeQuiet: { fontFamily: 'Outfit_600SemiBold' },
  deck: { flex: 1, paddingBottom: 8 },
  empty: { flex: 1, justifyContent: 'center', gap: 14, paddingBottom: 40 },
});
