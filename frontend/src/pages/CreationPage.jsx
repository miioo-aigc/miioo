/** Conversation is the sole production entry; legacy lifecycle retired 2026-12-04. */
import { lazy, Suspense } from 'react';

const CreationConversationPage = lazy(() => import('./CreationConversationPage'));

export default function CreationPage(props) {
  return <Suspense fallback={null}><CreationConversationPage {...props} /></Suspense>;
}
