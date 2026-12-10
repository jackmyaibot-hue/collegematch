import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { loadBioStatus } from '../data/publishClient';
import { featuredLeague, socialCard } from '../data/socialCard';
import type { BioPhoto } from '../data/photo';
import type { PlayerProfile } from '../data/types';
import { preparePlayerPhoto, type PreparedPhoto } from '../lib/cutoutPhoto';
import { FEED_SIZE, renderSocialPng } from '../lib/socialImage';
import { colors, radius } from '../theme';
import { AppText } from './ui';

/**
 * The same feed flyer Share on social draws. GPA is on. Email, phone,
 * birthday, parent contact, NCAA ID, and street address stay off.
 */
export function TradingCardPreview({ profile, photo }: { profile: PlayerProfile; photo: BioPhoto | null }) {
  const [bioUrl, setBioUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadBioStatus(profile.id)
      .then((status) => {
        if (!cancelled) setBioUrl(status.state === 'approved' ? status.publicUrl : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [profile.id]);
  const card = useMemo(
    () =>
      socialCard(profile, {
        nameStyle: 'full',
        includeGpa: true,
        stamp: null,
        leagueId: featuredLeague(profile.leagues),
        bioUrl,
      }),
    [profile, bioUrl],
  );
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let current: string | null = null;
    setFailed(false);

    async function draw(prepared: PreparedPhoto) {
      const bytes = await renderSocialPng(card, prepared, FEED_SIZE);
      if (cancelled) return;
      if (current) URL.revokeObjectURL(current);
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      current = URL.createObjectURL(new Blob([copy], { type: 'image/png' }));
      setUri(current);
    }

    void (async () => {
      try {
        if (typeof document === 'undefined') {
          setFailed(true);
          return;
        }
        await draw({ image: null, cutout: false });
        if (!photo) return;
        const prepared = await preparePlayerPhoto(photo);
        if (!cancelled) await draw(prepared);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      if (current) URL.revokeObjectURL(current);
    };
  }, [card, photo]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Your trading card. Open share."
      onPress={() => router.push('/social')}
      style={styles.wrap}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.card} />
      ) : (
        <View style={[styles.card, styles.waiting]}>
          <AppText variant="headline" color="#F4F1EA">
            {failed ? 'Open share to draw your card' : 'Drawing your card…'}
          </AppText>
        </View>
      )}
      <AppText variant="caption" color={colors.greenDark} style={styles.tap}>
        Tap the card to share it
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8, marginTop: 4 },
  card: {
    width: '78%',
    maxWidth: 280,
    aspectRatio: 1080 / 1350,
    borderRadius: radius.lg,
    backgroundColor: colors.greenDark,
    boxShadow: '0 16px 32px rgba(12, 40, 28, 0.18)',
  },
  waiting: { alignItems: 'center', justifyContent: 'center', padding: 18 },
  tap: { fontFamily: 'Outfit_600SemiBold' },
});
