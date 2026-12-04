/** 与角色概况一致的跳转箭头按钮。 */
const ArrowUpRightIcon = () => (
  <svg viewBox="0 0 81.92 81.92" width="16" height="16" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
    <path d="M0-0.001h81.92v81.92H0z" fill="#000000" style={{ opacity: 0.01 }} />
    <path d="M24.148 64.038a2.94 2.94 0 0 1-4.155-0.091 2.94 2.94 0 0 1-0.123-4.114l0.036-0.037 36.505-36.509a2.94 2.94 0 0 1 4.155 0.091 2.94 2.94 0 0 1 0.123 4.119l-0.032 0.036-36.509 36.505z" fill="#FFFFFFCC" />
    <path d="M63.169 55.791a3.004 3.004 0 0 1-6.003 0.046V23.692a3.004 3.004 0 0 1 6.003-0.045v32.149z" fill="#FFFFFFCC" />
    <path d="M28.176 26.669a3.004 3.004 0 0 1-0.046-5.999H60.229a3.004 3.004 0 0 1 0.046 5.999H28.18z" fill="#FFFFFFCC" />
  </svg>
);
export default function OverviewNavigateButton({ label, onClick, disabled = false }) {
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} style={{ background: 'none', border: 'none', padding: 0, cursor: disabled ? 'default' : 'pointer', flexShrink: 0, lineHeight: 0, opacity: disabled ? 0.3 : 1 }}><ArrowUpRightIcon /></button>;
}
