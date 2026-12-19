import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, ClipboardList, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { EmptyState } from '../components/common/EmptyState';

export function TodoPage() {
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [bucketTab, setBucketTab] = useState('Assigned');
  const [classroomFilter, setClassroomFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const loadTodo = useCallback(async () => {
    setLoading(true);
    try {
      const qs = classroomFilter !== 'All' ? `?classroomId=${classroomFilter}` : '';
      const data = await api.get(`/classrooms/todo/list${qs}`);
      setItems(Array.isArray(data?.items) ? data.items : []);
      setClassrooms(Array.isArray(data?.classrooms) ? data.classrooms : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load To-Do list.', 'error');
    } finally {
      setLoading(false);
    }
  }, [classroomFilter, addToast]);

  useEffect(() => {
    loadTodo();
  }, [loadTodo]);

  const counts = useMemo(
    () => ({
      Assigned: items.filter((i) => i.todoBucket === 'Assigned').length,
      Missing: items.filter((i) => i.todoBucket === 'Missing').length,
      Done: items.filter((i) => i.todoBucket === 'Done').length,
    }),
    [items]
  );

  const visibleItems = useMemo(
    () => items.filter((i) => i.todoBucket === bucketTab),
    [items, bucketTab]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">To-Do</h2>
          <p className="page-header__desc">
            Track upcoming, missing, and completed assignments across all your enrolled classrooms.
          </p>
        </div>
        <div className="page-header__actions">
          <select
            className="select"
            style={{ width: 240 }}
            value={classroomFilter}
            onChange={(e) => setClassroomFilter(e.target.value)}
          >
            <option value="All">All classes</option>
            {classrooms.map((c) => (
              <option key={c._id} value={c._id}>
                {c.subjectName} ({c.section})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          {['Assigned', 'Missing', 'Done'].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${bucketTab === tab ? 'tab-btn--active' : ''}`}
              onClick={() => setBucketTab(tab)}
            >
              {tab} ({counts[tab]})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CheckSquare}
            title={`No ${bucketTab.toLowerCase()} assignments`}
            description="Select another tab or join a classroom to see assignments."
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleItems.map(({ assessment, submission, status }) => (
            <div
              key={assessment._id}
              className="card card--interactive"
              style={{
                padding: 18,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <ClipboardList size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{assessment.title}</span>
                    <StatusPill
                      status={
                        status === 'Turned In'
                          ? 'Submitted'
                          : status === 'Graded'
                          ? 'Evaluated'
                          : status === 'Missing'
                          ? 'Overdue'
                          : 'Pending'
                      }
                      label={status}
                    />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {assessment.classroom?.subjectName} ({assessment.classroom?.section}) • {assessment.teacher?.name}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12, color: status === 'Missing' ? 'var(--rose-text)' : 'var(--text-muted)', marginTop: 4 }}>
                    Due: {new Date(assessment.dueDate).toLocaleString()} • {assessment.maxPoints} pts
                    {submission?.marks !== null && submission?.marks !== undefined && ` • Grade: ${submission.marks}/${assessment.maxPoints}`}
                  </div>
                </div>
              </div>

              <Link to={`/assessments/${assessment._id}`} className="btn btn--primary btn--sm">
                <span>Open</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
