import type { Role } from './types';

export interface DemoAccount {
  role: Role;
  label: string;
  email: string;
  password: string;
  person: string;
  organization: string;
  blurb: string;
  tone: string;
}

/** Public hackathon demo credentials. These match backend/app/seed.py. */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: 'business',
    label: 'Food Business',
    email: 'business@shelflife.ai',
    password: 'Demo@123',
    person: 'Arjun Mehta',
    organization: 'Green Fork Kitchen',
    blurb: 'Add surplus, run the engines, send an approval.',
    tone: 'bg-lime-400 text-forest-950',
  },
  {
    role: 'admin',
    label: 'Administrator',
    email: 'admin@shelflife.ai',
    password: 'Admin@123',
    person: 'Ananya Rao',
    organization: 'ShelfLife AI Network',
    blurb: 'Review requests in the Approval Centre.',
    tone: 'bg-forest-100 text-forest-900',
  },
  {
    role: 'retailer',
    label: 'Supermarket / Retailer',
    email: 'retail@shelflife.ai',
    password: 'Demo@123',
    person: 'Meera Nair',
    organization: 'FreshMart Retail',
    blurb: 'Manage retail stock nearing expiry.',
    tone: 'bg-amber-100 text-amber-900',
  },
  {
    role: 'ngo',
    label: 'NGO / Food Bank',
    email: 'ngo@shelflife.ai',
    password: 'Demo@123',
    person: 'Kabir Sen',
    organization: 'Hope Food Bank',
    blurb: 'Read-only view of the recovery network.',
    tone: 'bg-sky-100 text-sky-900',
  },
];
