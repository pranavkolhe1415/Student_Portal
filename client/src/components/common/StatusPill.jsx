const TONE_MAP = {
  Verified: 'emerald',
  Submitted: 'emerald',
  Evaluated: 'emerald',
  Approved: 'emerald',
  Confirmed: 'emerald',
  Completed: 'emerald',
  Active: 'indigo',
  Scheduled: 'indigo',
  Upcoming: 'indigo',
  Rescheduled: 'sky',
  'Pending Verification': 'amber',
  'Pending Review': 'amber',
  Pending: 'amber',
  'Needs Revision': 'amber',
  'Reschedule Pending': 'amber',
  'Reschedule Requested': 'amber',
  'Late Submitted': 'amber',
  'Academic Leave': 'amber',
  Rejected: 'rose',
  'Non-Submitted': 'rose',
  'Medical Problem': 'rose',
  'Unexcused / Pending': 'rose',
  Overdue: 'rose',
  Cancelled: 'slate',
  Past: 'slate',
  Draft: 'slate',
  Inactive: 'slate',
};

export function StatusPill({ status, label }) {
  const tone = TONE_MAP[status] || 'slate';
  return (
    <span className={`status-pill status-pill--${tone}`}>
      <span className="status-pill__dot" />
      <span>{label || status}</span>
    </span>
  );
}
