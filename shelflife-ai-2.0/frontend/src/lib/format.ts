import type { Pathway, RiskLevel, Role } from './types';

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ');
}

export function parseServerDate(value: string): Date {
  // Backend timestamps are naive UTC; add Z when no timezone is present.
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)) return new Date(value);
  return new Date(`${value}Z`);
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

export function formatNumber(value: number, maximumFractionDigits = 0): string {
  const key = String(maximumFractionDigits);
  if (!numberFormatters.has(key)) {
    numberFormatters.set(key, new Intl.NumberFormat('en-IN', { maximumFractionDigits, minimumFractionDigits: 0 }));
  }
  return numberFormatters.get(key)!.format(Number.isFinite(value) ? value : 0);
}

export function formatKg(value: number, digits = 1): string {
  return `${formatNumber(value, digits)} kg`;
}

export function formatDate(value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return '—';
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', options ?? { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseServerDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return '—';
  const date = parseServerDate(value);
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(seconds)) return '—';
  if (seconds < 45) return 'just now';
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)} h ago`;
  if (seconds < 86400 * 7) return `${Math.round(seconds / 86400)} d ago`;
  return formatDate(date);
}

export function expiryText(remainingDays: number, expired?: boolean): string {
  if (expired || remainingDays < 0) return `Expired ${Math.abs(remainingDays)} day${Math.abs(remainingDays) === 1 ? '' : 's'} ago`;
  if (remainingDays === 0) return 'Expires today';
  if (remainingDays === 1) return '1 day left';
  return `${remainingDays} days left`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export const ROLE_LABELS: Record<Role, string> = {
  business: 'Food Business',
  retailer: 'Supermarket / Retailer',
  ngo: 'NGO / Food Bank',
  admin: 'Administrator',
};

export const RISK_STYLES: Record<RiskLevel, { text: string; bg: string; border: string; dot: string; hex: string; soft: string }> = {
  Low: { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', dot: 'bg-emerald-500', hex: '#10b981', soft: '#d1fae5' },
  Medium: { text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', dot: 'bg-amber-500', hex: '#f59e0b', soft: '#fef3c7' },
  High: { text: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-200', dot: 'bg-orange-500', hex: '#f97316', soft: '#ffedd5' },
  Critical: { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', dot: 'bg-red-500', hex: '#ef4444', soft: '#fee2e2' },
};

export const PATHWAY_STYLES: Record<Pathway, { label: string; text: string; bg: string; border: string; hex: string; dot: string }> = {
  DONATION: { label: 'Donation', text: 'text-forest-800', bg: 'bg-forest-50', border: 'border-forest-200', hex: '#1b5c46', dot: 'bg-forest-600' },
  COMPOST: { label: 'Compost', text: 'text-lime-700', bg: 'bg-lime-50', border: 'border-lime-200', hex: '#84a92c', dot: 'bg-lime-500' },
  BIOGAS: { label: 'Biogas', text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', hex: '#d97706', dot: 'bg-amber-500' },
  ANIMAL_FEED: { label: 'Animal Feed', text: 'text-teal-800', bg: 'bg-teal-50', border: 'border-teal-200', hex: '#0f766e', dot: 'bg-teal-600' },
  HUMAN_REVIEW: { label: 'Human Review', text: 'text-violet-800', bg: 'bg-violet-50', border: 'border-violet-200', hex: '#7c3aed', dot: 'bg-violet-500' },
};

export function pathwayLabel(pathway: Pathway): string {
  return PATHWAY_STYLES[pathway]?.label ?? pathway;
}

export function statusStyle(status: string): string {
  switch (status) {
    case 'Available':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Recovered':
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Pending':
    case 'Inspection Requested':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Rejected':
      return 'bg-red-50 text-red-700 border-red-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export const LOCATION_PRESETS = [
  { area: 'Indiranagar', address: 'Indiranagar, Bengaluru 560038', latitude: 12.9719, longitude: 77.6412 },
  { area: 'Koramangala', address: 'Koramangala, Bengaluru 560034', latitude: 12.9352, longitude: 77.6245 },
  { area: 'Jayanagar', address: 'Jayanagar, Bengaluru 560041', latitude: 12.9299, longitude: 77.5821 },
  { area: 'MG Road', address: 'MG Road, Bengaluru 560001', latitude: 12.9756, longitude: 77.6068 },
  { area: 'Whitefield', address: 'Whitefield, Bengaluru 560066', latitude: 12.9698, longitude: 77.75 },
  { area: 'Hebbal', address: 'Hebbal, Bengaluru 560024', latitude: 13.0358, longitude: 77.597 },
  { area: 'Yeshwanthpur', address: 'Yeshwanthpur, Bengaluru 560022', latitude: 13.028, longitude: 77.554 },
  { area: 'Malleshwaram', address: 'Malleshwaram, Bengaluru 560003', latitude: 13.0031, longitude: 77.5643 },
  { area: 'Rajajinagar', address: 'Rajajinagar, Bengaluru 560010', latitude: 12.9916, longitude: 77.5525 },
  { area: 'HSR Layout', address: 'HSR Layout, Bengaluru 560102', latitude: 12.9121, longitude: 77.6446 },
  { area: 'Bellandur', address: 'Bellandur, Bengaluru 560103', latitude: 12.925, longitude: 77.6784 },
  { area: 'Yelahanka', address: 'Yelahanka, Bengaluru 560064', latitude: 13.1007, longitude: 77.5963 },
  { area: 'Electronic City', address: 'Electronic City, Bengaluru 560100', latitude: 12.8452, longitude: 77.6602 },
];

export const CATEGORIES = ['Produce', 'Bakery', 'Dairy', 'Meat & Seafood', 'Prepared Meals', 'Pantry', 'Frozen Foods', 'Beverages'];
export const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Poor', 'Spoiled'];
export const STORAGE_TYPES = ['Refrigerated', 'Frozen', 'Ambient'];

export function todayISO(offsetDays = 0): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
