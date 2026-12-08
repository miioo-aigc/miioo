import { useState } from 'react';
import CreationConversationPage from './CreationConversationPage';
import { createAssetEditConversationPreview } from '../api/AssetEditConversationPreview';

/** Explicit asset acceptance preview; uses the same account's receipt destination. */
export default function AssetEditConversationPreview(props) {
  return <Preview key={String(props.ownerId)} {...props} />;
}
function Preview(props) {
  const [transport] = useState(() => createAssetEditConversationPreview(props.ownerId));
  return <CreationConversationPage {...props} transport={transport} />;
}
