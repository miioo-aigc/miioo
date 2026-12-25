// 未收到响应时，服务端可能仍持有旧身份，也可能已经完成交接。
export function recordHolder(storage, key, own, confirmed, matched) {
  if (!confirmed) {
    // 连续刷新时，服务端刚确认的持有者可能是上一次未收到响应的页面。
    if (matched && matched === storage.getItem(key + ':pending')) storage.setItem(key, matched);
    return storage.setItem(key + ':pending', own);
  }
  storage.setItem(key, own);
  storage.removeItem(key + ':pending');
}

// 复制标签页也可能复制会话存储，必须逐个确认旧文档已释放独占锁。
export async function beginHandoff({ key, own, storage, locks, reload, done, cancelled }) {
  const candidates = new Set([storage.getItem(key), storage.getItem(key + ':pending')]);
  if (!locks || cancelled()) return;
  const name = id => `canvas:document:${id}`;
  const held = await new Promise((resolve, reject) => {
    locks.request(name(own), { ifAvailable: true }, lock => {
      resolve(Boolean(lock));
      if (lock) return done;
    }).catch(reject);
  });
  if (!held || cancelled()) return;
  if (!reload) return;
  const previous = [];
  for (const old of candidates) {
    if (!/^[a-f0-9]{64}$/.test(old) || cancelled()) continue;
    if (await locks.request(name(old), { ifAvailable: true }, lock => Boolean(lock))) previous.push(old);
  }
  return previous.length > 1 ? previous : previous[0];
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
  const matches = Array.isArray(previous) ? previous.includes(result.holderId) : previous === result.holderId;
  if (!result.granted && result.holderId && matches && !cancelled()) {
    return send('takeover', result.holderId);
  }
  return result;
}
