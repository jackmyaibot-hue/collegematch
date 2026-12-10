import { router } from 'expo-router';
import { type ReactNode } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { passesFilters, readMatch, reasonLine, sortMatches, type MatchFilters, type MatchSort } from '../data/matches';
import { programMatchesAthlete } from '../data/sports';
import type { PlayerProfile, Program, RecruitingState } from '../data/types';
import { colors, fitTone, radius } from '../theme';
import { AppText } from './ui';

export function MatchList({
  profile,
  programs,
  recruiting,
  filters,
  sort,
  explain,
  header,
}: {
  profile: PlayerProfile;
  programs: Program[];
  recruiting: RecruitingState;
  filters: MatchFilters;
  sort: MatchSort;
  explain: boolean;
  header?: ReactNode;
}) {
  const rows = sortMatches(
    programs
      .filter((program) => programMatchesAthlete(program, profile) && passesFilters(profile, program, filters))
      .map((program) => ({ program, match: readMatch(profile, program) })),
    explain ? 'fit' : sort,
  );

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.program.id}
      style={styles.list}
      contentContainerStyle={rows.length === 0 ? styles.emptyWrap : styles.content}
      ListHeaderComponent={header ? <View style={styles.header}>{header}</View> : null}
      ListEmptyComponent={
        <View style={styles.empty}>
          <AppText variant="title">Nothing in that mix.</AppText>
          <AppText variant="body">Clear a filter and more schools will show up.</AppText>
        </View>
      }
      renderItem={({ item }) => {
        const tone = fitTone(item.match.score);
        const saved = Boolean(recruiting.saved[item.program.id]);
        const passed = Boolean(recruiting.passed[item.program.id]);
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/school/[id]', params: { id: item.program.id } })}
            style={styles.row}
          >
            <View style={[styles.score, { backgroundColor: tone.bg }]}>
              <AppText variant="caption" color={tone.fg} style={styles.scoreLabel}>
                Match
              </AppText>
              <AppText variant="headline" color={tone.fg}>
                {item.match.score}
              </AppText>
            </View>
            <View style={styles.copy}>
              <AppText variant="headline" numberOfLines={1}>
                {item.program.schoolName}
              </AppText>
              <AppText variant="caption">
                {item.program.city}, {item.program.state}
                {saved ? ' · Saved' : passed ? ' · Passed' : ''}
              </AppText>
              <AppText variant="caption" color={colors.greenDark}>
                {reasonLine(item.match)}
              </AppText>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  header: { gap: 8, marginBottom: 12 },
  content: { gap: 10, paddingBottom: 24 },
  emptyWrap: { flexGrow: 1 },
  empty: { gap: 8, paddingTop: 24 },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    padding: 12,
    alignItems: 'center',
  },
  score: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  scoreLabel: { fontSize: 10, lineHeight: 12, marginBottom: 0 },
  copy: { flex: 1, gap: 3 },
});
