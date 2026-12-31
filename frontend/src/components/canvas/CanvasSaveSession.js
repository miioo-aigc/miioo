// 三方比较：服务器已经确认的同字段变更优先，互不相关的修改分别保留。
export function mergeCanvasDocuments(base, local, remote, key = JSON.stringify) {
  const fields = (a,b,c) => {
    const out = {};
    for (const name of new Set([...Object.keys(b), ...Object.keys(c)])) {
      const value = key(c[name]) === key(a[name]) ? b[name] : c[name];
      if (value !== undefined) out[name] = value;
    }
    return out;
  };
  const mergeList = (a,b,c,identity,combine) => {
    const index = list => new Map(list.map(item => [identity(item), item]));
    const before=index(a), mine=index(b), theirs=index(c);
    const result=[];
    for (const id of new Set([...theirs.keys(), ...mine.keys()])) {
      const x=before.get(id), y=mine.get(id), z=theirs.get(id);
      if (!x) result.push(z || y);
      else if (y && z) result.push(combine(x,y,z));
      else if (z && key(x)!==key(z)) result.push(z);
    }
    return result;
  };
  const records=mergeList(base.records,local.records,remote.records,r=>r.id,(a,b,c)=>({
    ...fields(a,b,c),props:fields(a.props||{},b.props||{},c.props||{}),
  }));
  const ids=new Set(records.map(r=>r.id));
  const businessBindings=mergeList(base.businessBindings,local.businessBindings,remote.businessBindings,
    edge=>JSON.stringify([edge.fromId,edge.toId]),fields)
    .filter(edge=>ids.has(edge.fromId)&&ids.has(edge.toId))
    .map((edge,i)=>({...edge,id:`binding-${i+1}`}));
  return {...remote,records,businessBindings,viewport:local.viewport};
}

const PERMANENT_SAVE_FAILURE_STATUSES = new Set([400, 403, 404, 409, 410, 422]);

/** 永久失败重试同一请求体没有恢复价值；网络、鉴权和临时服务错误仍需保留原请求。 */
export function isPermanentCanvasSaveFailure(error) {
  const code = error?.code ?? error?.detail?.code;
  return code === 'ASSET_UNAVAILABLE'
    || PERMANENT_SAVE_FAILURE_STATUSES.has(Number(error?.status));
}

