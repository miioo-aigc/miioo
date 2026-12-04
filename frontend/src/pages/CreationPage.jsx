/** Conversation is the sole production entry; legacy lifecycle retired 2026-12-04. */
import { lazy, Suspense } from 'react';
const CreationConversationPage = lazy(() => import('./CreationConversationPage'));
const CreationSubmissionPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationSubmissionPreview')) : null;
const CreationConversationPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationConversationPreview')) : null;

// Explicit development preview avoids running legacy history/session effects behind the new layout.
export default function CreationPage(props) {
  if (CreationSubmissionPreview && new URLSearchParams(window.location.search).get('view') === 'conversation-submit') {
    return <Suspense fallback={null}><CreationSubmissionPreview {...props} /></Suspense>;
  }
  if (CreationConversationPreview && new URLSearchParams(window.location.search).get('view') === 'conversation') {
    return <Suspense fallback={null}><CreationConversationPreview {...props} /></Suspense>;
  }
  return <Suspense fallback={null}><CreationConversationPage {...props} /></Suspense>;
}
