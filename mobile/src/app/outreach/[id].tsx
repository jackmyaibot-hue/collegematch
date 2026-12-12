import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DownloadCvButton } from '../../components/DownloadCvButton';
import { AppText, Button, SampleBanner } from '../../components/ui';
import { buildIntroEmail, buildMailto, MAILTO_URL_LIMIT } from '../../data/email';
import { trackUsage } from '../../data/usage';
import { isoToday } from '../../data/format';
import { STATUS_LABEL } from '../../data/types';
import { copyText, openExternal } from '../../lib/links';
import { useAppState } from '../../state/AppState';
import { colors, radius } from '../../theme';

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default function OutreachScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; coach?: string }>();
  const id = one(params.id);
  const initialCoach = one(params.coach);
  const { profile, programs, recruiting, setOutreach, ready } = useAppState();
  const program = programs.find((item) => item.id === id);
  const saved = recruiting.saved[id];
  const [coachId, setCoachId] = useState(initialCoach || program?.coaches[0]?.id || '');
  const coach = program?.coaches.find((item) => item.id === coachId) ?? program?.coaches[0];

  const generated = useMemo(() => {
    if (!profile || !program || !coach?.email) return null;
    return buildIntroEmail(profile, program, coach);
  }, [profile, program, coach]);

  const [subject, setSubject] = useState(saved?.subject || generated?.subject || '');
  const [body, setBody] = useState(saved?.body || generated?.body || '');
  const [note, setNote] = useState<string | null>(null);
  const [usingGenerated, setUsingGenerated] = useState(!saved?.subject && !saved?.body);
  const [draftReady, setDraftReady] = useState(Boolean(generated));

  // The screen can mount before the on-device profile loads. Fill the draft once
  // that profile is ready so a filled NCAA ID is in the intro.
  useEffect(() => {
    if (!ready || draftReady || !generated) return;
    if (saved?.subject || saved?.body) {
      setSubject(saved.subject || generated.subject);
      setBody(saved.body || generated.body);
      setUsingGenerated(false);
    } else {
      setSubject(generated.subject);
      setBody(generated.body);
      setUsingGenerated(true);
    }
    setDraftReady(true);
  }, [ready, draftReady, generated, saved]);

  if (!profile || !program || !coach || !generated) {
    return (
      <View style={styles.missing}>
        <AppText variant="title">This intro needs a school with a published coach email.</AppText>
        <Button label="Back" onPress={() => router.back()} />
      </View>
    );
  }

  function selectCoach(nextId: string) {
    const nextCoach = program!.coaches.find((item) => item.id === nextId);
    if (!nextCoach) return;
    setCoachId(nextId);
    if (usingGenerated) {
      const email = buildIntroEmail(profile!, program!, nextCoach);
      setSubject(email.subject);
      setBody(email.body);
    }
  }

  function send() {
    if (!coach?.email) return;
    const email = { subject: subject.trim(), body: body.trim(), to: coach.email, cc: profile!.parentEmail || null };
    if (!email.subject || !email.body) {
      setNote('Add a subject and a message before opening mail.');
      return;
    }
    // Open mail before any await. Safari only allows that in the tap itself.
    const link = buildMailto(email, MAILTO_URL_LIMIT);
    const opened = openExternal(link.url);
    trackUsage('email');
    void opened.then((didOpen) => finishSend(email, didOpen, link.includedBody));
  }

  async function finishSend(
    email: { subject: string; body: string },
    opened: boolean,
    includedBody: boolean,
  ) {
    const kept = saved && (saved.status === 'replied' || saved.status === 'visit' || saved.status === 'offer');
    await setOutreach(program!.id, {
      status: kept ? saved.status : 'emailed',
      contactedOn: kept ? saved.contactedOn ?? isoToday() : isoToday(),
      coachId: coach!.id,
      subject: email.subject,
      body: email.body,
    });
    setUsingGenerated(false);
    const lengthNote = includedBody
      ? ''
      : ' The message was too long for the mail link, so only the address was filled in. Use Copy message, then paste it.';
    const statusNote = kept
      ? ` Your status stays ${STATUS_LABEL[saved.status]}.`
      : ' The school is marked Emailed, dated today. If there’s no reply in 10 days, it shows up under Follow up.';
    setNote(
      opened
        ? `Opened your mail app with this draft.${lengthNote}${statusNote} If you closed the draft without sending, change the status on the school page.`
        : `This browser did not open a mail app.${lengthNote}${statusNote} Use Copy email and Copy message, then paste them into Gmail or Mail.`,
    );
  }

  async function copyAddress() {
    if (!coach?.email) return;
    const copied = await copyText(coach.email);
    setNote(copied ? `Copied ${coach.email}.` : 'Could not copy the address. Select it above and copy it yourself.');
  }

  async function copyMessage() {
    if (!coach?.email) return;
    const message = `To: ${coach.email}\nSubject: ${subject.trim()}\n\n${body.trim()}`;
    const copied = await copyText(message);
    setNote(
      copied
        ? 'Copied the message. Paste it into Gmail or your mail app.'
        : 'Could not copy the message. Select the text above and copy it yourself.',
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: insets.bottom + 28 }}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10}>
        <Ionicons name="chevron-back" size={26} color={colors.ink} />
      </Pressable>
      <AppText variant="title" style={styles.title}>
        Intro email
      </AppText>
      <AppText variant="body">To {coach.name}, {coach.title} at {program.schoolName}.</AppText>
      <SampleBanner />
      <View style={styles.warning}>
        <AppText variant="caption" color={colors.sponsoredInk}>
          {program.sample
            ? `Sample coach address (${coach.email}). It will not reach a real person.`
            : `Published staff address (${coach.email}). Check it on the athletics site before you send.`}
        </AppText>
      </View>
      <AppText variant="label">Coach</AppText>
      <View style={styles.wrap}>
        {program.coaches.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => selectCoach(item.id)}
            style={[styles.chip, item.id === coach.id && styles.chipOn]}
          >
            <AppText variant="caption" color={item.id === coach.id ? '#F4F1EA' : colors.ink} style={styles.chipText}>
              {item.name}
            </AppText>
          </Pressable>
        ))}
      </View>
      <AppText variant="label">Subject</AppText>
      <TextInput
        value={subject}
        onChangeText={(value) => {
          setUsingGenerated(false);
          setSubject(value);
        }}
        style={styles.input}
      />
      <AppText variant="label">Message</AppText>
      <TextInput
        value={body}
        onChangeText={(value) => {
          setUsingGenerated(false);
          setBody(value);
        }}
        multiline
        style={[styles.input, styles.message]}
      />
      {profile.parentEmail ? (
        <AppText variant="caption">Your parent ({profile.parentEmail}) will be copied.</AppText>
      ) : (
        <AppText variant="caption">No parent email on the profile, so nobody is copied.</AppText>
      )}
      {note ? <AppText variant="body">{note}</AppText> : null}
      <Button label="Open in mail" icon="mail-outline" onPress={send} />
      <DownloadCvButton />
      <Button label="Copy email" kind="ghost" icon="copy-outline" onPress={copyAddress} />
      <Button label="Copy message" kind="ghost" icon="copy-outline" onPress={copyMessage} />
      <AppText variant="caption">
        If mail does not open, or you use Gmail in the browser, copy the address and the message and paste them there.
      </AppText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  missing: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24, gap: 16 },
  title: { marginTop: 8 },
  warning: {
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    padding: 12,
    marginTop: 8,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.greenDark, borderColor: colors.greenDark },
  chipText: { fontFamily: 'Outfit_600SemiBold' },
  input: {
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: 'Outfit_500Medium',
    fontSize: 16,
    color: colors.ink,
  },
  message: { minHeight: 240, textAlignVertical: 'top' },
});
