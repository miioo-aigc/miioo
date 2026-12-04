import { useState } from 'react';
import CreationConversationPage from './CreationConversationPage';
import { createSubmissionPreviewTransport } from '../components/creation/CreationSubmissionPreviewTransport';
import CreationSubmissionPreviewControls from '../components/creation/CreationSubmissionPreviewControls';

/** DEV-only host reusing the actual page/controller/input lifecycle. */
export default function CreationSubmissionPreview(props) {
  return <Preview key={String(props.ownerId)} {...props} />;
}
function Preview({ ownerId, ...props }) {
  const previewOwner = 'submission-preview:' + String(ownerId);
  const [scenario, setScenario] = useState('success');
  const [transport] = useState(() => createSubmissionPreviewTransport({ storage: window.sessionStorage, key: 'creation-submission-preview:' + previewOwner }));
  return <CreationConversationPage {...props} ownerId={previewOwner} transport={transport} manualRecovery
    acceptanceControls={<CreationSubmissionPreviewControls scenario={scenario} onScenario={(value) => { transport.setScenario(value); setScenario(value); }} />} />;
}
