import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Image,
} from 'react-native';
import moment from 'moment';
import { styles } from './Content.styles';
import { i18n } from '../../../../translations/i18n';
import { Button, Dialog, Paragraph, Portal, Divider } from 'react-native-paper';
import { colors } from '../../../../utils/colors';
import ImagePreviewCard from '../../CitizenReportStep2/containers/ImagePreviewCard';
import ImageViewer from '../../../../components/ImageViewer/ImageViewer';
import { useIssueComments } from '../../../../hooks/issues/useIssueComments';
import { useDispatch, useSelector } from 'react-redux';
import RecordingCard from '../../GRM/components/RecordingCard';
import { FontAwesome, Ionicons } from '@expo/vector-icons';
import { setNewCommentsFlag } from '../../../../store/ducks/global.duck';
import { useIssueAttachments } from '../../../../hooks/issues/useIssueAttachments';
import { filesOfStep, isAudioFile } from '../../../../utils/stepFiles';
import { useFocusEffect } from '@react-navigation/native';
import { syncServiceInstance } from '../../../../services/shared/SyncService';
import { historyAuthor } from '../../../../utils/historyAuthor';
import SendStateIcon from '../../../../components/SendStateIcon/SendStateIcon';
import { stepRefusalText } from '../../../../utils/syncRefusals';

// Where a file can be shown from: signed server link, downloaded copy or local file not sent yet
const fileUri = (file) => file?.file ?? (file?.local_url ? file.local_url : file?.url);

const theme = {
  roundness: 12,
  colors: {
    ...colors,
    background: 'white',
    placeholder: '#dedede',
    text: '#707070',
  },
};

