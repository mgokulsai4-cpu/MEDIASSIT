import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, Pressable, FlatList, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Animated, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../../src/api/client';
import type { ChatTurn, TriageResult } from '../../src/types';
import { useSettings } from '../../src/contexts/SettingsContext';
import { Button } from '../../src/ui/Button';
import { BubbleIn, FadeSlide, ScaleIn, TypingDots } from '../../src/ui/motion';
import { Screen } from '../../src/ui/Screen';
import { ServerStatus } from '../../src/ui/ServerStatus';
import { setPendingVisit } from '../../src/services/visitHandoff';
import { StatusBadge } from '../../src/ui/StatusBadge';
import { fonts, layout, radii, spacing, typography } from '../../src/ui/theme';
import {
  speechRecognitionAvailable,
  requestMicPermission,
  startListening,
  stopListening,
  speak,
} from '../../src/services/voice';

interface Message {
  id: string;
  type: 'question' | 'answer' | 'result' | 'user' | 'error';
  content: string;
  lead?: string;
  rephrased?: boolean;
  options?: { id: string; key: string; text: string; emoji: string }[];
  triage?: TriageResult['triage'];
}

type ChatPayload = ChatTurn & { conversation_id?: string };

function careSetting(triage: TriageResult['triage']): 'home' | 'doctor' | 'emergency' {
  const setting = triage.care?.setting;
  if (setting === 'home' || setting === 'doctor' || setting === 'emergency') return setting;
  if (triage.emergency_flag || triage.urgency.level === 'red') return 'emergency';
  if (triage.urgency.level === 'green') return 'home';
  return 'doctor';
}

function visitReason(triage: TriageResult['triage']): string {
  const names = triage.symptoms.map((item) => item.name).filter(Boolean).join(', ');
  const detail = [triage.severity?.label, triage.duration?.label].filter(Boolean).join(', ');
  const label = names || 'Symptom check';
  return detail ? `${label} (${detail})` : label;
}

function chatErrorMessage(err: unknown): string {
  const reason = err instanceof Error ? err.message : '';
  if (/network request failed|failed to fetch|load failed/i.test(reason)) {
    return 'Cannot reach the MedAssist server. Check that your phone and computer are on the same Wi-Fi, then try again.';
  }
  if (/session expired|login again/i.test(reason)) {
    return 'Your session expired. Please log in again.';
  }
  return __DEV__ && reason
    ? `The symptom check is unavailable right now (${reason}). Try again in a moment.`
    : 'The symptom check is unavailable right now. Try again in a moment.';
}

const CARE_HEADLINE = {
  home: 'This looks manageable at home for now.',
  doctor: 'A doctor should see you.',
  emergency: 'This needs urgent care.',
};

const STARTERS = [
  { label: 'Fever', text: 'I have a fever' },
  { label: 'Headache', text: 'I have a headache' },
  { label: 'Cough', text: 'I have a cough' },
  { label: 'Chest pain', text: 'I have chest pain' },
  { label: 'Stomach pain', text: 'I have stomach pain' },
  { label: 'Breathing trouble', text: 'I have trouble breathing' },
  { label: 'Urine problem', text: 'It burns when I pass urine' },
  { label: 'Anxiety', text: 'I feel anxious and cannot sleep' },
  { label: 'Tooth pain', text: 'I have tooth pain' },
  { label: 'Eye problem', text: 'My eye is red and painful' },
];

let nextId = 1;
function uid(prefix: string): string {
  return `${prefix}-${nextId++}`;
}

