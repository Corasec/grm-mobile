/**
 * "To handle": what needs the attention of the account, computed on the phone (works offline).
 * Opened from the bell of the home screen or by tapping a phone notification.
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import moment from 'moment';
import React, { useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Button } from 'react-native-paper';
import { useAttention } from '../../../hooks/useAttention';
import { markRemindersRead, markSeen, Reminder } from '../../../services/attentionService';
import { syncServiceInstance } from '../../../services/shared/SyncService';
import { i18n } from '../../../translations/i18n';
import { closedKey, parseDay, receivedKey } from '../../../utils/attention';
import { colors } from '../../../utils/colors';

type Row = { kind: 'issue'; issue: any; section: string } | { kind: 'reminder'; reminder: Reminder };
type Section = { key: string; title: string; hint?: string; tone: string; data: Row[]; action?: () => void };

const formatDay = (day?: string | null) => {
  const date = parseDay(day);
  return date ? moment(date).format('DD/MM/YYYY') : '';
};

export default function Attention() {
  const navigation = useNavigation<any>();
  const { attention, reminders, hasUnsentData, count } = useAttention();
  const [refreshing, setRefreshing] = useState(false);

  const issueRows = (issues: any[], section: string): Row[] => issues.map((issue) => ({ kind: 'issue', issue, section }));
  const due = new Set([...attention.dueToday, ...attention.dueNextWorkingDay].map((i) => String(i.id)));
  const received = attention.newlyReceived.filter((i) => !due.has(String(i.id)));

  const sections: Section[] = [
    {
      key: 'reminders',
      title: i18n.t('attention_reminders'),
      tone: colors.inProgress,
      data: reminders.map((reminder) => ({ kind: 'reminder', reminder })),
    },
    {
      key: 'due_today',
      title: i18n.t('attention_due_today'),
      hint: i18n.t('attention_due_hint'),
      tone: colors.error,
      data: issueRows(attention.dueToday, 'due'),
    },
    {
      key: 'due_next',
      title: i18n.t('attention_due_next'),
      tone: colors.inProgress,
      data: issueRows(attention.dueNextWorkingDay, 'due'),
    },
    {
      key: 'received',
      title: i18n.t('attention_received'),
      tone: colors.primary,
      data: issueRows(received, 'received'),
      action: () => markSeen(received.map(receivedKey)),
    },
    {
      key: 'closed',
      title: i18n.t('attention_closed'),
      hint: i18n.t('attention_closed_hint'),
      tone: colors.primary,
      data: issueRows(attention.reportedClosed, 'closed'),
      action: () => markSeen(attention.reportedClosed.map(closedKey)),
    },
  ].filter((section) => section.data.length > 0) as Section[];

  const onRefresh = async () => {
    setRefreshing(true);
    await syncServiceInstance.syncAll().catch(() => undefined);
    setRefreshing(false);
  };

  const openIssue = (issue: any, section: string) => {
    if (section === 'received') markSeen([receivedKey(issue)]);
    if (section === 'closed') markSeen([closedKey(issue)]);
    navigation.navigate('IssueDetailTabs', { item: issue, merge: true });
  };

  const renderItem = ({ item }: { item: Row }) => {
    if (item.kind === 'reminder') {
      const { reminder } = item;
      const unread = !reminder.read_at;
      return (
        <TouchableOpacity
          style={[styles.card, unread && styles.unread]}
          onPress={() => unread && markRemindersRead([reminder.id])}
          disabled={!unread}
        >
          <Text style={styles.meta}>
            {reminder.sent_by ? `${reminder.sent_by} · ` : ''}
            {moment(reminder.created_at).format('DD/MM/YYYY HH:mm')}
          </Text>
          <Text style={styles.message}>{reminder.message}</Text>
          {unread && <Text style={styles.link}>{i18n.t('attention_mark_read')}</Text>}
        </TouchableOpacity>
      );
    }
    const { issue, section } = item;
    return (
      <TouchableOpacity style={styles.card} onPress={() => openIssue(issue, section)}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {i18n.t('label_reference')} {issue.tracking_code}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {issue.category?.name ?? issue.issue_type?.name ?? ''}
            </Text>
            {section === 'due' && issue.deadline && (
              <Text style={styles.meta}>
                {i18n.t('attention_deadline')} {formatDay(issue.deadline)}
              </Text>
            )}
            {section !== 'due' && issue.status?.name && (
              <Text style={styles.meta}>
                {i18n.t('status_label')}: {issue.status.name}
              </Text>
            )}
          </View>
          <MaterialCommunityIcons name="chevron-right-circle" size={24} color={colors.primary} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 24 }}
      sections={sections}
      keyExtractor={(row) => (row.kind === 'reminder' ? `m${row.reminder.id}` : `${row.section}${row.issue.id}`)}
      renderItem={renderItem}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      ListHeaderComponent={
        hasUnsentData ? (
          <View style={[styles.banner]}>
            <MaterialCommunityIcons name="cloud-upload-outline" size={20} color={colors.error} />
            <Text style={styles.bannerText}>{i18n.t('attention_unsent')}</Text>
          </View>
        ) : null
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.sectionHeader}>
          <View style={[styles.dot, { backgroundColor: (section as Section).tone }]} />
          <Text style={styles.sectionTitle}>
            {(section as Section).title} ({section.data.length})
          </Text>
          {(section as Section).action && (
            <Button compact textColor={colors.primary} onPress={(section as Section).action}>
              {i18n.t('attention_mark_all_seen')}
            </Button>
          )}
        </View>
      )}
      renderSectionFooter={({ section }) =>
        (section as Section).hint ? <Text style={styles.hint}>{(section as Section).hint}</Text> : null
      }
      ListEmptyComponent={
        count === 0 && !hasUnsentData ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="check-circle-outline" size={48} color={colors.primary} />
            <Text style={styles.emptyText}>{i18n.t('attention_empty')}</Text>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white', paddingHorizontal: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  sectionTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: '#333' },
  hint: { fontSize: 12, color: colors.secondary, marginTop: 2, marginLeft: 18 },
  card: {
    borderWidth: 1,
    borderColor: colors.lightgray,
    borderRadius: 10,
    padding: 12,
    marginVertical: 4,
  },
  unread: { borderColor: colors.inProgress, backgroundColor: '#fff8ef' },
  row: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 14, fontWeight: '600', color: '#333' },
  meta: { fontSize: 12, color: colors.secondary, marginTop: 2 },
  message: { fontSize: 14, color: '#333', marginTop: 4 },
  link: { fontSize: 12, color: colors.primary, marginTop: 6, fontWeight: '600' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fdecee',
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  bannerText: { flex: 1, marginLeft: 8, color: colors.error, fontSize: 13 },
  empty: { alignItems: 'center', marginTop: 80 },
  emptyText: { marginTop: 12, color: colors.secondary, fontSize: 15, textAlign: 'center' },
});
