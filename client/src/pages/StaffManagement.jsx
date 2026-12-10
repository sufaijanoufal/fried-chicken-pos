
import { useEffect, useState } from "react";
import "../css/staff.css";
import { apiFetch } from "../utils/api";

export default function StaffManagement() {
  const [staff, setStaff] = useState([]);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");



  const loadStaff = async () => {
    setError("");
    setLoading(true);

    try {
     const data = await apiFetch("/users/staff");
      setStaff(data.staff || data.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

useEffect(() => {
  const timer = setTimeout(() => {
    loadStaff();
  }, 0);

  return () => clearTimeout(timer);
}, []);
  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);

    try {
     await apiFetch("/users/staff", {
  method: "POST",
  body: JSON.stringify({
    name: name.trim(),
    username: username.trim(),
    password,
  }),
});

      setName("");
      setUsername("");
      setPassword("");
      setShowPassword(false);
      setShowCreateForm(false);
      setMessage("Billing staff account created successfully.");

      await loadStaff();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user) => {
    const action = user.isActive ? "disable" : "enable";

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${user.name}'s account?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setUpdatingId(user._id);

    try {
     await apiFetch(`/users/staff/${user._id}/status`, {
  method: "PATCH",
  body: JSON.stringify({ isActive: !user.isActive }),
});

      setMessage(
        `${user.name} has been ${user.isActive ? "disabled" : "enabled"}.`
      );

      await loadStaff();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId("");
    }
  };

  const filteredStaff = staff.filter((user) => {
    const search = searchTerm.trim().toLowerCase();

    return (
      (user.name || "").toLowerCase().includes(search) ||
      (user.username || "").toLowerCase().includes(search)
    );
  });

  const activeCount = staff.filter((user) => user.isActive).length;
  const disabledCount = staff.length - activeCount;

  return (
    <main className="staff-page">
      <header className="staff-page-header">
        <div>
          <p className="staff-eyebrow">TEAM ADMINISTRATION</p>
          <h1>Staff Management</h1>
          <p className="staff-page-description">
            Manage billing staff accounts and access to the POS.
          </p>
        </div>

        <button
          type="button"
          className="staff-primary-button"
          onClick={() => {
            setError("");
            setMessage("");
            setShowCreateForm((current) => !current);
          }}
        >
          <span aria-hidden="true">{showCreateForm ? "−" : "+"}</span>
          {showCreateForm ? "Close Form" : "Add Staff"}
        </button>
      </header>

      {error && (
        <div className="staff-alert staff-alert-error" role="alert">
          <strong>Unable to complete action</strong>
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="staff-alert staff-alert-success" role="status">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage("")}
            aria-label="Dismiss message"
          >
            ×
          </button>
        </div>
      )}

      <section className="staff-summary-grid">
        <article className="staff-summary-card">
          <div>
            <p>Total staff</p>
            <strong>{staff.length}</strong>
          </div>
          <span className="staff-summary-icon staff-icon-neutral">♙</span>
        </article>

        <article className="staff-summary-card">
          <div>
            <p>Active accounts</p>
            <strong>{activeCount}</strong>
          </div>
          <span className="staff-summary-icon staff-icon-active">✓</span>
        </article>

        <article className="staff-summary-card">
          <div>
            <p>Disabled accounts</p>
            <strong>{disabledCount}</strong>
          </div>
          <span className="staff-summary-icon staff-icon-disabled">⊘</span>
        </article>
      </section>

      {showCreateForm && (
        <section className="staff-panel staff-create-panel">
          <div className="staff-panel-heading">
            <div>
              <h2>Create staff account</h2>
              <p>New accounts will have billing staff access.</p>
            </div>
          </div>

          <form onSubmit={handleCreateStaff} className="staff-form">
            <div className="staff-form-grid">
              <div className="staff-field">
                <label htmlFor="staff-name">Full name</label>
                <input
                  id="staff-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter full name"
                  required
                  maxLength={80}
                  disabled={saving}
                />
              </div>

              <div className="staff-field">
                <label htmlFor="staff-username">Username</label>
                <input
                  id="staff-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Choose a username"
                  required
                  minLength={3}
                  maxLength={30}
                  autoComplete="off"
                  disabled={saving}
                />
              </div>

              <div className="staff-field staff-password-field">
                <label htmlFor="staff-password">Temporary password</label>
                <div className="staff-password-wrap">
                  <input
                    id="staff-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    disabled={saving}
                  />
                  <button
                    type="button"
                    className="staff-password-toggle"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    disabled={saving}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
            </div>

            <div className="staff-form-actions">
              <button
                type="button"
                className="staff-secondary-button"
                onClick={() => {
                  setShowCreateForm(false);
                  setName("");
                  setUsername("");
                  setPassword("");
                  setShowPassword(false);
                  setError("");
                }}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="staff-primary-button"
                disabled={saving}
              >
                {saving ? "Creating account..." : "Create Staff Account"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="staff-panel">
        <div className="staff-panel-heading staff-list-heading">
          <div>
            <h2>Billing staff accounts</h2>
            <p>View staff details and manage account access.</p>
          </div>

          <div className="staff-search-wrap">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              aria-label="Search staff"
              placeholder="Search name or username"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="staff-empty-state">
            <span className="staff-loading-indicator" />
            <p>Loading staff accounts...</p>
          </div>
        ) : staff.length === 0 ? (
          <div className="staff-empty-state">
            <span className="staff-empty-icon">♙</span>
            <h3>No staff accounts yet</h3>
            <p>Create a billing staff account to get started.</p>
            <button
              type="button"
              className="staff-primary-button"
              onClick={() => setShowCreateForm(true)}
            >
              + Add Staff
            </button>
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="staff-empty-state">
            <h3>No matching staff</h3>
            <p>Try a different name or username.</p>
          </div>
        ) : (
          <div className="staff-table-wrapper">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Staff member</th>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Account status</th>
                  <th className="staff-action-column">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredStaff.map((user) => (
                  <tr key={user._id}>
                    <td>
                      <div className="staff-person-cell">
                        <span className="staff-person-avatar">
                          {(user.name || user.username || "S")
                            .charAt(0)
                            .toUpperCase()}
                        </span>
                        <span className="staff-person-name">
                          {user.name || "Unnamed staff"}
                        </span>
                      </div>
                    </td>

                    <td className="staff-username-cell">{user.username}</td>

                    <td>
                      <span className="staff-role-badge">Billing Staff</span>
                    </td>

                    <td>
                      <span
                        className={`staff-status-badge ${
                          user.isActive ? "is-active" : "is-disabled"
                        }`}
                      >
                        <span />
                        {user.isActive ? "Active" : "Disabled"}
                      </span>
                    </td>

                    <td className="staff-action-column">
                      <button
                        type="button"
                        className={`staff-status-button ${
                          user.isActive
                            ? "staff-disable-button"
                            : "staff-enable-button"
                        }`}
                        onClick={() => handleToggleStatus(user)}
                        disabled={updatingId === user._id}
                      >
                        {updatingId === user._id
                          ? "Please wait..."
                          : user.isActive
                            ? "Disable"
                            : "Enable"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && staff.length > 0 && (
          <footer className="staff-table-footer">
            Showing {filteredStaff.length} of {staff.length} staff accounts
          </footer>
        )}
      </section>
    </main>
  );
}
