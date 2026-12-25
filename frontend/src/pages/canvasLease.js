// 申请前记录摘要。复制标签页也可能复制会话存储，必须确认旧文档已释放独占锁。
export async function beginHandoff({ key, own, storage, locks, reload, done, cancelled }) {
  const old = storage.getItem(key);
  if (!locks || cancelled()) return;
  const name = id => `canvas:document:${id}`;
  const held = await new Promise((resolve, reject) => {
    locks.request(name(own), { ifAvailable: true }, lock => {
      resolve(Boolean(lock));
      if (lock) return done;
    }).catch(reject);
  });
  if (!held || cancelled()) return;
  if (!reload || !old || !/^[a-f0-9]{64}$/.test(old)) return;
  return locks.request(name(old), { ifAvailable: true }, lock => lock ? old : undefined);
}

export async function holderFor(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

// 续期失败不代表有其他编辑者。只有申请被拒时才有当前持有者标识。
export async function resolveLease(send, { resume, expected, previous, cancelled }) {
  if (expected) return send('takeover', expected);
  if (resume) {
    const renewal = await send('renew');
    if (renewal.granted || cancelled()) return renewal;
  }
  const result = await send('acquire');
  if (!result.granted && previous && previous === result.holderId && !cancelled()) {
    return send('takeover', previous);
  }
  return result;
}
