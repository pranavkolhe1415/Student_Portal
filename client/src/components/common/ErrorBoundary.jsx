import { Component } from 'react';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary]', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  handleResetToLogin = () => {
    localStorage.removeItem('spd_token');
    this.setState({ hasError: false, errorMessage: '' });
    window.location.href = '/login';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: 'var(--bg-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div className="card" style={{ maxWidth: 480, width: '100%', padding: 28, textAlign: 'center' }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                background: 'var(--rose-bg)',
                color: 'var(--rose-text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px',
              }}
            >
              <AlertTriangle size={24} />
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-main)' }}>
              Something went wrong rendering this view
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 8 }}>
              {this.state.errorMessage}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 20 }}>
              <button type="button" className="btn btn--secondary" onClick={this.handleResetToLogin}>
                <LogOut size={14} /> Return to Login
              </button>
              <button type="button" className="btn btn--primary" onClick={this.handleReload}>
                <RefreshCw size={14} /> Reload Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
