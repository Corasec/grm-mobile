import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import moment from 'moment';
import { colors } from '../../../utils/colors';
import { i18n } from '../../../translations/i18n';
import { useIssueCategories } from '../../../hooks/issues/useIssueCategories';
import { useIssueTypes } from '../../../hooks/issues/useIssueTypes';
import { useIssueAges } from '../../../hooks/issues/useIssueAges';
import { useIssueStatus } from '../../../hooks/issues/useIssueStatus';
import { useIssue } from '../../../hooks/issues/useIssue';
import {
  ageGroupKey,
  closedIds,
  countBy,
  deadlineBuckets,
  filterIssues,
  genderKey,
  keyOfField,
  nameFrom,
  namesInIssues,
  Row,
  StatsPeriod,
  StatsScope,
  summary,
  UNKNOWN_KEY,
  weeklyCounts,
} from '../../../utils/statistics';

const PERIODS: StatsPeriod[] = ['30d', '3m', 'all'];
const SCOPES: StatsScope[] = ['all', 'assigned', 'reported'];
const LATE_COLOR = colors.inProgress;

/**
 * Statistics of the issues held on the phone (reported by the user or assigned to them): the
 * workload first (to handle, late, deadlines), then the issues received and their distribution.
 * Plain bars drawn with views (names in full, count and share), no chart library.
 */
