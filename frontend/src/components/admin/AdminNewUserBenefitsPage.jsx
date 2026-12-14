import { useEffect, useRef, useState } from 'react';
import { apiFindBenefitAccount, apiClaimNewUserBenefit } from '../../api/AdminNewUserBenefits';
import { ActionButton, TextInput, FieldLabel, SectionShell, EmptyState } from './adminShared';
import { formatDateTime } from './adminSharedUtils';
import { getAuthSessionGeneration } from '../../api/request';

const MAX_PHONE_INPUT_LENGTH = 20;
const normalizePhoneInput = (value) => String(value).replace(/\s+/g, '').slice(0, MAX_PHONE_INPUT_LENGTH);

/** 超级管理员核对手机号并确认领取，不处理 Key 内容。 */
export default function AdminNewUserBenefitsPage({ currentUser }) {
  const [phone, setPhone] = useState('');
  const [account, setAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState('');
  const sequence = useRef(0);
  const controller = useRef(null);
  const locked = useRef(false);
  const claimId = useRef(null);
  const allowed = Boolean(currentUser?.is_admin);
  useEffect(() => () => { sequence.current++; controller.current?.abort(); }, []);

  const run = async (claim = false) => {
    const normalized = normalizePhoneInput(phone);
    if (!allowed || locked.current) return;
    if (!/^1\d{10}$/.test(normalized)) { setError('请输入11位中国大陆手机号'); return; }
    locked.current = true;
    const request = ++sequence.current;
    const session = getAuthSessionGeneration();
    controller.current?.abort();
    controller.current = new AbortController();
    setBusy(true); setError(''); setNotice('');
    const isCurrent = () => request === sequence.current && session === getAuthSessionGeneration();
    try {
      const result = claim
        ? await apiClaimNewUserBenefit(account, claimId.current, { signal: controller.current.signal })
        : await apiFindBenefitAccount(normalized, { signal: controller.current.signal });
      if (!isCurrent()) return;
      if (result.phone !== normalized || (claim && String(result.user_id) !== String(account.user_id))) throw new Error('账号与手机号不一致，请重新查询');
      if (claim && (result.is_new_user !== false || !result.claimed_at)) throw new Error('未确认领取成功，请重新查询状态');
      setAccount(result); setConfirming(false);
      if (claim) setNotice('已确认领取，新用户标记已取消。');
      else claimId.current = crypto.randomUUID();
    } catch (failure) {
      if (isCurrent() && failure.name !== 'AbortError') {
        setError(failure.message); setAccount(null); setConfirming(false);
      }
    } finally {
      locked.current = false;
      if (isCurrent()) setBusy(false);
    }
  };

  if (!allowed) return <SectionShell title="新用户福利" description="按手机号核对账号，人工确认领取。">
    <EmptyState message="当前账号无管理员权限，请使用具备后台访问权限的账号。" />
  </SectionShell>;
  const canClaim = account?.is_new_user === true && !account?.claimed_at;
  return <SectionShell title="新用户福利" description="核对用户微信上报的手机号，确认已领取后取消新用户标记。">
    <div className="flex flex-col gap-[20px] text-font-size-14 text-text-primary">
      <div className="rounded-medium border border-stroke-normal bg-neutral-200 p-[16px] text-text-secondary">
        <p>① 输入手机号 ② 查询并核对账号 ③ 确认已经领取</p>
        <p className="mt-[8px] text-font-size-12 text-text-hint">试用 Key 通过微信人工提供，是否配置或使用不影响领取状态。</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); run(); }} className="flex flex-wrap items-end gap-[12px]">
        <label className="w-full max-w-[340px]"><FieldLabel>用户手机号</FieldLabel>
          <TextInput type="tel" value={phone} disabled={busy} maxLength={MAX_PHONE_INPUT_LENGTH} placeholder="请输入用户上报的11位手机号"
            onChange={(value) => { setPhone(normalizePhoneInput(value)); setAccount(null); setConfirming(false); setError(''); setNotice(''); }} />
        </label>
        <ActionButton type="submit" disabled={busy}>{busy ? '处理中…' : '查询账号'}</ActionButton>
      </form>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {notice && <p role="status" className="text-green-300">{notice}</p>}
      {!account && !error && <EmptyState message="输入手机号后查询，核对结果将在这里展示。" />}
      {account && <div className="rounded-medium border border-stroke-normal bg-neutral-200 p-[20px]">
        <div className="mb-[16px] flex items-center justify-between gap-[12px]">
          <span className="text-[16px] font-medium">账号核对</span>
          <span className="rounded-full bg-white-5 px-[12px] py-[4px]">{account.claimed_at ? '已领取' : account.is_new_user ? '待确认领取' : '非新用户'}</span>
        </div>
        <dl className="grid grid-cols-2 gap-[12px]">
          <dt className="text-text-hint">手机号</dt><dd>{account.phone}</dd>
          <dt className="text-text-hint">昵称</dt><dd>{account.nickname || '未设置'}</dd>
          <dt className="text-text-hint">账号编号</dt><dd>{account.user_id}</dd>
          <dt className="text-text-hint">新用户标记</dt><dd>{account.is_new_user ? '是' : '否'}</dd>
          <dt className="text-text-hint">领取时间</dt><dd>{account.claimed_at ? formatDateTime(account.claimed_at) : '暂无领取记录'}</dd>
          <dt className="text-text-hint">处理管理员</dt><dd>{account.claimed_by?.nickname || account.claimed_by?.user_id || '暂无'}</dd>
        </dl>
        <div className="mt-[20px] border-t border-stroke-normal pt-[16px]">
          {confirming ? <div className="flex flex-col gap-[12px]">
            <p>确认手机号 {account.phone} 的用户已领取？确认后将新用户标记设为否，与 Key 是否使用无关。</p>
            <div className="flex gap-[8px]">
              <ActionButton disabled={busy} onClick={() => run(true)}>{busy ? '正在确认…' : '确认已经领取'}</ActionButton>
              <ActionButton variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>取消</ActionButton>
            </div>
          </div> : <ActionButton disabled={!canClaim || busy} onClick={() => setConfirming(true)}>已经领取</ActionButton>}
          {!canClaim && <p className="mt-[8px] text-text-hint">{account.claimed_at ? '该账号已领取，请勿重复处理。' : '该账号不是新用户，不能确认领取。'}</p>}
        </div>
      </div>}
    </div>
  </SectionShell>;
}
