import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { fit } from '@almash/kit/select/match';
import { countriesFor, EMPTY_FORM, formProblems } from '../careers';
import { shop } from '../shop-session';
import type { Role } from '../shop-api';
import { Done, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Note, P, Row, Screen, Sheet, Said } from '../ui';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { FormVoice } from '@almash/kit/native-app/voice-slot';

const VOICE = [{ id: 'name', label: 'Name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'experience', label: 'Experience', kind: 'long' }, { id: 'about', label: 'Anything else', kind: 'long' }] as const;
// The application for one role: the central form of almash.ca (same fields and words), sent through Zillions to the
// Almash hiring pipeline. What is missing is listed beside Send and nothing typed is lost on an error.
export function CareersApply({ role, onBack }: { role: Role; onBack: () => void }) {
  const [f, setF] = useState(EMPTY_FORM);
  const [pick, setPick] = useState(false); const [find, setFind] = useState('');
  const [sent, setSent] = useState(false);
  const [tried, setTried] = useState(false);
  const send = useSend();
  const countries = countriesFor(role.applicantCountries);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const problems = formProblems(f, role.applicantCountries);
  if (sent) return <Done title="Application sent" body={`Thanks for applying for ${role.title}. We have your application and wrote to ${f.email.trim()} with what happens next.`} action="Back to open roles" onAction={onBack} />;
  const submit = () => {
    setTried(true);
    if (problems.length) return;
    void send.run(() => shop.careersApply({ role: role.id, ...f }), () => setSent(true));
  };
  return (
    <Screen>
      <Button kind="quiet" title="Back to open roles" onPress={onBack} />
      <H1>{`Apply: ${role.title}`}</H1>
      <P quiet>{[role.location, role.type].filter(Boolean).join(', ')}</P>
      <Card>
        <FormVoice fields={VOICE} values={{ ...f }} onFill={(got) => setF((x) => ({ ...x, ...got }))} />
        <Field label="Name *" value={f.name} onChangeText={set('name')} autoComplete="name" textContentType="name" />
        <Field label="Email *" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
        <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
        <Row title="Country *" detail={countries.find((c) => c.code === f.country)?.name ?? 'Choose where you live'} onPress={() => { setFind(''); setPick(true); }} />
        <Field label="Experience *" value={f.experience} onChangeText={set('experience')} multiline numberOfLines={5} style={{ minHeight: 120, textAlignVertical: 'top' }} placeholder="Tell us about your experience in a few sentences." />
        <Field label="Anything else we should know" value={f.about} onChangeText={set('about')} multiline numberOfLines={4} style={{ minHeight: 96, textAlignVertical: 'top' }} />
        {tried && problems.length ? <Note kind="bad">{`Before you send:\n${problems.join('\n')}`}</Note> : null}
        {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
        <Button kind="accent" title="Send application" busy={send.busy} onPress={submit} />
      </Card>
      <Sheet open={pick} onClose={() => setPick(false)} title="Where do you live?">
        <Field label="Search" value={find} onChangeText={setFind} autoCorrect={false} returnKeyType="search" />
        <View style={{ maxHeight: 360 }}>
          <ScrollView keyboardShouldPersistTaps="handled">{fit(countries, find, (c) => c.name).map((c) => <Row key={c.code} title={c.name} trailing={c.code === f.country ? 'Chosen' : undefined} onPress={() => { set('country')(c.code); setPick(false); }} />)}</ScrollView>
        </View>
      </Sheet>
    </Screen>
  );
}
