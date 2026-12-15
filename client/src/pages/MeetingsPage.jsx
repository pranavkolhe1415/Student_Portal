import { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  CheckCircle2,
  RefreshCw,
  FileSpreadsheet,
  Lock,
  MapPin,
  Users,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { InteractiveCalendar } from '../components/common/InteractiveCalendar';
import { MomWorkspaceModal } from '../components/workspace/MomWorkspaceModal';
import { EmptyState } from '../components/common/EmptyState';

function toLocalDateTimeInput(value, offsetMs = 0) {
  const base = value ? new Date(value) : new Date();
  const d = Number.isNaN(base.getTime()) ? new Date(Date.now() + offsetMs) : new Date(base.getTime() + offsetMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MeetingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [meetings, setMeetings] = useState([]);
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [loading, setLoading] = useState(true);

  // Schedule Modal (Staff)
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    agenda: '',
    scheduledAt: toLocalDateTimeInput(null, 86400000),
    durationMinutes: 45,
    venueOrLink: 'Innovation Lab 302 / https://meet.portal.edu/session',
    targetGroupIds: [],
    attendeeIds: [],
  });

  // Student Reschedule Request Modal
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [proposedDateTime, setProposedDateTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');

  // Collaborative MOM Modal
  const [momMeeting, setMomMeeting] = useState(null);

  const isStaffOrAdmin = ['Admin', 'Staff'].includes(user?.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, gRes, sRes] = await Promise.all([
        api.get('/meetings'),
        api.get('/groups'),
        api.get('/auth/directory?role=Student'),
      ]);
      setMeetings(Array.isArray(mRes?.meetings) ? mRes.meetings : []);
      setGroups((Array.isArray(gRes?.groups) ? gRes.groups : []).filter((g) => g?.status === 'Verified'));
      setStudents(Array.isArray(sRes?.users) ? sRes.users : []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const displayedMeetings = selectedDate
    ? meetings.filter((m) => {
        const d = new Date(m.scheduledAt);
        return (
          d.getFullYear() === selectedDate.getFullYear() &&
          d.getMonth() === selectedDate.getMonth() &&
          d.getDate() === selectedDate.getDate()
        );
      })
    : meetings;

  async function handleSchedule(e) {
    e.preventDefault();
    try {
      await api.post('/meetings', scheduleForm);
      addToast('Meeting scheduled and invitations dispatched!', 'success');
      setScheduleOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleConfirmRsvp(meetingId) {
    try {
      const res = await api.post(`/meetings/${meetingId}/rsvp`, { action: 'confirm' });
      setMeetings((prev) => prev.map((m) => (m._id === meetingId ? res.meeting : m)));
      addToast('Attendance confirmed!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleRequestReschedule(e) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    try {
      const res = await api.post(`/meetings/${rescheduleTarget._id}/rsvp`, {
        action: 'reschedule',
        proposedDateTime,
        reason: rescheduleReason,
      });
      setMeetings((prev) => prev.map((m) => (m._id === rescheduleTarget._id ? res.meeting : m)));
      addToast('Reschedule request sent to faculty.', 'info');
      setRescheduleTarget(null);
      setRescheduleReason('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleResolveReschedule(meetingId, requestId, action) {
    try {
      const res = await api.patch(`/meetings/${meetingId}/reschedule/${requestId}`, {
        action,
        staffNote: action === 'approve' ? 'Reschedule approved and calendar updated.' : 'Original slot re-confirmed.',
      });
      setMeetings((prev) => prev.map((m) => (m._id === meetingId ? res.meeting : m)));
      addToast(action === 'approve' ? 'Meeting rescheduled & attendees notified.' : 'Original time re-confirmed.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  function toggleScheduleField(field, id) {
    const arr = scheduleForm[field];
    setScheduleForm({
      ...scheduleForm,
      [field]: arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id],
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Meetings, Rescheduling & Collaborative MOM</h2>
          <p className="page-header__desc">
            {isStaffOrAdmin
              ? 'Schedule cohort reviews, handle student reschedule loops, track joined counts, and finalize locked MOM records.'
              : 'Confirm attendance or propose a reschedule time, then collaborate on shared Minutes of Meeting.'}
          </p>
        </div>
        <div className="page-header__actions">
          {isStaffOrAdmin && (
            <button type="button" className="btn btn--primary" onClick={() => setScheduleOpen(true)}>
              <CalendarPlus size={15} /> Schedule Meeting
            </button>
          )}
        </div>
      </div>

      <div className="grid-asymmetric">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {loading ? (
            <div className="card" style={{ padding: 24 }}>
              <div className="skeleton-line" />
            </div>
          ) : displayedMeetings.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Clock}
                title="No meetings on this schedule"
                description={selectedDate ? 'Select another date or click "All Dates" on the calendar.' : 'No meetings scheduled yet.'}
              />
            </div>
          ) : (
            displayedMeetings.map((meeting) => {
              const myAttendee = (meeting.attendees || []).find((a) => (a.user?._id || a.user) === user?._id);
              const confirmedCount = (meeting.attendees || []).filter((a) => a.rsvpStatus === 'Confirmed').length;
              const joinedCount = (meeting.attendees || []).filter((a) => a.joined).length;
              const pendingReschedules = (meeting.rescheduleRequests || []).filter((r) => r.status === 'Pending');

              return (
                <div key={meeting._id} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <StatusPill status={meeting.mom?.momLocked ? 'Completed' : meeting.status} />
                        {meeting.mom?.momLocked && (
                          <span className="status-pill status-pill--emerald">
                            <Lock size={11} /> MOM Locked
                          </span>
                        )}
                      </div>
                      <h3 style={{ fontSize: 16.5, fontWeight: 700 }}>{meeting.title}</h3>
                    </div>

                    <div style={{ textAlign: 'right' }} className="tabular-nums">
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                        {new Date(meeting.scheduledAt).toLocaleString()}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {meeting.durationMinutes} min • Organizer: {meeting.organizer?.name}
                      </div>
                    </div>
                  </div>

                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{meeting.agenda}</p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12.5, color: 'var(--text-secondary)' }} className="tabular-nums">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} color="#4f46e5" /> {meeting.venueOrLink}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Users size={14} color="#059669" /> {confirmedCount}/{meeting.attendees?.length || 0} RSVP Confirmed • {joinedCount} Joined
                    </span>
                  </div>

                  {/* Pending Reschedule Requests */}
                  {pendingReschedules.length > 0 && (
                    <div style={{ padding: 12, borderRadius: 10, background: 'var(--amber-bg)', border: '1px solid var(--amber-border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--amber-text)' }}>
                        Pending Reschedule Request(s)
                      </div>
                      {pendingReschedules.map((reqItem) => (
                        <div key={reqItem._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <div style={{ fontSize: 12.5 }}>
                            <strong>{reqItem.requestedBy?.name}</strong> proposes{' '}
                            <span className="tabular-nums">{new Date(reqItem.proposedDateTime).toLocaleString()}</span> — "{reqItem.reason}"
                          </div>
                          {isStaffOrAdmin && (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn--emerald btn--sm"
                                onClick={() => handleResolveReschedule(meeting._id, reqItem._id, 'approve')}
                              >
                                Approve & Update
                              </button>
                              <button
                                type="button"
                                className="btn btn--secondary btn--sm"
                                onClick={() => handleResolveReschedule(meeting._id, reqItem._id, 'reject')}
                              >
                                Re-confirm Original
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {user?.role === 'Student' && myAttendee && !meeting.mom?.momLocked && (
                        <>
                          <button
                            type="button"
                            className={`btn btn--sm ${myAttendee.rsvpStatus === 'Confirmed' ? 'btn--emerald' : 'btn--primary'}`}
                            onClick={() => handleConfirmRsvp(meeting._id)}
                          >
                            <CheckCircle2 size={13} />
                            {myAttendee.rsvpStatus === 'Confirmed' ? 'Attendance Confirmed' : 'Confirm Attendance'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              setRescheduleTarget(meeting);
                              setProposedDateTime(toLocalDateTimeInput(meeting?.scheduledAt, 3600000));
                            }}
                          >
                            <RefreshCw size={13} /> Request Reschedule
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setMomMeeting(meeting)}
                    >
                      <FileSpreadsheet size={14} color="#4f46e5" />
                      <span>{meeting.mom?.momLocked ? 'View Locked MOM' : 'Open Collaborative MOM'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <InteractiveCalendar
            meetings={meetings}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>Meeting Governance</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>1. Faculty schedules review & notifies assigned groups/students.</div>
              <div>2. Students confirm attendance or propose an alternate slot with a reason.</div>
              <div>3. Both sides log attendance, discussion points & action items in Shared MOM.</div>
              <div>4. Staff clicks <strong>Finalize & Lock MOM</strong> to archive the official record.</div>
            </div>
          </div>
        </div>
      </div>

      {/* Staff Schedule Meeting Modal */}
      <AnimatedModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        wide
        title="Schedule Cohort / Student Meeting"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setScheduleOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="schedule-meeting-form" className="btn btn--primary">
              Schedule & Send Invites
            </button>
          </>
        }
      >
        <form id="schedule-meeting-form" onSubmit={handleSchedule} className="form-grid">
          <div className="form-field form-field--full">
            <label className="form-label">Meeting Title *</label>
            <input
              className="input"
              required
              value={scheduleForm.title}
              onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
              placeholder="e.g. Mid-Semester Milestone Checkpoint"
            />
          </div>
          <div className="form-field">
            <label className="form-label">Date & Time *</label>
            <input
              type="datetime-local"
              className="input"
              required
              value={scheduleForm.scheduledAt}
              onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledAt: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Duration (Minutes)</label>
            <input
              type="number"
              className="input"
              min={10}
              max={240}
              value={scheduleForm.durationMinutes}
              onChange={(e) => setScheduleForm({ ...scheduleForm, durationMinutes: e.target.value })}
            />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Venue or Video Link *</label>
            <input
              className="input"
              required
              value={scheduleForm.venueOrLink}
              onChange={(e) => setScheduleForm({ ...scheduleForm, venueOrLink: e.target.value })}
            />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Agenda *</label>
            <textarea
              className="textarea"
              required
              value={scheduleForm.agenda}
              onChange={(e) => setScheduleForm({ ...scheduleForm, agenda: e.target.value })}
            />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Invite Verified Groups ({scheduleForm.targetGroupIds.length} selected)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {groups.map((g) => (
                <button
                  key={g._id}
                  type="button"
                  className={`btn btn--sm ${scheduleForm.targetGroupIds.includes(g._id) ? 'btn--primary' : 'btn--secondary'}`}
                  onClick={() => toggleScheduleField('targetGroupIds', g._id)}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Or Select Individual Students ({scheduleForm.attendeeIds.length} selected)</label>
            <div style={{ maxHeight: 120, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {students.map((s) => (
                <button
                  key={s._id}
                  type="button"
                  className={`btn btn--sm ${scheduleForm.attendeeIds.includes(s._id) ? 'btn--primary' : 'btn--secondary'}`}
                  onClick={() => toggleScheduleField('attendeeIds', s._id)}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        </form>
      </AnimatedModal>

      {/* Student Request Reschedule Modal */}
      <AnimatedModal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title={`Request Reschedule — ${rescheduleTarget?.title || ''}`}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </button>
            <button type="submit" form="reschedule-form" className="btn btn--primary">
              Send Reschedule Request
            </button>
          </>
        }
      >
        <form id="reschedule-form" onSubmit={handleRequestReschedule} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Proposed New Date & Time *</label>
            <input
              type="datetime-local"
              className="input"
              required
              value={proposedDateTime}
              onChange={(e) => setProposedDateTime(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Reason for Reschedule *</label>
            <textarea
              className="textarea"
              required
              placeholder="e.g. Conflict with Algorithms Lab Evaluation..."
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Shared Collaborative MOM Workspace Modal */}
      <MomWorkspaceModal
        open={Boolean(momMeeting)}
        onClose={() => setMomMeeting(null)}
        meeting={momMeeting}
        onUpdated={(updated) => {
          setMomMeeting(updated);
          setMeetings((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
        }}
      />
    </div>
  );
}