/** 失败后先重放原请求，确认响应后才提交后续编辑，避免网络丢包造成重复保存。 */
export function createCanvasSaveSession(update, createId = () => crypto.randomUUID(), recovery = {}) {
  let baseline;
  const fingerprint = document => JSON.stringify(document, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  let pending = null;
  let revision = null;
  let tail = Promise.resolve();
  const attempt = async (canvasId, body) => {
    try {
      let result;
      try {
        result = await update(canvasId, body);
      } catch (error) {
        const code = error.code || error.rawPayload?.error?.code;
        if (Number(error.status) !== 409 || (code && code !== 'REVISION_CONFLICT') || !baseline ||
          baseline.id !== canvasId || !recovery.read || !recovery.current()) throw error;
        const fresh = await recovery.read(canvasId);
        if (!recovery.current() || fresh?.id !== canvasId || fresh.archivedAt || !fresh.document ||
          !Number.isSafeInteger(fresh.revision) || fresh.revision <= body.baseRevision) throw error;
        const remote = fingerprint(fresh.document);
        if (remote === fingerprint(recovery.project(body.document))) {
          // 另一端已保存同一份内容，无需再写入，后续保存沿用确认后的版本。
          baseline = { id: canvasId, key: remote, revision: fresh.revision };
          return { id: canvasId, revision: fresh.revision };
        }
        if (remote !== baseline.key) {
          // 仅视口变化不应阻止本端编辑；节点、连线等实际变动继续防止覆盖。
          const previous = JSON.parse(baseline.key);
          if (!previous.viewport || !fresh.document.viewport || !Array.isArray(previous.records) ||
            fingerprint({ ...fresh.document, viewport: previous.viewport }) !== baseline.key) {
            if (!recovery.reconcile || !Array.isArray(previous.businessBindings)) throw error;
            const merged = mergeCanvasDocuments(previous,recovery.project(body.document),fresh.document,fingerprint);
            await recovery.reconcile(merged,fresh);
            if (!recovery.current()) throw error;
            body = { ...body, document: merged };
          }
        }
        // 同步后仅按已读取的版本重试一次。
        body = { ...body, baseRevision: fresh.revision, clientSaveId: createId() };
        pending.body = body;
        result = await update(canvasId, body);
      }
      if (recovery.read && Number.isInteger(result?.revision)) {
        baseline = { id: canvasId, key: fingerprint(recovery.project(body.document)), revision: result.revision };
      }
      return result;
    } catch (error) {
      if (isPermanentCanvasSaveFailure(error)) pending = null;
      throw error;
    }
  };
  return {
    remember(id, document, savedRevision) { baseline = { id, key: fingerprint(document), revision: savedRevision }; },
    refresh(id, local) {
      const operation = tail.then(async () => {
        if (pending || baseline?.id !== id || !recovery.current()) return;
        const fresh = await recovery.read(id);
        if (!recovery.current() || fresh?.id !== id || fresh.archivedAt || !fresh.document ||
          !Number.isSafeInteger(fresh.revision) || fresh.revision < (revision ?? 0)) return;
        const remote = fingerprint(fresh.document);
        const current = recovery.project(local());
        const merged = remote === baseline.key ? current : mergeCanvasDocuments(JSON.parse(baseline.key),current,fresh.document,fingerprint);
        await recovery.reconcile(merged,fresh);
        if (!recovery.current()) return;
        baseline = { id, key: remote, revision: fresh.revision };
        revision = fresh.revision;
        return revision;
      });
      tail = operation.catch(() => {});
      return operation;
    },
    recover() {
      const operation = tail.then(async () => {
        if (!pending) return;
        const result = await attempt(pending.canvasId, pending.body);
        if (!Number.isInteger(result?.revision)) throw new Error('保存响应缺少画布版本');
        revision = result.revision;
        pending = null;
      });
      tail = operation.catch(() => {});
      return operation;
    },
    // 文本历史写入与画布 PATCH 共用队列；失败的 PATCH 必须先确认，不能跳过。
    mutate(action) {
      const operation = tail.then(async () => {
        if (pending) throw new Error('画布保存尚未确认，请先重试保存');
        return action((next) => {
          if (Number.isInteger(next)) revision = Math.max(revision ?? 0, next);
        });
      });
      tail = operation.catch(() => {});
      return operation;
    },
    save(canvasId, baseRevision, document, { reuseUnchanged = false } = {}) {
      const initial = baseline;
      const operation = tail.then(async () => {
        if (initial && initial !== baseline && recovery.reconcile && baseline.id === canvasId && recovery.local) {
          document = recovery.local();
        }
        const content = JSON.stringify(document);
        if (pending) {
          if (pending.canvasId !== canvasId) throw new Error('存在另一画布未确认的保存请求');
          const recovered = await attempt(canvasId, pending.body);
          if (!Number.isInteger(recovered?.revision)) throw new Error('保存响应缺少画布版本');
          revision = recovered.revision;
          const same = pending.content === content;
          pending = null;
          if (same) return recovered;
        }
        const latest = Math.max(baseRevision, revision ?? baseRevision);
        // 下载前在同一保存队列中确认版本，已落盘且内容相同的画布无需再 PATCH。
        if (reuseUnchanged && baseline?.id === canvasId && baseline.revision === latest
          && recovery.project && fingerprint(recovery.project(document)) === baseline.key) {
          return { id: canvasId, revision: latest };
        }
        pending = { canvasId, content, body: { baseRevision: latest, document,
          clientSaveId: createId(), clientSavedAt: new Date().toISOString() } };
        const result = await attempt(canvasId, pending.body);
        if (!Number.isInteger(result?.revision)) throw new Error('保存响应缺少画布版本');
        revision = result.revision;
        pending = null;
        return result;
      });
      tail = operation.catch(() => {});
      return operation;
    },
  };
}
