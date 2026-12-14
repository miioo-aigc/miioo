/** 总览专用空态：与剧本、角色、场景、道具保持 32px 单色实心图标。 */
export default function OverviewEmptyIcon({ section }) {
  return <svg width="32" height="32" viewBox="0 0 32 32" fill="#FFFFFF33" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    {section === 'storyboards' ? <>
      <path fillRule="evenodd" d="M6 5h20a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Zm0 4v4h8V9H6Zm12 0v4h8V9h-8ZM6 17v6h8v-6H6Zm12 0v6h8v-6h-8Z" />
    </> : section === 'audio' ? <>
      <path d="M20 4a2 2 0 0 1 2-1h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4v12c0 3.3-3.2 6-7 6s-7-2.3-7-5.5 3.2-5.5 7-5.5c1.1 0 2.1.2 3 .6V6a2 2 0 0 1 2-2Z" />
      <rect x="3" y="9" width="3" height="10" rx="1.5" /><rect x="8" y="6" width="3" height="10" rx="1.5" />
    </> : <path fillRule="evenodd" d="M6 4h20a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Zm0 3v4h3V7H6Zm17 0v4h3V7h-3ZM6 15v4h3v-4H6Zm17 0v4h3v-4h-3ZM6 23v2h3v-2H6Zm17 0v2h3v-2h-3ZM13 12v10l8-5-8-5Z" />}
  </svg>;
}
