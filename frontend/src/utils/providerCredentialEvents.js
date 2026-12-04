export const PROVIDER_CREDENTIAL_CHANGED_EVENT = 'miioo:provider-credential-changed';

export function dispatchProviderCredentialChanged(providerType = '') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PROVIDER_CREDENTIAL_CHANGED_EVENT, { detail: { providerType } }));
}