function Content({ issue }) {
  const {
    issueCommentsList,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    createIssueComment,
    refreshComments,
  } = useIssueComments(issue.id);
  // Read only: the issue is handled from the "Actions" tab only
  // Files of the issue, shown under the step they document
  const { issueAttachmentsList, reloadAttachments } = useIssueAttachments(String(issue.id));
  const { newCommentsFlag } = useSelector((state) => state.get('global').toObject());
  const dispatch = useDispatch()
  
  const commentsListRef = useRef(null);
  const loadMoreTriggeredRef = useRef(false);

  const [showDialog, setShowDialog] = useState(false);
  const [selected, setSelected] = useState(null);

  const _hideDialog = () => setShowDialog(false);
  const _showDialog = (_selected) => {
    setShowDialog(true);
    setSelected(_selected);
  };

  // Focus the list to the end of messages on load
  useEffect(() => {
    if (commentsListRef.current)
      setTimeout(() => commentsListRef.current?.scrollToIndex({ index: 0, animated: true }), 400);
  }, [commentsListRef.current]);

  const onPaginate = useCallback(
    (e) => {
      // const y = e?.nativeEvent?.contentOffset?.y ?? 0;
      // when user scrolls to (or near) top, load older items (next page)
      // if (y <= 40 && hasMore && !loadingMore && !loading && !loadMoreTriggeredRef.current) {
      if (hasMore && !loadingMore && !loading && !loadMoreTriggeredRef.current) {
        loadMoreTriggeredRef.current = true;
        loadMore();
      }
    },
    [hasMore, loadingMore, loading, loadMore]
  );

  // Photo tapped in the history: shown full screen, it can be enlarged there
  const [enlargedUri, setEnlargedUri] = useState<string | null>(null);

  // Thumbnails of the photos, icons for recordings and documents
  const renderStepFiles = (files) => {
    if (!files.length) return null;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
        {files.map((file) => {
          const uri = fileUri(file);
          const audio = isAudioFile(file);
          return (
            <View
              key={file.id}
              style={{
                width: 56,
                height: 56,
                marginRight: 8,
                marginBottom: 4,
                borderRadius: 8,
                overflow: 'hidden',
                backgroundColor: '#eeeeee',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {!audio && uri ? (
                <TouchableOpacity onPress={() => setEnlargedUri(uri)} testID="history-photo">
                  <Image source={{ uri }} style={{ width: 56, height: 56 }} resizeMode="cover" />
                </TouchableOpacity>
              ) : (
                <FontAwesome name={audio ? 'microphone' : 'file'} size={22} color={colors.primary} />
              )}
            </View>
          );
        })}
      </View>
    );
  };

  const renderItem = ({ item, index }) => {
    return (
      <View key={index} style={styles.commentCard}>
        <TouchableOpacity onPress={() => _showDialog(item)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
            <View style={styles.greenCircle} />
            <View>
              <Text style={styles.radioLabel}>{historyAuthor(item)}</Text>
            </View>
          </View>
          <Text style={styles.stepNote} numberOfLines={2}>
            {item.comment}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={styles.dateLabel}>{moment(item.due_date).format('LLL')}</Text>
            {/* Not on the server yet (sent in the background), or refused by it */}
            <SendStateIcon pending={!!item.pending_upload} refusalText={stepRefusalText(item)} />
          </View>
          {renderStepFiles(filesOfStep(item, issueAttachmentsList))}
        </TouchableOpacity>
      </View>
    );
  };

  const handleReloadComments = useCallback(async () => {
    refreshComments()
    reloadAttachments()
    dispatch(setNewCommentsFlag(false))
    setTimeout(() => {
      commentsListRef.current?.scrollToIndex({ index: 0, animated: true });
    }, 400);
  }, [issue.id]);

  // Automatic reload: in place, without moving the list nor touching the global state
  const reloadQuietly = useCallback(() => {
    refreshComments();
    reloadAttachments();
  }, [issue.id]);

  // Up to date each time the tab is shown (after an action on the "Actions" tab) and after each
  // synchronisation (steps sent, assignment or escalation made by the server)
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      reloadQuietly();
    }, [reloadQuietly])
  );
  useEffect(() => syncServiceInstance.onSyncFinished(() => reloadQuietly()), [reloadQuietly]);

  //Modal, Messages List and Comment Input
  return (
    <View style={styles.container}>
      <ImageViewer uri={enlargedUri} visible={!!enlargedUri} onClose={() => setEnlargedUri(null)} />
      <Portal>
        <Dialog visible={showDialog} onDismiss={_hideDialog}>
          <Dialog.Title>{selected ? historyAuthor(selected) : ''}</Dialog.Title>
          <Dialog.Content>
            <Paragraph>{selected?.comment}</Paragraph>
            <View>
              {/* Files of the step */}
              {filesOfStep(selected ?? {}, issueAttachmentsList).map((file) => (
                <View key={file.id} style={{ flexDirection: 'row', maxWidth: '100%', justifyContent: 'center' }}>
                  {isAudioFile(file) ? (
                    <RecordingCard mode="playback" initialURI={fileUri(file)} onRecordingSaved={() => {}} />
                  ) : (
                    <ImagePreviewCard
                      uri={fileUri(file)}
                      id={file.id}
                      onRemove={() => {}}
                      onRetry={() => {}}
                      showRemove={false}
                    />
                  )}
                </View>
              ))}
              {(selected?.attachment || selected?.recording) && (
                <View style={{ flexDirection: 'row', maxWidth: '100%', justifyContent: 'center' }}>
                  {selected?.attachment && selected?.attachment.local_url && (
                    <ImagePreviewCard
                      uri={selected.attachment.local_url}
                      id={selected.attachment.id}
                      onRemove={() => {}}
                      onRetry={() => {}}
                      showRemove={false}
                    />
                  )}
                  {selected?.recording && (
                    <RecordingCard
                      mode="playback"
                      initialURI={selected.recording.local_url}
                      onRecordingSaved={() => {}}
                    />
                  )}
                </View>
              )}
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <Button
              theme={theme}
              style={{ alignSelf: 'center', backgroundColor: '#d4d4d4' }}
              labelStyle={{ color: 'white', fontFamily: 'Poppins_500Medium' }}
              onPress={_hideDialog}
            >
              {i18n.t('close')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <View style={{ flex: 1 }}>
          <View style={{ flex: 1, justifyContent: 'space-around' }}>
            {issueCommentsList?.length > 0 ? (
              <FlatList
                ref={commentsListRef}
                style={{ flex: 1 }}
                inverted={true}
                ItemSeparatorComponent={() => <Divider />}
                ListFooterComponent={() => (
                  <View>
                    <Text style={styles.title}>{i18n.t('activity_label')}</Text>
                    {loadingMore ? (
                      <View style={{ paddingVertical: 10 }}>
                        <ActivityIndicator color={colors.primary} />
                      </View>
                    ) : null}
                  </View>
                )}
                data={issueCommentsList}
                renderItem={renderItem}
                // onScroll={onScroll}
                onEndReached={onPaginate}
                scrollEventThrottle={16}
                onMomentumScrollBegin={() => {
                  loadMoreTriggeredRef.current = false;
                }}
                keyExtractor={(item, index) => String(item?.id ?? item?.due_date ?? index)}
              />
            ) : (
              <View
                style={{
                  flex: 1,
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 24,
                }}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={48}
                  color={colors.primary}
                  style={{ marginBottom: 16 }}
                />
                <Text
                  style={{
                    fontSize: 20,
                    fontWeight: '700',
                    color: colors.primary,
                    marginBottom: 8,
                  }}
                >
                  {i18n.t('nothing_to_show')}
                </Text>
                <Text
                  style={{
                    fontSize: 16,
                    color: colors.secondary,
                    textAlign: 'center',
                    opacity: 0.7,
                  }}
                >
                  {i18n.t('information_not_available')}
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={() => {
                setTimeout(
                  () => commentsListRef.current?.scrollToIndex({ index: 0, animated: true }),
                  400
                );
              }}
              style={styles.floatingButton}
            >
              <Ionicons style={{ marginTop: 2 }} color={colors.white} size={20} name="chevron-down" />
            </TouchableOpacity>

            {/* Added Reload Comments Button */}
            {newCommentsFlag && (
              <TouchableOpacity
                style={{ paddingVertical: 15, justifyContent: 'center', alignItems: 'center' }}
                onPress={handleReloadComments}
              >
                <Text
                  style={{
                    color: colors.primary,
                    fontSize: 16,
                    fontWeight: 'bold',
                    textAlign: 'center',
                  }}
                >
                  {i18n.t('view_updates')}
                </Text>
              </TouchableOpacity>
            )}

          </View>
      </View>
    </View>
  );
}

export default Content;
