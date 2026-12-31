import { modelFailureMessage } from './ProviderModelMessages.js';

export function formatCreationTaskFailure(rawMessage, fallback) {
  return modelFailureMessage(rawMessage, fallback);
}
