import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { post } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const inputStyle = {
  width: '100%',
  padding: '12px 14px',
  borderRadius: '10px',
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text-primary)',
  font: 'inherit',
};

export default function AdminLogin() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const response = await post('/auth/admin-login', { email, password });
      login(response.user, response.token);
      showToast('Administrator signed in.', 'success');
      navigate('/admin', { replace: true });
    } catch (error) {
      showToast(error.message || 'Unable to sign in as administrator.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main style={{ minHeight: 'calc(100vh - 80px)', display: 'grid', placeItems: 'center', padding: '32px 0' }}>
      <section className="sandbox admin-login-card">
        <div className="admin-eyebrow">NUTRIGUARD CONTROL CENTER</div>
        <h2>Administrator Sign In</h2>
        <p className="sandbox-subtitle">Use your administrator account to manage NutriGuard users.</p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="admin-email">Email</label>
            <input id="admin-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} style={inputStyle} required autoComplete="username" />
          </div>
          <div className="form-group">
            <label htmlFor="admin-password">Password</label>
            <input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} style={inputStyle} required autoComplete="current-password" />
          </div>
          <button className="btn-generate" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In as Admin'}
          </button>
        </form>
        <button type="button" className="btn btn-outline" style={{ width: '100%', marginTop: '12px' }} onClick={() => navigate('/login')}>
          Back to user sign in
        </button>
      </section>
    </main>
  );
}
