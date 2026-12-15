import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { GraduationCap, ShieldCheck, ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@portal.edu', password: 'Password@123', label: 'Dr. Vance' },
  { role: 'Staff', email: 'julian.mercer@portal.edu', password: 'Password@123', label: 'Prof. Mercer' },
  { role: 'Student', email: 'student@portal.edu', password: 'Password@123', label: 'Aarav (CS)' },
];

export function LoginPage() {
  const { login, user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const heroRef = useRef(null);

  const [email, setEmail] = useState('admin@portal.edu');
  const [password, setPassword] = useState('Password@123');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (!heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-login-item', {
        y: 18,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const loggedUser = await login(email, password);
      addToast(`Signed in as ${loggedUser.name} (${loggedUser.role})`, 'success');
      navigate('/', { replace: true });
    } catch (err) {
      addToast(err.message || 'Authentication failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page" ref={heroRef}>
      <section className="login-hero">
        <div className="login-hero__glow" />
        <div className="gsap-login-item" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <GraduationCap size={22} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>Student Portal Development</div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>Enterprise Academic & Project Collaboration</div>
          </div>
        </div>

        <div style={{ maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            className="gsap-login-item"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 12px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.14)',
              width: 'fit-content',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <Sparkles size={14} /> Unified Governance • RBAC • Collaborative MOM
          </div>

          <h2 className="gsap-login-item" style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.03em' }}>
            One cohesive workspace for faculty, mentors, and student teams.
          </h2>

          <p className="gsap-login-item" style={{ fontSize: 15, opacity: 0.88, lineHeight: 1.6 }}>
            Verify project cohorts, manage dual-path problem statements, enforce strict reason-locked grading, and archive
            finalized meeting minutes.
          </p>

          <div className="gsap-login-item" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
            {[
              'Self-organized student grouping with Faculty Verification Engine',
              'Versioned drag-and-drop deliverables & live submission ratios',
              'Iterative meeting reschedule loop & locked collaborative MOM',
            ].map((item) => (
              <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, opacity: 0.94 }}>
                <CheckCircle2 size={16} color="#a5b4fc" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="gsap-login-item" style={{ fontSize: 12, opacity: 0.72 }}>
          JWT Authenticated • Role-Based Access Control • Local / S3 Storage Ready
        </div>
      </section>

      <section className="login-form-wrap">
        <div className="login-card gsap-login-item">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--primary)', fontWeight: 700, fontSize: 12.5 }}>
            <ShieldCheck size={16} /> UNIFIED PORTAL SIGN-IN
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.025em', marginTop: 8 }}>Welcome back</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            Sign in with your institutional email. Your role workspace loads automatically.
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 22 }}>
            <div className="form-field">
              <label className="form-label">Institutional Email</label>
              <input
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@portal.edu"
              />
            </div>

            <div className="form-field">
              <label className="form-label">Password</label>
              <input
                type="password"
                required
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <button type="submit" className="btn btn--primary" style={{ width: '100%', padding: '11px 16px' }} disabled={submitting}>
              <span>{submitting ? 'Authenticating...' : 'Sign In to Workspace'}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
              Quick Demo Credentials (Password: Password@123)
            </div>
            <div className="demo-pill-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  className="demo-pill"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--primary)' }}>{acc.role}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{acc.label}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
