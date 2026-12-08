import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Pencil } from 'lucide-react';
import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import FormField from '../../../components/ui/FormField';
import { PageLoader } from '../../../components/ui/Spinner';
import useAsync from '../../../hooks/useAsync';
import { useAuth } from '../../../context/AuthContext';
import { createUser, listUsers, updateUser } from './user.service';
import { getErrorMessage, getFieldErrors } from '../../../services/api';
import { formatDateTime } from '../../../utils/format';

const EMPTY = { name: '', email: '', password: '', role: 'operator', is_active: true };

function UserFormModal({ open, user, onClose, onSaved }) {
  const isEdit = Boolean(user);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(user ? { name: user.name, email: user.email, password: '', role: user.role, is_active: user.is_active } : EMPTY);
  }, [open, user]);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      if (isEdit) {
        const { name, role, is_active, password } = form;
        await updateUser(user.id, { name, role, is_active, ...(password && { password }) });
      } else {
        const { name, email, password, role } = form;
        await createUser({ name, email, password, role });
      }
      toast.success(isEdit ? 'User updated' : 'User created');
      onSaved();
    } catch (err) {
      setErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={isEdit ? 'Edit user' : 'New user'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="user-form" loading={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField label="Name" htmlFor="u-name" required error={errors.name}>
          <input id="u-name" className="input" value={form.name} onChange={set('name')} />
        </FormField>
        <FormField label="Email" htmlFor="u-email" required error={errors.email}>
          <input id="u-email" type="email" className="input" value={form.email} onChange={set('email')} disabled={isEdit} />
        </FormField>
        <FormField
          label={isEdit ? 'New password' : 'Password'}
          htmlFor="u-password"
          required={!isEdit}
          error={errors.password}
          hint={isEdit ? 'Leave empty to keep the current password' : 'At least 8 characters'}
        >
          <input id="u-password" type="password" autoComplete="new-password" className="input" value={form.password} onChange={set('password')} />
        </FormField>
        <FormField label="Role" htmlFor="u-role" error={errors.role} hint="Operators can view the console; admins can change data.">
          <select id="u-role" className="input" value={form.role} onChange={set('role')}>
            <option value="operator">Operator</option>
            <option value="admin">Admin</option>
          </select>
        </FormField>
        {isEdit && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={set('is_active')} className="size-4 rounded border-slate-300" />
            Account active
          </label>
        )}
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const { data: users, loading, error, reload } = useAsync(() => listUsers(), []);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  return (
    <>
      <PageHeader
        title="Users"
        description="Admin and broadcast operator accounts."
        actions={
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            New user
          </Button>
        }
      />
      <div className="card overflow-x-auto">
        {loading ? (
          <PageLoader />
        ) : error ? (
          <p className="p-5 text-sm text-red-600">{error}</p>
        ) : (
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="table-th">Name</th>
                <th className="table-th">Email</th>
                <th className="table-th">Role</th>
                <th className="table-th">Status</th>
                <th className="table-th">Last login</th>
                <th className="table-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="table-td font-medium">
                    {u.name} {u.id === me.id && <span className="text-xs text-slate-400">(you)</span>}
                  </td>
                  <td className="table-td">{u.email}</td>
                  <td className="table-td capitalize">{u.role}</td>
                  <td className="table-td">
                    <span className={`text-xs font-semibold ${u.is_active ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="table-td text-xs">{formatDateTime(u.last_login_at)}</td>
                  <td className="table-td text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Pencil}
                      aria-label={`Edit ${u.name}`}
                      onClick={() => {
                        setEditing(u);
                        setFormOpen(true);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <UserFormModal
        open={formOpen}
        user={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          reload();
        }}
      />
    </>
  );
}
