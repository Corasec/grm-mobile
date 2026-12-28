import React, { useState, useEffect, useRef } from 'react';
import { showToast } from '../../../../utils/utils';

import moment from 'moment';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Button, IconButton, Paragraph } from 'react-native-paper';
import { ContactMethod, Issue } from '../../../../models/issues/Issue';
import { IssueStatus } from '../../../../models/issues/IssueStatus';
import { i18n } from '../../../../translations/i18n';
import { colors } from '../../../../utils/colors';
import { compareIdsEquivalence } from '../../../../utils/utils';
import AcceptDialog from '../components/AcceptDialog';
import ActionButton from '../components/ActionButton';
import AppealDialog from '../components/AppealDialog';
import EscalateDialog from '../components/EscalateDialog';
import RatingDialog from '../components/RatingDialog';
import RecordResolutionDialog from '../components/RecordResolutionDialog';
import RecordStepsDialog from '../components/RecordStepsDialog';
import RejectDialog from '../components/RejectDialog';
import { styles } from './Content.styles';
import { ConfidentialityChoices } from '../../../../utils/constants';
import { canProcessIssues } from '../../../../utils/account';
import { phoneCallLink, whatsAppLink } from '../../../../utils/phone';
import { actionAttachmentDescription, buildActionAttachments, isAttachmentAction } from '../../../../utils/actionAttachments';
import { newStepClientId } from '../../../../utils/stepFiles';
import { useIssueAttachments } from '../../../../hooks/issues/useIssueAttachments';
import { IssueComment } from '../../../../models/issues/IssueComment';
import { useIssueComments } from '../../../../hooks/issues/useIssueComments';
import { setNewCommentsFlag } from '../../../../store/ducks/global.duck';
import { useDispatch } from 'react-redux';

type ConfirmationDialogType =
  | 'record_steps'
  | 'appeal'
  | 'rating'
  | 'accept'
  | 'reject'
  | 'escalate'
  | 'record_resolution'
  | null;
  

const theme = {
  roundness: 12,
  colors: {
    ...colors,
    background: 'white',
    placeholder: '#dedede',
    text: '#707070',
  },
};


type Props = {
  currentIssue: any;
  navigation: any;
  session: any;
  profile: any;
  loading: boolean;
  statuses: IssueStatus[];
  updateIssue: (issue: Issue) => Promise<Issue>;
  getStatus: (statusName: keyof IssueStatus) => IssueStatus;
};