function Statistics() {
  const navigation = useNavigation<any>();
  const { session } = useSelector((state: any) => state.get('authentication').toObject());
  const userId = session?.user_id ?? null;
  const { issueTypesList } = useIssueTypes();
  const { issueCategoriesList } = useIssueCategories();
  const { issueAgesList } = useIssueAges();
  const { issueStatusList } = useIssueStatus();
  const { assigneeIssueList, reporterIssueList } = useIssue();
  const [period, setPeriod] = useState<StatsPeriod>('all');
  const [scope, setScope] = useState<StatsScope>('all');
  const [profileOpen, setProfileOpen] = useState(false);

  const all = useMemo(() => {
    if (!assigneeIssueList || !reporterIssueList) return null;
    return Array.from(new Map([...assigneeIssueList, ...reporterIssueList].map((issue: any) => [String(issue.id), issue])).values());
  }, [assigneeIssueList, reporterIssueList]);

  const figures = useMemo(() => {
    if (!all) return null;
    const now = new Date();
    const issues = filterIssues(all, { period, scope, userId, now });
    const closed = closedIds(issueStatusList);
    const unknown = i18n.t('stats_unknown');
    const others = i18n.t('stats_others');
    const ageNames = new Map((issueAgesList ?? []).map((a: any) => [String(a.id), a.name]));
    return {
      issues,
      summary: summary(issues, closed, userId, now),
      deadlines: deadlineBuckets(issues, closed, now),
      weeks: weeklyCounts(issues, now, 8),
      byStatus: countBy(issues, keyOfField('status'), nameFrom(issueStatusList, namesInIssues(issues, 'status')), { unknownLabel: unknown }),
      byType: countBy(issues, keyOfField('issue_type'), nameFrom(issueTypesList, namesInIssues(issues, 'issue_type')), { unknownLabel: unknown }),
      byCategory: countBy(issues, keyOfField('category'), nameFrom(issueCategoriesList, namesInIssues(issues, 'category')), {
        unknownLabel: unknown,
        top: 5,
        othersLabel: others,
      }),
      byAge: countBy(issues, ageGroupKey, (key) => ageNames.get(key) ?? key, { unknownLabel: unknown }),
      byGender: countBy(issues, genderKey, (key) => i18n.t(key), { unknownLabel: unknown }),
    };
  }, [all, period, scope, userId, issueStatusList, issueTypesList, issueCategoriesList, issueAgesList]);

  if (!figures) return <ActivityIndicator style={{ marginTop: 50 }} color={colors.primary} size="small" />;

  const openAttention = () => navigation.navigate('Attention');
  const { summary: sums, deadlines } = figures;
  const maxWeek = Math.max(1, ...figures.weeks.map((w) => w.count));

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Chips values={PERIODS} selected={period} onSelect={setPeriod} label={(p) => i18n.t(`stats_period_${p}`)} testID="stats-period" />
        <Chips values={SCOPES} selected={scope} onSelect={setScope} label={(s) => i18n.t(`stats_scope_${s}`)} testID="stats-scope" />

        <View style={styles.tiles}>
          <Tile value={sums.followed} label={i18n.t('stats_followed')} />
          <Tile value={sums.toHandle} label={i18n.t('stats_to_handle')} onPress={openAttention} testID="stats-to-handle" />
          <Tile value={sums.late} label={i18n.t('stats_late')} color={sums.late ? LATE_COLOR : undefined} onPress={openAttention} />
          <Tile value={sums.closed} label={i18n.t('stats_closed')} />
        </View>

        {figures.issues.length === 0 ? (
          <Text style={styles.empty}>{i18n.t('stats_empty')}</Text>
        ) : (
          <>
            <Section title={i18n.t('stats_deadlines_title')}>
              <Bars
                rows={[
                  { key: 'late', label: i18n.t('stats_deadline_late'), count: deadlines.late, percent: 0 },
                  { key: 'today', label: i18n.t('stats_deadline_today'), count: deadlines.today, percent: 0 },
                  { key: 'week', label: i18n.t('stats_deadline_week'), count: deadlines.week, percent: 0 },
                  { key: 'later', label: i18n.t('stats_deadline_later'), count: deadlines.later, percent: 0 },
                  { key: 'none', label: i18n.t('stats_deadline_none'), count: deadlines.none, percent: 0 },
                ].filter((row) => row.count > 0)}
                colorOf={(row) => (row.key === 'late' ? LATE_COLOR : colors.primary)}
                showPercent={false}
                emptyText={i18n.t('stats_nothing_open')}
              />
            </Section>

            <Section title={i18n.t('stats_weekly_title')}>
              <View style={styles.weeks} testID="stats-weeks">
                {figures.weeks.map((week) => (
                  <View key={week.start.toISOString()} style={styles.week}>
                    <Text style={styles.weekCount}>{week.count || ''}</Text>
                    <View style={[styles.weekBar, { height: 4 + (week.count / maxWeek) * 80 }]} />
                    <Text style={styles.weekLabel}>{moment(week.start).format('DD/MM')}</Text>
                  </View>
                ))}
              </View>
            </Section>

            <Section title={i18n.t('stats_by_status')}>
              <Bars rows={figures.byStatus} />
            </Section>
            <Section title={i18n.t('stats_by_type')}>
              <Bars rows={figures.byType} />
            </Section>
            <Section title={i18n.t('stats_by_category')}>
              <Bars rows={figures.byCategory} />
            </Section>

            <Pressable onPress={() => setProfileOpen(!profileOpen)} style={styles.foldHeader} testID="stats-profile-toggle">
              <Text style={styles.sectionTitle}>{i18n.t('stats_profile_title')}</Text>
              <MaterialCommunityIcons name={profileOpen ? 'chevron-up' : 'chevron-down'} size={24} color={colors.primary} />
            </Pressable>
            {profileOpen && (
              <>
                <Section title={i18n.t('stats_by_age')} small>
                  <Bars rows={figures.byAge} />
                </Section>
                <Section title={i18n.t('stats_by_gender')} small>
                  <Bars rows={figures.byGender} />
                </Section>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Chips<T extends string>({ values, selected, onSelect, label, testID }: { values: T[]; selected: T; onSelect: (v: T) => void; label: (v: T) => string; testID: string }) {
  return (
    <View style={styles.chips} testID={testID}>
      {values.map((value) => (
        <Pressable
          key={value}
          testID={`${testID}-${value}`}
          onPress={() => onSelect(value)}
          style={[styles.chip, selected === value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, selected === value && styles.chipTextSelected]}>{label(value)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Tile({ value, label, color, onPress, testID }: { value: number; label: string; color?: string; onPress?: () => void; testID?: string }) {
  return (
    <Pressable style={styles.tile} onPress={onPress} disabled={!onPress} testID={testID}>
      <Text style={[styles.tileValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children, small }: { title: string; children: React.ReactNode; small?: boolean }) {
  return (
    <View style={styles.section}>
      <Text style={small ? styles.subTitle : styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Bars({
  rows,
  colorOf,
  showPercent = true,
  emptyText,
}: {
  rows: Row[];
  colorOf?: (row: Row) => string;
  showPercent?: boolean;
  emptyText?: string;
}) {
  if (!rows.length) return <Text style={styles.empty}>{emptyText ?? i18n.t('stats_empty')}</Text>;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <View>
      {rows.map((row) => (
        <View key={row.key} style={styles.barRow} testID={`stats-row-${row.key}`}>
          <View style={styles.barText}>
            <Text style={[styles.barLabel, row.key === UNKNOWN_KEY && styles.barLabelMuted]}>{row.label}</Text>
            <Text style={styles.barValue}>
              {row.count}
              {showPercent ? `  ·  ${row.percent} %` : ''}
            </Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.max(2, (row.count / max) * 100)}%`,
                  backgroundColor: row.key === UNKNOWN_KEY ? colors.lightgray : colorOf ? colorOf(row) : colors.primary,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 16, paddingBottom: 40 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  chip: {
    borderWidth: 1,
    borderColor: colors.lightgray,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginRight: 6,
    marginBottom: 4,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, color: colors.secondary },
  chipTextSelected: { color: 'white', fontWeight: 'bold' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 8 },
  tile: {
    width: '48%',
    borderWidth: 1,
    borderColor: colors.lightgray,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  tileValue: { fontSize: 26, fontWeight: 'bold', color: colors.primary },
  tileLabel: { fontSize: 13, color: colors.secondary },
  section: { marginTop: 18 },
  sectionTitle: { fontSize: 15, fontWeight: 'bold', color: colors.primary, marginBottom: 8 },
  subTitle: { fontSize: 13, fontWeight: 'bold', color: colors.secondary, marginBottom: 6 },
  foldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22 },
  barRow: { marginBottom: 10 },
  barText: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  barLabel: { flex: 1, fontSize: 13, color: '#404040', paddingRight: 8 },
  barLabelMuted: { color: colors.secondary, fontStyle: 'italic' },
  barValue: { fontSize: 13, color: colors.secondary },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: '#f1f1f1', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  weeks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 120 },
  week: { flex: 1, alignItems: 'center' },
  weekCount: { fontSize: 11, color: colors.secondary, marginBottom: 2 },
  weekBar: { width: 18, borderRadius: 3, backgroundColor: colors.primary },
  weekLabel: { fontSize: 10, color: colors.secondary, marginTop: 4 },
  empty: { color: colors.secondary, fontStyle: 'italic', marginVertical: 8 },
});

export default Statistics;
