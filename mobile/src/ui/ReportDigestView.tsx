import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../contexts/SettingsContext';
import type { PatientReportDigest } from '../types';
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

export function ReportDigestView({
  digest,
  compact = false,
}: {
  digest: PatientReportDigest;
  compact?: boolean;
}) {
  const { theme } = useSettings();
  const { overview } = digest;
  const range = overview.date_range
    ? `${formatDate(overview.date_range.from)} – ${formatDate(overview.date_range.to)}`
    : '';

  return (
    <View style={styles.wrap}>
      <View style={styles.headlineRow}>
        <Ionicons name="sparkles" size={18} color={theme.accent} />
        <Text style={[styles.headline, { color: theme.ink }]}>{digest.headline}</Text>
      </View>

      <Text style={[styles.meta, { color: theme.inkMuted }]}>
        {overview.total_reports} report{overview.total_reports === 1 ? '' : 's'}
        {` · ${overview.scanned_reports} scanned · ${overview.clinical_reports} clinical`}
        {range ? ` · ${range}` : ''}
      </Text>

      {digest.red_flags.length > 0 && (
        <View style={[styles.alert, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}>
          <View style={styles.alertHeader}>
            <Ionicons name="warning" size={16} color={theme.danger} />
            <Text style={[styles.alertTitle, { color: theme.danger }]}>Needs attention</Text>
          </View>
          {digest.red_flags.map((flag, index) => (
            <Bullet key={`${flag}-${index}`} text={flag} danger />
          ))}
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: theme.ink }]}>Key points</Text>
      {digest.key_points.map((point, index) => (
        <Bullet key={`${point}-${index}`} text={point} />
      ))}

      {!compact &&
        digest.sections.map((section) => (
          <View key={section.key} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.ink }]}>{section.title}</Text>
            {section.points.map((point, index) => (
              <Bullet
                key={`${section.key}-${index}`}
                text={point}
                danger={section.key === 'abnormal' && /—\s+(HIGH|LOW|ABNORMAL)/i.test(point)}
              />
            ))}
          </View>
        ))}

      <Text style={[styles.disclaimer, { color: theme.inkSubtle }]}>{digest.disclaimer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  headlineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xs },
  headline: { ...typography.heading, flex: 1, lineHeight: 22 },
  meta: { ...typography.caption, marginBottom: spacing.sm },
  alert: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.sm, gap: spacing.xs },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 2 },
  alertTitle: { ...typography.label },
  section: { marginTop: spacing.md, gap: spacing.xs },
  sectionTitle: { ...typography.label, fontSize: 15, marginTop: spacing.sm, marginBottom: spacing.xs },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  bulletText: { ...typography.body, flex: 1, fontSize: 15, lineHeight: 22 },
  disclaimer: { ...typography.caption, marginTop: spacing.md, lineHeight: 17 },
});
