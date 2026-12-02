import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Terminal,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import { AuthenticatedUser, RoleSlug } from '../types/enterprise';
import {
  demoSwitchApi,
  forgotPasswordApi,
  LaravelApiError,
  loginApi,
  registerApi,
  resetPasswordApi,
  verifyTwoFactorLoginApi,
} from '../services/api';
import { ROLE_LABELS } from '../utils/formatting';

interface AuthScreenProps {
  demoSwitchEnabled: boolean;
  onAuthenticated: (user: AuthenticatedUser, bearerToken?: string) => void;
  sessionNotice?: string | null;
}

type AuthView = 'login' | 'register' | 'forgot' | 'reset' | 'two_factor';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  demoSwitchEnabled,
  onAuthenticated,
  sessionNotice,
}) => {
  const [view, setView] = useState<AuthView>('login');
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Shared / Login Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register Fields
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  // 2FA Challenge State
  const [challengeToken, setChallengeToken] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');

  // Password Reset Fields
  const [resetToken, setResetToken] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get('token');
      const urlEmail = params.get('email');
      if (urlToken) {
        setResetToken(urlToken);
        if (urlEmail) setEmail(urlEmail);
        setView('reset');
      }
    }
  }, []);

  const clearFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await loginApi(email.trim(), password);
      if (res.data.requires_two_factor) {
        setChallengeToken(res.data.challenge_token);
        setTwoFactorCode('');
        setView('two_factor');
        setSuccessMsg(res.message);
      } else {
        onAuthenticated(res.data.user, res.data.token);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError
          ? err.message
          : 'Unable to reach authentication server.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await verifyTwoFactorLoginApi(
        challengeToken,
        twoFactorCode.trim()
      );
      onAuthenticated(res.data.user, res.data.token);
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError
          ? err.message
          : 'Invalid two-factor verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await registerApi({
        name: name.trim(),
        email: email.trim(),
        password,
        password_confirmation: passwordConfirmation,
        title: title.trim() || undefined,
      });
      onAuthenticated(res.data.user, res.data.token);
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError ? err.message : 'Registration failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await forgotPasswordApi(email.trim());
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError
          ? err.message
          : 'Unable to process password reset request.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setLoading(true);
    try {
      const res = await resetPasswordApi({
        token: resetToken.trim(),
        email: email.trim(),
        password,
        password_confirmation: passwordConfirmation,
      });
      setSuccessMsg(res.message);
      setPassword('');
      setPasswordConfirmation('');
      setView('login');
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError
          ? err.message
          : 'Password reset failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSwitch = async (roleSlug: RoleSlug) => {
    clearFeedback();
    setLoading(true);
    try {
      const res = await demoSwitchApi(roleSlug);
      onAuthenticated(res.data.user, res.data.token);
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError
          ? err.message
          : 'Demo quick login is disabled in this environment.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="ltr"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md space-y-5">
        {/* Brand Banner */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center mx-auto shadow-md">
            <Terminal className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
            Enterprise Bug Tracker &amp; SLA Platform
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            HttpOnly Encrypted Sessions + TOTP 2FA &amp; Server-Enforced RBAC
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-5">
          {sessionNotice && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Mode Tabs */}
          {view !== 'two_factor' && (
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setView('login');
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  view === 'login'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setView('register');
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  view === 'register'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setView('forgot');
                }}
                className={`py-2 rounded-lg transition-colors cursor-pointer ${
                  view === 'forgot' || view === 'reset'
                    ? 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Reset Password
              </button>
            </div>
          )}

          {/* Login Form */}
          {view === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Work Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {loading ? 'Verifying credentials...' : 'Sign In Securely'}
              </button>
            </form>
          )}

          {/* 2FA Verification Challenge */}
          {view === 'two_factor' && (
            <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
              <div className="p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  Enter the 6-digit code from your authenticator app or a single-use recovery code.
                </span>
              </div>

              <div>
                <label
                  htmlFor="two-factor-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Two-Factor Verification Code
                </label>
                <input
                  id="two-factor-code"
                  type="text"
                  required
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="123456 or ABCD-EFGH"
                  className="w-full px-3.5 py-2.5 text-center font-mono-code tracking-widest text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setView('login');
                    setChallengeToken('');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {loading ? 'Verifying code...' : 'Verify & Sign In'}
                </button>
              </div>
            </form>
          )}

          {/* Registration Form */}
          {view === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>
                  New accounts are strictly provisioned with the least-privilege Reporter role.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Job Title (optional)</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="QA Engineer"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Strong Password (8+ chars, upper/lowercase, number &amp; symbol)
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}

          {/* Forgot / Reset Password */}
          {view === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Registered Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                {loading ? 'Sending request...' : 'Send Password Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearFeedback();
                  setView('reset');
                }}
                className="w-full text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Already have a reset token? Enter it here
              </button>
            </form>
          )}

          {view === 'reset' && (
            <form onSubmit={handleResetSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Reset Token</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono-code rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">New Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  value={passwordConfirmation}
                  onChange={(e) => setPasswordConfirmation(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                {loading ? 'Updating password...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>

        {/* Dev-only quick demo switch (only rendered when backend explicitly reports local/testing allowed) */}
        {demoSwitchEnabled && view === 'login' && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-amber-300/70 dark:border-amber-800/70 p-4 space-y-2.5">
            <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              Development Quick Switch (Local/Testing Only — Disabled in Production):
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(RoleSlug).map((roleSlug) => (
                <button
                  key={roleSlug}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemoSwitch(roleSlug)}
                  className="px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {ROLE_LABELS[roleSlug]}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
