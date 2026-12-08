import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import {
  createEmptyRolePermissions,
  createFullRolePermissions,
  SYSTEM_MODULES,
} from '../../data/seedData';
import type {
  CrudAction,
  PortalRole,
  RoleModulePermissions,
  SystemModuleKey,
} from '../../types/isp';
import { formatDisplayDate } from '../../utils/dateFormat';

const CRUD_ACTIONS: { key: CrudAction; label: string }[] = [
  { key: 'view', label: 'View' },
  { key: 'add', label: 'Add' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
];

const MODULE_GROUPS = [
  'User Operations',
  'Store Management',
  'Expense Management',
  'Banking',
  'Employee & Access',
  'Database',
] as const;

function countRoleStats(perms: RoleModulePermissions) {
  let modulesEnabled = 0;
  let totalActions = 0;
  for (const mod of SYSTEM_MODULES) {
    const p = perms[mod.key];
    if (p?.view) modulesEnabled += 1;
    if (p?.view) totalActions += 1;
    if (p?.add) totalActions += 1;
    if (p?.edit) totalActions += 1;
    if (p?.delete) totalActions += 1;
  }
  return {
    modulesEnabled,
    totalActions,
    maxActions: SYSTEM_MODULES.length * 4,
  };
}

function clonePermissions(perms: RoleModulePermissions): RoleModulePermissions {
  const copy = createEmptyRolePermissions();
  for (const mod of SYSTEM_MODULES) {
    copy[mod.key] = { ...perms[mod.key] };
  }
  return copy;
}

export const RoleManagementPage: React.FC = () => {
  const {
    roles,
    employees,
    activeRole,
    canPerform,
    addRole,
    updateRole,
    deleteRole,
    setUserSection,
  } = useIspStore();

  const canAddRole = canPerform('roleManagement', 'add');
  const canEditRole = canPerform('roleManagement', 'edit');
  const canDeleteRole = canPerform('roleManagement', 'delete');

  const [mode, setMode] = useState<'edit' | 'create'>('edit');
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    roles[0]?.id ?? 'role-super-admin',
  );
  const [roleName, setRoleName] = useState<string>(roles[0]?.name ?? '');
  const [roleDesc, setRoleDesc] = useState<string>(roles[0]?.description ?? '');
  const [draftPerms, setDraftPerms] = useState<RoleModulePermissions>(() =>
    roles[0] ? clonePermissions(roles[0].permissions) : createEmptyRolePermissions(),
  );
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedRole: PortalRole | undefined = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0],
    [roles, selectedRoleId],
  );

  const isEditorReadOnly =
    mode === 'create' ? !canAddRole : !canEditRole;

  const employeeCountByRole = useMemo(() => {
    const map: Record<string, number> = {};
    for (const emp of employees) {
      map[emp.roleId] = (map[emp.roleId] || 0) + 1;
    }
    return map;
  }, [employees]);

  const selectRoleForEdit = (role: PortalRole) => {
    setMode('edit');
    setSelectedRoleId(role.id);
    setRoleName(role.name);
    setRoleDesc(role.description);
    setDraftPerms(clonePermissions(role.permissions));
    setFeedback(null);
  };

  const startCreateRole = (baseRole?: PortalRole) => {
    if (!canAddRole) return;
    setMode('create');
    setRoleName(baseRole ? `${baseRole.name} Copy` : '');
    setRoleDesc(baseRole ? baseRole.description : '');
    setDraftPerms(
      baseRole
        ? clonePermissions(baseRole.permissions)
        : createEmptyRolePermissions(),
    );
    setFeedback(null);
  };

  const toggleCell = (moduleKey: SystemModuleKey, action: CrudAction) => {
    if (isEditorReadOnly) return;
    setDraftPerms((prev) => {
      const curr = prev[moduleKey];
      const nextVal = !curr[action];
      if (action === 'view') {
        return {
          ...prev,
          [moduleKey]: nextVal
            ? { ...curr, view: true }
            : { view: false, add: false, edit: false, delete: false },
        };
      }
      return {
        ...prev,
        [moduleKey]: {
          ...curr,
          view: nextVal ? true : curr.view,
          [action]: nextVal,
        },
      };
    });
  };

  const toggleModuleAll = (moduleKey: SystemModuleKey) => {
    if (isEditorReadOnly) return;
    setDraftPerms((prev) => {
      const curr = prev[moduleKey];
      const allOn = curr.view && curr.add && curr.edit && curr.delete;
      return {
        ...prev,
        [moduleKey]: allOn
          ? { view: false, add: false, edit: false, delete: false }
          : { view: true, add: true, edit: true, delete: true },
      };
    });
  };

  const toggleColumnAll = (action: CrudAction) => {
    if (isEditorReadOnly) return;
    setDraftPerms((prev) => {
      const allOn = SYSTEM_MODULES.every((m) => prev[m.key][action]);
      const nextVal = !allOn;
      const next = clonePermissions(prev);
      for (const mod of SYSTEM_MODULES) {
        if (action === 'view') {
          next[mod.key] = nextVal
            ? { ...next[mod.key], view: true }
            : { view: false, add: false, edit: false, delete: false };
        } else {
          next[mod.key] = {
            ...next[mod.key],
            view: nextVal ? true : next[mod.key].view,
            [action]: nextVal,
          };
        }
      }
      return next;
    });
  };

  const toggleGroupAll = (groupName: (typeof MODULE_GROUPS)[number]) => {
    if (isEditorReadOnly) return;
    const groupMods = SYSTEM_MODULES.filter((m) => m.group === groupName);
    setDraftPerms((prev) => {
      const allOn = groupMods.every(
        (m) =>
          prev[m.key].view &&
          prev[m.key].add &&
          prev[m.key].edit &&
          prev[m.key].delete,
      );
      const next = clonePermissions(prev);
      for (const m of groupMods) {
        next[m.key] = allOn
          ? { view: false, add: false, edit: false, delete: false }
          : { view: true, add: true, edit: true, delete: true };
      }
      return next;
    });
  };

  const applyPreset = (preset: 'full' | 'view-only' | 'clear') => {
    if (isEditorReadOnly) return;
    if (preset === 'full') {
      setDraftPerms(createFullRolePermissions());
      return;
    }
    if (preset === 'clear') {
      setDraftPerms(createEmptyRolePermissions());
      return;
    }
    const viewOnly = createEmptyRolePermissions();
    for (const mod of SYSTEM_MODULES) {
      viewOnly[mod.key] = { view: true, add: false, edit: false, delete: false };
    }
    setDraftPerms(viewOnly);
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditorReadOnly) return;

    const cleanName = roleName.trim();
    if (!cleanName) {
      setFeedback({ kind: 'error', text: 'Role name is required.' });
      return;
    }

    const duplicate = roles.find(
      (r) =>
        r.name.toLowerCase() === cleanName.toLowerCase() &&
        (mode === 'create' || r.id !== selectedRole?.id),
    );
    if (duplicate) {
      setFeedback({
        kind: 'error',
        text: `A role named "${cleanName}" already exists.`,
      });
      return;
    }

    if (mode === 'create') {
      const created = addRole({
        name: cleanName,
        description:
          roleDesc.trim() || 'Custom role with tailored module CRUD permissions.',
        permissions: draftPerms,
      });
      setMode('edit');
      setSelectedRoleId(created.id);
      setFeedback({
        kind: 'success',
        text: `Created role "${created.name}" — now available in Employee Management dropdown.`,
      });
    } else if (selectedRole) {
      updateRole(selectedRole.id, {
        name: selectedRole.isSystem ? selectedRole.name : cleanName,
        description: roleDesc.trim(),
        permissions: draftPerms,
      });
      setFeedback({
        kind: 'success',
        text: `Saved View / Add / Edit / Delete permissions for "${selectedRole.isSystem ? selectedRole.name : cleanName}".`,
      });
    }
  };

  const handleDeleteRole = (role: PortalRole) => {
    if (!canDeleteRole) return;
    const res = deleteRole(role.id);
    if (!res.ok) {
      setFeedback({
        kind: 'error',
        text: res.error || 'Could not delete role.',
      });
      return;
    }
    const fallback = roles.find((r) => r.id !== role.id) ?? roles[0];
    if (fallback) {
      selectRoleForEdit(fallback);
    }
    setFeedback({
      kind: 'success',
      text: `Deleted role "${role.name}".`,
    });
  };

  const draftStats = useMemo(() => countRoleStats(draftPerms), [draftPerms]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-700 tracking-wide">
            Access Control · Role Management
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Roles &amp; Full System CRUD Permissions
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            রোল তৈরি করুন এবং পুরো সিস্টেমের প্রতিটি মডিউলের View, Add, Edit ও Delete
            পারমিশন নিয়ন্ত্রণ করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setUserSection('employee-management')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-panel hover:bg-white rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Manage Employees
          </button>
          {canAddRole && (
            <button
              type="button"
              onClick={() => startCreateRole()}
              data-testid="create-role-btn"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Create New Role
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          data-testid="role-feedback-banner"
          className={`rounded-xl glass-panel px-4 py-3 flex items-center justify-between gap-3 text-xs ${
            feedback.kind === 'error'
              ? 'border-rose-300/80 bg-rose-50/85 text-rose-900'
              : 'border-emerald-300/80 bg-emerald-50/80 text-emerald-900'
          }`}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            {feedback.kind === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-slate-600">
              Total Roles
            </p>
            <Shield className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
          </div>
          <p
            data-testid="role-kpi-total"
            className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-1.5 sm:mt-2 tabular-nums"
          >
            {roles.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            {roles.filter((r) => !r.isSystem).length} customizable roles
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-blue-700">
              System Modules
            </p>
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-blue-700 mt-1.5 sm:mt-2 tabular-nums">
            {SYSTEM_MODULES.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            52 CRUD controls
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-emerald-700">
              Assigned Staff
            </p>
            <Users className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-emerald-700 mt-1.5 sm:mt-2 tabular-nums">
            {employees.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            Live role inheritance
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-slate-600">
              Your Active Role
            </p>
            <Lock className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5 sm:mt-2 truncate">
            {activeRole.name}
          </p>
          <p className="text-xs text-indigo-700 font-semibold mt-0.5 tabular-nums truncate">
            {countRoleStats(activeRole.permissions).modulesEnabled}/
            {SYSTEM_MODULES.length} modules ·{' '}
            {countRoleStats(activeRole.permissions).totalActions}/
            {SYSTEM_MODULES.length * 4} rights
          </p>
        </div>
      </div>

      {/* Main Split Workspace: Left Role List + Right Full CRUD Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Role Directory */}
        <section className="xl:col-span-4 glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Portal Roles ({roles.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Select a role to configure permissions
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {roles.map((role) => {
              const isSelected = mode === 'edit' && selectedRole?.id === role.id;
              const stats = countRoleStats(role.permissions);
              const assigned = employeeCountByRole[role.id] || 0;
              return (
                <div
                  key={role.id}
                  onClick={() => selectRoleForEdit(role)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectRoleForEdit(role);
                    }
                  }}
                  data-testid={`role-item-${role.id}`}
                  className={`rounded-xl p-3.5 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/90 border-blue-400/90 shadow-sm'
                      : 'bg-white/55 border-slate-200/75 hover:bg-white/85'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {role.name}
                      </p>
                      <p className="text-xs sm:text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                        {role.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {canAddRole && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startCreateRole(role);
                          }}
                          title={`Clone ${role.name}`}
                          aria-label={`Clone ${role.name}`}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
                        >
                          <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}
                      {canDeleteRole && !role.isSystem && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteRole(role);
                          }}
                          title={`Delete ${role.name}`}
                          aria-label={`Delete ${role.name}`}
                          className="p-2 min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-2.5 text-xs sm:text-[11px] text-slate-600 tabular-nums">
                    <span className="font-semibold text-blue-700">
                      {assigned} staff
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {stats.modulesEnabled}/{SYSTEM_MODULES.length} modules
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {stats.totalActions}/{stats.maxActions} CRUD
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Full System Module CRUD Permission Matrix */}
        <section className="xl:col-span-8 glass-panel rounded-2xl p-4 sm:p-6">
          <form onSubmit={handleSaveRole} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200/70">
              <div>
                <p className="text-xs font-semibold text-blue-700">
                  {mode === 'create'
                    ? 'New Custom Role'
                    : selectedRole?.isSystem
                      ? `System Role · Created ${formatDisplayDate(selectedRole.createdAt)}`
                      : `Editing Role · Created ${formatDisplayDate(selectedRole?.createdAt || '')}`}
                </p>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {mode === 'create'
                    ? 'Create Role & Set Module Permissions'
                    : `${selectedRole?.name} — Permission Matrix`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isEditorReadOnly}
                  onClick={() => applyPreset('full')}
                  className="px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg border border-slate-200 bg-white/75 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-45 cursor-pointer"
                >
                  Full Access
                </button>
                <button
                  type="button"
                  disabled={isEditorReadOnly}
                  onClick={() => applyPreset('view-only')}
                  className="px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg border border-slate-200 bg-white/75 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-45 cursor-pointer"
                >
                  View Only
                </button>
                <button
                  type="button"
                  disabled={isEditorReadOnly}
                  onClick={() => applyPreset('clear')}
                  className="px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-xs font-semibold rounded-lg border border-slate-200 bg-white/75 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            {/* Role Name & Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label
                  htmlFor="role-name-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Role Name *
                </label>
                <input
                  id="role-name-input"
                  type="text"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  disabled={
                    isEditorReadOnly ||
                    (mode === 'edit' && Boolean(selectedRole?.isSystem))
                  }
                  placeholder="e.g. Billing Supervisor"
                  className="w-full px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input disabled:opacity-65"
                />
              </div>
              <div>
                <label
                  htmlFor="role-desc-input"
                  className="block font-semibold text-slate-700 mb-1"
                >
                  Role Description
                </label>
                <input
                  id="role-desc-input"
                  type="text"
                  value={roleDesc}
                  onChange={(e) => setRoleDesc(e.target.value)}
                  disabled={isEditorReadOnly}
                  placeholder="Short summary of this role's responsibilities"
                  className="w-full px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input disabled:opacity-65"
                />
              </div>
            </div>

            {/* Full System Module Matrix Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white/60">
              <table className="w-full min-w-[500px] text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900/[0.04] border-b border-slate-200/90 text-slate-600">
                    <th className="sticky left-0 z-10 bg-slate-50/95 backdrop-blur-xs py-3 pl-3.5 sm:pl-4 pr-3 font-bold text-slate-800">
                      System Module
                    </th>
                    {CRUD_ACTIONS.map((act) => {
                      const allChecked = SYSTEM_MODULES.every(
                        (m) => draftPerms[m.key][act.key],
                      );
                      return (
                        <th
                          key={act.key}
                          className="py-3 px-2 text-center font-bold w-20"
                        >
                          <button
                            type="button"
                            disabled={isEditorReadOnly}
                            onClick={() => toggleColumnAll(act.key)}
                            className={`inline-flex flex-col items-center gap-0.5 cursor-pointer disabled:cursor-default ${
                              allChecked ? 'text-blue-700' : 'text-slate-700'
                            }`}
                          >
                            <span>{act.label}</span>
                            <span className="text-[10px] font-normal text-slate-400">
                              {allChecked ? 'All On' : 'Toggle'}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                    <th className="py-3 pr-4 pl-2 text-right font-bold text-slate-700 w-20">
                      Row
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {MODULE_GROUPS.map((groupName) => {
                    const groupMods = SYSTEM_MODULES.filter(
                      (m) => m.group === groupName,
                    );
                    const groupAllOn = groupMods.every(
                      (m) =>
                        draftPerms[m.key].view &&
                        draftPerms[m.key].add &&
                        draftPerms[m.key].edit &&
                        draftPerms[m.key].delete,
                    );
                    return (
                      <React.Fragment key={groupName}>
                        <tr className="bg-slate-100/75">
                          <td
                            colSpan={5}
                            className="py-2 pl-4 pr-3 text-[11px] font-bold text-slate-700 tracking-wide"
                          >
                            {groupName}
                          </td>
                          <td className="py-2 pr-4 pl-2 text-right">
                            <button
                              type="button"
                              disabled={isEditorReadOnly}
                              onClick={() => toggleGroupAll(groupName)}
                              className="text-[11px] font-semibold text-blue-700 hover:underline disabled:opacity-45 cursor-pointer whitespace-nowrap"
                            >
                              {groupAllOn ? 'Uncheck group' : 'All in group'}
                            </button>
                          </td>
                        </tr>
                        {groupMods.map((mod) => {
                          const p = draftPerms[mod.key];
                          const rowAllOn =
                            p.view && p.add && p.edit && p.delete;
                          return (
                            <tr
                              key={mod.key}
                              className="hover:bg-blue-50/35 transition-colors"
                            >
                              <td className="sticky left-0 z-[1] bg-white/95 backdrop-blur-xs py-3 pl-3.5 sm:pl-4 pr-3 min-w-[165px]">
                                <p className="font-semibold text-slate-900">
                                  {mod.label}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2 sm:line-clamp-none">
                                  {mod.description}
                                </p>
                              </td>
                              {CRUD_ACTIONS.map((act) => {
                                const checked = p[act.key];
                                return (
                                  <td
                                    key={act.key}
                                    className="py-3 px-2 text-center"
                                  >
                                    <input
                                      type="checkbox"
                                      aria-label={`${mod.label} — ${act.label}`}
                                      checked={checked}
                                      disabled={isEditorReadOnly}
                                      onChange={() =>
                                        toggleCell(mod.key, act.key)
                                      }
                                      className="w-5 h-5 sm:w-4 sm:h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer disabled:cursor-not-allowed"
                                    />
                                  </td>
                                );
                              })}
                              <td className="py-3 pr-3.5 sm:pr-4 pl-2 text-right">
                                <button
                                  type="button"
                                  disabled={isEditorReadOnly}
                                  onClick={() => toggleModuleAll(mod.key)}
                                  className={`px-2.5 py-1.5 sm:px-2 sm:py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                                    rowAllOn
                                      ? 'text-blue-700 bg-blue-100/80 hover:bg-blue-200/70'
                                      : 'text-slate-600 hover:bg-slate-200/70'
                                  }`}
                                >
                                  {rowAllOn ? 'Full' : 'All'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Footer Save Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-600 tabular-nums">
                Granted:{' '}
                <strong className="text-slate-900">
                  {draftStats.modulesEnabled}/{SYSTEM_MODULES.length}
                </strong>{' '}
                modules ·{' '}
                <strong className="text-blue-700">
                  {draftStats.totalActions}/{draftStats.maxActions}
                </strong>{' '}
                CRUD actions (View / Add / Edit / Delete)
              </p>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                {mode === 'edit' && selectedRole && !isEditorReadOnly && (
                  <button
                    type="button"
                    onClick={() => selectRoleForEdit(selectedRole)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 sm:border-0 rounded-xl cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset
                  </button>
                )}
                {!isEditorReadOnly ? (
                  <button
                    type="submit"
                    data-testid="save-role-btn"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {mode === 'create'
                      ? 'Create Role'
                      : 'Save Role Permissions'}
                  </button>
                ) : (
                  <span className="text-xs text-amber-700 font-semibold">
                    Read-only view — your role cannot modify Role Permissions
                  </span>
                )}
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
