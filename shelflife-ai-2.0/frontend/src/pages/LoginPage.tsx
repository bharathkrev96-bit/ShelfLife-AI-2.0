import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Eye, EyeOff, Leaf, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { errorMessage } from '../lib/api';
import { DEMO_ACCOUNTS } from '../lib/demo';

export function AuthAside({ variant = 'login' }: { variant?: 'login' | 'register' }) {
  return (
    <div className="relative hidden overflow-hidden bg-forest-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
      <div className="dark-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="pointer-events-none absolute -left-24 top-1/3 h-96 w-96 rounded-full bg-forest-500/25 blur-[100px]" />
      <div className="pointer-events-none absolute -right-16 top-10 h-80 w-80 rounded-full bg-lime-400/15 blur-[100px]" />
      <div className="relative">
        <Logo theme="light" />
      </div>
      <div className="relative">
        <p className="eyebrow text-lime-300/80">{variant === 'login' ? 'ShelfLife AI 2.0' : 'Join the recovery network'}</p>
        <h1 className="mt-4 max-w-lg font-display text-[2.8rem] font-extrabold leading-[1.02] tracking-[-0.04em] xl:text-[3.3rem]">
          Every Food <span className="text-lime-300">Has a Future.</span>
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-forest-100/65">
          Predict expiry. Decide recovery. Connect recipients. Measure impact.
        </p>
        <div className="mt-8 space-y-3.5">
          {[
            { icon: Sparkles, text: 'Explainable expiry risk for every surplus batch' },
            { icon: Leaf, text: 'Circular recovery choices that protect people first' },
            { icon: ShieldCheck, text: 'Every donation decided by a human administrator' },
          ].map((item) => (
            <div key={item.text} className="flex items-center gap-3 text-sm text-forest-50/85">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-lime-300"><item.icon className="h-4 w-4" /></span>
              {item.text}
            </div>
          ))}
        </div>
      </div>
      <div className="glass-dark relative max-w-md rounded-2xl p-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-300/80">Live decision snapshot</p>
        <p className="mt-2 text-sm font-semibold text-white">Fresh Tomatoes · 45 kg · Risk 44/100</p>
        <p className="mt-1.5 text-xs leading-relaxed text-forest-100/60">
          Donation checks passed. 4 eligible recipients ranked. The request is pending administrator approval — never approved automatically.
        </p>
        <div className="mt-3 flex items-center gap-2 text-[11px] text-forest-100/55">
          <CheckCircle2 className="h-3.5 w-3.5 text-lime-300" /> Rule-based · explainable · human-approved
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { user, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/app';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (user) return <Navigate to="/app" replace />;

  const goAfterLogin = (name: string, role: string) => {
    toast('success', `Welcome back, ${name.split(' ')[0]}`, `Signed in as ${role}.`);
    navigate(from.startsWith('/app') ? from : '/app', { replace: true });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading('form');
    try {
      const signedIn = await login(email.trim(), password);
      goAfterLogin(signedIn.full_name, signedIn.role_label);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(null);
    }
  };

  const handleDemo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setError('');
    setLoading(account.role);
    try {
      const signedIn = await login(account.email, account.password);
      goAfterLogin(signedIn.full_name, signedIn.role_label);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
      <AuthAside />
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-16">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/" className="text-sm font-semibold text-forest-700 transition hover:text-forest-950">← Back to home</Link>
        </div>

        <div className="mx-auto flex w-full max-w-[470px] flex-1 flex-col justify-center py-10">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <p className="eyebrow text-forest-600">Welcome back</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold tracking-[-0.035em] text-forest-950">Sign in to ShelfLife AI</h2>
            <p className="mt-2 text-sm text-muted">Use a demo account below or sign in with your partner credentials.</p>

            <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700" role="alert">
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </div>
              )}
              <div>
                <label className="field-label" htmlFor="login-email">Email address</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                  <input id="login-email" type="email" autoComplete="email" className="field !pl-10" placeholder="you@organisation.org" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="field-label" htmlFor="login-password">Password</label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
                  <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="field !pl-10 !pr-11" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition hover:bg-forest-50 hover:text-ink" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <button type="submit" className="btn-primary w-full !py-3" disabled={loading !== null}>
                {loading === 'form' ? <Spinner /> : <ShieldCheck className="h-4 w-4" />}
                {loading === 'form' ? 'Signing in…' : 'Sign in securely'}
              </button>
            </form>

            <div className="my-7 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Demo accounts for the live demo</span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.role}
                  type="button"
                  onClick={() => handleDemo(account)}
                  disabled={loading !== null}
                  className="group rounded-2xl border border-line bg-white p-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-forest-300 hover:shadow-soft disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`chip ${account.tone}`}>{account.label}</span>
                    {loading === account.role ? <Spinner className="h-4 w-4 text-forest-600" /> : <ArrowRight className="h-4 w-4 text-muted/50 transition group-hover:translate-x-0.5 group-hover:text-forest-700" />}
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-forest-950">{account.person} · {account.organization}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{account.blurb}</p>
                  <p className="mt-2 rounded-lg bg-forest-50 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-forest-800">
                    {account.email}<br />{account.password}
                  </p>
                  <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-forest-600 opacity-0 transition group-hover:opacity-100">Click to sign in</p>
                </button>
              ))}
            </div>

            <p className="mt-7 text-center text-sm text-muted">
              New to ShelfLife AI?{' '}
              <Link to="/register" className="font-semibold text-forest-700 underline decoration-forest-300 underline-offset-4 transition hover:text-forest-950">Create a partner account</Link>
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
