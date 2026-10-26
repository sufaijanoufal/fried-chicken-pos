
import { useState } from "react";
import "../css/login.css";

const API_URL = "http://127.0.0.1:5001/api";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      onLogin(data);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot connect to the POS server. Check that the backend is running."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mfc-login-page">
      <section className="mfc-login-shell">
        <div className="mfc-login-brand-panel">
          <div className="mfc-login-logo">MFC</div>

          <div className="mfc-login-brand-copy">
            <p className="mfc-login-eyebrow">WELCOME TO</p>
            <h1>MFC Fried Chicken</h1>
            <p className="mfc-login-description">
              Your counter. Your team. Your business.
            </p>
          </div>

          <div className="mfc-login-brand-footer">
            <span className="mfc-login-status-dot" />
            Designed for everyday counter operations
          </div>
        </div>

        <div className="mfc-login-form-panel">
          <div className="mfc-login-form-heading">
            <p className="mfc-login-section-label">STAFF ACCESS</p>
            <h2>Sign in</h2>
            <p>Enter your account details to continue.</p>
          </div>

          <form className="mfc-login-form" onSubmit={handleSubmit}>
            <div className="mfc-login-field">
              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                required
                autoFocus
                disabled={loading}
              />
            </div>

            <div className="mfc-login-field">
              <label htmlFor="password">Password</label>

              <div className="mfc-password-wrap">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  disabled={loading}
                />

                <button
                  type="button"
                  className="mfc-password-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  disabled={loading}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <div className="mfc-login-error" role="alert">
                <span aria-hidden="true">!</span>
                <p>{error}</p>
              </div>
            )}

            <button
              className="mfc-login-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign in to POS"}
              {!loading && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <div className="mfc-login-bottom">
            <span className="mfc-login-lock" aria-hidden="true">●</span>
            Local POS system
            <span className="mfc-login-separator">•</span>
            Internet not required
          </div>
        </div>
      </section>
    </main>
  );
}
