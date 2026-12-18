export default function AssetLibraryBreadcrumb({ breadcrumb, setFolderId }) {
  return (
    <>
      <button
        className={breadcrumb.length === 0 ? 'cursor-pointer text-white' : 'cursor-pointer text-white/70 hover:text-white'}
        aria-current={breadcrumb.length === 0 ? 'page' : undefined}
        onClick={() => setFolderId(null)}
      >
        我的资产
      </button>
      {breadcrumb.map((folder, index) => {
        const isCurrent = index === breadcrumb.length - 1;
        return (
          <span key={folder.id} className="contents">
            <span className="text-white/25">/</span>
            <button
              className={`cursor-pointer max-w-[180px] truncate ${isCurrent ? 'text-white' : 'text-white/70 hover:text-white'}`}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => setFolderId(folder.id)}
            >
              {folder.name}
            </button>
          </span>
        );
      })}
    </>
  );
}
