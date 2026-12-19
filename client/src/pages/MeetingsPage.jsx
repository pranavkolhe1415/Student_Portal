import { useCallback, useEffect, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  RefreshCw,
  FileSpreadsheet,
  Lock,
  MapPin,
  Users,
  ExternalLink,
  Wand2,
  BookOpen,
  AlertTriangle,
  CalendarClock,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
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

function extractMeetingUrl(venueOrLink = '') {
  const match = String(venueOrLink).match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : null;
}

function formatConflictRange(conflict) {
  if (!conflict?.start || !conflict?.end) return '';
  const start = new Date(conflict.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const end = new Date(conflict.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = new Date(conflict.start).toLocaleDateString();
  return `${dateStr} (${start} – ${end})`;
}

export function MeetingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;

  const [hostedMeetings, setHostedMeetings] = useState([]);
  const [adminMeetings, setAdminMeetings] = useState([]);
  const [allMeetings, setAllMeetings] = useState([]);
  const [staffTab, setStaffTab] = useState('hosted'); // 'hosted' | 'admin'
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [loading, setLoading] = useState(true);

  const isAdmin = user?.role === 'Admin';
  const isStaff = user?.role === 'Staff';
  const isStaffOrAdmin = isAdmin || isStaff;

  // Schedule Modal (Admin -> Staff only; Staff -> Students/Groups only)
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    title: '',
    agenda: '',
    subject: '',
    scheduledAt: toLocalDateTimeInput(null, 86400000),
    durationMinutes: 45,
    venueOrLink: 'https://meet.portal.edu/session',
    targetGroupIds: [],
    attendeeIds: [],
  });
  const [createConflict, setCreateConflict] = useState(null);

  // Host Reschedule Modal
  const [hostRescheduleTarget, setHostRescheduleTarget] = useState(null);
  const [hostRescheduleForm, setHostRescheduleForm] = useState({
    scheduledAt: '',
    durationMinutes: 45,
    venueOrLink: '',
    note: '',
  });
  const [rescheduleConflict, setRescheduleConflict] = useState(null);

  // Attendee Request Reschedule Modal (Teachers in Admin meetings & Students in Teacher meetings)
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [proposedDateTime, setProposedDateTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');

  // MOM Workspace Modal
  const [momMeeting, setMomMeeting] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const requests = [api.get('/meetings')];
      if (isAdmin) {
        requests.push(api.get('/auth/directory?role=Staff'));
      } else if (isStaff) {
        requests.push(api.get('/groups'));
        requests.push(api.get('/auth/directory?role=Student'));
      }

      const results = await Promise.all(requests);
      const mData = results[0] || {};
      setAllMeetings(Array.isArray(mData.meetings) ? mData.meetings : []);
      setHostedMeetings(Array.isArray(mData.hostedMeetings) ? mData.hostedMeetings : []);
      setAdminMeetings(Array.isArray(mData.adminMeetings) ? mData.adminMeetings : []);

      if (isAdmin) {
        setStaffList(Array.isArray(results[1]?.users) ? results[1].users : []);
        setGroups([]);
        setStudents([]);
      } else if (isStaff) {
        setGroups((Array.isArray(results[1]?.groups) ? results[1].groups : []).filter((g) => g?.status === 'Verified'));
        setStudents(Array.isArray(results[2]?.users) ? results[2].users : []);
        setStaffList([]);
      }
    } catch (err) {
      addToast(err?.message || 'Failed to load meetings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isStaff, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Live Socket.IO sync on meeting schedule / reschedule / MOM lock
  useEffect(() => {
    if (!socket) return;
    const onMeetingUpdated = () => loadData();
    socket.on('meeting:updated', onMeetingUpdated);
    return () => socket.off('meeting:updated', onMeetingUpdated);
  }, [socket, loadData]);

  // Live pre-check conflict inside Schedule Meeting modal
  useEffect(() => {
    if (!scheduleOpen || !scheduleForm.scheduledAt) {
      setCreateConflict(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          scheduledAt: new Date(scheduleForm.scheduledAt).toISOString(),
          durationMinutes: String(scheduleForm.durationMinutes || 45),
        });
        const res = await api.get(`/meetings/check-conflict?${qs.toString()}`);
        if (!cancelled) setCreateConflict(res.hasConflict ? res.conflict : null);
      } catch (_err) {
        if (!cancelled) setCreateConflict(null);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scheduleOpen, scheduleForm.scheduledAt, scheduleForm.durationMinutes]);

  // Live pre-check conflict inside Host Reschedule modal
  useEffect(() => {
    if (!hostRescheduleTarget || !hostRescheduleForm.scheduledAt) {
      setRescheduleConflict(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          scheduledAt: new Date(hostRescheduleForm.scheduledAt).toISOString(),
          durationMinutes: String(hostRescheduleForm.durationMinutes || 45),
          excludeId: hostRescheduleTarget._id,
        });
        const res = await api.get(`/meetings/check-conflict?${qs.toString()}`);
        if (!cancelled) setRescheduleConflict(res.hasConflict ? res.conflict : null);
      } catch (_err) {
        if (!cancelled) setRescheduleConflict(null);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hostRescheduleTarget, hostRescheduleForm.scheduledAt, hostRescheduleForm.durationMinutes]);

  function openScheduleModal() {
    const defaultSubject = isStaff ? (user?.subjects?.[0] || '') : 'Academic Governance';
    setCreateConflict(null);
    setScheduleForm({
      title: '',
      agenda: '',
      subject: defaultSubject,
      scheduledAt: toLocalDateTimeInput(null, 86400000),
      durationMinutes: 45,
      venueOrLink: `https://meet.portal.edu/${isAdmin ? 'faculty' : 'class'}-${Math.random().toString(36).slice(2, 7)}`,
      targetGroupIds: [],
      attendeeIds: [],
    });
    setScheduleOpen(true);
  }

  function openHostRescheduleModal(meeting) {
    setRescheduleConflict(null);
    setHostRescheduleTarget(meeting);
    setHostRescheduleForm({
      scheduledAt: toLocalDateTimeInput(meeting.scheduledAt),
      durationMinutes: meeting.durationMinutes || 45,
      venueOrLink: meeting.venueOrLink || '',
      note: '',
    });
  }

  function generateInviteLink(setter) {
    const code = Math.random().toString(36).slice(2, 8);
    setter((prev) => ({
      ...prev,
      venueOrLink: `https://meet.portal.edu/${code}`,
    }));
  }

  async function handleSchedule(e) {
    e.preventDefault();
    try {
      await api.post('/meetings', {
        ...scheduleForm,
        scheduledAt: new Date(scheduleForm.scheduledAt).toISOString(),
      });
      addToast(
        isAdmin ? 'Admin ↔ Teacher meeting scheduled!' : 'Student meeting invitation dispatched!',
        'success'
      );
      setScheduleOpen(false);
      loadData();
    } catch (err) {
      if (err?.status === 409 && err?.data?.conflict) {
        setCreateConflict(err.data.conflict);
      }
      addToast(err?.message || 'Failed to schedule meeting.', 'error');
    }
  }

  async function handleHostRescheduleSubmit(e) {
    e.preventDefault();
    if (!hostRescheduleTarget) return;
    try {
      await api.put(`/meetings/${hostRescheduleTarget._id}/reschedule`, {
        scheduledAt: new Date(hostRescheduleForm.scheduledAt).toISOString(),
        durationMinutes: Number(hostRescheduleForm.durationMinutes),
        venueOrLink: hostRescheduleForm.venueOrLink,
        note: hostRescheduleForm.note,
      });
      addToast('Meeting rescheduled & attendees notified in real time!', 'success');
      setHostRescheduleTarget(null);
      loadData();
    } catch (err) {
      if (err?.status === 409 && err?.data?.conflict) {
        setRescheduleConflict(err.data.conflict);
      }
      addToast(err?.message || 'Failed to reschedule meeting.', 'error');
    }
  }

  async function handleRequestReschedule(e) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    try {
      await api.post(`/meetings/${rescheduleTarget._id}/rsvp`, {
        action: 'reschedule',
        proposedDateTime: new Date(proposedDateTime).toISOString(),
        reason: rescheduleReason,
      });
      addToast('Reschedule request sent to organizer.', 'info');
      setRescheduleTarget(null);
      setRescheduleReason('');
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to send reschedule request.', 'error');
    }
  }

  async function handleResolveReschedule(meetingId, requestId, action) {
    try {
      await api.patch(`/meetings/${meetingId}/reschedule/${requestId}`, {
        action,
        staffNote: action === 'approve' ? 'Reschedule approved and calendar updated.' : 'Original slot re-confirmed.',
      });
      addToast(action === 'approve' ? 'Meeting rescheduled & attendees notified.' : 'Original time re-confirmed.', 'success');
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to resolve reschedule.', 'error');
    }
  }

  function toggleScheduleField(field, id) {
    const arr = scheduleForm[field];
    setScheduleForm({
      ...scheduleForm,
      [field]: arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id],
    });
  }

  const baseList = isAdmin
    ? hostedMeetings
    : isStaff
    ? staffTab === 'hosted'
      ? hostedMeetings
      : adminMeetings
    : allMeetings;

  const displayedMeetings = selectedDate
    ? baseList.filter((m) => {
        const d = new Date(m.scheduledAt);
        return (
          d.getFullYear() === selectedDate.getFullYear() &&
          d.getMonth() === selectedDate.getMonth() &&
          d.getDate() === selectedDate.getDate()
        );
      })
    : baseList;

  const safeStaffList = Array.isArray(staffList) ? staffList : [];
  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeStudents = Array.isArray(students) ? students : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Meetings & Collaborative MOM</h2>
          <p className="page-header__desc">
            {isAdmin
              ? 'Schedule Admin ↔ Teacher meetings, mark Teacher attendance, reschedule slots, and lock official MOMs.'
              : isStaff
              ? 'Manage your hosted Student meetings separately from Admin-hosted faculty meetings.'
              : 'Join meetings hosted by your Teacher, request reschedule if needed, and view finalized MOM records.'}
          </p>
        </div>
        <div className="page-header__actions">
          {isStaffOrAdmin && (
            <button type="button" className="btn btn--primary" onClick={openScheduleModal}>
              <CalendarPlus size={15} /> {isAdmin ? 'Schedule Teacher Meeting' : 'Schedule Student Meeting'}
            </button>
          )}
        </div>
      </div>

      {/* Strict Separation Tabs for Staff: Hosted Student Meetings vs Admin Meetings */}
      {isStaff && (
        <div className="toolbar">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${staffTab === 'hosted' ? 'tab-btn--active' : ''}`}
              onClick={() => setStaffTab('hosted')}
            >
              Hosted Student Meetings ({hostedMeetings.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${staffTab === 'admin' ? 'tab-btn--active' : ''}`}
              onClick={() => setStaffTab('admin')}
            >
              Admin Meetings ({adminMeetings.length})
            </button>
          </div>
        </div>
      )}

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
                title="No meetings in this view"
                description={
                  selectedDate
                    ? 'Select another date or click "All Dates" on the calendar.'
                    : 'No meetings scheduled yet.'
                }
              />
            </div>
          ) : (
            displayedMeetings.map((meeting) => {
              const organizerId = meeting.organizer?._id || meeting.organizer;
              const isHost = organizerId === user?._id;
              const isAttendee = (meeting.attendees || []).some((a) => (a.user?._id || a.user) === user?._id);
              const presentCount = (meeting.attendees || []).filter(
                (a) => a.attendanceStatus === 'Present' || a.joined
              ).length;
              const pendingReschedules = (meeting.rescheduleRequests || []).filter((r) => r.status === 'Pending');
              const joinUrl = extractMeetingUrl(meeting.venueOrLink);
              const momLocked = Boolean(meeting.mom?.momLocked);

              return (
                <div key={meeting._id} className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                        <StatusPill status={momLocked ? 'Completed' : meeting.status} />
                        <span className="status-pill status-pill--slate">
                          {meeting.meetingType === 'ADMIN_STAFF' ? 'Admin ↔ Teacher' : 'Teacher ↔ Student'}
                        </span>
                        {meeting.subject && (
                          <span className="status-pill status-pill--indigo">
                            <BookOpen size={11} /> {meeting.subject}
                          </span>
                        )}
                        {momLocked && (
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
                        {meeting.durationMinutes} min • Host: {meeting.organizer?.name}
                      </div>
                    </div>
                  </div>

                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{meeting.agenda}</p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, fontSize: 12.5, color: 'var(--text-secondary)' }} className="tabular-nums">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MapPin size={14} color="#4f46e5" /> {meeting.venueOrLink}
                    </span>
                    {joinUrl && (
                      <a href={joinUrl} target="_blank" rel="noreferrer" className="btn btn--primary btn--sm">
                        <ExternalLink size={12} /> Join Meeting
                      </a>
                    )}
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Users size={14} color="#059669" /> {presentCount}/{meeting.attendees?.length || 0} Present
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
                            <strong>{reqItem.requestedBy?.name || 'You'}</strong> proposed{' '}
                            <span className="tabular-nums">{new Date(reqItem.proposedDateTime).toLocaleString()}</span> — "{reqItem.reason}"
                          </div>
                          {isHost && (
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

                  {/* Footer Actions: Strictly role & host separated */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {/* Attendee Actions: ONLY Join Meeting (above) + Request Reschedule (NO Confirm Attendance) */}
                      {!isHost && isAttendee && !momLocked && (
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
                      )}

                      {/* Host Actions: Reschedule anytime */}
                      {isHost && !momLocked && (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => openHostRescheduleModal(meeting)}
                        >
                          <CalendarClock size={13} /> Reschedule
                        </button>
                      )}
                    </div>

                    {/* MOM Visibility Gate */}
                    {isHost ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setMomMeeting(meeting)}
                      >
                        <FileSpreadsheet size={14} color="#4f46e5" />
                        <span>{momLocked ? 'View / Unlock MOM' : 'Manage Attendance & MOM'}</span>
                      </button>
                    ) : momLocked ? (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setMomMeeting(meeting)}
                      >
                        <FileSpreadsheet size={14} color="#059669" />
                        <span>View Locked MOM</span>
                      </button>
                    ) : (
                      <span className="status-pill status-pill--slate" style={{ fontSize: 11.5 }}>
                        <Lock size={11} /> MOM will be visible once finalized and locked by the organizer.
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <InteractiveCalendar
            meetings={allMeetings}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 8 }}>Meeting Governance</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>1. Global Conflict Engine prevents overlapping time slots across all Admin & Teacher meetings.</div>
              <div>2. Attendance (`Present`/`Absent`) and MOM edits are controlled exclusively by the meeting host.</div>
              <div>3. Hosts type <strong>done</strong> to lock MOM (publishing read-only to attendees) and <strong>edit</strong> to unlock.</div>
            </div>
          </div>
        </div>
      </div>

      {/* Host Create Meeting Modal with Live Conflict Banner */}
      <AnimatedModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        wide
        title={isAdmin ? 'Schedule Admin ↔ Teacher Meeting' : 'Schedule Teacher ↔ Student Meeting'}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setScheduleOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="schedule-meeting-form"
              className="btn btn--primary"
              disabled={Boolean(createConflict)}
            >
              {isAdmin ? 'Schedule Teacher Meeting' : 'Send Meeting Invitation'}
            </button>
          </>
        }
      >
        <form id="schedule-meeting-form" onSubmit={handleSchedule} className="form-grid">
          {createConflict && (
            <div
              className="form-field form-field--full"
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--rose-bg)',
                border: '1px solid var(--rose-border)',
                color: 'var(--rose-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} />
              <span>
                Time slot is taken ({formatConflictRange(createConflict)}). Please choose another time.
              </span>
            </div>
          )}

          <div className="form-field form-field--full">
            <label className="form-label">Meeting Title *</label>
            <input
              className="input"
              required
              value={scheduleForm.title}
              onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
              placeholder={isAdmin ? 'e.g. Faculty Rubric & Cohort Review' : 'e.g. Distributed Systems Project Sync'}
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
          {isStaff && (
            <div className="form-field form-field--full">
              <label className="form-label">Subject Context</label>
              <input
                className="input"
                value={scheduleForm.subject}
                onChange={(e) => setScheduleForm({ ...scheduleForm, subject: e.target.value })}
                placeholder="e.g. Distributed Systems"
              />
            </div>
          )}
          <div className="form-field form-field--full">
            <label className="form-label">
              <span>Meeting Invitation Link / Venue *</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => generateInviteLink(setScheduleForm)}>
                <Wand2 size={12} /> Generate Link
              </button>
            </label>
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

          {isAdmin ? (
            <div className="form-field form-field--full">
              <label className="form-label">
                <span>Invite Staff / Teachers Only ({scheduleForm.attendeeIds.length} selected) *</span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() =>
                    setScheduleForm({
                      ...scheduleForm,
                      attendeeIds:
                        scheduleForm.attendeeIds.length === safeStaffList.length
                          ? []
                          : safeStaffList.map((s) => s._id),
                    })
                  }
                >
                  {scheduleForm.attendeeIds.length === safeStaffList.length ? 'Clear All' : 'Select All Staff'}
                </button>
              </label>
              <div style={{ maxHeight: 140, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {safeStaffList.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    className={`btn btn--sm ${scheduleForm.attendeeIds.includes(s._id) ? 'btn--primary' : 'btn--secondary'}`}
                    onClick={() => toggleScheduleField('attendeeIds', s._id)}
                  >
                    {s.name} ({s.department})
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="form-field form-field--full">
                <label className="form-label">Invite Your Project Groups ({scheduleForm.targetGroupIds.length} selected)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {safeGroups.map((g) => (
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
                  {safeStudents.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      className={`btn btn--sm ${scheduleForm.attendeeIds.includes(s._id) ? 'btn--primary' : 'btn--secondary'}`}
                      onClick={() => toggleScheduleField('attendeeIds', s._id)}
                    >
                      {s.name} ({s.rollNumber || s.batch})
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </form>
      </AnimatedModal>

      {/* Host Reschedule Modal with Live Conflict Banner */}
      <AnimatedModal
        open={Boolean(hostRescheduleTarget)}
        onClose={() => setHostRescheduleTarget(null)}
        title={`Reschedule Meeting — ${hostRescheduleTarget?.title || ''}`}
        subtitle="Updates the schedule and notifies all invited attendees in real time"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setHostRescheduleTarget(null)}>
              Cancel
            </button>
            <button
              type="submit"
              form="host-reschedule-form"
              className="btn btn--primary"
              disabled={Boolean(rescheduleConflict)}
            >
              Update Schedule & Notify
            </button>
          </>
        }
      >
        <form id="host-reschedule-form" onSubmit={handleHostRescheduleSubmit} className="form-grid">
          {rescheduleConflict && (
            <div
              className="form-field form-field--full"
              style={{
                padding: '10px 14px',
                borderRadius: 10,
                background: 'var(--rose-bg)',
                border: '1px solid var(--rose-border)',
                color: 'var(--rose-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <AlertTriangle size={16} />
              <span>
                Time slot is taken ({formatConflictRange(rescheduleConflict)}). Please choose another time.
              </span>
            </div>
          )}

          <div className="form-field">
            <label className="form-label">New Date & Time *</label>
            <input
              type="datetime-local"
              className="input"
              required
              value={hostRescheduleForm.scheduledAt}
              onChange={(e) => setHostRescheduleForm({ ...hostRescheduleForm, scheduledAt: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Duration (Minutes)</label>
            <input
              type="number"
              className="input"
              min={10}
              max={240}
              value={hostRescheduleForm.durationMinutes}
              onChange={(e) => setHostRescheduleForm({ ...hostRescheduleForm, durationMinutes: e.target.value })}
            />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">
              <span>Meeting Link / Venue</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => generateInviteLink(setHostRescheduleForm)}>
                <Wand2 size={12} /> Generate New Link
              </button>
            </label>
            <input
              className="input"
              required
              value={hostRescheduleForm.venueOrLink}
              onChange={(e) => setHostRescheduleForm({ ...hostRescheduleForm, venueOrLink: e.target.value })}
            />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Reschedule Note (Optional)</label>
            <input
              className="input"
              placeholder="e.g. Moved to accommodate exam schedule"
              value={hostRescheduleForm.note}
              onChange={(e) => setHostRescheduleForm({ ...hostRescheduleForm, note: e.target.value })}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Attendee Request Reschedule Modal */}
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
              placeholder="e.g. Conflict with scheduled lecture or lab..."
              value={rescheduleReason}
              onChange={(e) => setRescheduleReason(e.target.value)}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Shared MOM Workspace Modal */}
      <MomWorkspaceModal
        open={Boolean(momMeeting)}
        onClose={() => setMomMeeting(null)}
        meeting={momMeeting}
        onUpdated={(updated) => {
          setMomMeeting(updated);
          loadData();
        }}
      />
    </div>
  );
}
