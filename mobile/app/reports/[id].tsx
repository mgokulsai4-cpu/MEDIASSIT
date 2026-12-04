import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { api } from '../../src/api/client';
import type { MedicalReport } from '../../src/types';
import { Card } from '../../src/ui/Card';
import { Screen } from '../../src/ui/Screen';
import { colors, layout, spacing, typography } from '../../src/ui/theme';

function labelForKey(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function summaryLines(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((item) => summaryLines(item));
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== null && item !== undefined && item !== '')
      .map(([key, item]) => `${labelForKey(key)}: ${typeof item === 'object' ? JSON.stringify(item) : String(item)}`);
  }
  return [String(value)];
}

export default function ReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [report, setReport] = useState<MedicalReport | null>(null);
  const [summary, setSummary] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadReport() {
      try {
        const res = await api.get<MedicalReport>(`/api/reports/${id}`);
        const loaded = (res.data as unknown as MedicalReport) ?? null;
        setReport(loaded);

        if (loaded?.summary?.ai_summary) {
          setSummary(loaded.summary.ai_summary);
        } else if (loaded) {
          // Reports are readable before the (possibly slow) AI summary exists.
          // Generate it on first view and cache it server-side.
          try {
            const summaryRes = await api.post<{ ai_summary?: unknown }>(`/api/reports/${id}/summarize`);
            setSummary(summaryRes.data?.ai_summary ?? summaryRes.data ?? null);
          } catch {
            setSummary(null);
          }
        }
      } catch {
        setReport(null);
      } finally {
        setLoading(false);
      }
    }
    if (id) void loadReport();
  }, [id]);

  if (loading) return <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />;
  if (!report) return <Screen><Text style={styles.error}>Report not found.</Text></Screen>;

  const lines = summaryLines(summary);

  return (
    <Screen padded={false}>
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Medical Report</Text>
      <Text style={styles.date}>{new Date(report.created_at ?? report.date ?? new Date().toISOString()).toLocaleDateString('en-US', { dateStyle: 'long' })}</Text>

      {lines.length > 0 && (
        <Card style={styles.summaryCard}>
          <Text style={styles.fieldLabel}>AI Summary</Text>
          {lines.map((line, index) => (
            <Text key={index} style={styles.fieldValue}>{line}</Text>
          ))}
        </Card>
      )}

      <Field label="Symptoms" value={Array.isArray(report.symptoms) ? report.symptoms.join(', ') : report.symptoms} />
      <Field label="Clinical Observations" value={report.clinical_observations} />
      <Field label="Diagnosis" value={report.doctor_diagnosis} />
      <Field label="Treatment" value={report.treatment} />
      <Field label="Prescription" value={report.prescription} />
      <Field label="Follow-up" value={report.follow_up} />
    </ScrollView>
    </Screen>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <Card style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { padding: layout.horizontalPadding, paddingBottom: 40 },
  title: { ...typography.title, color: colors.ink, marginBottom: spacing.xs },
  date: { ...typography.caption, color: colors.inkMuted, marginBottom: spacing.xl },
  error: { textAlign: 'center', color: colors.inkSubtle, marginTop: 60, fontSize: 16 },
  summaryCard: { marginBottom: spacing.md, borderColor: colors.primary, gap: spacing.xs },
  field: { marginBottom: spacing.md },
  fieldLabel: { ...typography.caption, color: colors.inkMuted, marginBottom: spacing.xs, textTransform: 'uppercase' },
  fieldValue: { ...typography.body, color: colors.ink },
});
