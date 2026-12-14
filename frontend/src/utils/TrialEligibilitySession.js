/** 当前登录会话共享资格请求与结果，失败后不自动重试。 */
export function createTrialEligibilitySession(load, getSession) {
  let cached;
  return {
    read(identity, session) {
      if (session !== getSession()) return Promise.resolve(false);
      if (cached?.identity === identity && cached.session === session) return cached.promise;
      const entry = { identity, session, dismissed: false };
      cached = entry;
      entry.promise = Promise.resolve().then(() => {
        if (session !== getSession()) return false;
        return load();
      }).then(eligible => !entry.dismissed && session === getSession() && eligible === true, () => false);
      return entry.promise;
    },
    dismiss(session) {
      if (session !== getSession() || cached?.session !== session) return;
      cached.dismissed = true;
      cached.promise = Promise.resolve(false);
    },
  };
}
