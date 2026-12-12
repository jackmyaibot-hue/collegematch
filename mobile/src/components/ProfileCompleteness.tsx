import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { profileCompleteness } from '../data/completeness';
import { loadLocalPhoto } from '../data/publishClient';
import type { PlayerProfile } from '../data/types';
import { colors, radius } from '../theme';
import { AppText, ProgressBar } from './ui';

/** A small progress card. It does not reorder the profile sections under it. */
export function ProfileCompleteness({ profile }: { profile: PlayerProfile }) {
  const [hasPhoto, setHasPhoto] = useState(false);
  useEffect(() => {
    let live = true;
    loadLocalPhoto(profile.id).then((photo) => {
      if (live) setHasPhoto(Boolean(photo));
    });
    return () => {
      live = false;
    };
  }, [profile.id, profile.updatedAt]);

  const report = profileCompleteness(profile, hasPhoto);
  const missing = report.items.filter((item) => !item.done).map((item) => item.label);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.label}>
          On the board
        </AppText>
        <AppText variant="caption" color={colors.greenDark}>
          {report.done} of {report.total}
        </AppText>
      </View>
      <ProgressBar value={report.total === 0 ? 0 : report.done / report.total} />
      {missing.length > 0 ? (
        <AppText variant="caption">Still open: {missing.join(', ')}. Edit profile whenever you want the longer version.</AppText>
      ) : (
        <AppText variant="caption">Sport, spot, class, home, GPA, club, photo, bio, and name are all in.</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 14, gap: 8, marginTop: 14 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { marginBottom: 0 },
});
