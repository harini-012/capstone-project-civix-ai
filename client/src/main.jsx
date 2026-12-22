import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import { api } from './api';
import { Brand, ErrorNote, Portal } from './components';

import Home from './pages/Home';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import NewReport from './pages/NewReport';
import MyComplaints from './pages/MyComplaints';
import Details from './pages/Details';
import Notifications from './pages/Notifications';
import PasswordRecovery, { AccountSecurity } from './pages/PasswordRecovery';

import './style.css';
import Officer from './pages/Officer';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    api('/session')
      .then(setUser)
      .catch(error => {
        if (error.status !== 401) {
          setSessionError(error.message);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function logout() {
    try {
      await api('/logout', {});
      setUser(null);
      setSessionError('');
      navigate('/');
    } catch (error) {
      setSessionError(error.message);
    }
  }

  function protectedPage(content) {
    if (loading) {
      return (
        <main className="waiting" role="status">
          Opening citizen workspace…
        </main>
      );
    }

    if (!user) {
      return <Navigate to="/login" replace />;
    }

    return (
      <Portal user={user} logout={logout}>
        {content}
      </Portal>
    );
  }

  return (
    <>
      {!loading && !user && <header className="topbar">
        <div className="top-inner">
          <Brand />

          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="public-nav"
            onClick={() => setMenuOpen(open => !open)}
          >
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
          </button>

          <nav
            id="public-nav"
            className={menuOpen ? 'public-nav open' : 'public-nav'}
            aria-label="Public navigation"
          >
            <Link to="/">Home</Link>
            <a href="/#services">Services</a>
            <a href="/#how">How it works</a>

            <Link to="/register">Register</Link>
            <Link className="btn primary" to="/login">
              Sign in
            </Link>
          </nav>
        </div>
      </header>}

      <div id="content">
        <ErrorNote message={sessionError} />

        <Routes>
          <Route
            path="/"
            element={
              loading ? (
                <main className="waiting" role="status">
                  Loading…
                </main>
              ) : user ? (
                <Navigate to="/citizen" replace />
              ) : (
                <Home />
              )
            }
          />

          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/citizen" replace />
              ) : (
                <Auth key="login" mode="login" onLogin={setUser} />
              )
            }
          />

          <Route
            path="/register"
            element={
              user ? (
                <Navigate to="/citizen" replace />
              ) : (
                <Auth key="register" mode="register" onLogin={setUser} />
              )
            }
          />

          <Route
            path="/forgot-password"
            element={
              loading ? (
                <main className="waiting" role="status">
                  Loading…
                </main>
              ) : user ? (
                <Navigate to="/citizen/security" replace />
              ) : (
                <PasswordRecovery onReset={() => setUser(null)} />
              )
            }
          />

          <Route
            path="/reset-password"
            element={<Navigate to="/forgot-password" replace />}
          />

          <Route
            path="/citizen"
            element={protectedPage(user && <Dashboard user={user} />)}
          />

          <Route
            path="/citizen/report"
            element={protectedPage(<NewReport />)}
          />

          <Route
            path="/citizen/complaints"
            element={protectedPage(<MyComplaints />)}
          />

          <Route
            path="/citizen/complaints/:reference"
            element={protectedPage(<Details />)}
          />

          <Route
            path="/citizen/notifications"
            element={protectedPage(<Notifications />)}
          />

          <Route
            path="/citizen/security"
            element={protectedPage(<AccountSecurity />)}
          />

          <Route
            path="*"
            element={
              <main className="waiting">
                <h1>Page not found</h1>
                <Link to="/">Return home</Link>
              </main>
            }
          />
          <Route path="/officer/*" element={<Officer />} />
        </Routes>
      </div>

      <footer className="portal-footer">
        <div className="footer-inner">
          <div>
            <h2>CIVIX <span>AI</span></h2>
            <p>
              A citizen grievance portal for local problems such as damaged roads, water leaks,
              uncollected garbage and faulty street lights.
            </p>
          </div>
          <div>
            <h2>How it helps</h2>
            <p>
              Each report gets a reference number, so you can follow its progress from submission
              to resolution.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);