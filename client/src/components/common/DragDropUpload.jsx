import { useRef, useState } from 'react';
import { UploadCloud, FileText, Trash2 } from 'lucide-react';

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DragDropUpload({ files, setFiles, accept = '*', multiple = true, hint = 'PDF, ZIP, code archives, or office documents (max 25 MB)' }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  function addIncomingFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!multiple) {
      setFiles(incoming.slice(0, 1));
      return;
    }
    setFiles((prev) => [...prev, ...incoming].slice(0, 8));
  }

  return (
    <div>
      <div
        className={`dropzone ${dragging ? 'dropzone--active' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addIncomingFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          style={{ display: 'none' }}
          onChange={(e) => addIncomingFiles(e.target.files)}
        />
        <div className="dropzone__icon">
          <UploadCloud size={22} />
        </div>
        <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-main)' }}>
          Click to browse or drag & drop deliverables here
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{hint}</div>
      </div>

      {files.length > 0 && (
        <div className="file-chip-list">
          {files.map((file, idx) => (
            <div key={`${file.name}-${idx}`} className="file-chip">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <FileText size={15} color="#4f46e5" />
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {file.name}
                </span>
                <span className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                  ({formatBytes(file.size)})
                </span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                aria-label={`Remove ${file.name}`}
              >
                <Trash2 size={14} color="#e11d48" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
