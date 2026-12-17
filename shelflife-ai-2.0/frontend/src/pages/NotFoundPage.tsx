import { Compass, Home } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-5 text-center">
      <Logo />
      <span className="mt-10 flex h-16 w-16 items-center justify-center rounded-3xl bg-forest-900 text-lime-300"><Compass className="h-7 w-7" /></span>
      <p className="mt-6 eyebrow text-forest-600">404 · Page not found</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-forest-950">This shelf is empty.</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">The page you are looking for does not exist. Return to the landing page or open your recovery dashboard.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Link to="/" className="btn-secondary"><Home className="h-4 w-4" /> Landing page</Link>
        <Link to="/app" className="btn-primary">Open dashboard</Link>
      </div>
    </div>
  );
}
