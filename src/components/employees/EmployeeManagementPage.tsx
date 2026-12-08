import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import {
  cloneRolePermissions,
  createEmptyRolePermissions,
  createFullRolePermissions,
  resolveEmployeePermissions,
  SYSTEM_MODULES,
} from '../../data/seedData';
import type {
  CrudAction,
  PortalEmployee,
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

function summarizePermissions(perms?: RoleModulePermissions) {
  if (!perms) {
    return { modules: 0, actions: 0, maxActions: SYSTEM_MODULES.length * 4 };
  }
  let modules = 0;
  let actions = 0;
  for (const mod of SYSTEM_MODULES) {
    const p = perms[mod.key];
    if (p?.view) modules += 1;
    if (p?.view) actions += 1;
    if (p?.add) actions += 1;
    if (p?.edit) actions += 1;
    if (p?.delete) actions += 1;
  }
  return { modules, actions, maxActions: SYSTEM_MODULES.length * 4 };
}

function formatCrudShort(p: RoleModulePermissions[SystemModuleKey]): string {
  const letters: string[] = [];
  if (p.view) letters.push('V');
  if (p.add) letters.push('A');
  if (p.edit) letters.push('E');
  if (p.delete) letters.push('D');
  return letters.join('/');
}

export const EmployeeManagementPage: React.FC = () => {
  const {
    employees,
    roles,
    activeEmployee,
    activeRole,
    activePermissions,
    canPerform,
    startEmployeePreview,
    setUserSection,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    appsScriptConfig,
    autoSyncState,
    lastSyncError,
    pushChangesNow,
  } = useIspStore();

  const canAdd = canPerform('employeeManagement', 'add');
  const canEdit = canPerform('employeeManagement', 'edit');
  const canDelete = canPerform('employeeManagement', 'delete');
  const canViewRoles = canPerform('roleManagement', 'view');

  const [showModal, setShowModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<PortalEmployee | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [roleId, setRoleId] = useState<string>(roles[1]?.id ?? roles[0]?.id ?? '');
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active');
  const [permissionMode, setPermissionMode] = useState<'role' | 'custom'>('role');
  const [draftCustomPerms, setDraftCustomPerms] = useState<RoleModulePermissions>(() =>
    createEmptyRolePermissions(),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const roleMap = useMemo(() => {
    const m = new Map<string, PortalRole>();
    roles.forEach((r) => m.set(r.id, r));
    return m;
  }, [roles]);

  const stats = useMemo(() => {
    const activeCount = employees.filter((e) => e.status === 'Active').length;
    const adminCount = employees.filter(
      (e) => roleMap.get(e.roleId)?.isSystem || e.role === 'Super Admin',
    ).length;
    const approverCount = employees.filter((e) => {
      const r = roleMap.get(e.roleId);
      const perms = resolveEmployeePermissions(e, r);
      return e.status === 'Active' && Boolean(perms.expenseApproval?.edit);
    }).length;
    return { total: employees.length, activeCount, adminCount, approverCount };
  }, [employees, roleMap]);

  const selectedModalRole = roleMap.get(roleId) ?? roles[0];
  const selectedModalRoleSummary = summarizePermissions(
    selectedModalRole?.permissions,
  );
  const customDraftSummary = useMemo(
    () => summarizePermissions(draftCustomPerms),
    [draftCustomPerms],
  );

  const openCreateModal = () => {
    if (!canAdd) return;
    const defaultRole = roles[1] ?? roles[0];
    setEditingEmp(null);
    setFullName('');
    setEmail('');
    setPassword('123456');
    setShowPassword(false);
    setPhone('');
    setDesignation('');
    setRoleId(defaultRole?.id ?? '');
    setStatus('Active');
    setPermissionMode('role');
    setDraftCustomPerms(
      defaultRole
        ? cloneRolePermissions(defaultRole.permissions)
        : createEmptyRolePermissions(),
    );
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (
    emp: PortalEmployee,
    options?: { openCustomPermissions?: boolean },
  ) => {
    if (!canEdit) return;
    const empRole = roleMap.get(emp.roleId) ?? roles[0];
    const hasCustom =
      emp.permissionMode === 'custom' && Boolean(emp.customPermissions);
    const nextMode: 'role' | 'custom' = options?.openCustomPermissions
      ? 'custom'
      : hasCustom
        ? 'custom'
        : 'role';
    const initialMatrix = hasCustom && emp.customPermissions
      ? cloneRolePermissions(emp.customPermissions)
      : empRole
        ? cloneRolePermissions(empRole.permissions)
        : createEmptyRolePermissions();

    setEditingEmp(emp);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setPassword(emp.password || '123456');
    setShowPassword(false);
    setPhone(emp.phone || '');
    setDesignation(emp.designation);
    setRoleId(emp.roleId);
    setStatus(emp.status);
    setPermissionMode(nextMode);
    setDraftCustomPerms(initialMatrix);
    setFormError(null);
    setShowModal(true);
  };

  const handlePermissionModeChange = (nextMode: 'role' | 'custom') => {
    setPermissionMode(nextMode);
    if (nextMode === 'custom') {
      // Seed custom matrix from existing custom permissions (if any) or currently chosen role
      if (
        editingEmp?.permissionMode === 'custom' &&
        editingEmp.customPermissions &&
        editingEmp.roleId === roleId
      ) {
        setDraftCustomPerms(cloneRolePermissions(editingEmp.customPermissions));
      } else if (selectedModalRole) {
        setDraftCustomPerms(cloneRolePermissions(selectedModalRole.permissions));
      }
    }
  };

  const toggleCustomCell = (moduleKey: SystemModuleKey, action: CrudAction) => {
    setDraftCustomPerms((prev) => {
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

  const toggleCustomModuleAll = (moduleKey: SystemModuleKey) => {
    setDraftCustomPerms((prev) => {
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

  const toggleCustomColumnAll = (action: CrudAction) => {
    setDraftCustomPerms((prev) => {
      const allOn = SYSTEM_MODULES.every((m) => prev[m.key][action]);
      const nextVal = !allOn;
      const next = cloneRolePermissions(prev);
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

  const toggleCustomGroupAll = (groupName: (typeof MODULE_GROUPS)[number]) => {
    const groupMods = SYSTEM_MODULES.filter((m) => m.group === groupName);
    setDraftCustomPerms((prev) => {
      const allOn = groupMods.every(
        (m) =>
          prev[m.key].view &&
          prev[m.key].add &&
          prev[m.key].edit &&
          prev[m.key].delete,
      );
      const next = cloneRolePermissions(prev);
      for (const m of groupMods) {
        next[m.key] = allOn
          ? { view: false, add: false, edit: false, delete: false }
          : { view: true, add: true, edit: true, delete: true };
      }
      return next;
    });
  };

  const applyCustomPreset = (
    preset: 'role' | 'full' | 'view-only' | 'clear',
  ) => {
    if (preset === 'role') {
      setDraftCustomPerms(
        selectedModalRole
          ? cloneRolePermissions(selectedModalRole.permissions)
          : createEmptyRolePermissions(),
      );
      return;
    }
    if (preset === 'full') {
      setDraftCustomPerms(createFullRolePermissions());
      return;
    }
    if (preset === 'clear') {
      setDraftCustomPerms(createEmptyRolePermissions());
      return;
    }
    const viewOnly = createEmptyRolePermissions();
    for (const mod of SYSTEM_MODULES) {
      viewOnly[mod.key] = { view: true, add: false, edit: false, delete: false };
    }
    setDraftCustomPerms(viewOnly);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      setFormError('Employee full name and portal email/username are required.');
      return;
    }
    if (!password.trim() || password.trim().length < 4) {
      setFormError('Portal login password must be at least 4 characters.');
      return;
    }

    const chosenRole = roleMap.get(roleId) ?? roles[0];
    if (!chosenRole) {
      setFormError('Please select a valid role.');
      return;
    }

    if (editingEmp) {
      updateEmployee(editingEmp.id, {
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim(),
        phone: phone.trim() || undefined,
        designation: designation.trim() || chosenRole.name,
        roleId: chosenRole.id,
        permissionMode,
        customPermissions:
          permissionMode === 'custom' ? draftCustomPerms : undefined,
        status,
      });
      setFeedback(
        permissionMode === 'custom'
          ? `Updated "${fullName.trim()}" (${chosenRole.name}) with ${customDraftSummary.modules}/${SYSTEM_MODULES.length} custom modules.`
          : `Updated employee "${fullName.trim()}" with ${chosenRole.name} role permissions.`,
      );
    } else {
      const created = addEmployee({
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim(),
        phone: phone.trim() || undefined,
        designation: designation.trim() || chosenRole.name,
        roleId: chosenRole.id,
        permissionMode,
        customPermissions:
          permissionMode === 'custom' ? draftCustomPerms : undefined,
        status,
      });
      setFeedback(
        `Created employee "${created.fullName}" (${created.employeeCode} · ${
          permissionMode === 'custom' ? `${created.role} · Custom` : created.role
        }) — ready to sign in and synced to Google Sheet.`,
      );
    }

    setShowModal(false);
  };

  const activeAccessSummary = summarizePermissions(activePermissions);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Employee Management · Staff Portal Accounts
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
            Employees &amp; Portal Credentials
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            পোর্টালের নতুন কর্মী তৈরি করুন, লগইন পাসওয়ার্ড সেট করুন এবং প্রতিটি
            কর্মীর জন্য রোল অথবা আলাদা কাস্টম পারমিশন নির্ধারণ করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {canViewRoles && (
            <button
              type="button"
              onClick={() => setUserSection('role-management')}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-700 glass-panel hover:bg-white rounded-xl cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              Role Management
            </button>
          )}
          {canAdd && (
            <button
              type="button"
              onClick={openCreateModal}
              data-testid="create-employee-btn"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          data-testid="employee-feedback-banner"
          className="rounded-xl glass-panel border-emerald-300/80 bg-emerald-50/75 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {feedback}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {appsScriptConfig.webAppUrl && autoSyncState === 'error' && lastSyncError && (
        <div
          role="alert"
          className="rounded-xl px-4 py-2.5 bg-rose-50/95 border border-rose-200 text-xs font-medium text-rose-800 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Google Sheet Sync Error: {lastSyncError}</span>
          </span>
          <button
            type="button"
            onClick={() => void pushChangesNow()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
          >
            Retry Sync
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-slate-600">
              Total Employees
            </p>
            <Users className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <p
            data-testid="emp-kpi-total"
            className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-1.5 sm:mt-2 tabular-nums"
          >
            {stats.total}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            {stats.activeCount} active accounts
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-indigo-700">
              Super Admins
            </p>
            <Shield className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-indigo-700 mt-1.5 sm:mt-2 tabular-nums">
            {stats.adminCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            Full governance access
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-emerald-700">
              Expense Approvers
            </p>
            <ShieldCheck
              className="w-4 h-4 text-emerald-600 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono text-emerald-700 mt-1.5 sm:mt-2 tabular-nums">
            {stats.approverCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 sm:mt-1">
            Approval edit rights
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-semibold text-blue-700">
              Active Session
            </p>
            <UserCheck className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5 sm:mt-2 truncate">
            {activeEmployee.fullName}
          </p>
          <p className="text-xs text-blue-700 font-semibold mt-0.5 truncate tabular-nums">
            {activeRole.name}
            {activeEmployee.permissionMode === 'custom' ? ' (Custom)' : ''} ·{' '}
            {activeAccessSummary.modules}/{SYSTEM_MODULES.length} modules
          </p>
        </div>
      </div>

      {/* Live Account Preview Switcher */}
      <section className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2 text-xs">
          <KeyRound className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="font-semibold text-slate-800">
            Preview Staff Portal View (Opens Employee&apos;s Permitted Pages):
          </span>
        </div>
        <select
          aria-label="Preview employee portal access"
          value={activeEmployee.id}
          onChange={(e) => {
            if (e.target.value !== activeEmployee.id) {
              startEmployeePreview(e.target.value);
            }
          }}
          className="w-full sm:w-auto sm:max-w-md px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 text-sm sm:text-xs font-semibold rounded-xl border border-slate-200 bg-white/95"
        >
          {employees
            .filter((e) => e.status === 'Active')
            .map((emp) => {
              const r = roleMap.get(emp.roleId);
              const perms = resolveEmployeePermissions(emp, r);
              const sum = summarizePermissions(perms);
              return (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} — {r?.name ?? emp.role}
                  {emp.permissionMode === 'custom' ? ' (Custom)' : ''} ({sum.modules}/
                  {SYSTEM_MODULES.length} modules · {sum.actions}/{sum.maxActions}{' '}
                  CRUD)
                </option>
              );
            })}
        </select>
      </section>

      {/* Employees Table */}
      <section className="glass-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Staff Directory ({employees.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Each employee inherits permissions from their assigned role by
              default, or can be granted custom module-by-module CRUD
              permissions.
            </p>
          </div>
        </div>

        <div className="md:overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Employee &amp; Login</th>
                <th className="py-2.5 pr-3">Assigned Role</th>
                <th className="py-2.5 pr-3">Effective Access</th>
                <th className="py-2.5 pr-3">Status &amp; Joined</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-slate-100">
              {employees.map((emp) => {
                const empRole = roleMap.get(emp.roleId);
                const empPerms = resolveEmployeePermissions(emp, empRole);
                const sum = summarizePermissions(empPerms);
                const isCustom =
                  emp.permissionMode === 'custom' && Boolean(emp.customPermissions);
                return (
                  <tr
                    key={emp.id}
                    className="block md:table-row rounded-2xl md:rounded-none border border-slate-200/80 md:border-0 bg-white/80 md:bg-transparent p-3.5 md:p-0 shadow-xs md:shadow-none md:hover:bg-slate-50/70"
                  >
                    <td className="flex items-start justify-between gap-2 md:table-cell pb-2.5 mb-2 border-b border-slate-100 md:border-0 md:mb-0 md:py-3.5 md:pr-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {emp.fullName}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-400">
                            ({emp.employeeCode})
                          </span>
                        </p>
                        <p className="text-slate-500 mt-0.5 break-all sm:break-normal">
                          {emp.email}
                          {emp.phone ? ` · ${emp.phone}` : ''}
                        </p>
                      </div>
                      <span
                        className={`md:hidden text-xs font-semibold shrink-0 ${
                          emp.status === 'Active'
                            ? 'text-emerald-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {emp.status}
                      </span>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3.5 md:pr-3 text-xs whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Assigned Role
                      </span>
                      <div className="text-right md:text-left">
                        <p className="font-semibold text-indigo-700">
                          {empRole?.name ?? emp.role}
                        </p>
                        <p className="text-slate-500 md:mt-0.5">{emp.designation}</p>
                      </div>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3.5 md:pr-3 text-xs tabular-nums">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Access
                      </span>
                      <div className="text-right md:text-left">
                        <p className="font-semibold text-slate-800">
                          {sum.modules}/{SYSTEM_MODULES.length} system modules
                        </p>
                        <p
                          className={`text-xs md:text-[11px] md:mt-0.5 ${
                            isCustom
                              ? 'text-blue-700 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {isCustom ? 'Custom access' : 'Role default'} ·{' '}
                          {sum.actions}/{sum.maxActions} CRUD rights
                        </p>
                      </div>
                    </td>
                    <td className="flex items-center justify-between gap-2 md:table-cell py-1 md:py-3.5 md:pr-3 text-xs whitespace-nowrap tabular-nums">
                      <span className="text-xs font-semibold text-slate-500 md:hidden">
                        Joined
                      </span>
                      <div className="text-right md:text-left">
                        <p
                          className={`hidden md:block ${
                            emp.status === 'Active'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-rose-600 font-semibold'
                          }`}
                        >
                          {emp.status}
                        </p>
                        <p className="text-xs md:text-[11px] text-slate-500 md:mt-0.5">
                          {formatDisplayDate(emp.createdAt)}
                        </p>
                      </div>
                    </td>
                    <td className="block md:table-cell pt-2.5 mt-2 border-t border-slate-100 md:border-0 md:mt-0 md:py-3.5 md:text-right whitespace-nowrap">
                      <div className="flex flex-wrap md:inline-flex items-center gap-1.5 md:gap-1">
                        {emp.status === 'Active' && emp.id !== activeEmployee.id && (
                          <button
                            type="button"
                            onClick={() => startEmployeePreview(emp.id)}
                            title={`Preview ${emp.fullName}'s portal view`}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-2.5 py-2 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-slate-700 bg-slate-100/80 md:bg-transparent hover:bg-slate-100 rounded-lg cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              openEditModal(emp, { openCustomPermissions: true })
                            }
                            data-testid={`emp-permissions-btn-${emp.id}`}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-2.5 py-2 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-indigo-700 bg-indigo-50/80 md:bg-transparent hover:bg-indigo-50 rounded-lg cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            Permissions
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1 px-2.5 py-2 md:py-1.5 min-h-[44px] md:min-h-0 text-xs font-semibold text-blue-700 bg-blue-50/80 md:bg-transparent hover:bg-blue-50 rounded-lg cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                        )}
                        {canDelete &&
                          employees.length > 1 &&
                          emp.id !== activeEmployee.id && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteEmployee(emp.id);
                                if (appsScriptConfig.webAppUrl) {
                                  void pushChangesNow();
                                }
                                setFeedback(
                                  `Deleted employee "${emp.fullName}" permanently.`,
                                );
                              }}
                              aria-label={`Delete ${emp.fullName}`}
                              className="inline-flex items-center justify-center p-2 md:p-1.5 min-w-[44px] min-h-[44px] md:min-w-0 md:min-h-0 text-slate-500 md:text-slate-400 hover:text-rose-600 bg-rose-50/60 md:bg-transparent hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 md:w-3.5 md:h-3.5" />
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create / Edit Employee Modal */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="emp-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-3xl p-4 sm:p-6 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  id="emp-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  {editingEmp
                    ? `Edit Employee — ${editingEmp.fullName}`
                    : 'Add New Employee'}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure login credentials, base role, and optional
                  per-employee custom module permissions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close employee modal"
                className="p-2 sm:p-1 min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p className="mb-3 p-2.5 rounded-lg bg-rose-50 text-xs text-rose-700">
                {formError}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="emp-fullname"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Full Name *
                  </label>
                  <input
                    id="emp-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Hasan Mahmud"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input"
                  />
                </div>
                <div>
                  <label
                    htmlFor="emp-email"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Portal Email / Username *
                  </label>
                  <input
                    id="emp-email"
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g. hasan@speednetrupsha.net"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="emp-password"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Portal Login Password *
                  </label>
                  <div className="relative">
                    <input
                      id="emp-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 4 characters"
                      className="w-full pl-3 pr-11 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-xl glass-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="emp-phone"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Phone (Optional)
                  </label>
                  <input
                    id="emp-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm font-mono rounded-xl glass-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="emp-designation"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Designation
                  </label>
                  <input
                    id="emp-designation"
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="e.g. Billing Officer"
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input"
                  />
                </div>

                <div>
                  <label
                    htmlFor="emp-role"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Assigned Role *
                  </label>
                  <select
                    id="emp-role"
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="emp-status"
                    className="block font-semibold text-slate-700 mb-1"
                  >
                    Account Status
                  </label>
                  <select
                    id="emp-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as 'Active' | 'Inactive')
                    }
                    className="w-full px-3 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-sm rounded-xl glass-input"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Per-Employee Permission Mode Selector */}
              <div className="rounded-xl border border-slate-200/80 bg-white/75 p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <p className="font-bold text-slate-900">
                      Employee Module &amp; CRUD Permissions
                    </p>
                    <p className="text-xs sm:text-[11px] text-slate-500 mt-0.5">
                      Use the assigned role defaults or set individual
                      permissions specifically for this employee.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200/80 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => handlePermissionModeChange('role')}
                      data-testid="perm-mode-role"
                      className={`px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs sm:text-[11px] font-semibold rounded-lg transition-colors cursor-pointer truncate ${
                        permissionMode === 'role'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Inherit Role ({selectedModalRole?.name})
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermissionModeChange('custom')}
                      data-testid="perm-mode-custom"
                      className={`px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 text-xs sm:text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                        permissionMode === 'custom'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Custom for Employee
                    </button>
                  </div>
                </div>

                {permissionMode === 'role' && selectedModalRole && (
                  <div className="rounded-xl bg-indigo-50/75 border border-indigo-200/80 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-indigo-950">
                          Inheriting from {selectedModalRole.name}
                        </p>
                        <p className="text-[11px] text-indigo-900/75 mt-0.5">
                          {selectedModalRole.description}
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-indigo-700 tabular-nums">
                        {selectedModalRoleSummary.modules}/{SYSTEM_MODULES.length}{' '}
                        modules · {selectedModalRoleSummary.actions}/
                        {selectedModalRoleSummary.maxActions} CRUD
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {SYSTEM_MODULES.filter(
                        (m) => selectedModalRole.permissions[m.key]?.view,
                      ).map((m) => (
                        <span
                          key={m.key}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/90 border border-indigo-200/80 text-[11px] text-slate-800"
                        >
                          <span className="font-medium">{m.label}</span>
                          <span className="font-mono text-[10px] text-indigo-700">
                            {formatCrudShort(selectedModalRole.permissions[m.key])}
                          </span>
                        </span>
                      ))}
                      {selectedModalRoleSummary.modules === 0 && (
                        <span className="text-[11px] text-amber-800 font-medium">
                          No modules enabled on this role.
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePermissionModeChange('custom')}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customize specific permissions just for{' '}
                      {fullName.trim() || 'this employee'}
                    </button>
                  </div>
                )}

                {permissionMode === 'custom' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-blue-800 tabular-nums">
                        Custom Access: {customDraftSummary.modules}/
                        {SYSTEM_MODULES.length} modules ·{' '}
                        {customDraftSummary.actions}/
                        {customDraftSummary.maxActions} CRUD
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedModalRole && (
                          <button
                            type="button"
                            onClick={() => applyCustomPreset('role')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Copy {selectedModalRole.name}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => applyCustomPreset('view-only')}
                          className="px-2.5 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                        >
                          View Only
                        </button>
                        <button
                          type="button"
                          onClick={() => applyCustomPreset('full')}
                          className="px-2.5 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                        >
                          Full Access
                        </button>
                        <button
                          type="button"
                          onClick={() => applyCustomPreset('clear')}
                          className="px-2.5 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          Clear All
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[340px] overflow-auto rounded-xl border border-slate-200/90 bg-white">
                      <table className="w-full min-w-[460px] text-left border-collapse text-xs">
                        <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
                          <tr className="text-slate-600">
                            <th className="sticky left-0 z-20 bg-slate-50 py-2.5 pl-3 pr-2 font-bold text-slate-800">
                              System Module
                            </th>
                            {CRUD_ACTIONS.map((act) => {
                              const allChecked = SYSTEM_MODULES.every(
                                (m) => draftCustomPerms[m.key][act.key],
                              );
                              return (
                                <th
                                  key={act.key}
                                  className="py-2.5 px-2 text-center font-bold w-14 sm:w-16"
                                >
                                  <button
                                    type="button"
                                    onClick={() => toggleCustomColumnAll(act.key)}
                                    className={`inline-flex flex-col items-center cursor-pointer ${
                                      allChecked
                                        ? 'text-blue-700'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    <span>{act.label}</span>
                                    <span className="text-[10px] font-normal text-slate-400">
                                      {allChecked ? 'All' : 'Toggle'}
                                    </span>
                                  </button>
                                </th>
                              );
                            })}
                            <th className="py-2.5 pr-3 pl-2 text-right font-bold text-slate-700 w-16">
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
                                draftCustomPerms[m.key].view &&
                                draftCustomPerms[m.key].add &&
                                draftCustomPerms[m.key].edit &&
                                draftCustomPerms[m.key].delete,
                            );
                            return (
                              <React.Fragment key={groupName}>
                                <tr className="bg-slate-100/80">
                                  <td
                                    colSpan={5}
                                    className="py-1.5 pl-3 pr-2 text-[11px] font-bold text-slate-700"
                                  >
                                    {groupName}
                                  </td>
                                  <td className="py-1.5 pr-3 pl-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleCustomGroupAll(groupName)
                                      }
                                      className="text-[10px] font-semibold text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
                                    >
                                      {groupAllOn ? 'Uncheck' : 'All'}
                                    </button>
                                  </td>
                                </tr>
                                {groupMods.map((mod) => {
                                  const p = draftCustomPerms[mod.key];
                                  const rowAllOn =
                                    p.view && p.add && p.edit && p.delete;
                                  return (
                                    <tr
                                      key={mod.key}
                                      className="hover:bg-blue-50/40"
                                    >
                                      <td className="sticky left-0 z-[1] bg-white py-2.5 sm:py-2 pl-3 pr-2">
                                        <p className="font-semibold text-slate-900">
                                          {mod.label}
                                        </p>
                                      </td>
                                      {CRUD_ACTIONS.map((act) => (
                                        <td
                                          key={act.key}
                                          className="py-2.5 sm:py-2 px-2 text-center"
                                        >
                                          <input
                                            type="checkbox"
                                            aria-label={`${mod.label} — ${act.label}`}
                                            checked={p[act.key]}
                                            onChange={() =>
                                              toggleCustomCell(mod.key, act.key)
                                            }
                                            className="w-5 h-5 sm:w-4 sm:h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                                          />
                                        </td>
                                      ))}
                                      <td className="py-2.5 sm:py-2 pr-3 pl-2 text-right">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            toggleCustomModuleAll(mod.key)
                                          }
                                          className={`px-2.5 py-1 sm:px-2 sm:py-0.5 text-[11px] sm:text-[10px] font-semibold rounded cursor-pointer ${
                                            rowAllOn
                                              ? 'bg-blue-100 text-blue-700'
                                              : 'text-slate-600 hover:bg-slate-100'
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
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-slate-600 border border-slate-200 sm:border-0 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-employee-btn"
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer"
                >
                  {editingEmp ? 'Update Employee' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
