import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Clock3,
  HeartHandshake,
  Leaf,
  Plus,
  Recycle,
  Scale,
  ShieldAlert,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { PathwayBadge, RiskBadge } from '../components/Badges';
import { ErrorPanel, PageHeader, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, errorMessage } from '../lib/api';
import { expiryText, formatDateTime, formatKg, formatNumber, PATHWAY_STYLES, RISK_STYLES, timeAgo } from '../lib/format';
import type { DashboardSummary, Pathway } from '../lib/types';

interface KpiConfig {
  key: keyof DashboardSummary['metrics'];
  label: string;
  icon: ComponentType<{ className?: string }>;
  iconClass: string;
  suffix?: string;
  decimals?: number;
  sub: (summary: DashboardSummary) => string;
  accent?: string;
}

const KPI_CARDS: KpiConfig[] = [
  { key: 'total_batches', label: 'Total food batches', icon: Boxes, iconClass: 'bg-forest-50 text-forest-700', sub: (s) => `${s.metrics.active_batches} currently active`, accent: 'from-forest-600 to-forest-400' },
  { key: 'total_surplus_kg', label: 'Total surplus food', icon: Scale, iconClass: 'bg-amber-50 text-amber-700', suffix: 'kg', decimals: 1, sub: () => 'Available batches to recover', accent: 'from-amber-500 to-amber-300' },
  { key: 'food_saved_kg', label: 'Food saved', icon: HeartHandshake, iconClass: 'bg-lime-50 text-lime-700', suffix: 'kg', decimals: 1, sub: () => 'Donations + permitted animal feed', accent: 'from-lime-500 to-lime-300' },
  { key: 'food_waste_prevented_kg', label: 'Food waste prevented', icon: Recycle, iconClass: 'bg-emerald-50 text-emerald-700', suffix: 'kg', decimals: 1, sub: () => 'All completed recovery pathways', accent: 'from-emerald-600 to-emerald-400' },
  { key: 'co2_avoided_kg', label: 'Estimated CO₂e avoided', icon: Leaf, iconClass: 'bg-teal-50 text-teal-700', suffix: 'kg', decimals: 1, sub: () => 'Planning estimate, not verified measurement', accent: 'from-teal-600 to-teal-400' },
  { key: 'pending_donations', label: 'Pending donations', icon: Clock3, iconClass: 'bg-sky-50 text-sky-700', sub: (s) => `${s.metrics.pending_approvals} total awaiting a decision`, accent: 'from-sky-600 to-sky-400' },
  { key: 'high_risk_batches', label: 'High-risk batches', icon: ShieldAlert, iconClass: 'bg-orange-50 text-orange-700', sub: (s) => `${s.metrics.critical_batches} critical · needs attention now`, accent: 'from-orange-500 to-red-400' },
  { key: 'recovery_success_rate', label: 'Recovery success rate', icon: TrendingUp, iconClass: 'bg-violet-50 text-violet-700', suffix: '%', decimals: 1, sub: () => 'Recovered share of logged surplus', accent: 'from-violet-600 to-violet-400' },
];

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; dataKey?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 shadow-lift">
      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Week of {label}</p>
      {payload.map((entry) => (
        <p key={String(entry.dataKey)} className="flex items-center justify-between gap-5 text-xs text-ink">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />{entry.dataKey === 'recovered_kg' ? 'Recovered' : 'Food saved'}</span>
          <span className="font-bold tabular-nums">{formatNumber(Number(entry.value ?? 0), 1)} kg</span>
        </p>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSummary(await api.get<DashboardSummary>('/dashboard/summary'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <PageHeader
        eyebrow={`Command centre · ${user?.organization_name ?? ''}`}
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${user?.full_name.split(' ')[0] ?? 'there'}.`}
        description="Live recovery intelligence across the network. Every number below is calculated from backend records, not hardcoded."
        actions={
          <>
            <Link to="/app/inventory?add=1" className="btn-primary"><Plus className="h-4 w-4" /> Add surplus batch</Link>
            <Link to="/app/circular" className="btn-secondary"><Sparkles className="h-4 w-4" /> Open Circular AI</Link>
          </>
        }
      />

      {loading && !summary ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => <Skeleton key={index} className="h-[132px]" />)}
          </div>
          <div className="grid gap-5 xl:grid-cols-12">
            <Skeleton className="h-[380px] xl:col-span-8" />
            <Skeleton className="h-[380px] xl:col-span-4" />
          </div>
        </div>
      ) : error && !summary ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : summary ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
          {error && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">{error}</p>}

          {/* KPI GRID */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {KPI_CARDS.map((card, index) => {
              const Icon = card.icon;
              const raw = summary.metrics[card.key] as number;
              const highlight = card.key === 'high_risk_batches' && raw > 0;
              return (
                <motion.div
                  key={card.key}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * index, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  className={`card group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${highlight ? 'border-orange-200/80' : ''}`}
                >
                  <div className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${card.accent ?? 'from-forest-600 to-lime-400'} opacity-80`} />
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-muted">{card.label}</p>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconClass}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-[1.75rem] font-extrabold leading-none tracking-[-0.03em] text-forest-950">
                    <AnimatedNumber value={raw} format={(value) => formatNumber(value, card.decimals ?? 0)} />
                    {card.suffix && <span className="ml-1 text-sm font-bold text-muted">{card.suffix}</span>}
                  </p>
                  <p className="mt-2 truncate text-[11px] font-medium text-muted">{card.sub(summary)}</p>
                </motion.div>
              );
            })}
          </div>

          {/* TREND + RISK */}
          <div className="grid gap-5 xl:grid-cols-12">
            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-forest-600">Recovery trend</p>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Food recovered over the last 8 weeks</h2>
                  <p className="mt-1 text-xs text-muted">Completed recovery kilograms, split into all pathways and food saved for people or permitted feed.</p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-muted">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-forest-700" /> Recovered</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-lime-500" /> Food saved</span>
                </div>
              </div>
              <div className="mt-5 h-[270px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={summary.trend} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="recoveredFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1B5C46" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#1B5C46" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="savedFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#9BD246" stopOpacity={0.32} />
                        <stop offset="100%" stopColor="#9BD246" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#E9EDE6" strokeDasharray="3 5" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} dy={8} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} tickFormatter={(value) => `${value}`} />
                    <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#84B39A', strokeDasharray: '4 4' }} />
                    <Area type="monotone" dataKey="recovered_kg" stroke="#1B5C46" strokeWidth={2.5} fill="url(#recoveredFill)" animationDuration={1100} dot={{ r: 3, fill: '#1B5C46', strokeWidth: 0 }} activeDot={{ r: 5 }} />
                    <Area type="monotone" dataKey="food_saved_kg" stroke="#7CB22E" strokeWidth={2.5} fill="url(#savedFill)" animationDuration={1100} animationBegin={180} dot={{ r: 3, fill: '#7CB22E', strokeWidth: 0 }} activeDot={{ r: 5 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </motion.section>

            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-4">
              <p className="eyebrow text-forest-600">Expiry risk distribution</p>
              <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Active batches by risk level</h2>
              <div className="relative mx-auto mt-3 h-[196px] w-full max-w-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={summary.risk_distribution} dataKey="count" nameKey="level" cx="50%" cy="50%" innerRadius={58} outerRadius={84} paddingAngle={3} cornerRadius={6} stroke="none" animationDuration={900}>
                      {summary.risk_distribution.map((entry) => (
                        <Cell key={entry.level} fill={RISK_STYLES[entry.level]?.hex ?? '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number, name: string) => [`${value} batches`, name]} contentStyle={{ borderRadius: 12, border: '1px solid #E3E7DF', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl font-extrabold leading-none text-forest-950">{summary.metrics.active_batches}</span>
                  <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">active batches</span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {summary.risk_distribution.map((item) => {
                  const style = RISK_STYLES[item.level];
                  const pct = summary.metrics.active_batches ? Math.round((item.count / summary.metrics.active_batches) * 100) : 0;
                  return (
                    <div key={item.level} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-forest-950"><span className={`h-2 w-2 rounded-full ${style.dot}`} />{item.level}</span>
                      <span className="text-xs font-bold tabular-nums text-forest-950">{item.count} <span className="font-medium text-muted">· {pct}%</span></span>
                    </div>
                  );
                })}
              </div>
            </motion.section>
          </div>

          {/* PATHWAY + URGENT */}
          <div className="grid gap-5 xl:grid-cols-12">
            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-4">
              <p className="eyebrow text-forest-600">Circular pathways</p>
              <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Where recovered food goes</h2>
              <p className="mt-1 text-xs text-muted">Completed recovery kilograms by pathway.</p>
              <div className="mt-5 space-y-4">
                {summary.pathway_distribution.map((item) => {
                  const style = PATHWAY_STYLES[item.pathway as Pathway];
                  return (
                    <div key={item.pathway}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex items-center gap-2 font-semibold text-forest-950"><span className={`h-2 w-2 rounded-full ${style.dot}`} />{item.label}</span>
                        <span className="text-xs font-bold tabular-nums text-forest-950">{formatKg(item.quantity_kg)} <span className="font-medium text-muted">· {item.share_percent}%</span></span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-forest-900/[0.06]">
                        <motion.div className="h-full rounded-full" style={{ background: style.hex }} initial={{ width: 0 }} animate={{ width: `${Math.max(item.share_percent, 0)}%` }} transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">Estimated CO₂e avoided: {formatNumber(item.co2_avoided_kg, 1)} kg</p>
                    </div>
                  );
                })}
              </div>
              <div className="mt-6 rounded-2xl bg-forest-950 p-4 text-white">
                <div className="flex items-center gap-2 text-lime-300"><Recycle className="h-4 w-4" /><p className="text-xs font-bold uppercase tracking-wider">Non-donation loop</p></div>
                <p className="mt-2 text-sm leading-relaxed text-forest-50/80">
                  {formatKg(summary.pathway_distribution.filter((p) => p.pathway !== 'DONATION').reduce((sum, p) => sum + p.quantity_kg, 0))} kept in organic or feed loops instead of landfill.
                </p>
              </div>
            </motion.section>

            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-orange-600">Urgent batch alerts</p>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">High and critical risk batches need attention</h2>
                </div>
                <Link to="/app/inventory?risk=High" className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:text-forest-950">View inventory <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
              {summary.urgent_batches.length === 0 ? (
                <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-10 text-center">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                  <p className="mt-2 font-display text-sm font-bold text-forest-950">No urgent batches right now</p>
                  <p className="mt-1 text-xs text-muted">All active batches are below the high-risk threshold.</p>
                </div>
              ) : (
                <div className="mt-4 divide-y divide-line">
                  {summary.urgent_batches.map((batch, index) => (
                    <motion.div key={batch.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * index, duration: 0.35 }}>
                      <Link to={batch.target} className="group flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3.5 transition hover:bg-forest-50/60 sm:flex-nowrap">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${batch.risk_level === 'Critical' ? 'bg-red-100 text-red-600' : 'bg-orange-100 text-orange-600'}`}>
                          <AlertTriangle className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-bold text-forest-950">{batch.food_name}</p>
                          <p className="mt-0.5 truncate text-[11px] text-muted">{batch.batch_code} · {batch.category} · {formatKg(batch.quantity_kg)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 sm:w-[174px]">
                          <RiskBadge level={batch.risk_level} score={batch.risk_score} />
                        </div>
                        <div className="flex shrink-0 items-center gap-2 sm:w-[150px]">
                          <PathwayBadge pathway={batch.recommended_pathway} />
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-xs font-semibold text-forest-800 sm:w-[118px] sm:justify-end">
                          <Timer className="h-3.5 w-3.5" /> {expiryText(batch.remaining_days, batch.expired)}
                        </div>
                        <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-muted/40 transition group-hover:text-forest-700 sm:block" />
                      </Link>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.section>
          </div>

          {/* ACTIVITY + SYSTEM */}
          <div className="grid gap-5 xl:grid-cols-12">
            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-forest-600">Recent activity</p>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">What changed in the network</h2>
                </div>
                <Activity className="h-4 w-4 text-forest-600" />
              </div>
              <div className="mt-4 space-y-1">
                {summary.recent_activities.length === 0 && <p className="py-6 text-center text-sm text-muted">No activity yet. Add a surplus batch to begin.</p>}
                {summary.recent_activities.map((activity, index) => (
                  <motion.div key={activity.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.03 * index }} className="flex items-start gap-3 rounded-xl px-1.5 py-2.5">
                    <div className="mt-1 flex flex-col items-center gap-1">
                      <span className={`h-2 w-2 rounded-full ${activity.action.includes('REJECT') ? 'bg-red-500' : activity.action.includes('APPROVED') ? 'bg-emerald-500' : activity.action.includes('REQUEST') ? 'bg-amber-500' : 'bg-forest-500'}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="text-sm font-semibold text-forest-950">{activity.title}</p>
                        <span className="shrink-0 text-[11px] text-muted">{timeAgo(activity.created_at)}</span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted">{activity.description}</p>
                      <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-forest-500">{activity.actor_name}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>

            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-forest-600">Live system status</p>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">All recovery services</h2>
                </div>
                <span className={`chip border ${summary.system_status.overall === 'Operational' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
                  <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" /></span>
                  {summary.system_status.overall}
                </span>
              </div>
              <div className="mt-4 space-y-2">
                {summary.system_status.services.map((service) => {
                  const ok = ['Online', 'Operational', 'Active', 'Enforced'].includes(service.status);
                  return (
                    <div key={service.name} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-forest-950">{service.name}</p>
                          <p className="truncate text-[10px] text-muted">{service.detail}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wider ${ok ? 'text-emerald-700' : 'text-amber-700'}`}>{service.status}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted"><Clock3 className="h-3 w-3" /> Checked {formatDateTime(summary.generated_at)}</p>
              <div className="mt-4 rounded-xl bg-forest-50 px-3.5 py-3 text-[11px] leading-relaxed text-forest-800/80">
                <span className="font-bold">Responsible AI:</span> {summary.disclaimers.risk}
              </div>
            </motion.section>
          </div>
        </motion.div>
      ) : null}
    </div>
  );
}
