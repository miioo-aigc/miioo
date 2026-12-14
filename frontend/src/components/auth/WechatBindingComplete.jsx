import { useEffect, useRef } from 'react';
import { notifyWechatBindingResult } from '../../utils/WechatBindingFlow';

export default function WechatBindingComplete() {
  const notified = useRef(false);
  useEffect(() => {
    if (notified.current) return;
    notified.current = true;
    notifyWechatBindingResult();
  }, []);
  return null;
}
