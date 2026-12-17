import { motion } from 'framer-motion';
import { ArrowRight, Building2, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errorMessage } from '../lib/api';
import { cx } from '../lib/format';
import { AuthAside } from './LoginPage';

type RegisterRole = 'business' | 'retailer' | 'ngo';

const ROLE_OPTIONS: { value: RegisterRole; label: string; hint: string }[] = [
  { value: 'business', label: 'Food Business', hint: 'Restaurant, kitchen or caterer' },
  { value: 'retailer', label: 'Supermarket / Retailer', hint: 'Store or distribution stock' },
  { value: 'ngo', label: 'NGO / Food Bank', hint: 'Recipient or recovery partner' },
];

export default function RegisterPage() {
  const { user, register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [organization, setOrganization] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<RegisterRole>('business');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const validate = () => {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = 'Enter your full name.';
    if (organization.trim().length < 2) next.organization = 'Enter your organization name.';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'Include at least one letter and one number.';
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setServerError('');
    if (!validate()) return;
    setLoading(true);
    try {
      const created = await register({
        full_name: fullName.trim(),
        organization_name: organization.trim(),
        email: email.trim(),
        password,
        role,
      });
      toast('success', 'Workspace ready', `Welcome, ${created.full_name}. Your ${created.role_label.toLowerCase()} account is active.`);
      navigate('/app', { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const clearError = (key: string) => {
    setServerError('');
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
      <AuthAside variant="register" />
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-16">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/login" className="text-sm font-semibold text-forest-700 transition hover:text-forest-950">← Back to sign in</Link>
        </div>

        <div className="mx-auto flex w-full max-w-[500px] flex-1 flex-col justify-center py-8">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <p className="eyebrow text-forest-600">Create your workspace</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-forest-950">Join the recovery network</h2>
            <p className="mt-2 text-sm text-muted">Partner accounts are for food businesses, retailers and NGOs. Administrator accounts are provisioned separately for security.</p>

            <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
              {serverError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700" role="alert">{serverError}</div>
              )}

              <div>
                <span className="field-label">Account type</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {ROLE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setRole(option.value)}
                      className={cx(
                        'rounded-xl border px-3 py-2.5 text-left transition',
                        role === option.value ? 'border-forest-700 bg-forest-800 text-white shadow-soft' : 'border-line bg-white text-forest-950 hover:border-forest-300 hover:bg-forest-50/50',
                      )}
                      aria-pressed={role === option.value}
                    >
                      <p className="text-xs font-bold">{option.label}</p>
                      <p className={cx('mt-0.5 text-[10px] leading-snug', role === option.value ? 'text-forest-100/70' : 'text-muted')}>{option.hint}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="reg-name">Full name</label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                    <input id="reg-name" className={cx('field !pl-10', errors.fullName && 'field-error')} value={fullName} onChange={(e) => { setFullName(e.target.value); clearError('fullName'); }} placeholder="Your name" autoComplete="name" />
                  </div>
                  {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>}
                </div>
                <div>
                  <label className="field-label" htmlFor="reg-org">Organization</label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                    <input id="reg-org" className={cx('field !pl-10', errors.organization && 'field-error')} value={organization} onChange={(e) => { setOrganization(e.target.value); clearError('organization'); }} placeholder="Organization name" autoComplete="organization" />
                  </div>
                  {errors.organization && <p className="mt-1 text-xs text-red-600">{errors.organization}</p>}
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="reg-email">Work email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                  <input id="reg-email" type="email" className={cx('field !pl-10', errors.email && 'field-error')} value={email} onChange={(e) => { setEmail(e.target.value); clearError('email'); }} placeholder="you@organisation.org" autoComplete="email" />
                </div>
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor="reg-password">Password</label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                    <input id="reg-password" type={showPassword ? 'text' : 'password'} className={cx('field !pl-10 !pr-10', errors.password && 'field-error')} value={password} onChange={(e) => { setPassword(e.target.value); clearError('password'); }} placeholder="8+ chars, letter + number" autoComplete="new-password" />
                    <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-forest-50" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
                </div>
                <div>
                  <label className="field-label" htmlFor="reg-confirm">Confirm password</label>
                  <input id="reg-confirm" type={showPassword ? 'text' : 'password'} className={cx('field', errors.confirm && 'field-error')} value={confirm} onChange={(e) => { setConfirm(e.target.value); clearError('confirm'); }} placeholder="Repeat password" autoComplete="new-password" />
                  {errors.confirm && <p className="mt-1 text-xs text-red-600">{errors.confirm}</p>}
                </div>
              </div>

              <button type="submit" className="btn-primary w-full !py-3" disabled={loading}>
                {loading ? <Spinner /> : <ArrowRight className="h-4 w-4" />}
                {loading ? 'Creating your workspace…' : 'Create partner account'}
              </button>
              <p className="text-center text-xs leading-relaxed text-muted">
                By creating an account you agree to use ShelfLife AI as decision support. Risk scores do not certify food safety and every recovery needs human approval.
              </p>
            </form>

            <p className="mt-6 text-center text-sm text-muted">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-forest-700 underline decoration-forest-300 underline-offset-4 transition hover:text-forest-950">Sign in</Link>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
