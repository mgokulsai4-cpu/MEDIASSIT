import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../contexts/SettingsContext';
import type { ScanInsight } from '../types';
import { radii, spacing, typography } from './theme';

function formatDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Bullet({ text, danger }: { text: string; danger?: boolean }) {
  const { theme } = useSettings();
  return (
    <View style={styles.bulletRow}>
      <View style={[styles.dot, { backgroundColor: danger ? theme.danger : theme.accent }]} />
      <Text style={[styles.bulletText, { color: danger ? theme.danger : theme.ink }]}>{text}</Text>
    </View>
  );
}

function Section({ title, points, danger }: { title: string; points: string[]; danger?: boolean }) {
  const { theme } = useSettings();
  if (!points.length) return null;
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.ink }]}>{title}</Text>
      {points.map((point, index) => (
        <Bullet key={`${title}-${index}`} text={point} danger={danger} />
      ))}
    </View>
  );
}

export function ScanInsightView({ insight }: { insight: ScanInsight }) {
  const { theme } = useSettings();
  const abnormal = insight.lab_values
    .filter((value) => value.status === 'high' || value.status === 'low' || value.status === 'abnormal')
    .map((value) => {
      const status = value.status === 'abnormal' ? 'ABNORMAL' : value.status.toUpperCase();
      const reference = value.reference ? ` (reference ${value.reference})` : '';
      return `${value.name} ${value.display} — ${status}${reference}`;
    });

  return (
    <View style={styles.wrap}>
      <Text style={[styles.headline, { color: theme.ink }]}>{insight.headline}</Text>
      <Text style={[styles.meta, { color: theme.inkMuted }]}>
        {insight.report_type_label}
        {insight.report_date ? ` · ${formatDate(insight.report_date)}` : ''}
        {insight.hospital ? ` · ${insight.hospital}` : ''}
        {insight.patient_name ? ` · ${insight.patient_name}` : ''}
      </Text>

      {insight.red_flags.length > 0 && (
        <View style={[styles.alert, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
          <View style={styles.alertHeader}>
            <Ionicons name="warning" size={16} color={theme.danger} />
            <Text style={[styles.alertTitle, { color: theme.danger }]}>Needs attention</Text>
          </View>
          {insight.red_flags.map((flag, index) => (
            <Bullet key={`${flag}-${index}`} text={flag} danger />
          ))}
        </View>
      )}

      <Section title="Key points" points={insight.points} />
      <Section title="Abnormal results" points={abnormal} danger />
      <Section title="Diagnoses & impressions" points={insight.diagnoses} />
      <Section title="Medications" points={insight.medications} />
      <Section title="Follow-up & actions" points={insight.follow_up} />
      <Section title="Vitals" points={insight.vitals} />
      <Section title="Other findings" points={insight.key_findings} />
      <Section title="Allergies" points={insight.allergies} />

      <Text style={[styles.disclaimer, { color: theme.inkSubtle }]}>
        AI-generated from the scanned text. Check the original report before making a medical decision.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  headline: { ...typography.heading, lineHeight: 22, marginBottom: 2 },
  meta: { ...typography.caption, marginBottom: spacing.sm },
  alert: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.sm, gap: spacing.xs },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 2 },
  alertTitle: { ...typography.label },
  section: { marginTop: spacing.sm, gap: spacing.xs },
  sectionTitle: { ...typography.label, fontSize: 15, marginBottom: spacing.xs },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  bulletText: { ...typography.body, flex: 1, fontSize: 15, lineHeight: 22 },
  disclaimer: { ...typography.caption, marginTop: spacing.md, lineHeight: 17 },
});
