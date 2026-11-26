import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useIspStore } from '../../context/IspStoreContext';
import { SYSTEM_MODULES } from '../../data/seedData';
import type { PortalEmployee, PortalRole } from '../../types/isp';
import { formatDisplayDate } from '../../utils/dateFormat';

function summarizeRoleAccess(role?: PortalRole) {
  if (!role) {
    return { modules: 0, actions: 0, maxActions: SYSTEM_MODULES.length * 4 };
  }
  let modules = 0;
  let actions = 0;
  for (const mod of SYSTEM_MODULES) {
    const p = role.permissions[mod.key];
    if (p?.view) modules += 1;
    if (p?.view) actions += 1;
    if (p?.add) actions += 1;
    if (p?.edit) actions += 1;
    if (p?.delete) actions += 1;
  }
  return { modules, actions, maxActions: SYSTEM_MODULES.length * 4 };
}

export const EmployeeManagementPage: React.FC = () => {
  const {
    employees,
    roles,
    activeEmployee,
    activeRole,
    canPerform,
    setActiveEmployeeId,
    setUserSection,
    addEmployee,
    updateEmployee,
    deleteEmployee,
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
      return e.status === 'Active' && Boolean(r?.permissions.expenseApproval?.edit);
    }).length;
    return { total: employees.length, activeCount, adminCount, approverCount };
  }, [employees, roleMap]);

  const selectedModalRole = roleMap.get(roleId) ?? roles[0];
  const selectedModalRoleSummary = summarizeRoleAccess(selectedModalRole);

  const openCreateModal = () => {
    if (!canAdd) return;
    setEditingEmp(null);
    setFullName('');
    setEmail('');
    setPassword('123456');
    setShowPassword(false);
    setPhone('');
    setDesignation('');
    setRoleId(roles[1]?.id ?? roles[0]?.id ?? '');
    setStatus('Active');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (emp: PortalEmployee) => {
    if (!canEdit) return;
    setEditingEmp(emp);
    setFullName(emp.fullName);
    setEmail(emp.email);
    setPassword(emp.password || '123456');
    setShowPassword(false);
    setPhone(emp.phone || '');
    setDesignation(emp.designation);
    setRoleId(emp.roleId);
    setStatus(emp.status);
    setFormError(null);
    setShowModal(true);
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
        status,
      });
      setFeedback(
        `Updated employee "${fullName.trim()}" with role ${chosenRole.name}.`,
      );
    } else {
      const created = addEmployee({
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim(),
        phone: phone.trim() || undefined,
        designation: designation.trim() || chosenRole.name,
        roleId: chosenRole.id,
        status,
      });
      setFeedback(
        `Created employee "${created.fullName}" (${created.employeeCode} · ${created.role}) — ready to sign in and synced to Expense Entry staff dropdown.`,
      );
    }

    setShowModal(false);
  };

  const activeRoleSummary = summarizeRoleAccess(activeRole);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Employee Management · Staff Portal Accounts
          </p>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Employees &amp; Portal Credentials
          </h1>
          <p className="font-bengali text-xs text-slate-500 mt-1">
            পোর্টালের নতুন কর্মী তৈরি করুন, লগইন পাসওয়ার্ড সেট করুন এবং Role
            Management থেকে তৈরি রোল অ্যাসাইন করুন
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canViewRoles && (
            <button
              type="button"
              onClick={() => setUserSection('role-management')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 glass-panel hover:bg-white rounded-xl cursor-pointer whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer whitespace-nowrap"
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
            className="text-emerald-800 hover:text-emerald-950 font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-600">
              Total Employees
            </p>
            <Users className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          <p
            data-testid="emp-kpi-total"
            className="text-2xl font-bold font-mono text-slate-900 mt-2 tabular-nums"
          >
            {stats.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {stats.activeCount} active accounts
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-indigo-700">Super Admins</p>
            <Shield className="w-4 h-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="text-2xl font-bold font-mono text-indigo-700 mt-2 tabular-nums">
            {stats.adminCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Full portal governance access
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-emerald-700">
              Expense Approvers
            </p>
            <ShieldCheck
              className="w-4 h-4 text-emerald-600"
              aria-hidden="true"
            />
          </div>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-2 tabular-nums">
            {stats.approverCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Roles with approval edit rights
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-blue-700">
              Active Portal Session
            </p>
            <UserCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-slate-900 mt-2 truncate">
            {activeEmployee.fullName}
          </p>
          <p className="text-[11px] text-blue-700 font-semibold mt-0.5 truncate tabular-nums">
            {activeRole.name} · {activeRoleSummary.modules}/{SYSTEM_MODULES.length}{' '}
            modules
          </p>
        </div>
      </div>

      {/* Live Account Preview Switcher */}
      <section className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <KeyRound className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="font-semibold text-slate-800">
            Active Portal Session (Test Any Employee&apos;s Role Access):
          </span>
        </div>
        <select
          aria-label="Switch active portal user"
          value={activeEmployee.id}
          onChange={(e) => setActiveEmployeeId(e.target.value)}
          className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white/95"
        >
          {employees
            .filter((e) => e.status === 'Active')
            .map((emp) => {
              const r = roleMap.get(emp.roleId);
              const sum = summarizeRoleAccess(r);
              return (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} — {r?.name ?? emp.role} ({sum.modules}/
                  {SYSTEM_MODULES.length} modules · {sum.actions}/{sum.maxActions}{' '}
                  CRUD)
                </option>
              );
            })}
        </select>
      </section>

      {/* Employees Table */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Staff Directory ({employees.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Permissions are managed centrally in Role Management and inherited
              automatically by each employee&apos;s assigned role.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 pr-3">Employee &amp; Login</th>
                <th className="py-2.5 pr-3">Assigned Role</th>
                <th className="py-2.5 pr-3">Inherited CRUD Access</th>
                <th className="py-2.5 pr-3">Status &amp; Joined</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => {
                const empRole = roleMap.get(emp.roleId);
                const sum = summarizeRoleAccess(empRole);
                return (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pr-3 text-xs">
                      <p className="font-bold text-slate-900">
                        {emp.fullName}{' '}
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          ({emp.employeeCode})
                        </span>
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {emp.email}
                        {emp.phone ? ` · ${emp.phone}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 text-xs whitespace-nowrap">
                      <p className="font-semibold text-indigo-700">
                        {empRole?.name ?? emp.role}
                      </p>
                      <p className="text-slate-500 mt-0.5">{emp.designation}</p>
                    </td>
                    <td className="py-3.5 pr-3 text-xs tabular-nums">
                      <p className="font-semibold text-slate-800">
                        {sum.modules}/{SYSTEM_MODULES.length} system modules
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {sum.actions}/{sum.maxActions} View · Add · Edit · Delete
                        rights
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 text-xs whitespace-nowrap tabular-nums">
                      <p
                        className={
                          emp.status === 'Active'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-rose-600 font-semibold'
                        }
                      >
                        {emp.status}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatDisplayDate(emp.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-lg cursor-pointer"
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
                              onClick={() => deleteEmployee(emp.id)}
                              aria-label={`Delete ${emp.fullName}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="glass-modal rounded-2xl w-full max-w-lg p-6 my-auto">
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
                  Set portal login credentials and assign a role from Role
                  Management.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close employee modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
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
                    className="w-full px-3 py-2 text-sm rounded-xl glass-input"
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
                    className="w-full px-3 py-2 text-sm rounded-xl glass-input"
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
                      className="w-full pl-3 pr-9 py-2 text-sm font-mono rounded-xl glass-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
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
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl glass-input"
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
                    className="w-full px-3 py-2 text-sm rounded-xl glass-input"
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
                    className="w-full px-3 py-2 text-sm rounded-xl glass-input"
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
                    className="w-full px-3 py-2 text-sm rounded-xl glass-input"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Selected Role Permission Summary */}
              {selectedModalRole && (
                <div className="rounded-xl bg-indigo-50/75 border border-indigo-200/80 p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-indigo-950">
                      Role Permissions: {selectedModalRole.name}
                    </p>
                    <span className="font-mono text-[11px] font-semibold text-indigo-700 tabular-nums">
                      {selectedModalRoleSummary.modules}/{SYSTEM_MODULES.length}{' '}
                      modules · {selectedModalRoleSummary.actions}/
                      {selectedModalRoleSummary.maxActions} CRUD
                    </span>
                  </div>
                  <p className="text-[11px] text-indigo-900/80 mt-1">
                    {selectedModalRole.description}
                  </p>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200/70">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-employee-btn"
                  className="px-5 py-2 text-xs font-semibold text-white glass-btn-primary rounded-xl cursor-pointer"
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
