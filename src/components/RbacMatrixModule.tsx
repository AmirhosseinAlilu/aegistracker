import React, { useState } from 'react';
import { Check, Code2, Lock, ShieldCheck, Unlock } from 'lucide-react';
import {
  AuthenticatedUser,
  PermissionSlug,
  RbacMatrixData,
  RoleSlug,
} from '../types/enterprise';
import { userHasPermission } from '../utils/formatting';

interface RbacMatrixModuleProps {
  matrixData: RbacMatrixData | null;
  currentUser: AuthenticatedUser;
  pendingToggleKey: string | null;
  onTogglePermission: (roleId: number, permissionId: number) => Promise<void>;
}

export const RbacMatrixModule: React.FC<RbacMatrixModuleProps> = ({
  matrixData,
  currentUser,
  pendingToggleKey,
  onTogglePermission,
}) => {
  const [showApiPayload, setShowApiPayload] = useState(false);

  const canManageMatrix = userHasPermission(
    currentUser,
    PermissionSlug.MANAGE_PERMISSIONS
  );

  if (!canManageMatrix) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          RBAC Permission Matrix Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Your role ({currentUser.role?.name ?? 'Unknown'}) does not hold the server-enforced{' '}
          <code className="font-mono-code">manage_permissions</code> capability.
        </p>
      </div>
    );
  }

  if (!matrixData) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500">
        Loading RBAC matrix from server...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Dynamic Role-Based Access Control (RBAC) Matrix
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Changes persist immediately via <code className="font-mono-code">POST /api/v1/rbac/toggle-permission</code> and generate before/after audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowApiPayload((prev) => !prev)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-indigo-500" />
            <span>
              {showApiPayload
                ? 'Hide Live API JSON'
                : 'Inspect Server JSON Payload'}
            </span>
          </button>
        </div>
      </div>

      {/* Role Cards Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {matrixData.roles.map((role) => {
          const isCurrent = currentUser.role?.slug === role.slug;
          const grantedCount = matrixData.permissions.filter(
            (p) => matrixData.booleanMatrix[role.slug]?.[p.slug]
          ).length;

          return (
            <div
              key={role.id}
              className={`p-4 rounded-xl bg-white dark:bg-slate-900 border transition-all flex flex-col justify-between gap-3 ${
                isCurrent
                  ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {role.name}
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                      Your Role
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono-code text-slate-400">
                  slug: {role.slug} · users: {role.users_count}
                </div>
                {role.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {role.description}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {grantedCount} of {matrixData.permissions.length} permissions enabled
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Permission Matrix Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
                <th className="py-3.5 px-5 text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[260px]">
                  System Permission (Server Enforced)
                </th>
                {matrixData.roles.map((role) => (
                  <th
                    key={role.id}
                    className={`py-3.5 px-4 text-center text-xs font-bold whitespace-nowrap ${
                      currentUser.role?.slug === role.slug
                        ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div>{role.name}</div>
                    <div className="text-[10px] font-mono-code font-normal text-slate-400 mt-0.5">
                      {role.slug}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 text-xs">
              {matrixData.permissions.map((perm) => (
                <tr
                  key={perm.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {perm.name}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-code text-[11px] text-indigo-600 dark:text-indigo-400">
                        {perm.slug}
                      </span>
                    </div>
                    {perm.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {perm.description}
                      </p>
                    )}
                  </td>

                  {matrixData.roles.map((role) => {
                    const isGranted = Boolean(
                      matrixData.booleanMatrix[role.slug]?.[perm.slug]
                    );
                    const isCurrentCol = currentUser.role?.slug === role.slug;
                    const toggleKey = `${role.id}:${perm.id}`;
                    const isPending = pendingToggleKey === toggleKey;
                    const isLockedAdminSelfPerm =
                      role.slug === RoleSlug.SUPER_ADMIN &&
                      perm.slug === PermissionSlug.MANAGE_PERMISSIONS &&
                      isGranted;

                    return (
                      <td
                        key={toggleKey}
                        className={`py-3.5 px-4 text-center ${
                          isCurrentCol
                            ? 'bg-indigo-50/20 dark:bg-indigo-950/10'
                            : ''
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center gap-1">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isGranted}
                            aria-label={`${perm.name} for ${role.name}`}
                            disabled={isPending || isLockedAdminSelfPerm}
                            title={
                              isLockedAdminSelfPerm
                                ? 'Cannot revoke manage_permissions from Super Admin (lockout prevention)'
                                : undefined
                            }
                            onClick={() => onTogglePermission(role.id, perm.id)}
                            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                              isPending || isLockedAdminSelfPerm
                                ? 'opacity-60 cursor-not-allowed'
                                : 'cursor-pointer'
                            } ${
                              isGranted
                                ? 'bg-indigo-600'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ${
                                isGranted ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>

                          <span
                            className={`text-[10px] font-medium flex items-center gap-0.5 ${
                              isGranted
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isGranted ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Enabled</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3 h-3 opacity-0" />
                                <span>Disabled</span>
                              </>
                            )}
                          </span>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showApiPayload && (
        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>GET /api/v1/rbac/matrix — Live Server Response</span>
            <span className="font-mono-code text-emerald-400">Database Backed</span>
          </div>
          <pre className="text-left font-mono-code text-xs text-indigo-200 overflow-x-auto p-3 rounded-lg bg-slate-950 border border-slate-800 max-h-80">
            {JSON.stringify(matrixData.matrix, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
