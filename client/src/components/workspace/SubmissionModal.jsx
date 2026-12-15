import { useEffect, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { AnimatedModal } from '../common/AnimatedModal';
import { DragDropUpload } from '../common/DragDropUpload';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

export function SubmissionModal({ open, onClose, task, groups = [], onUploaded }) {
  const { addToast } = useToast();
  const [files, setFiles] = useState([]);
  const [notes, setNotes] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setFiles([]);
      setNotes('');
      setSelectedGroupId('');
      setProgress(0);
    }
  }, [open, task?._id]);

  if (!task) return null;

  const safeGroups = Array.isArray(groups) ? groups : [];
  const taskGroups = Array.isArray(task?.assignedGroups) ? task.assignedGroups : [];
  const assignedMyGroups = safeGroups.filter((g) =>
    taskGroups.some((ag) => (ag?._id ?? ag) === g?._id)
  );

  async function handleUpload(e) {
    e.preventDefault();
    if (files.length === 0) {
      addToast('Please attach at least one deliverable file.', 'error');
      return;
    }

    const formData = new FormData();
    files.forEach((f) => formData.append('files', f));
    formData.append('notes', notes);
    if (task.mode === 'Group') {
      const gid = selectedGroupId || assignedMyGroups[0]?._id;
      if (gid) formData.append('groupId', gid);
    }

    setUploading(true);
    setProgress(8);
    try {
      const data = await api.uploadWithProgress(`/submissions/${task._id}/upload`, formData, (pct) => {
        setProgress(pct);
      });
      setProgress(100);
      addToast('Deliverable uploaded and versioned!', 'success');
      setFiles([]);
      setNotes('');
      onUploaded(data.submission);
      onClose();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 400);
    }
  }

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      title={`Submit Deliverable — ${task.title}`}
      subtitle={`Mode: ${task.mode} • Deadline: ${new Date(task.deadline).toLocaleDateString()}`}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={uploading}>
            Cancel
          </button>
          <button type="submit" form="upload-deliverable-form" className="btn btn--primary" disabled={uploading}>
            <UploadCloud size={15} /> {uploading ? `Uploading ${progress}%...` : 'Submit Deliverable'}
          </button>
        </>
      }
    >
      <form id="upload-deliverable-form" onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {task.mode === 'Group' && assignedMyGroups.length > 0 && (
          <div className="form-field">
            <label className="form-label">Submitting On Behalf of Group</label>
            <select
              className="select"
              value={selectedGroupId || assignedMyGroups[0]?._id || ''}
              onChange={(e) => setSelectedGroupId(e.target.value)}
            >
              {assignedMyGroups.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.name} ({g.members?.length || 0} members)
                </option>
              ))}
            </select>
          </div>
        )}

        <DragDropUpload files={files} setFiles={setFiles} />

        {uploading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
              <span>Uploading versioned deliverable...</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div className="progress">
              <div className="progress__bar progress__bar--emerald" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <div className="form-field">
          <label className="form-label">Version Release Notes</label>
          <textarea
            className="textarea"
            placeholder="Describe what changed in this version (e.g. Added C4 container diagram & benchmark scripts)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </AnimatedModal>
  );
}
