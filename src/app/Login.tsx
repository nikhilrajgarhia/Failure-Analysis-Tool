import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Activity, LockKeyhole, Mail, UserPlus } from 'lucide-react';
import {
  fetchCurrentSession,
  loginUser,
  registerUser,
  setAuthToken,
} from './lib/api';

export function Login() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loginForm, setLoginForm] = useState({
    username: '',
    password: '',
  });
  const [registerForm, setRegisterForm] = useState({
    username: '',
    email: '',
    displayName: '',
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    let ignore = false;

    async function validateSession() {
      try {
        await fetchCurrentSession();
        if (!ignore) {
          navigate('/', { replace: true });
        }
      } catch {
        // Ignore missing/expired sessions on login screen.
      }
    }

    validateSession();

    return () => {
      ignore = true;
    };
  }, [navigate]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!loginForm.username.trim() || !loginForm.password.trim()) {
      setErrorMessage('Please enter username and password.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await loginUser(loginForm.username.trim(), loginForm.password);
      setAuthToken(session.token);
      navigate('/', { replace: true });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      !registerForm.username.trim() ||
      !registerForm.email.trim() ||
      !registerForm.displayName.trim() ||
      !registerForm.password.trim()
    ) {
      setErrorMessage('Please complete all registration fields.');
      return;
    }

    if (!registerForm.email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (registerForm.password !== registerForm.confirmPassword) {
      setErrorMessage('Password and confirm password must match.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await registerUser(
        registerForm.username.trim(),
        registerForm.email.trim(),
        registerForm.displayName.trim(),
        registerForm.password,
      );
      setAuthToken(session.token);
      navigate('/', { replace: true });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 px-4 py-12">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl bg-gradient-to-br from-blue-700 via-slate-800 to-gray-900 p-8 text-white shadow-2xl">
          <div className="mb-8 flex items-center gap-3">
            <Activity className="h-10 w-10" />
            <div>
              <h1 className="text-3xl font-bold">Failure Analysis Tool</h1>
              <p className="mt-1 text-sm text-blue-100">
                Multi-user login for dataset analysis, failure categorisation, and shared knowledge references.
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm text-blue-50">
            <p>Each user gets their own workspace for uploaded datasets and analysis activity.</p>
            <p>Common/Expected Failures are shared across all users, while edit/delete access stays with the creator or admin.</p>
            <p>Default admin login: <span className="font-semibold">admin</span> / <span className="font-semibold">Admin@123</span></p>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-xl">
          <div className="mb-6 flex gap-2 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                mode === 'login' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMessage(null);
              }}
              className={`flex-1 rounded-lg px-4 py-2 text-sm font-medium transition ${
                mode === 'register' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Register
            </button>
          </div>

          {errorMessage && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Username
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="text"
                  value={loginForm.username}
                  onChange={(event) => setLoginForm((previous) => ({ ...previous, username: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Password
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(event) => setLoginForm((previous) => ({ ...previous, password: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LockKeyhole className="h-4 w-4" />
                {isSubmitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Username
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="text"
                  value={registerForm.username}
                  onChange={(event) => setRegisterForm((previous) => ({ ...previous, username: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Email ID
                  <span className="text-red-500"> *</span>
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="email"
                    value={registerForm.email}
                    onChange={(event) => setRegisterForm((previous) => ({ ...previous, email: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-3 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Display Name
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="text"
                  value={registerForm.displayName}
                  onChange={(event) => setRegisterForm((previous) => ({ ...previous, displayName: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Password
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="password"
                  value={registerForm.password}
                  onChange={(event) => setRegisterForm((previous) => ({ ...previous, password: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Confirm Password
                  <span className="text-red-500"> *</span>
                </label>
                <input
                  type="password"
                  value={registerForm.confirmPassword}
                  onChange={(event) => setRegisterForm((previous) => ({ ...previous, confirmPassword: event.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {isSubmitting ? 'Creating Account...' : 'Create Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
