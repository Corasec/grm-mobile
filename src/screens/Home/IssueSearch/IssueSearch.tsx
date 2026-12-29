import React, { useCallback } from 'react';
import { ActivityIndicator } from "react-native";
import { useFocusEffect } from '@react-navigation/native';

import { useIssue } from '../../../hooks/issues/useIssue';
import IssuesList from "../shared/IssuesList";

const LIST_RELOAD_MIN_AGE_MS = 30 * 1000;

function IssueSearch() { 
   const issueControls = useIssue();
   const { assigneeIssueList, reporterIssueList, loading } = issueControls;

   // Back on this screen (after an issue, an action...): the lists are reloaded, at most every 30 s
   useFocusEffect(
     useCallback(() => {
       issueControls.reloadIfOlderThan(LIST_RELOAD_MIN_AGE_MS);
     }, [issueControls.reloadIfOlderThan])
   );

   // Spinner only before the first load: a reload keeps the lists (and the tab chosen) on screen
   if (loading && (!assigneeIssueList || !reporterIssueList)) return <ActivityIndicator style={[{ marginTop: 10 }]}/>;

  return (
    <>
      <IssuesList
        assigneeIssueList={assigneeIssueList}
        reporterIssueList={reporterIssueList}
        issueControls={issueControls}
      />
    </>
  );
}

export default IssueSearch;
