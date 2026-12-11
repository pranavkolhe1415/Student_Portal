import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function InteractiveCalendar({ meetings = [], selectedDate, onSelectDate }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const eventDayKeys = useMemo(() => {
    const map = new Set();
    meetings.forEach((m) => {
      const d = new Date(m.scheduledAt);
      map.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    });
    return map;
  }, [meetings]);

  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDayOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const selectedKey = selectedDate
    ? `${selectedDate.getFullYear()}-${selectedDate.getMonth()}-${selectedDate.getDate()}`
    : null;

  return (
    <div className="card calendar-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>
          {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {selectedDate && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onSelectDate(null)}
            >
              All Dates
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30 }}
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30 }}
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="calendar-grid">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
          <div key={w} className="calendar-weekday">
            {w}
          </div>
        ))}
        {cells.map((day, idx) => {
          if (!day) return <div key={`e-${idx}`} className="calendar-day calendar-day--empty" />;
          const key = `${year}-${month}-${day}`;
          const hasMeeting = eventDayKeys.has(key);
          const isSelected = selectedKey === key;

          return (
            <button
              key={key}
              type="button"
              className={`calendar-day ${isSelected ? 'calendar-day--selected' : ''}`}
              onClick={() => onSelectDate(isSelected ? null : new Date(year, month, day))}
            >
              <span>{day}</span>
              {hasMeeting && <span className="calendar-dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
