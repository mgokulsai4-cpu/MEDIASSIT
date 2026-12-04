import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, ActivityIndicator, Alert, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../src/api/client';
import type { FamilyInvitation, FamilyMember } from '../src/types';
import { Button } from '../src/ui/Button';
import { Card } from '../src/ui/Card';
import { Screen } from '../src/ui/Screen';
import { StatusBadge } from '../src/ui/StatusBadge';
import { colors, layout, radii, spacing, typography } from '../src/ui/theme';

const RELATIONS = ['parent', 'child', 'spouse', 'sibling', 'other'] as const;

function statusTone(status: FamilyMember['status']): 'success' | 'warning' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

export default function FamilyScreen() {
  const router = useRouter();
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [invitations, setInvitations] = useState<FamilyInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [relation, setRelation] = useState<(typeof RELATIONS)[number]>('parent');
  const [adding, setAdding] = useState(false);
  const [answering, setAnswering] = useState('');

  const load = useCallback(async () => {
    try {
      const [membersRes, invitationsRes] = await Promise.all([
        api.get<FamilyMember[]>('/api/family'),
        api.get<FamilyInvitation[]>('/api/family/invitations'),
      ]);
      setMembers(Array.isArray(membersRes.data) ? membersRes.data : []);
      setInvitations(Array.isArray(invitationsRes.data) ? invitationsRes.data : []);
    } catch {
      setMembers([]);
      setInvitations([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const handleAdd = async () => {
    if (!email.trim()) return;
    setAdding(true);
    try {
      await api.post('/api/family', { email: email.trim(), relation });
      setEmail('');
      Alert.alert(
        'Invitation sent',
        'Your family member must approve the request before you can see their records.',
      );
      await load();
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const respond = async (invitation: FamilyInvitation, accept: boolean) => {
    setAnswering(invitation.link_id);
    try {
      await api.patch(`/api/family/invitations/${invitation.link_id}`, { accept });
      Alert.alert(
        accept ? 'Access approved' : 'Access declined',
        accept
          ? `${invitation.guardian.name} can now view your health records.`
          : 'Your records remain private.',
      );
      await load();
    } catch (e) {
      Alert.alert('Error', (e as Error).message);
    } finally {
      setAnswering('');
    }
  };

  const handleRemove = (member: FamilyMember) => {
    Alert.alert('Remove member', `Remove ${member.user.name} from your family?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.delete(`/api/family/${member.user.user_id}`);
            await load();
          } catch (e) {
            Alert.alert('Error', (e as Error).message);
          }
        },
      },
    ]);
  };

  if (loading) return <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />;

  return (
    <Screen padded={false}>
      <FlatList
        data={members}
        keyExtractor={(item) => item.link_id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View>
            <Text style={styles.title}>Family & Guardians</Text>

            {invitations.length > 0 && (
              <Card style={styles.inviteCard}>
                <Text style={styles.sectionTitle}>Access requests for you</Text>
                <Text style={styles.helper}>No one can see your records until you approve.</Text>
                {invitations.map((invitation) => (
                  <View key={invitation.link_id} style={styles.inviteRow}>
                    <View style={styles.memberCopy}>
                      <Text style={styles.memberName}>{invitation.guardian.name}</Text>
                      <Text style={styles.memberMeta}>
                        {invitation.relation} · {invitation.guardian.email}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void respond(invitation, true)}
                      disabled={answering === invitation.link_id}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.acceptBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.acceptText}>Accept</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void respond(invitation, false)}
                      disabled={answering === invitation.link_id}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.declineBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.declineText}>Decline</Text>
                    </Pressable>
                  </View>
                ))}
              </Card>
            )}

            <Card style={styles.addCard}>
              <Text style={styles.sectionTitle}>Invite a family member</Text>
              <Text style={styles.helper}>
                They will receive an access request and must approve it before records are shared.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Their account email"
                placeholderTextColor={colors.inkSubtle}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />
              <View style={styles.relationRow}>
                {RELATIONS.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setRelation(r)}
                    style={({ pressed }) => [
                      styles.relationChip,
                      relation === r && styles.relationChipActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.relationText, relation === r && styles.relationTextActive]}>
                      {r.charAt(0).toUpperCase() + r.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Button title="Send invitation" loading={adding} disabled={!email.trim()} style={styles.addBtn} onPress={() => void handleAdd()} />
            </Card>
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>No family members linked yet.</Text>}
        renderItem={({ item }) => (
          <Card style={styles.memberCard}>
            <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
              <Text style={styles.avatarText}>{item.user.name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)}</Text>
            </View>
            <View style={styles.memberCopy}>
              <Text style={styles.memberName}>{item.user.name}</Text>
              <Text style={styles.memberMeta}>{item.relation} · {item.patient?.age ? `Age ${item.patient.age}` : item.user.email}</Text>
              <View style={styles.badgeRow}>
                <StatusBadge label={item.status} tone={statusTone(item.status)} />
                {item.status === 'pending' && <Text style={styles.pendingHint}>Awaiting their approval</Text>}
              </View>
            </View>
            {item.patient && item.status === 'active' && (
              <Pressable
                onPress={() => router.push(`/timeline?patientId=${item.patient?.patient_id}`)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.viewBtn, pressed && styles.pressed]}
              >
                <Ionicons name="time" size={16} color={colors.primaryDark} />
                <Text style={styles.viewBtnText}>Records</Text>
              </Pressable>
            )}
            <Pressable onPress={() => handleRemove(item)} accessibilityRole="button" style={styles.removeBtn}>
              <Ionicons name="close" size={16} color={colors.danger} />
            </Pressable>
          </Card>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: layout.horizontalPadding, paddingBottom: 40 },
  title: { ...typography.title, color: colors.ink, marginBottom: spacing.lg },
  inviteCard: { marginBottom: spacing.xl, borderColor: colors.warning },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  acceptBtn: { backgroundColor: colors.successSoft, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  acceptText: { ...typography.label, color: colors.success },
  declineBtn: { backgroundColor: colors.dangerSoft, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  declineText: { ...typography.label, color: colors.danger },
  addCard: { marginBottom: spacing.xl },
  sectionTitle: { ...typography.heading, color: colors.ink, marginBottom: spacing.sm },
  helper: { ...typography.caption, color: colors.inkMuted, marginBottom: spacing.sm },
  input: { backgroundColor: colors.surfaceMuted, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: 15, color: colors.ink },
  relationRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  relationChip: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  relationChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  relationText: { ...typography.label, color: colors.inkMuted },
  relationTextActive: { color: colors.primaryDark },
  addBtn: { marginTop: spacing.lg },
  empty: { ...typography.body, color: colors.inkSubtle, textAlign: 'center', marginTop: 60 },
  memberCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  avatar: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...typography.label, color: colors.primaryDark },
  memberCopy: { flex: 1 },
  memberName: { ...typography.heading, color: colors.ink },
  memberMeta: { ...typography.caption, color: colors.inkMuted, marginTop: 2, textTransform: 'capitalize' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  pendingHint: { ...typography.caption, color: colors.warning },
  viewBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.primarySoft, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  viewBtnText: { ...typography.label, fontSize: 12, color: colors.primaryDark },
  removeBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
});
