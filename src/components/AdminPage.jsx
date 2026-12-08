import { useCallback, useEffect, useState } from 'react';
import { del, get, put } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const formatDate = (value) => value ? new Date(value).toLocaleDateString() : '—';
const display = (value) => value === null || value === undefined || value === '' ? '—' : String(value);

function UserDetails({ user, onClose, onSaved }) {
  const [preferences, setPreferences] = useState({
    goal: user?.preferences?.goal || '',
    diet_type: user?.preferences?.diet_type || '',
    daily_budget: user?.preferences?.daily_budget || '',
    calorie_target: user?.preferences?.calorie_target || '',
    meal_timings: user?.preferences?.meal_timings || { breakfast: '08:00', lunch: '13:00', dinner: '19:00' },
  });
  const [saving, setSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    setPreferences({
      goal: user?.preferences?.goal || '',
      diet_type: user?.preferences?.diet_type || '',
      daily_budget: user?.preferences?.daily_budget || '',
      calorie_target: user?.preferences?.calorie_target || '',
      meal_timings: user?.preferences?.meal_timings || { breakfast: '08:00', lunch: '13:00', dinner: '19:00' },
    });
  }, [user]);

  if (!user) return null;

  const updatePreference = (event) => setPreferences((current) => ({ ...current, [event.target.name]: event.target.value }));
  const updateMealTime = (event) => setPreferences((current) => ({ ...current, meal_timings: { ...current.meal_timings, [event.target.name]: event.target.value } }));
  const savePreferences = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await put(`/admin/users/${encodeURIComponent(user.id)}/preferences`, preferences);
      onSaved({ ...user, preferences: response.preferences });
      showToast('User preferences updated.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to update preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="user-details-title">
        <div className="admin-modal-header">
          <div>
            <div className="admin-eyebrow">USER PROFILE</div>
            <h3 id="user-details-title">{display(user.name)}</h3>
          </div>
          <button className="admin-icon-button" type="button" onClick={onClose} aria-label="Close user profile">×</button>
        </div>
        <div className="admin-profile-grid">
          <div className="admin-profile-section">
            <h4>Personal information</h4>
            <dl className="admin-details-list">
              <div><dt>Email</dt><dd>{display(user.email)}</dd></div>
              <div><dt>Phone</dt><dd>{display(user.phone)}</dd></div>
              <div><dt>Country</dt><dd>{display(user.country)}</dd></div>
              <div><dt>Age</dt><dd>{display(user.age)}</dd></div>
              <div><dt>Joined</dt><dd>{formatDate(user.createdAt)}</dd></div>
              <div><dt>Verification</dt><dd>{user.isVerified ? 'Verified' : 'Not verified'}</dd></div>
            </dl>
          </div>
          <div className="admin-profile-section">
            <h4>Health & preferences</h4>
            {user.medicalProfile ? (
              <dl className="admin-details-list">
                <div><dt>Height</dt><dd>{display(user.medicalProfile.height_cm)} cm</dd></div>
                <div><dt>Weight</dt><dd>{display(user.medicalProfile.weight_kg)} kg</dd></div>
                <div><dt>Occupation</dt><dd>{display(user.medicalProfile.occupation)}</dd></div>
                <div><dt>Lifestyle</dt><dd>{display(user.medicalProfile.lifestyle)}</dd></div>
                <div><dt>Conditions</dt><dd>{display(user.medicalProfile.diseases)}</dd></div>
                <div><dt>Blood pressure</dt><dd>{display(user.medicalProfile.bp_status)}</dd></div>
                <div><dt>Diabetes</dt><dd>{user.medicalProfile.has_diabetes ? 'Yes' : 'No'}</dd></div>
                <div><dt>Workout</dt><dd>{display(user.medicalProfile.workout_routine)}</dd></div>
                <div><dt>Yoga</dt><dd>{display(user.medicalProfile.yoga_practice)}</dd></div>
              </dl>
            ) : <p className="admin-empty">No health profile has been saved.</p>}
            <form className="admin-preferences-form" onSubmit={savePreferences}>
              <strong>Editable nutrition preferences</strong>
              <label>Goal<select name="goal" value={preferences.goal} onChange={updatePreference} required><option value="">Select a goal</option><option value="weight-loss">Weight loss</option><option value="muscle-gain">Muscle gain</option><option value="maintain">Maintain</option></select></label>
              <label>Diet type<select name="diet_type" value={preferences.diet_type} onChange={updatePreference} required><option value="">Select a diet</option><option value="balanced">Balanced</option><option value="vegetarian">Vegetarian</option><option value="vegan">Vegan</option><option value="high-protein">High protein</option></select></label>
              <div className="admin-preference-inputs"><label>Daily budget<input name="daily_budget" type="number" min="0" step="0.01" value={preferences.daily_budget} onChange={updatePreference} required /></label><label>Calories<input name="calorie_target" type="number" min="1" value={preferences.calorie_target} onChange={updatePreference} required /></label></div>
              <div className="admin-preference-inputs"><label>Breakfast<input name="breakfast" type="time" value={preferences.meal_timings.breakfast || ''} onChange={updateMealTime} required /></label><label>Lunch<input name="lunch" type="time" value={preferences.meal_timings.lunch || ''} onChange={updateMealTime} required /></label><label>Dinner<input name="dinner" type="time" value={preferences.meal_timings.dinner || ''} onChange={updateMealTime} required /></label></div>
              <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save preferences'}</button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function AdminPage() {
  const { logout } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);

  const updateSelectedUser = (updatedUser) => {
    setSelectedUser(updatedUser);
    setUsers((current) => current.map((user) => user.id === updatedUser.id ? updatedUser : user));
  };
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await get('/admin/users');
      setUsers(response.users || []);
    } catch (error) {
      showToast(error.message || 'Unable to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleViewProfile = async (user) => {
    setLoadingDetails(true);
    try {
      const response = await get(`/admin/users/${encodeURIComponent(user.id)}`);
      setSelectedUser(response.user);
    } catch (error) {
      showToast(error.message || 'Unable to load the user profile.', 'error');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleDelete = async (user) => {
    if (!window.confirm(`Delete the account for ${user.email}? This cannot be undone.`)) return;
    setDeletingId(user.id);
    try {
      await del(`/admin/users/${encodeURIComponent(user.id)}`);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      if (selectedUser?.id === user.id) setSelectedUser(null);
      showToast('User deleted successfully.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to delete user.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className="view-header admin-page-header">
        <div>
          <div className="admin-eyebrow">NUTRIGUARD ADMIN</div>
          <h2 className="view-title">User Directory</h2>
          <p className="view-subtitle">Review registered accounts and their health information.</p>
        </div>
        <div className="admin-header-actions">
          <span className="admin-count">{users.length} {users.length === 1 ? 'user' : 'users'}</span>
          <button className="btn btn-outline" type="button" onClick={loadUsers} disabled={loading}>Refresh</button>
          <button className="btn btn-outline" type="button" onClick={logout}>Log Out</button>
        </div>
      </div>
      <div className="admin-table-card">
        {loading ? <div className="admin-state">Loading registered users...</div> : users.length === 0 ? <div className="admin-state">No registered users found.</div> : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>User</th><th>Contact</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td><div className="admin-user-cell"><span className="admin-avatar">{(user.name || user.email || '?').charAt(0).toUpperCase()}</span><span><strong>{display(user.name)}</strong><small>{user.id}</small></span></div></td>
                    <td><span>{display(user.email)}</span><small>{display(user.phone)}</small></td>
                    <td>{formatDate(user.createdAt)}</td>
                    <td><span className={`admin-status ${user.isVerified ? 'verified' : 'pending'}`}>{user.isVerified ? 'Verified' : 'Pending'}</span></td>
                    <td><div className="admin-actions"><button className="btn btn-outline admin-action-button" type="button" onClick={() => handleViewProfile(user)} disabled={loadingDetails}>{loadingDetails ? 'Loading...' : 'View profile'}</button><button className="btn admin-delete-button" type="button" disabled={deletingId === user.id} onClick={() => handleDelete(user)}>{deletingId === user.id ? 'Deleting...' : 'Delete'}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <UserDetails user={selectedUser} onClose={() => setSelectedUser(null)} onSaved={updateSelectedUser} />
    </>
  );
}
