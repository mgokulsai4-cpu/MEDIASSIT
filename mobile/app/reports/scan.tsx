import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Pressable,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../../src/api/client';
import type { PatientReportDigest, ScannedReport } from '../../src/types';
import { Button } from '../../src/ui/Button';
import { Card } from '../../src/ui/Card';
import { ReportDigestView } from '../../src/ui/ReportDigestView';
import { Screen } from '../../src/ui/Screen';
import { colors, layout, radii, spacing, typography } from '../../src/ui/theme';

interface PickedImage {
  id: string;
  uri: string;
  base64: string;
}

function photoLabel(count: number): string {
  return `${count} photo${count === 1 ? '' : 's'}`;
}

function scanTitle(scan: ScannedReport): string {
  if (scan.title) return scan.title;
  const first = scan.summary_points?.[0] || scan.ai_summary?.split('\n').filter(Boolean)[0] || scan.raw_text;
  return first.slice(0, 72);
}

function scanSubtitle(scan: ScannedReport): string {
  const detail = scan.summary_points?.[0] || scan.ai_summary?.split('\n').filter(Boolean)[1] || '';
  return detail.replace(/^•\s*/, '').slice(0, 110);
}

export default function ScanReportScreen() {
  const router = useRouter();
  const [images, setImages] = useState<PickedImage[]>([]);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState('');
  const [digest, setDigest] = useState<PatientReportDigest | null>(null);
  const [latestScans, setLatestScans] = useState<ScannedReport[]>([]);
  const [history, setHistory] = useState<ScannedReport[]>([]);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const res = await api.get<ScannedReport[]>('/api/scan/list');
      setHistory(Array.isArray(res.data) ? res.data : []);
    } catch {
      setHistory([]);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadHistory(); }, [loadHistory]));

  const addAssets = useCallback((assets: ImagePicker.ImagePickerAsset[]) => {
    const next = assets
      .filter((asset) => Boolean(asset.base64))
      .map((asset) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uri: asset.uri,
        base64: asset.base64 as string,
      }));
    if (!next.length) {
      Alert.alert('Could not read the photos', 'Pick the report photos again and keep the app open while they load.');
      return;
    }
    setImages((current) => [...current, ...next].slice(0, 10));
    setDigest(null);
    setLatestScans([]);
  }, []);

  const pickImages = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Photo library access is required to scan reports.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
        allowsMultipleSelection: true,
        selectionLimit: 10,
      });
      if (!picked.canceled) addAssets(picked.assets);
    } catch (error) {
      Alert.alert('Could not open photos', (error as Error).message);
    }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Camera access is required to photograph a report.');
        return;
      }
      const picked = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
      });
      if (!picked.canceled) addAssets(picked.assets);
    } catch (error) {
      Alert.alert('Could not open the camera', (error as Error).message);
    }
  };

  const removeImage = (id: string) => {
    setImages((current) => current.filter((item) => item.id !== id));
  };

  const handleScan = async () => {
    if (!images.length || scanning) return;
    setScanning(true);
    setDigest(null);
    setLatestScans([]);

    const uploaded: ScannedReport[] = [];
    const failures: string[] = [];

    for (let index = 0; index < images.length; index += 1) {
      setProgress(`Reading report ${index + 1} of ${images.length}…`);
      try {
        const res = await api.post<ScannedReport>('/api/scan', { image_base64: images[index].base64 });
        const scan = res.data as unknown as ScannedReport;
        if (scan?.scan_id) uploaded.push(scan);
      } catch (error) {
        failures.push(`Photo ${index + 1}: ${(error as Error).message}`);
      }
    }

    setLatestScans(uploaded);

    if (uploaded.length > 0) {
      setProgress('Building one point-wise summary for the doctor…');
      try {
        const res = await api.get<PatientReportDigest>('/api/scan/digest');
        setDigest((res.data as unknown as PatientReportDigest) ?? null);
      } catch (error) {
        failures.push(`Summary: ${(error as Error).message}`);
      }
      setImages([]);
      await loadHistory();
    }

    setScanning(false);
    setProgress('');
    if (failures.length) {
      Alert.alert('Some reports could not be read', failures.join('\n'));
    }
  };

  const summarizeAll = async () => {
    setSummaryLoading(true);
    try {
      const res = await api.get<PatientReportDigest>('/api/scan/digest');
      setDigest((res.data as unknown as PatientReportDigest) ?? null);
    } catch (error) {
      Alert.alert('Could not summarize reports', (error as Error).message);
    } finally {
      setSummaryLoading(false);
    }
  };

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Scan Paper Reports</Text>
        <Text style={styles.subtitle}>
          Add photos of one or more reports. MedAssist reads them and builds one short, point-wise summary your doctor can scan in seconds.
        </Text>

        <Card style={styles.card}>
          {images.length > 0 ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
                {images.map((item, index) => (
                  <View key={item.id} style={styles.thumbWrap}>
                    <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />
                    <View style={styles.thumbIndex}>
                      <Text style={styles.thumbIndexText}>{index + 1}</Text>
                    </View>
                    <Pressable
                      onPress={() => removeImage(item.id)}
                      style={styles.removeBtn}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove photo ${index + 1}`}
                    >
                      <Ionicons name="close" size={14} color={colors.white} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
              <Text style={styles.photoHint}>
                {photoLabel(images.length)} ready. You can add up to 10 reports in one go.
              </Text>
              <View style={styles.actionsRow}>
                <Button
                  title="Add photos"
                  icon="images-outline"
                  variant="secondary"
                  style={styles.actionBtn}
                  onPress={() => void pickImages()}
                  disabled={scanning || images.length >= 10}
                />
                <Button
                  title="Take photo"
                  icon="camera-outline"
                  variant="secondary"
                  style={styles.actionBtn}
                  onPress={() => void takePhoto()}
                  disabled={scanning || images.length >= 10}
                />
              </View>
              <Button
                title={scanning ? 'Reading reports…' : `Scan ${photoLabel(images.length)}`}
                icon="scan-outline"
                size="lg"
                loading={scanning}
                onPress={() => void handleScan()}
              />
            </>
          ) : (
            <>
              <Pressable
                onPress={() => void pickImages()}
                accessibilityRole="button"
                style={({ pressed }) => [styles.placeholder, pressed && styles.pressed]}
              >
                <Ionicons name="documents-outline" size={40} color={colors.inkSubtle} />
                <Text style={styles.placeholderText}>Pick one or more report photos</Text>
                <Text style={styles.placeholderHint}>Lab reports, prescriptions, discharge summaries, scans</Text>
              </Pressable>
              <View style={styles.actionsRow}>
                <Button
                  title="Choose photos"
                  icon="images-outline"
                  variant="secondary"
                  style={styles.actionBtn}
                  onPress={() => void pickImages()}
                />
                <Button
                  title="Take photo"
                  icon="camera-outline"
                  variant="secondary"
                  style={styles.actionBtn}
                  onPress={() => void takePhoto()}
                />
              </View>
            </>
          )}

          {!!progress && (
            <View style={styles.progressRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.progressText}>{progress}</Text>
            </View>
          )}
        </Card>

        {digest && digest.overview.total_reports > 0 && (
          <Card style={[styles.card, styles.digestCard]}>
            <View style={styles.digestHeader}>
              <Text style={styles.sectionTitle}>Doctor-ready summary</Text>
              <View style={styles.aiPill}>
                <Ionicons name="sparkles" size={12} color={colors.accent} />
                <Text style={styles.aiPillText}>AI</Text>
              </View>
            </View>
            <ReportDigestView digest={digest} />
          </Card>
        )}

        {latestScans.length > 0 && (
          <View style={styles.block}>
            <Text style={styles.sectionTitle}>Just scanned</Text>
            {latestScans.map((scan) => (
              <ScanRow
                key={scan.scan_id}
                scan={scan}
                onPress={() => router.push(`/reports/scan/${scan.scan_id}`)}
              />
            ))}
          </View>
        )}

        <View style={styles.historyHeader}>
          <Text style={styles.sectionTitle}>All reports</Text>
          <Pressable
            onPress={() => void summarizeAll()}
            disabled={summaryLoading || scanning}
            style={({ pressed }) => [styles.summarizeBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            {summaryLoading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <>
                <Ionicons name="sparkles-outline" size={15} color={colors.accent} />
                <Text style={styles.summarizeText}>Summarize all</Text>
              </>
            )}
          </Pressable>
        </View>

        {history.length === 0 ? (
          <Text style={styles.empty}>No reports yet. Scan your first report above.</Text>
        ) : (
          history.map((scan) => (
            <ScanRow
              key={scan.scan_id}
              scan={scan}
              onPress={() => router.push(`/reports/scan/${scan.scan_id}`)}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

function ScanRow({ scan, onPress }: { scan: ScannedReport; onPress: () => void }) {
  const subtitle = scanSubtitle(scan);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.historyCard, pressed && styles.pressed]}>
      <View style={styles.historyIcon}>
        <Ionicons name="document-text" size={18} color={colors.accent} />
      </View>
      <View style={styles.historyCopy}>
        <Text style={styles.historyTitle} numberOfLines={2}>{scanTitle(scan)}</Text>
        {!!subtitle && <Text style={styles.historySubtitle} numberOfLines={2}>{subtitle}</Text>}
        <Text style={styles.historyMeta}>
          {scan.report_date ? new Date(scan.report_date).toLocaleDateString() : new Date(scan.created_at).toLocaleDateString()}
          {' · '}
          {scan.scan_id}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkSubtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: layout.horizontalPadding, paddingBottom: 40 },
  title: { ...typography.title, color: colors.ink },
  subtitle: { ...typography.body, color: colors.inkMuted, marginTop: spacing.xs, marginBottom: spacing.lg },
  card: { marginBottom: spacing.md },
  digestCard: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  digestHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  aiPill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.surface, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  aiPillText: { ...typography.caption, color: colors.accent, fontWeight: '700' },
  placeholder: { minHeight: 170, borderRadius: radii.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.surfaceMuted, padding: spacing.lg },
  placeholderText: { ...typography.label, color: colors.ink },
  placeholderHint: { ...typography.caption, color: colors.inkSubtle, textAlign: 'center' },
  thumbs: { gap: spacing.sm, paddingBottom: spacing.sm },
  thumbWrap: { position: 'relative' },
  thumb: { width: 104, height: 132, borderRadius: radii.md, backgroundColor: colors.surfaceMuted },
  thumbIndex: { position: 'absolute', left: 6, bottom: 6, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(14,42,61,0.78)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  thumbIndexText: { ...typography.caption, color: colors.white, fontWeight: '700' },
  removeBtn: { position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  photoHint: { ...typography.caption, color: colors.inkMuted, marginBottom: spacing.sm },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  actionBtn: { flex: 1 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  progressText: { ...typography.caption, color: colors.inkMuted, flex: 1 },
  block: { marginBottom: spacing.md },
  sectionTitle: { ...typography.heading, color: colors.ink, marginBottom: spacing.sm },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  summarizeBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.accentSoft },
  summarizeText: { ...typography.caption, color: colors.accent, fontWeight: '700' },
  historyCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, marginBottom: spacing.sm },
  historyIcon: { width: 38, height: 38, borderRadius: radii.sm, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  historyCopy: { flex: 1 },
  historyTitle: { ...typography.label, color: colors.ink },
  historySubtitle: { ...typography.caption, color: colors.inkMuted, marginTop: 2 },
  historyMeta: { ...typography.caption, color: colors.inkSubtle, marginTop: 3 },
  empty: { ...typography.body, color: colors.inkSubtle, textAlign: 'center', marginTop: spacing.lg, marginBottom: spacing.lg },
  pressed: { opacity: 0.8 },
});
