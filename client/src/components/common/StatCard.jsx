import { useEffect, useState } from 'react';
import gsap from 'gsap';

export function StatCard({ label, value, suffix = '', foot, icon: Icon, accent = '#4f46e5', accentBg = '#eef2ff' }) {
  const safeTarget = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const obj = { val: 0 };
    const tween = gsap.to(obj, {
      val: safeTarget,
      duration: 0.75,
      ease: 'power2.out',
      onUpdate: () => {
        setDisplayValue(Math.round(obj.val));
      },
    });
    return () => tween.kill();
  }, [safeTarget]);

  return (
    <div className="stat-card gsap-stagger-card">
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        {Icon && (
          <div className="stat-card__icon" style={{ background: accentBg, color: accent }}>
            <Icon size={18} />
          </div>
        )}
      </div>
      <div className="stat-card__value tabular-nums">
        {`${displayValue}${suffix ?? ''}`}
      </div>
      {foot && <div className="stat-card__foot">{foot}</div>}
    </div>
  );
}
