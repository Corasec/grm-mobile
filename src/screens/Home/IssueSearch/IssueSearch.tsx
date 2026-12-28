import React from 'react';
import { ActivityIndicator } from "react-native";

import { useIssue } from '../../../hooks/issues/useIssue';
import IssuesList from "../shared/IssuesList";

function IssueSearch() { 
   const issueControls = useIssue();
   const { assigneeIssueList, reporterIssueList, loading } = issueControls;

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
