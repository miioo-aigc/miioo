/** Conversation is the sole production entry; legacy lifecycle retired 2026-12-04. */
import { lazy, Suspense } from 'react';
const CreationConversationPage = lazy(() => import('./CreationConversationPage'));
const AssetEditConversationPreview = import.meta.env.DEV ? lazy(() => import('./AssetEditConversationPreview')) : null;
const CreationSubmissionPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationSubmissionPreview')) : null;
const CreationConversationPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationConversationPreview')) : null;

// Explicit development preview avoids running legacy history/session effects behind the new layout.
export default function CreationPage(props) {
  if (AssetEditConversationPreview && new URLSearchParams(window.location.search).get('view') === 'asset-edit-preview') {
    return <Suspense fallback={null}><AssetEditConversationPreview {...props} /></Suspense>;
  }
  if (CreationSubmissionPreview && new URLSearchParams(window.location.search).get('view') === 'conversation-submit') {
    return <Suspense fallback={null}><CreationSubmissionPreview {...props} /></Suspense>;
  }
  if (CreationConversationPreview && new URLSearchParams(window.location.search).get('view') === 'conversation') {
    return <Suspense fallback={null}><CreationConversationPreview {...props} /></Suspense>;
  }
  return <Suspense fallback={null}><CreationConversationPage {...props} /></Suspense>;
}