function Content({ session, profile, currentIssue, navigation, loading, statuses = [], updateIssue, getStatus }: Props) {
  const [issue, setIssue] = useState(currentIssue);
  // An action confirmed by the user, to save once. The issue also changes on its own (its saving,
  // the synchronisation): that must never save the action again (it duplicated steps and status).
  const pendingActionRef = useRef(false);
  // Saving in progress: a new tap is ignored (on a slow network each tap made one more step)
  const savingRef = useRef(false);
  /** Taken when an action is confirmed; false while the previous one is still being saved. */
  const startAction = () => {
    if (savingRef.current || pendingActionRef.current) return false;
    pendingActionRef.current = true;
    return true;
  };
  // Saved on the phone or received by a synchronisation: the screen follows the stored issue
  useEffect(() => {
    if (currentIssue) setIssue((prev) => ({ ...prev, ...currentIssue }));
  }, [currentIssue]);
  const { createIssueComment } = useIssueComments(issue.id, true);
  const { createAttachment } = useIssueAttachments();

  const [acceptDialog, setAcceptDialog] = useState(false);
  const [rejectDialog, setRejectDialog] = useState(false);

  const [recordStepsDialog, setRecordStepsDialog] = useState(false);
  const [escalateDialog, setEscalateDialog] = useState(false);
  const [recordResolutionDialog, setRecordResolutionDialog] = useState(false);
  const [acceptedDialog, setAcceptedDialog] = useState(false);

  const [rejectedDialog, setRejectedDialog] = useState(false);
  const [escalatedDialog, setEscalatedDialog] = useState(false);
  const [disableEscalation, setDisableEscalation] = useState(false);
  const [rateAppealDialog, setRateAppealDialog] = useState(false);
  const [ratingDialog, setRatingDialog] = useState(false);

  const [recordedSteps, setRecordedSteps] = useState(false);
  const [recordedResolution, setRecordedResolution] = useState(false);
  const [currentDate, setCurrentDate] = useState(moment());
  const [citizenName, setCitizenName] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [escalateComment, onChangeEscalateComment] = useState('');
  const [comment, setComment] = useState('');


  const [resolution, onChangeResolution] = useState('');
  const [isAcceptEnabled, setIsAcceptEnabled] = useState(false);
  const [isRecordResolutionEnabled, setIsRecordResolutionEnabled] = useState(false);
  const [isRateAppealEnabled, setIsRateAppealEnabled] = useState(false);
  const [isIssueAssignedToMe, setIsIssueAssignedToMe] = useState(false);
  const [rating, setRating] = useState(5);
  const [hasActionsOrResolved, setHasActionsOrResolved] = useState(false);
  const [attachment, setAttachment] = useState({});
  const [recordingURI, setRecordingURI] = useState();
  const dispatch = useDispatch()

  const goToDetails = () => navigation.jumpTo('IssueDetail');
  const goToHistory = () => {
    setRecordedSteps(false);
    _hideRecordStepsDialog();
    navigation.setParams({ item: issue });
    navigation.navigate('History');
  };
  const _showDialog = () => setAcceptDialog(true);
  const _showEscalateDialog = () => setEscalateDialog(true);
  const _showRecordStepsDialog = () => setRecordStepsDialog(true);
  const _hideRecordStepsDialog = () => setRecordStepsDialog(false);
  const _hideEscalateDialog = () => setEscalateDialog(false);
  const _showRecordResolutionDialog = () => setRecordResolutionDialog(true);
  const _hideRecordResolutionDialog = () => setRecordResolutionDialog(false);
  const _showRateAppealDialog = () => {
    _hideRatingDialog();
    setRateAppealDialog(true);
  };
  const _hideRateAppealDialog = () => setRateAppealDialog(false);
  const _hideRatingDialog = () => setRatingDialog(false);
  const _hideDialog = () => setAcceptDialog(false);
  const _showRejectDialog = () => {
    _hideDialog();
    setRejectDialog(true);
  };
  const _hideRejectDialog = () => setRejectDialog(false);

  const updateActionButtons = () => {
    function _isAcceptEnabled(x) {
      
      if (x.initial_status && isIssueAssignedToMe) {
        return compareIdsEquivalence(issue.status?.id, x.id);
      }
    }

    function _isRecordResolutionEnabled(x) {
      
      if (x.open_status && isIssueAssignedToMe) {
        return compareIdsEquivalence(issue.status?.id, x.id) && !issue.escalate_flag;
      }
    }

    function _isRateAppealEnabled(x) {
      if (x.final_status && !isIssueAssignedToMe) {
        return compareIdsEquivalence(issue.status?.id, x.id);
      }
    }

    if (statuses) {
      setIsAcceptEnabled(statuses.some(_isAcceptEnabled));
      setIsRecordResolutionEnabled(statuses.some(_isRecordResolutionEnabled));
      setIsRateAppealEnabled(statuses.some(_isRateAppealEnabled));
    }

    // check if can reject
    const hasComments = issue.comments && issue.comments.length > 0;
    const hasEscalated = issue.escalate_flag;
    const isIssueResolved = statuses.length > 0 && isIssueStatusEqualTo('final_status', issue);
    const hasRejected = statuses.length > 0 && isIssueStatusEqualTo('rejected_status', issue);

    setHasActionsOrResolved(hasComments || hasEscalated || hasRejected || isIssueResolved);
  };

  const whatsApp = () => {
    Linking.openURL(whatsAppLink(issue.contact_information))
      .then((value) => {
        console.log('whatsapp result: ', value);
      })
      .catch((reason1) => {
        console.error('Oups! An error occurred', reason1);
      });
  };

  const phoneCall = () => {
    Linking.openURL(phoneCallLink(issue.contact_information))
      .then((value) => {
        console.log('phone_call result: ', value);
      })
      .catch((reason1) => {
        console.error('phone_call: Oups! An error occurred', reason1);
      });
  };

  const updateIssueWithComments = async (issue, newStatus, commentData) => {
    const newComments = [...(issue.comments ?? []), commentData];

    return {
      ...issue,
      status: newStatus,
      // TODO: Use new comment services to add
      // the following commented property
      // comments: newComments,
    };
  };

  const addActionCommentToHistory = async (text?: string, stepClientId?: string) => {
    if (!text && comment.length < 1) {
      return;
    }
    const newComment: IssueComment = {
      id: undefined,
      client_id: stepClientId ?? newStepClientId(),
      parent_id: issue.id,
      user: { id: session.user_id, name: profile?.user?.name },
      comment: text ?? comment,
      due_date: new Date().toISOString(),
      created_date: new Date().toISOString(),
      updated_date: new Date().toISOString(),
    };
    await createIssueComment(newComment);
    setComment('');
    dispatch(setNewCommentsFlag(true))
  };

  const acceptIssue = async () => {
    if (!startAction()) return;
    try {
      setComment(i18n.t('issue_was_accepted'));
      const newStatus = getStatus('open_status');
      setIssue((prevIssue) => {
        const updatedIssue = {
          ...prevIssue,
          status: newStatus,
        };

        return updatedIssue;
      });
    } catch (error) {
      pendingActionRef.current = false;
      alert(error);
    }
  };

  const rejectIssue = () => {
    if (!startAction()) return;
    try {
      setComment(`${i18n.t('issue_was_rejected')}: ${rejectReason}`);
      const newStatus = getStatus('rejected_status');
      if (!newStatus) {
        console.error('No rejected status found');
        showToast(i18n.t('error_rejecting_issue'));
        pendingActionRef.current = false;
        return;
      }
      setIssue((prevIssue) => {
        const updatedIssue = {
          ...prevIssue,
          status: newStatus,
          reject_flag: true,
          reject_reason: rejectReason
         
        };
        return updatedIssue;
      });
    } catch (error) {
      pendingActionRef.current = false;
      alert(error);
    }
  };

  const rateIssue = () => {
    if (rating > 0) {
      if (!startAction()) return;
      setIssue((prevIssue) => {
        const updatedIssue = updateIssueWithComments(prevIssue, prevIssue.status, {
          name: prevIssue.reporter.name,
          id: session?.user_id,
          comment: i18n.t('issue_was_rated'),
          due_date: moment(),
        });
        updatedIssue.rating = rating;
        return updatedIssue;
      });
    } else {
      _showRateAppealDialog();
    }
    _hideRatingDialog();
  };

  const appealIssue = () => {
    if (!startAction()) return;
    const newStatus = getStatus('open_status');
    setIssue((prevIssue) => {
      const updatedIssue = updateIssueWithComments(prevIssue, newStatus, {
        name: prevIssue.reporter.name,
        id: session?.user_id,
        comment: i18n.t('issue_was_appealed'),
        due_date: moment(),
      });
      updatedIssue.escalate_flag = true;
      return updatedIssue;
    });
    _hideRateAppealDialog();
    showToast('Votre demande a bien été prise en compte.');
  };

  const escalateIssue = () => {
    if (!startAction()) return;
    try {
      // The server records the escalation in the history (target committee + reason):
      // no local comment, to avoid a duplicate entry.
      setComment('');
      setIssue((prevIssue) => {
        const updatedIssue = {
          ...prevIssue,
          escalate_flag: true,
          escalation_reason: escalateComment,
        };
        return updatedIssue;
      });
    } catch (error) {
      pendingActionRef.current = false;
      alert(error);
    }
  };

  const recordStep = async () => {
    if (!startAction()) return;
    try {
      setIssue((prevIssue) => {
        const updatedIssue = {
          ...prevIssue,
          updated_date: new Date(),
        };
        return updatedIssue;
      });
    } catch (error) {
      pendingActionRef.current = false;
      alert(error);
    }
  };

  useEffect(() => {
    // Determine which dialog confirmation type is active
    const onSaveIssueStatusAndComment = async () => {
      // Only an action the user just confirmed, once
      if (!pendingActionRef.current || savingRef.current) return;
      pendingActionRef.current = false;
      savingRef.current = true;
      try {
        await saveConfirmedAction();
      } finally {
        savingRef.current = false;
      }
    };
    const saveConfirmedAction = async () => {
      let confirmationDialogType: ConfirmationDialogType = null;

      if (recordResolutionDialog) {
        confirmationDialogType = 'record_resolution';
      } else if (acceptDialog) {
        confirmationDialogType = 'accept';
      } else if (recordStepsDialog) {
        confirmationDialogType = 'record_steps';
      } else if (escalateDialog) {
        confirmationDialogType = 'escalate';
      } else if (rejectDialog) {
        confirmationDialogType = 'reject';
      } else if (rateAppealDialog) {
        confirmationDialogType = 'appeal';
      } else if (ratingDialog) {
        confirmationDialogType = 'rating';
      }

      if (
        rateAppealDialog ||
        acceptDialog ||
        recordStepsDialog ||
        recordResolutionDialog ||
        escalateDialog ||
        rejectDialog ||
        ratingDialog
      ) {
        // Text of the action, captured before the comment state is cleared
        const actionText = {
          record_steps: comment,
          reject: rejectReason,
          record_resolution: resolution,
          escalate: escalateComment,
        }[confirmationDialogType as string];

        try {
          await saveIssueStatus(confirmationDialogType);
        } catch (error) {
          alert(error);
          return;
        }

        // Identifier of the step: its files carry it, so the server links them to the step
        const stepClientId = newStepClientId();

        // Files picked in the action dialog are saved as issue attachments describing the action
        let attachmentCount = 0;
        if (isAttachmentAction(confirmationDialogType)) {
          const items = buildActionAttachments({
            attachment,
            recordingURI,
            parentId: issue.id,
            description: actionAttachmentDescription(confirmationDialogType, actionText, (key) => i18n.t(key)),
            stepClientId,
          });
          try {
            for (const item of items) {
              await createAttachment(item);
            }
            attachmentCount = items.length;
          } catch (error) {
            alert(error);
          }
          setAttachment({});
          setRecordingURI(undefined);
        }

        try {
          // skip for those which are not creating comments
          const commentText = comment.length > 0 && attachmentCount > 0
            ? `${comment} (${i18n.t('attachments_added')} : ${attachmentCount})`
            : undefined;
          await addActionCommentToHistory(commentText, stepClientId);
        } catch (error) {
          alert(error);
        }
      }
    };

     onSaveIssueStatusAndComment()
    
  }, [issue]);

  const recordResolution = () => {
    setRecordedResolution(true);
  };

  const recordResolutionConfirmation = () => {
    if (!startAction()) return;
    const newStatus = getStatus('final_status');
    try {
      setComment(`${i18n.t('issue_was_resolved')}: ${resolution}`);
      setIssue((prevIssue) => {
        const updatedIssue = {
          ...prevIssue,
          research_result: resolution,
          status: newStatus,
        };
        return updatedIssue;
      });
    } catch (error) {
      pendingActionRef.current = false;
      alert(error);
    }
  };

  const saveIssueStatus = async (
    dialogConfirmationType?: ConfirmationDialogType
  ) => {
    try {
      // A step alone does not change the issue: only the step is sent (the server marks the
      // issue as changed when it receives it)
      if (dialogConfirmationType !== 'record_steps') await updateIssue(issue);
      updateActionButtons();
      handleConfirmationDialogs(dialogConfirmationType);
    } catch (error) {
      throw new Error(`Save issue error: ${error}`);
    }
  };

  useEffect(() => {
    if (loading) return;
    const reporterId = issue.reporter?.id ?? issue.reporter;
    const isAssigned =
      issue.assignee?.id &&
      (reporterId === issue.assignee.id || issue.assignee.id === session?.user_id);
    setIsIssueAssignedToMe(isAssigned);

    if (issue.citizen) {
      if (issue.citizen.type !== ConfidentialityChoices.CONFIDENTIAL) {
        setCitizenName(issue.citizen.name ?? '');
      } else {
        setCitizenName(isAssigned ? (issue.citizen.name ?? '') : 'Anonymous');
      }
    } else {
      setCitizenName('');
    }

    if (issue.rating) {
      setRating(issue.rating);
    }
    updateActionButtons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  return (
    <ScrollView>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'position' : null}>
        {renderHeaderAndActions(
          citizenName,
          issue,
          currentDate,
          goToDetails,
          phoneCall,
          whatsApp,
          _showDialog,
          isAcceptEnabled,
          isIssueAssignedToMe,
          _showRejectDialog,
          rejectedDialog,
          hasActionsOrResolved,
          _showRecordStepsDialog,
          isRecordResolutionEnabled,
          _showRecordResolutionDialog,
          _showEscalateDialog,
          disableEscalation,
          !canProcessIssues(profile)
        )}
      </KeyboardAvoidingView>

      {/* DIALOGS */}
      <AppealDialog
        visible={rateAppealDialog}
        onDismiss={_hideRateAppealDialog}
        onSubmit={appealIssue}
      />
      <RatingDialog
        visible={ratingDialog}
        rating={rating}
        setRating={setRating}
        onDismiss={_hideRatingDialog}
        onSubmit={rateIssue}
      />
      <RejectDialog
        visible={rejectDialog}
        rejectedDialog={rejectedDialog}
        reason={rejectReason}
        onChangeReason={setRejectReason}
        attachment={attachment}
        setAttachment={setAttachment}
        setRecordingURI={setRecordingURI}
        onDismiss={_hideRejectDialog}
        onSubmit={rejectIssue}
      />
      <AcceptDialog
        visible={acceptDialog}
        acceptedDialogVisible={acceptedDialog}
        _showRejectDialog={_showRejectDialog}
        onSubmit={acceptIssue}
        onDismiss={_hideDialog}
      />
      <EscalateDialog
        visible={escalateDialog}
        escalatedDialog={escalatedDialog}
        onChangeEscalateComment={onChangeEscalateComment}
        setAttachment={setAttachment}
        setRecordingURI={setRecordingURI}
        escalateComment={escalateComment}
        setEscalatedDialog={setEscalatedDialog}
        onSubmit={escalateIssue}
        onDismiss={_hideEscalateDialog}
      />
      <RecordStepsDialog
        visible={recordStepsDialog}
        recordedSteps={recordedSteps}
        onChangeComment={setComment}
        setAttachment={setAttachment}
        setRecordingURI={setRecordingURI}
        comment={comment}
        setRecordedSteps={setRecordedSteps}
        onSubmit={recordStep}
        onDismiss={_hideRecordStepsDialog}
      />
      <RecordResolutionDialog
        visible={recordResolutionDialog}
        recordedResolution={recordedResolution}
        onChangeResolution={onChangeResolution}
        resolution={resolution}
        setAttachment={setAttachment}
        setRecordingURI={setRecordingURI}
        recordResolution={recordResolution}
        setRecordedResolution={setRecordedResolution}
        onSubmit={recordResolutionConfirmation}
        onDismiss={_hideRecordResolutionDialog}
      />
    </ScrollView>
  );

  function isIssueStatusEqualTo(targetStatus: keyof IssueStatus, issue: Issue) {
    const status = getStatus(targetStatus)
    return compareIdsEquivalence(issue.status?.id, status.id);
  }

  function handleConfirmationDialogs(dialogConfirmationType?: ConfirmationDialogType) {
    if (dialogConfirmationType === 'accept') {
      setAcceptedDialog(true);
    } else if (dialogConfirmationType === 'reject') {
      setRejectedDialog(true);
      setDisableEscalation(true);
      setIsAcceptEnabled(false);
      setIsRecordResolutionEnabled(false);
      setIsRateAppealEnabled(false);
      showToast(i18n.t('issue_rejected_successfully'));
    } else if (dialogConfirmationType === 'escalate') {
      setDisableEscalation(true);
      setEscalatedDialog(true);
      setHasActionsOrResolved(true);
    } else if (dialogConfirmationType === 'record_resolution') {
      setRecordedResolution(false);
      _hideRecordResolutionDialog();
      setHasActionsOrResolved(true);
    } else if (dialogConfirmationType === 'record_steps') {
      setRecordedSteps(true);
      setHasActionsOrResolved(true);
    }
  }
}


function renderHeaderAndActions(
  citizenName: string,
  issue: any,
  currentDate: moment.Moment,
  goToDetails: () => any,
  phoneCall: () => void,
  whatsApp: () => void,
  _showDialog: () => void,
  isAcceptEnabled: boolean,
  isIssueAssignedToMe: boolean,
  _showRejectDialog: () => void,
  rejectedDialog: boolean,
  hasActionsOrResolved: boolean,
  _showRecordStepsDialog: () => void,
  isRecordResolutionEnabled: boolean,
  _showRecordResolutionDialog: () => void,
  _showEscalateDialog: () => void,
  disableEscalation: boolean,
  readOnly: boolean
) {
  return (
    <View style={{ padding: 23 }}>
      <Text style={styles.stepDescription}>
        {citizenName ? `${citizenName}, ` : null}
        {i18n.translate('created_at')}:{' '}
        {issue.created_date && moment(issue.created_date).format('DD-MMM-YYYY')}
        {' | '}
        {issue.created_date && currentDate.diff(issue.created_date, 'days')} {i18n.t('days_ago')}
      </Text>
      <Text style={styles.stepDescription}>
        {i18n.translate('updated_at')}
        {': '}
        {issue.updated_date && moment(issue.updated_date).format('DD-MMM-YYYY')}
        {' | '}
        {issue.updated_date && currentDate.diff(issue.updated_date, 'days')} {i18n.t('days_ago')}
      </Text>
      <Text style={styles.stepDescription}>
        {i18n.t('status_label')}:{' '}
        <Text
          style={{
            color:
              issue.status?.id === 1 || issue.status?.id === 2 ? colors.inProgress : colors.primary,
          }}
        >
          {issue.status?.name}
        </Text>
      </Text>
      <Text style={styles.stepNote}>{issue.description?.substring(0, 170)}</Text>
      <View style={styles.optionButtonContainer}>
        <Button
          theme={theme}
          style={{ alignSelf: 'center', margin: 24 }}
          labelStyle={{ color: 'white', fontFamily: 'Poppins_500Medium' }}
          mode="contained"
          onPress={goToDetails}
        >
          {i18n.t('view_details')}
        </Button>

        {/* THROUGH THOSE BUTTONS OYU CAN MAKE A WHATSAPP CALL, PHONE CALL AND SEND EMAIL TO THE COMPLAINER */}
        {issue.contact_information && issue.contact_information !== '*' && (
          <>
            {issue.contact_method === ContactMethod.PHONE_NUMBER ? (
              <IconButton
                icon="phone"
                iconColor={colors.primary}
                size={35}
                onPress={() => phoneCall()}
              />
            ) : issue.contact_method === ContactMethod.WHATSAPP ? (
              <IconButton
                icon="whatsapp"
                iconColor={colors.primary}
                size={35}
                onPress={() => whatsApp()}
              />
            ) : (
              <></>
            )}
          </>
        )}
      </View>
      {/* Facilitators follow issues but never process them: committees do. */}
      {readOnly ? (
        <View style={{ borderWidth: 1, borderRadius: 15, padding: 15, borderColor: colors.lightgray }}>
          <Paragraph style={{ textAlign: 'center', color: colors.secondary }}>
            {i18n.t('issue_read_only_for_facilitator')}
          </Paragraph>
        </View>
      ) : (
        <>
        {/* ACTION BUTTONS */}
        <View
          style={{ borderWidth: 1, borderRadius: 15, padding: 15, borderColor: colors.lightgray }}
        >
          {/* Actions */}
          <ActionButton
            label={i18n.t('accept_issue')}
            tooltipLabel={i18n.t('accept_issue_help_description')}
            onShowDialog={_showDialog}
            isEnabled={isAcceptEnabled && isIssueAssignedToMe}
          />
          <ActionButton
            label={i18n.t('reject_issue')}
            tooltipLabel={i18n.t('reject_issue_help_description')}
            onShowDialog={_showRejectDialog}
            isEnabled={isAcceptEnabled && isIssueAssignedToMe}
          />
          <ActionButton
            label={i18n.t('record_steps_taken')}
            tooltipLabel={i18n.t('record_steps_taken_help_description')}
            onShowDialog={_showRecordStepsDialog}
            isEnabled={isRecordResolutionEnabled}
          />
          <ActionButton
            label={i18n.t('record_resolution')}
            tooltipLabel={i18n.t('record_resolution_help_description')}
            onShowDialog={_showRecordResolutionDialog}
            isEnabled={isRecordResolutionEnabled && isIssueAssignedToMe}
          />
        </View>
        <ActionButton
          label={i18n.t('escalate')}
          tooltipLabel={i18n.t('escalate_help_description')}
          onShowDialog={_showEscalateDialog}
          isEnabled={!disableEscalation && isRecordResolutionEnabled}
        />
        </>
      )}
    </View>
  );
}
export default Content;
