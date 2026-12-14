/** Conversation is the sole production entry; legacy lifecycle retired 2026-12-04. */
import { lazy } from 'react';
import { StartupSuspense as Suspense } from '../components/feedback/AppStartupLoading';

const CreationConversationPage = lazy(() => import('./CreationConversationPage'));

export default function CreationPage(props) {
  return <Suspense fallback={null}><CreationConversationPage {...props} /></Suspense>;
}
