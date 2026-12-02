import React, { useState } from 'react';
import { AlertCircle, Bug, X } from 'lucide-react';
import {
  AssignableUser,
  BugCategory,
  BugSeverity,
} from '../types/enterprise';
import {
  CATEGORY_LABELS,
  SEVERITY_LABELS,
  SEVERITY_SLA_HOURS,
} from '../utils/formatting';

interface CreateBugModalProps {
  isOpen: boolean;
  onClose: () => void;
  assignees: AssignableUser[];
  onCreateBug: (newBugData: {
    title: string;
    description: string;
    affected_service?: string | null;
    technical_root_cause?: string | null;
    category: BugCategory;
    severity: BugSeverity;
    assignee_id?: number | null;
  }) => Promise<void>;
}

export const CreateBugModal: React.FC<CreateBugModalProps> = ({
  isOpen,
  onClose,
  assignees,
  onCreateBug,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [technicalRootCause, setTechnicalRootCause] = useState('');
  const [category, setCategory] = useState<BugCategory>(BugCategory.SECURITY);
  const [severity, setSeverity] = useState<BugSeverity>(BugSeverity.HIGH);
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [affectedService, setAffectedService] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const expectedSlaHours = SEVERITY_SLA_HOURS[severity];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || title.trim().length < 5) {
      setErrorMsg('Please provide a clear issue title (minimum 5 characters).');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please include technical details and reproduction steps.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await onCreateBug({
        title: title.trim(),
        description: description.trim(),
        affected_service: affectedService.trim() || null,
        technical_root_cause: technicalRootCause.trim() || null,
        category,
        severity,
        assignee_id: assigneeId ? Number(assigneeId) : null,
      });

      setTitle('');
      setDescription('');
      setTechnicalRootCause('');
      setAffectedService('');
      setAssigneeId('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to create issue.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-bug-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Bug className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="create-bug-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                Submit New Issue / Security Ticket
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sequential tracking code and SLA window ({expectedSlaHours}h) are computed server-side
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="bug-title-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Issue Title *
            </label>
            <input
              id="bug-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="e.g. Unhandled timeout on payment webhook signature verification"
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-category-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Category
              </label>
              <select
                id="bug-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as BugCategory)}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {Object.values(BugCategory).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bug-severity-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Severity &amp; Server SLA
              </label>
              <select
                id="bug-severity-select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as BugSeverity)}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {Object.values(BugSeverity).map((sev) => (
                  <option key={sev} value={sev}>
                    {SEVERITY_LABELS[sev]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="bug-assignee-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Assignee (optional)
              </label>
              <select
                id="bug-assignee-select"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Unassigned (Triage Queue)</option>
                {assignees.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                    {member.role ? ` — ${member.role.name}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="bug-service-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Affected Service / Module (optional)
              </label>
              <input
                id="bug-service-input"
                type="text"
                value={affectedService}
                onChange={(e) => setAffectedService(e.target.value)}
                placeholder="e.g. Auth-Gateway-API"
                className="w-full px-3 py-2 text-xs font-mono-code rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="bug-description-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Technical Description &amp; Reproduction Steps *
            </label>
            <textarea
              id="bug-description-input"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Describe observed behavior, expected outcome, and HTTP trace..."
              className="w-full px-3.5 py-2 text-xs leading-relaxed rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="bug-rca-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Initial Root Cause Analysis (optional)
            </label>
            <input
              id="bug-rca-input"
              type="text"
              value={technicalRootCause}
              onChange={(e) => setTechnicalRootCause(e.target.value)}
              placeholder="e.g. Connection pool saturation under concurrent webhook retries"
              className="w-full px-3.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white shadow-xs transition-colors cursor-pointer"
            >
              {submitting ? 'Submitting to server...' : 'Submit Issue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
