/** Shared audio card and editor play/pause appearance. */
export default function CreationAudioPlayButton({ playing, disabled, onClick }) {
  return (
              <button
                type="button"
                disabled={disabled}
                
                aria-label={disabled ? '音频暂不可播放' : playing ? '暂停播放' : '播放配音'}
                onClick={onClick}
                style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', opacity: disabled ? 0.4 : 1, background: 'linear-gradient(135deg, #75e9ed, #2bafcf)', boxShadow: playing ? '0 0 24px #2dc3e155' : '0 0 16px #2dc3e122', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: disabled ? 'not-allowed' : 'pointer', padding: 0, flexShrink: 0 }}
              >
                {playing ? (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="6" y="4" width="3" height="12" rx="1" fill="#FFFFFF" /><rect x="11" y="4" width="3" height="12" rx="1" fill="#FFFFFF" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 4L16 10L7 16V4Z" fill="#FFFFFF" /></svg>
                )}
              </button>
  );
}
