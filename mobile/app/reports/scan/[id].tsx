import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { api } from '../../../src/api/client';
import type { ScannedReport } from '../../../src/types';
import { Card } from '../../../src/ui/Card';
import { ScanInsightView } from '../../../src/ui/ScanInsightView';
import { Screen } from '../../../src/ui/Screen';
import { colors, layout, spacing, typography } from '../../../src/ui/theme';

export default function ScanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [scan, setScan] = useState<ScannedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    api
      .get<ScannedReport>(`/api/scan/${id}`)
      .then((res) => setScan((res.data as unknown as ScannedReport) ?? null))
      .catch(() => setScan(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />;
  if (!scan) return <Screen><Text style={styles.error}>Scan not found.</Text></Screen>;

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{scan.title || `Scan ${scan.scan_id}`}</Text>
        <Text style={styles.meta}>
          {scan.report_date ? new Date(scan.report_date).toLocaleDateString('en-US', { dateStyle: 'long' }) : new Date(scan.created_at).toLocaleString()}
          {' · '}
          {scan.scan_id}
        </Text>

        <Card style={styles.card}>
          {scan.summary_json ? (
            <ScanInsightView insight={scan.summary_json} />
          ) : scan.summary_points?.length ? (
            <View style={styles.fallback}>
              <Text style={styles.sectionTitle}>Key points</Text>
              {scan.summary_points.map((point, index) => (
                <Text key={`${point}-${index}`} style={styles.point}>• {point}</Text>
              ))}
            </View>
          ) : (
            <Text style={styles.summary}>{scan.ai_summary || 'Text extracted, but no structured summary is available.'}</Text>
          )}
        </Card>

        <Card style={styles.card}>
          <Pressable
            onPress={() => setShowRaw((current) => !current)}
            style={styles.rawHeader}
            accessibilityRole="button"
          >
            <Text style={styles.sectionTitle}>Extracted text</Text>
            <Ionicons name={showRaw ? 'chevron-up' : 'chevron-down'} size={18} color={colors.inkMuted} />
          </Pressable>
          {showRaw && <Text style={styles.raw}>{scan.raw_text}</Text>}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.horizontalPadding, paddingBottom: 40 },
  title: { ...typography.title, color: colors.ink },
  meta: { ...typography.caption, color: colors.inkSubtle, marginTop: spacing.xs, marginBottom: spacing.lg },
  card: { marginBottom: spacing.md },
  sectionTitle: { ...typography.heading, color: colors.ink },
  summary: { ...typography.body, color: colors.ink, lineHeight: 22 },
  fallback: { gap: spacing.xs },
  point: { ...typography.body, color: colors.ink, lineHeight: 22 },
  rawHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  raw: { ...typography.caption, color: colors.inkMuted, lineHeight: 19, marginTop: spacing.md },
  error: { textAlign: 'center', color: colors.inkSubtle, marginTop: 60, fontSize: 16 },
});
