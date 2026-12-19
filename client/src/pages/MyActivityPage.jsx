
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ClipboardList,
  FolderCheck,
  CalendarClock,
  ArrowRight,
  RefreshCw,
  Clock3,
  CalendarDays,
} from 'lucide-react';

import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { EmptyState } from '../components/common/EmptyState';

const STATUS_FILTERS = [
  'All',
  'Upcoming',
  'Overdue',
  'Completed',
];

const TYPE_FILTERS = [
  'All',
  'Assessment',
  'Submission',
  'Meeting',
];

const TYPE_CONFIG = {
  Assessment: {
    icon: ClipboardList,
    label: 'Assessment',
  },
  Submission: {
    icon: FolderCheck,
    label: 'Project Submission',
  },
  Meeting: {
    icon: CalendarClock,
    label: 'Meeting',
  },
};

function formatDate(value) {
  if (!value) return 'Date unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getDateGroup(value) {
  if (!value) return 'Other activity';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Other activity';
  }

  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getDisplayDate(item) {
  if (item.type === 'Meeting') {
    return item.deadline || item.activityAt;
  }

  return item.status === 'Completed'
    ? item.activityAt
    : item.deadline || item.activityAt;
}

function getDateLabel(item) {
  if (item.type === 'Meeting') {
    return 'Scheduled';
  }

  return item.status === 'Completed'
    ? 'Activity date'
    : 'Due date';
}

function ActivityCard({ item }) {
  const config = TYPE_CONFIG[item.type] || {
    icon: Activity,
    label: item.type,
  };

  const Icon = config.icon;

  return (
    <article
      className="card card--interactive"
      style={{
        padding: 18,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
        flexWrap: 'wrap',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 13,
          minWidth: 0,
          flex: 1,
        }}
      >
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 11,
            background: 'var(--primary-soft)',
            color: 'var(--primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Icon size={19} />
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 9,
              flexWrap: 'wrap',
            }}
          >
            <strong style={{ fontSize: 14.5 }}>
              {item.title}
            </strong>

            <StatusPill status={item.status} />
          </div>

          <div
            style={{
              color: 'var(--text-secondary)',
              fontSize: 12.5,
              marginTop: 5,
            }}
          >
            {config.label}
            {item.metadata?.subject
              ? ` · ${item.metadata.subject}`
              : ''}
            {item.metadata?.groupName
              ? ` · ${item.metadata.groupName}`
              : ''}
          </div>

          <div
            className="tabular-nums"
            style={{
              color: 'var(--text-muted)',
              fontSize: 12,
              marginTop: 7,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Clock3 size={13} />
            <span>
              {getDateLabel(item)}: {formatDate(
                getDisplayDate(item)
              )}
            </span>
          </div>
        </div>
      </div>

      <Link
        to={item.link}
        className="btn btn--primary btn--sm"
      >
        <span>Open</span>
        <ArrowRight size={13} />
      </Link>
    </article>
  );
}

export function MyActivityPage() {
  const { addToast } = useToast();

  const [items, setItems] = useState([]);
  const [status, setStatus] = useState('All');
  const [type, setType] = useState('All');
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);

  const loadTimeline = useCallback(
    async ({ append = false, cursor = null } = {}) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setError(false);
      }

      try {
        const params = new URLSearchParams({
          status,
          type,
          limit: '20',
        });

        if (cursor) {
          params.set('cursor', cursor);
        }

        const data = await api.get(
          `/student/timeline?${params.toString()}`
        );

        const newItems = Array.isArray(data?.items)
          ? data.items
          : [];

        setItems((previous) =>
          append ? [...previous, ...newItems] : newItems
        );

        setHasMore(Boolean(data?.hasMore));
        setNextCursor(data?.nextCursor || null);
      } catch (err) {
        if (!append) {
          setItems([]);
          setError(true);
        }

        addToast(
          err?.message || 'Failed to load student activities.',
          'error'
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [status, type, addToast]
  );

  useEffect(() => {
    loadTimeline();
  }, [loadTimeline]);

  const groupedItems = items.reduce((groups, item) => {
    const groupName = getDateGroup(
      getDisplayDate(item)
    );

    if (!groups[groupName]) {
      groups[groupName] = [];
    }

    groups[groupName].push(item);

    return groups;
  }, {});

  const handleStatusChange = (value) => {
    setStatus(value);
  };

  const handleTypeChange = (event) => {
    setType(event.target.value);
  };

  const handleLoadMore = () => {
    if (!nextCursor || loadingMore) return;

    loadTimeline({
      append: true,
      cursor: nextCursor,
    });
  };

  const handleRetry = () => {
    loadTimeline();
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      <div className="page-header">
        <div>
          <h2 className="page-header__title">
            My Activity
          </h2>

          <p className="page-header__desc">
            View your assessments, project submissions,
            and meetings in one place.
          </p>
        </div>

        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleRetry}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              className={`tab-btn ${
                status === filter ? 'tab-btn--active' : ''
              }`}
              onClick={() => handleStatusChange(filter)}
              aria-pressed={status === filter}
            >
              {filter}
            </button>
          ))}
        </div>

        <select
          className="select"
          value={type}
          onChange={handleTypeChange}
          aria-label="Filter activity type"
          style={{ minWidth: 170 }}
        >
          {TYPE_FILTERS.map((filter) => (
            <option key={filter} value={filter}>
              {filter === 'All' ? 'All activity types' : filter}
            </option>
          ))}
        </select>
      </div>

      {!loading && !error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            color: 'var(--text-muted)',
            fontSize: 12.5,
          }}
        >
          <CalendarDays size={14} />
          {items.length} activities shown
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
          <div className="skeleton-line" style={{ marginTop: 15 }} />
          <div className="skeleton-line" style={{ marginTop: 15 }} />
        </div>
      ) : error ? (
        <div className="card" style={{ padding: 24 }}>
          <EmptyState
            icon={Activity}
            title="Unable to load activities"
            description="Please try refreshing your activity timeline."
          />

          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={handleRetry}
            >
              Try again
            </button>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Activity}
            title="No activities found"
            description="There are no activities matching these filters. Try selecting another filter."
          />
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 22,
          }}
        >
          {Object.entries(groupedItems).map(
            ([date, dateItems]) => (
              <section
                key={date}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 11,
                }}
              >
                <h3
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    margin: 0,
                  }}
                >
                  {date}
                </h3>

                {dateItems.map((item) => (
                  <ActivityCard
                    key={item.id}
                    item={item}
                  />
                ))}
              </section>
            )
          )}

          {hasMore && (
            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? 'Loading...' : 'Load more activities'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