export default function AIChatScreen() {
  const router = useRouter();
  const { theme } = useSettings();
  const [simple, setSimple] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState<{ key: string; answer: string; rephrased: boolean }[]>([]);
  const [listening, setListening] = useState(false);
  const voiceAvailable = speechRecognitionAvailable();
  const flatListRef = useRef<FlatList<Message> | null>(null);
  const conversationIdRef = useRef('');
  const sendScale = useRef(new Animated.Value(0.9)).current;
  const started = messages.length > 0;
  const canSend = Boolean(input.trim()) && !loading;
  const activeQuestionId = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].type === 'question') return messages[index].id;
    }
    return '';
  }, [messages]);

  useEffect(() => {
    Animated.spring(sendScale, { toValue: canSend ? 1 : 0.9, friction: 6, tension: 120, useNativeDriver: true }).start();
  }, [canSend, sendScale]);

  const addMessage = useCallback((msg: Message) => {
    setMessages((prev) => [...prev, msg]);
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 80);
    // Tall result cards need a second pass after their full layout settles.
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 320);
  }, []);

  const handleTurn = useCallback((turn: ChatTurn) => {
    if (turn.type === 'question') {
      addMessage({
        id: uid('q'),
        type: 'question',
        content: turn.question.text,
        lead: turn.question.lead,
        rephrased: turn.question.rephrased,
        options: turn.question.options,
      });
    } else {
      const triage = turn.triage;
      addMessage({
        id: uid('result'),
        type: 'result',
        content: triage.reason,
        triage,
      });
    }
  }, [addMessage]);

  const handleSend = useCallback(async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || loading) return;
    setInput('');
    addMessage({ id: uid('user'), type: 'user', content: msg });

    setLoading(true);
    try {
      const res = await api.post<ChatPayload>('/api/ai/chat', {
        message: msg,
        answers,
        simple,
        conversation_id: conversationIdRef.current || undefined,
      });
      const turn = res.data as ChatPayload | undefined;
      if (turn?.conversation_id) conversationIdRef.current = turn.conversation_id;
      if (turn?.type) handleTurn(turn);
    } catch (err) {
      addMessage({ id: uid('error'), type: 'error', content: chatErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [input, loading, answers, simple, addMessage, handleTurn]);

  const handleOptionSelect = useCallback(async (option: { id: string; key: string; text: string }, rephrased = false) => {
    const isCategory = option.key.startsWith('category.');
    const categoryAnswer = isCategory ? option.id : undefined;
    addMessage({ id: uid('answer'), type: 'answer', content: option.text });

    const newAnswer = { key: option.key, answer: option.key.split('.').pop() || option.id, rephrased };
    const updatedAnswers = [...answers, newAnswer];
    setAnswers(updatedAnswers);

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        answers: updatedAnswers,
        simple,
        conversation_id: conversationIdRef.current || undefined,
      };
      if (categoryAnswer && categoryAnswer !== 'not_sure') {
        payload.message = `I have a ${categoryAnswer} problem`;
      }
      const res = await api.post<ChatPayload>('/api/ai/chat', payload);
      const turn = res.data as ChatPayload | undefined;
      if (turn?.conversation_id) conversationIdRef.current = turn.conversation_id;
      if (turn?.type) handleTurn(turn);
    } catch (err) {
      addMessage({ id: uid('error'), type: 'error', content: chatErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [answers, loading, simple, addMessage, handleTurn]);

  const bookFromChat = useCallback((triage: TriageResult['triage'], preferredDoctorId?: string) => {
    const level = triage.urgency.level;
    const urgency = level === 'green' || level === 'yellow' || level === 'orange' || level === 'red' ? level : undefined;
    const topSpecialty = triage.recommended_specialties[0];
    const recommended = (triage.recommended_doctors ?? []).map((doctor) => ({
      doctor_id: doctor.doctor_id,
      match_score: doctor.match_score,
      match_reason: doctor.match_reason,
    }));
    setPendingVisit({
      conversationId: conversationIdRef.current || undefined,
      aiSummary: triage.ai_summary || '',
      reason: visitReason(triage),
      urgency,
      specialty: topSpecialty?.specialty,
      specialtyReason: topSpecialty?.reason,
      warningSigns: triage.warning_signs,
      preferredDoctorId: preferredDoctorId ?? recommended[0]?.doctor_id,
      recommendedDoctors: recommended,
    });
    router.navigate('/(tabs)/doctors');
  }, [router]);

  const handleVoiceToggle = useCallback(async () => {
    if (listening) {
      stopListening();
      setListening(false);
      return;
    }
    const granted = await requestMicPermission();
    if (!granted) {
      Alert.alert('Microphone required', 'Voice input needs microphone permission.');
      return;
    }
    setListening(true);
    startListening(
      (text) => {
        setListening(false);
        setInput(text);
        void handleSend(text);
      },
      (partial) => setInput(partial),
    );
  }, [listening, handleSend]);

  const handleSpeakBot = useCallback((text?: string) => {
    if (!text) return;
    if (speechRecognitionAvailable()) stopListening();
    speak(text);
  }, []);

  const renderMessage = useCallback(({ item }: { item: Message }) => {
    if (item.type === 'user' || item.type === 'answer') {
      return (
        <BubbleIn side="user" style={styles.rowEnd}>
          <View style={[styles.userBubble, { backgroundColor: theme.primary }]}>
            <Text style={[styles.bubbleText, { color: theme.onPrimary }]}>{item.content}</Text>
          </View>
        </BubbleIn>
      );
    }

    if (item.type === 'error') {
      return (
        <BubbleIn side="bot">
          <View style={[styles.assistCard, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
            <Text style={[styles.bubbleText, { color: theme.danger }]}>{item.content}</Text>
          </View>
        </BubbleIn>
      );
    }

    if (item.type === 'result' && item.triage) {
      const triage = item.triage;
      const setting = careSetting(triage);
      const urgency = triage.urgency.level;
      const tone = urgency === 'red' ? 'danger' : urgency === 'green' ? 'success' : 'warning';
      const steps = setting === 'home' ? triage.care?.steps ?? [] : [];
      const specialties = triage.recommended_specialties.slice(0, 3);
      const doctors = triage.recommended_doctors ?? [];
      const warnings = triage.warning_signs ?? [];
      const possibleCauses = triage.possible_causes ?? [];
      const nextSteps = triage.next_steps ?? [];
      return (
        <BubbleIn side="bot" style={[styles.resultCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.resultTop}>
            <Text style={[styles.resultKicker, { color: theme.inkMuted }]}>Care guidance</Text>
            <StatusBadge label={triage.urgency.label} tone={tone} />
          </View>
          <Text style={[styles.resultReason, { color: theme.ink }]}>{CARE_HEADLINE[setting]}</Text>
          <Text style={[styles.resultReason, { color: theme.ink }]}>{triage.reason}</Text>
          {steps.map((step) => (
            <Text key={step} style={[styles.step, { color: theme.ink }]}>{`\u2022 ${step}`}</Text>
          ))}
          {possibleCauses.length > 0 ? (
            <View style={styles.resultSection}>
              <Text style={[styles.resultSectionTitle, { color: theme.inkMuted }]}>Possible explanations</Text>
              <Text style={[styles.resultMeta, { color: theme.inkSubtle }]}>
                Not a diagnosis. A doctor will confirm what is going on.
              </Text>
              {possibleCauses.map((cause) => (
                <View key={cause.name} style={styles.causeRow}>
                  <Text style={[styles.causeName, { color: theme.ink }]}>{cause.name}</Text>
                  <Text style={[styles.resultMeta, { color: theme.inkMuted }]}>{cause.note}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {nextSteps.length > 0 ? (
            <View style={styles.resultSection}>
              <Text style={[styles.resultSectionTitle, { color: theme.inkMuted }]}>What to do next</Text>
              {nextSteps.map((step) => (
                <Text key={step} style={[styles.step, { color: theme.ink }]}>{`\u2022 ${step}`}</Text>
              ))}
            </View>
          ) : null}
          {specialties.length > 0 ? (
            <View style={styles.resultSection}>
              <Text style={[styles.resultSectionTitle, { color: theme.inkMuted }]}>Best specialties</Text>
              {specialties.map((specialty, index) => (
                <View key={specialty.code} style={styles.specialtyRow}>
                  <View style={[styles.rankBubble, { backgroundColor: index === 0 ? theme.primarySoft : theme.surfaceMuted }]}>
                    <Text style={[styles.rankText, { color: index === 0 ? theme.primaryDark : theme.inkMuted }]}>{index + 1}</Text>
                  </View>
                  <View style={styles.specialtyText}>
                    <Text style={[styles.specialtyName, { color: theme.ink }]}>
                      {specialty.specialty}
                      {specialty.relevance >= 0.99 ? ' · best match' : ` · ${Math.round(specialty.relevance * 100)}% match`}
                    </Text>
                    {specialty.reason ? (
                      <Text style={[styles.resultMeta, { color: theme.inkMuted }]}>{specialty.reason}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {doctors.length > 0 ? (
            <View style={styles.resultSection}>
              <Text style={[styles.resultSectionTitle, { color: theme.inkMuted }]}>Doctors for you</Text>
              {doctors.slice(0, 3).map((doctor) => (
                <Pressable
                  key={doctor.doctor_id}
                  onPress={() => bookFromChat(triage, doctor.doctor_id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Book ${doctor.name}`}
                  style={({ pressed }) => [styles.doctorRow, { borderTopColor: theme.border }, pressed && styles.doctorPressed]}
                >
                  <View style={styles.doctorText}>
                    <Text style={[styles.doctorName, { color: theme.ink }]}>{doctor.name}</Text>
                    <Text style={[styles.resultMeta, { color: theme.inkMuted }]}>
                      {doctor.specialization} · {doctor.experience_years} yrs
                      {doctor.consultation_fee > 0 ? ` · ₹${doctor.consultation_fee}` : ''}
                      {doctor.rating ? ` · ★ ${doctor.rating.toFixed(1)}` : ''}
                      {doctor.is_available ? ' · Available' : ' · Currently busy'}
                    </Text>
                    <Text style={[styles.doctorReason, { color: theme.primaryDark }]}>{doctor.match_reason}</Text>
                  </View>
                  <View style={[styles.matchPill, { backgroundColor: theme.successSoft }]}>
                    <Text style={[styles.matchPillText, { color: theme.success }]}>{doctor.match_score}%</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.inkSubtle} />
                </Pressable>
              ))}
            </View>
          ) : null}
          {warnings.length > 0 ? (
            <View style={[styles.warningBlock, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
              <Text style={[styles.warningTitle, { color: theme.danger }]}>Watch for</Text>
              {warnings.slice(0, 4).map((sign) => (
                <Text key={sign} style={[styles.warningText, { color: theme.danger }]}>{`\u2022 ${sign}`}</Text>
              ))}
            </View>
          ) : null}
          {setting === 'emergency' ? (
            <Text style={[styles.resultEmergency, { color: theme.danger }]}>If this feels severe, seek emergency care now.</Text>
          ) : null}
          <Text style={[styles.resultDisclaimer, { color: theme.inkSubtle }]}>{triage.disclaimer}</Text>
          <Button
            title={doctors.length > 0 ? 'Book best doctor' : setting === 'home' ? 'Book a doctor anyway' : 'Book a doctor'}
            icon="medical-outline"
            variant={setting === 'home' ? 'secondary' : 'primary'}
            style={styles.bookBtn}
            onPress={() => bookFromChat(triage)}
          />
        </BubbleIn>
      );
    }

    return (
      <BubbleIn side="bot" style={styles.rowStart}>
        <View style={[styles.avatar, { backgroundColor: theme.primarySoft }]}>
          <Ionicons name="medkit" size={14} color={theme.primary} />
        </View>
        <View style={[styles.botBubble, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {item.lead ? <Text style={[styles.lead, { color: theme.inkMuted }]}>{item.lead}</Text> : null}
          <View style={styles.botTextRow}>
            <Text style={[styles.bubbleText, { color: theme.ink, flex: 1 }]}>{item.content}</Text>
            <Pressable
              onPress={() => handleSpeakBot(item.lead ? `${item.lead} ${item.content}` : item.content)}
              accessibilityRole="button"
              accessibilityLabel="Read aloud"
              style={({ pressed }) => [styles.speakBtn, { backgroundColor: theme.primarySoft }, pressed && styles.pressed]}
            >
              <Ionicons name="volume-medium" size={14} color={theme.primaryDark} />
            </Pressable>
          </View>
          {item.id === activeQuestionId && item.options && item.options.length > 0 ? (
            <View style={styles.options}>
              {item.options.map((opt) => (
                <Pressable
                  key={opt.key}
                  disabled={loading}
                  onPress={() => handleOptionSelect(opt, item.rephrased === true)}
                  style={({ pressed }) => [
                    styles.option,
                    { backgroundColor: theme.primarySoft, borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.optionText, { color: theme.primaryDark }]}>
                    {simple && opt.emoji ? `${opt.emoji} ` : ''}{opt.text}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </BubbleIn>
    );
  }, [activeQuestionId, bookFromChat, handleOptionSelect, handleSpeakBot, loading, simple, theme]);

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderMessage}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
          ListHeaderComponent={
            <View>
            <ServerStatus />
            {started ? (
              <Pressable
                style={[
                  styles.simpleToggle,
                  { backgroundColor: simple ? theme.primarySoft : theme.surfaceMuted, borderColor: simple ? theme.primary : theme.border },
                ]}
                onPress={() => setSimple((s) => !s)}
                accessibilityRole="switch"
                accessibilityState={{ checked: simple }}
                accessibilityLabel="Simple words mode"
              >
                <Text style={[styles.simpleToggleText, { color: simple ? theme.primaryDark : theme.inkSubtle }]}>
                  {simple ? 'Simple words: ON' : 'Simple words: OFF'}
                </Text>
              </Pressable>
            ) : (
              <View style={styles.welcome}>
                <ScaleIn>
                  <View style={[styles.welcomeIcon, { backgroundColor: theme.primarySoft }]}>
                    <Ionicons name="heart" size={26} color={theme.primary} />
                  </View>
                </ScaleIn>
                <FadeSlide delay={80}>
                  <Text style={[styles.welcomeTitle, { color: theme.ink }]}>What brings you in?</Text>
                </FadeSlide>
                <FadeSlide delay={140}>
                  <Text style={[styles.welcomeBody, { color: theme.inkMuted }]}>
                    Describe your symptoms in plain language. We will ask a few follow-ups and point you to the right kind of care.
                  </Text>
                </FadeSlide>
                <FadeSlide delay={180}>
                  <Pressable
                    style={[
                      styles.simpleToggle,
                      { backgroundColor: simple ? theme.primarySoft : theme.surfaceMuted, borderColor: simple ? theme.primary : theme.border },
                    ]}
                    onPress={() => setSimple((s) => !s)}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: simple }}
                    accessibilityLabel="Simple words mode"
                  >
                    <Text style={[styles.simpleToggleText, { color: simple ? theme.primaryDark : theme.inkSubtle }]}>
                      {simple ? 'Simple words: ON' : 'Simple words: OFF'}
                    </Text>
                  </Pressable>
                </FadeSlide>
                <FadeSlide delay={220}>
                  <Text style={[styles.starterLabel, { color: theme.inkSubtle }]}>Common starting points</Text>
                </FadeSlide>
                <View style={styles.starters}>
                  {STARTERS.map((item, index) => (
                    <FadeSlide key={item.label} delay={280 + index * 70} from={10}>
                      <Pressable
                        onPress={() => handleSend(item.text)}
                        style={({ pressed }) => [
                          styles.starter,
                          { backgroundColor: theme.surface, borderColor: theme.border },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={[styles.starterText, { color: theme.ink }]}>{item.label}</Text>
                      </Pressable>
                    </FadeSlide>
                  ))}
                </View>
              </View>
            )}
            </View>
          }
          ListFooterComponent={loading ? (
            <BubbleIn side="bot">
              <View style={[styles.typingRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <TypingDots />
                <Text style={[styles.typing, { color: theme.inkSubtle }]}>Thinking…</Text>
              </View>
            </BubbleIn>
          ) : null}
        />

        <FadeSlide from={20} delay={180} style={styles.composerDock}>
          <View style={[styles.composer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {voiceAvailable ? (
              <Pressable
                onPress={() => void handleVoiceToggle()}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={listening ? 'Stop voice input' : 'Voice input'}
                style={({ pressed }) => [
                  styles.micBtn,
                  { backgroundColor: listening ? theme.dangerSoft : theme.primarySoft },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name={listening ? 'mic' : 'mic-outline'} size={18} color={listening ? theme.danger : theme.primaryDark} />
              </Pressable>
            ) : null}
            <TextInput
              style={[styles.input, { color: theme.ink }]}
              placeholder={listening ? 'Listening…' : 'Describe what you feel…'}
              placeholderTextColor={theme.inkSubtle}
              value={input}
              onChangeText={setInput}
              multiline
              onSubmitEditing={() => handleSend()}
              returnKeyType="send"
            />
            <Animated.View style={{ transform: [{ scale: sendScale }] }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send"
                onPress={() => handleSend()}
                disabled={!canSend}
                style={({ pressed }) => [
                  styles.send,
                  { backgroundColor: canSend ? theme.primary : theme.surfaceMuted },
                  pressed && canSend ? styles.pressed : null,
                ]}
              >
                {loading
                  ? <ActivityIndicator color={theme.onPrimary} size="small" />
                  : <Ionicons name="arrow-up" size={20} color={canSend ? theme.onPrimary : theme.inkSubtle} />}
              </Pressable>
            </Animated.View>
          </View>
        </FadeSlide>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: layout.horizontalPadding, paddingTop: spacing.lg, paddingBottom: spacing.md, flexGrow: 1 },
  welcome: { alignItems: 'center', paddingTop: spacing.xxl, paddingBottom: spacing.xl },
  welcomeIcon: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  welcomeTitle: { ...typography.title, textAlign: 'center' },
  welcomeBody: { ...typography.body, textAlign: 'center', marginTop: spacing.sm, maxWidth: 340 },
  simpleToggle: { alignSelf: 'center', borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginTop: spacing.md, marginBottom: spacing.sm, borderWidth: 1 },
  simpleToggleText: { ...typography.caption, fontWeight: '700' },
  starterLabel: { ...typography.caption, marginTop: spacing.xxl, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.6 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  starter: { minHeight: 40, paddingHorizontal: spacing.lg, borderRadius: radii.pill, borderWidth: 1, justifyContent: 'center' },
  starterText: { ...typography.label },
  rowStart: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.md, gap: spacing.sm, maxWidth: '92%' },
  rowEnd: { alignItems: 'flex-end', marginBottom: spacing.md },
  avatar: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  botBubble: { flexShrink: 1, borderRadius: 18, borderTopLeftRadius: 6, padding: spacing.lg, borderWidth: 1 },
  botTextRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  speakBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  userBubble: { maxWidth: '82%', borderRadius: 18, borderTopRightRadius: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  assistCard: { borderRadius: 16, padding: spacing.lg, borderWidth: 1, marginBottom: spacing.md },
  bubbleText: { ...typography.body },
  lead: { ...typography.caption, marginBottom: spacing.xs },
  step: { ...typography.body, marginTop: spacing.xs },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  option: { minHeight: 40, paddingHorizontal: spacing.md, borderRadius: radii.pill, borderWidth: 1, justifyContent: 'center' },
  optionText: { ...typography.label },
  resultCard: { borderRadius: 20, padding: spacing.xl, borderWidth: 1, marginBottom: spacing.md },
  resultTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  resultKicker: { ...typography.caption, textTransform: 'uppercase', letterSpacing: 0.5 },
  resultReason: { ...typography.body, fontFamily: fonts.sansMedium },
  resultMeta: { ...typography.caption, marginTop: spacing.sm },
  causeRow: { marginTop: spacing.sm },
  causeName: { ...typography.body, fontFamily: fonts.sansMedium },
  resultSection: { marginTop: spacing.md },
  resultSectionTitle: { ...typography.caption, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.xs },
  specialtyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.xs },
  rankBubble: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  rankText: { ...typography.caption, fontWeight: '700' },
  specialtyText: { flex: 1 },
  specialtyName: { ...typography.body, fontFamily: fonts.sansMedium },
  doctorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1 },
  doctorPressed: { opacity: 0.65 },
  doctorText: { flex: 1 },
  doctorName: { ...typography.body, fontFamily: fonts.sansMedium },
  doctorReason: { ...typography.caption, marginTop: 2 },
  matchPill: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  matchPillText: { ...typography.caption, fontWeight: '700' },
  warningBlock: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, marginTop: spacing.md, gap: 2 },
  warningTitle: { ...typography.label, marginBottom: 2 },
  warningText: { ...typography.caption },
  resultEmergency: { ...typography.label, marginTop: spacing.md },
  resultDisclaimer: { ...typography.caption, marginTop: spacing.md },
  bookBtn: { marginTop: spacing.lg },
  typingRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: 18, borderWidth: 1, marginBottom: spacing.md },
  typing: { ...typography.caption },
  composerDock: { paddingHorizontal: layout.horizontalPadding, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    borderRadius: 28,
    paddingLeft: spacing.sm,
    paddingRight: 6,
    paddingVertical: 6,
    minHeight: 52,
    gap: spacing.xs,
  },
  micBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, ...typography.body, maxHeight: 110, paddingVertical: 8, paddingRight: spacing.sm },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.78 },
});
