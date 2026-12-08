import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import Logo from '../../../components/Logo';
import Button from '../../../components/ui/Button';
import FormField from '../../../components/ui/FormField';
import { useAuth } from '../../../context/AuthContext';
import { getErrorMessage } from '../../../services/api';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/admin" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(form.email, form.password);
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink-950 p-12 text-white lg:flex">
        <div className="absolute inset-0 animate-gradient bg-aurora bg-[length:200%_200%] opacity-40" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,rgb(255_255_255/0.18),transparent_45%)]" />
        <div className="absolute -right-24 -bottom-24 size-96 rounded-full bg-glow-pink/30 blur-3xl" />
        <div className="relative"><Logo light subtitle="Technologies Pvt Ltd" /></div>
        <div>
          <h1 className="relative font-display text-5xl leading-tight font-black">
            Cricket Tournament
            <br />
            Video Platform
          </h1>
          <p className="relative mt-4 max-w-md text-white/80">
            Manage tournaments, fixtures and YouTube broadcasts. Live telecast and automatic replay publishing in one place.
          </p>
        </div>
        <p className="relative font-display text-sm text-white/80 italic">One Ground. Every Match. Every Moment. Online.</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <h2 className="font-display text-3xl font-extrabold text-slate-900">Admin sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your administrator or operator account.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </div>
            )}
            <FormField label="Email" htmlFor="email">
              <div className="relative">
                <Mail className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  className="input pl-9"
                  value={form.email}
                  onChange={update('email')}
                  required
                />
              </div>
            </FormField>
            <FormField label="Password" htmlFor="password">
              <div className="relative">
                <Lock className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="input pl-9"
                  value={form.password}
                  onChange={update('password')}
                  required
                />
              </div>
            </FormField>
            <Button type="submit" loading={submitting} className="w-full">
              Sign in
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
