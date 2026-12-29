import React from "react";
import { SafeAreaView } from "react-native";
import Content from "./containers/Content";
import { styles } from "./IssueDetail.styles";
import { useIssueAttachments } from "../../../hooks/issues/useIssueAttachments";
import { useLiveIssue } from "../../../hooks/issues/useLiveIssue";

const IssueDetail = ({ route }) => {
  const { params } = route;
  const issue = useLiveIssue(params.item);
  const { issueAttachmentsList, refetchAttachment } = useIssueAttachments(params.item.id);
  const customStyles = styles();

  return (
    <SafeAreaView style={customStyles.container}>
      <Content
        issue={issue}
        attachments={issueAttachmentsList}
        refetchAttachment={refetchAttachment}
      />
    </SafeAreaView>
  );
};

export default IssueDetail;
