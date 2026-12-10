import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Pill, SampleBanner, StatusPill } from '../../components/ui';
import { daysSinceContact, needsFollowUp } from '../../data/outreach';
import { formatLongDate } from '../../data/format';
import { programMatchesAthlete } from '../../data/sports';
import { OUTREACH_STATUSES, STATUS_LABEL, type OutreachStatus, type Program, type SavedProgram } from '../../data/types';
import { useAppState } from '../../state/AppState';
import { colors, radius } from '../../theme';

type Row = { item: SavedProgram; program: Program };

export default function OutreachScreen() {
  const insets = useSafeAreaInsets();
  const { profile, programs, recruiting } = useAppState();
  if (!profile) return null;

  const rows: Row[] = Object.values(recruiting.saved).flatMap((item) => {
    const program = programs.find((candidate) => candidate.id === item.programId);
    if (!program || !programMatchesAthlete(program, profile)) return [];
    return [{ item, program }];
  });
  const followUps = rows.filter((row) => needsFollowUp(row.item));
  const counts = Object.fromEntries(OUTREACH_STATUSES.map((status) => [status, rows.filter((row) => row.item.status === status).length])) as Record<
    OutreachStatus,
    number
  >;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 28 }}
    >
      <AppText variant="title">My Outreach</AppText>
      <AppText variant="body" style={styles.lead}>
        Where each school stands. Sending a coach email marks it Emailed, dated today.
      </AppText>
      <SampleBanner />
      <View style={styles.counts}>
        <Count label="Follow up" value={followUps.length} hot={followUps.length > 0} />
        {OUTREACH_STATUSES.map((status) => (
          <Count key={status} label={STATUS_LABEL[status]} value={counts[status]} />
        ))}
      </View>
      {rows.length === 0 ? (
        <View style={styles.empty}>
          <AppText variant="headline">No outreach yet.</AppText>
          <AppText variant="body">Save a school, or open one and set a status. A coach email files it under Emailed.</AppText>
        </View>
      ) : (
        <View style={styles.groups}>
          {followUps.length > 0 ? (
            <Group
              title="Follow up"
              detail="Emailed 10 or more days ago, and still no reply."
              rows={followUps}
              showAge
            />
          ) : null}
          {OUTREACH_STATUSES.map((status) => {
            const group = rows.filter((row) => row.item.status === status);
            if (group.length === 0) return null;
            return <Group key={status} title={STATUS_LABEL[status]} rows={group} />;
          })}
        </View>
      )}
    </ScrollView>
  );
}

function Count({ label, value, hot = false }: { label: string; value: number; hot?: boolean }) {
  return (
    <View style={[styles.count, hot && styles.countHot]}>
      <AppText variant="headline">{value}</AppText>
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

function Group({ title, detail, rows, showAge = false }: { title: string; detail?: string; rows: Row[]; showAge?: boolean }) {
  return (
    <View style={styles.group}>
      <AppText variant="headline">
        {title} · {rows.length}
      </AppText>
      {detail ? <AppText variant="caption">{detail}</AppText> : null}
      {rows.map(({ item, program }) => {
        const age = daysSinceContact(item);
        return (
          <Pressable
            key={`${title}-${program.id}`}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/school/[id]', params: { id: program.id } })}
            style={styles.row}
          >
            <View style={styles.copy}>
              <AppText variant="headline" numberOfLines={1}>
                {program.schoolName}
              </AppText>
              <AppText variant="caption">
                {program.city}, {program.state} · {program.division}
                {item.contactedOn ? ` · ${formatLongDate(item.contactedOn)}` : ''}
                {showAge && age != null ? ` · ${age} days` : ''}
              </AppText>
              {item.note ? (
                <AppText variant="caption" numberOfLines={2} color={colors.inkSoft}>
                  {item.note}
                </AppText>
              ) : null}
            </View>
            <View style={styles.pills}>
              <StatusPill status={item.status} />
              {needsFollowUp(item) ? <Pill label="Follow up" bg="#FDE8C8" fg={colors.sponsoredInk} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  lead: { marginTop: 6, marginBottom: 12 },
  counts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  count: { width: '31%', backgroundColor: colors.white, borderRadius: radius.md, padding: 10, gap: 2 },
  countHot: { backgroundColor: '#FDE8C8' },
  empty: { marginTop: 28, gap: 8 },
  groups: { marginTop: 22, gap: 22 },
  group: { gap: 8 },
  row: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 12, gap: 8 },
  copy: { gap: 3 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
