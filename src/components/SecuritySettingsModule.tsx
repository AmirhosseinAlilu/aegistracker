import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AuthenticatedUser } from '../types/enterprise';
import {
  changePasswordApi,
  confirmTwoFactorApi,
  disableTwoFactorApi,
  enableTwoFactorApi,
  LaravelApiError,
} from '../services/api';

interface SecuritySettingsModuleProps {
  currentUser: AuthenticatedUser;
  onRefreshUser: () => Promise<void>;
  onToast: (message: string) => void;
}

export const SecuritySettingsModule: React.FC<SecuritySettingsModuleProps> = ({
  currentUser,
  onRefreshUser,
  onToast,
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Password Change
  const [currentPasswordForPass, setCurrentPasswordForPass] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // 2FA Enable / Confirm
  const [currentPasswordFor2Fa, setCurrentPasswordFor2Fa] = useState('');
  const [pending2FaSetup, setPending2FaSetup] = useState<{
    secret: string;
    otpauth_uri: string;
    recovery_codes: string[];
  } | null>(null);
  const [confirmTotpCode, setConfirmTotpCode] = useState('');

  // 2FA Disable
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  const clearAlerts = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setLoading(true);
    try {
      const res = await changePasswordApi({
        current_password: currentPasswordForPass,
        password: newPassword,
        password_confirmation: confirmNewPassword,
      });
      setCurrentPasswordForPass('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccessMsg(res.message);
      onToast('Password updated and all other active sessions were revoked.');
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError ? err.message : 'Unable to change password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleEnable2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setLoading(true);
    try {
      const res = await enableTwoFactorApi(currentPasswordFor2Fa);
      setPending2FaSetup(res.data);
      setCurrentPasswordFor2Fa('');
      setSuccessMsg(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError ? err.message : 'Unable to initiate 2FA enrollment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setLoading(true);
    try {
      const res = await confirmTwoFactorApi(confirmTotpCode.trim());
      setPending2FaSetup(null);
      setConfirmTotpCode('');
      await onRefreshUser();
      setSuccessMsg(res.message);
      onToast('Two-Factor Authentication (2FA) is now active on your account.');
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError ? err.message : 'Invalid verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDisable2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setLoading(true);
    try {
      const res = await disableTwoFactorApi(disablePassword, disableCode.trim());
      setDisablePassword('');
      setDisableCode('');
      await onRefreshUser();
      setSuccessMsg(res.message);
      onToast('Two-Factor Authentication has been disabled.');
    } catch (err) {
      setErrorMsg(
        err instanceof LaravelApiError ? err.message : 'Unable to disable 2FA.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Account Security &amp; Two-Factor Authentication (2FA)
          </h1>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Signed in as <strong>{currentUser.name}</strong> ({currentUser.email}) — Role:{' '}
          <strong>{currentUser.role?.name ?? 'Unknown'}</strong>
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Change Password */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-bold">Change Password</h2>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Current Password</label>
              <input
                type="password"
                required
                value={currentPasswordForPass}
                onChange={(e) => setCurrentPasswordForPass(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">
                New Password (8+ chars, upper/lowercase, number &amp; symbol)
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer"
            >
              Update Password &amp; Revoke Other Sessions
            </button>
          </form>
        </div>

        {/* 2FA Management */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-indigo-500" />
              <h2 className="text-sm font-bold">Two-Factor Authentication (RFC 6238 TOTP)</h2>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                currentUser.two_factor_enabled
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {currentUser.two_factor_enabled ? 'Enabled' : 'Disabled'}
            </span>
          </div>

          {!currentUser.two_factor_enabled && !pending2FaSetup && (
            <form onSubmit={handleEnable2Fa} className="space-y-3 text-xs">
              <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                Protect your account with a TOTP authenticator app. Secret keys are encrypted at rest and verified with single-use replay protection.
              </p>
              <div>
                <label className="block font-semibold mb-1">
                  Confirm Current Password to Enroll
                </label>
                <input
                  type="password"
                  required
                  value={currentPasswordFor2Fa}
                  onChange={(e) => setCurrentPasswordFor2Fa(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                Generate 2FA Secret &amp; Recovery Codes
              </button>
            </form>
          )}

          {pending2FaSetup && (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-bold">
                  1. Add this private Base32 secret to your Authenticator app:
                </div>
                <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-700">
                  <code className="font-mono-code text-indigo-600 dark:text-indigo-400 break-all">
                    {pending2FaSetup.secret}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(pending2FaSetup.secret);
                      onToast('2FA secret copied to clipboard.');
                    }}
                    className="p-1 text-slate-400 hover:text-indigo-500 shrink-0 cursor-pointer"
                    aria-label="Copy 2FA secret"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="font-bold pt-2 text-amber-600 dark:text-amber-400">
                  2. Save these single-use recovery codes in a secure vault:
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono-code text-[11px]">
                  {pending2FaSetup.recovery_codes.map((code) => (
                    <div
                      key={code}
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center"
                    >
                      {code}
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleConfirm2Fa} className="space-y-2">
                <label className="block font-semibold">
                  3. Enter the 6-digit code from your authenticator app to confirm:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={confirmTotpCode}
                    onChange={(e) => setConfirmTotpCode(e.target.value)}
                    placeholder="123456"
                    className="flex-1 px-3 py-2 text-center font-mono-code rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer"
                  >
                    Confirm &amp; Enable
                  </button>
                </div>
              </form>
            </div>
          )}

          {currentUser.two_factor_enabled && (
            <form onSubmit={handleDisable2Fa} className="space-y-3 text-xs">
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Two-Factor Authentication is currently active and enforced on sign-in.</span>
              </div>
              <div>
                <label className="block font-semibold mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">6-Digit 2FA Code or Recovery Code</label>
                <input
                  type="text"
                  required
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  className="w-full px-3 py-2 font-mono-code rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
              >
                Disable 2FA
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
