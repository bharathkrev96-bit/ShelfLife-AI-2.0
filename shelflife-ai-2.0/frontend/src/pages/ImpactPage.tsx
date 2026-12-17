import { motion } from 'framer-motion';
import { AlertTriangle, BarChart3, Flame, HeartHandshake, Leaf, Recycle, Sprout, TrendingUp, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { ErrorPanel, PageHeader, Skeleton } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { formatKg, formatNumber, PATHWAY_STYLES } from '../lib/format';
import type { ImpactAnalytics, Pathway } from '../lib/types';

const tooltipStyle = { borderRadius: 14, border: '1px solid #E3E7DF', boxShadow: '0 18px 38px -20px rgba(8,38,31,0.3)', fontSize: 12 };

function LegendLabel({ value, color }: { value: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} /> {value}
    </span>
  );
}

export default function ImpactPage() {
  const [data, setData] = useState<ImpactAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await api.get<ImpactAnalytics>('/analytics/impact'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) {
    return (
      <div>
        <PageHeader eyebrow="Environmental impact analytics" title="Measure what recovery changes" description="Loading live impact data…" />
        <div className="space-y-5">
          <Skeleton className="h-56" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>
          <div className="grid gap-5 xl:grid-cols-12"><Skeleton className="h-[380px] xl:col-span-7" /><Skeleton className="h-[380px] xl:col-span-5" /></div>
        </div>
      </div>
    );
  }
  if (error && !data) {
    return (
      <div>
        <PageHeader eyebrow="Environmental impact analytics" title="Measure what recovery changes" />
        <ErrorPanel message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return null;

  const totals = data.totals;
  const summaryCards = [
    { label: 'Food saved', value: totals.food_saved_kg, sub: 'Donations + permitted animal feed', icon: HeartHandshake, tone: 'bg-lime-50 text-lime-700' },
    { label: 'Donation quantity', value: totals.donation_kg, sub: `${totals.donation_share_percent}% of all diverted food`, icon: Users, tone: 'bg-forest-50 text-forest-700' },
    { label: 'Compost quantity', value: totals.compost_kg, sub: 'Organic loop through composting', icon: Sprout, tone: 'bg-lime-50 text-lime-700' },
    { label: 'Biogas quantity', value: totals.biogas_kg, sub: 'Processed at approved biogas facilities', icon: Flame, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Animal feed quantity', value: totals.animal_feed_kg, sub: 'Legally permitted, approved operators only', icon: Recycle, tone: 'bg-teal-50 text-teal-700' },
    { label: 'Recovery events', value: totals.recovery_events, sub: `${data.active_recipients} active recipients · ${data.active_batches} active batches`, icon: BarChart3, tone: 'bg-violet-50 text-violet-700', integer: true },
  ];

  const pathwayData = data.pathway_comparison.map((row) => ({ ...row, fill: PATHWAY_STYLES[row.pathway as Pathway]?.hex ?? '#94a3b8' }));
  const monthly = data.monthly_trend;

  return (
    <div>
      <PageHeader
        eyebrow="Environmental impact analytics"
        title="Measure what recovery changes"
        description="Pandas aggregations over completed recovery transactions. Every CO₂e value is a clearly labelled planning estimate from configurable factors, not an independently verified measurement."
      />

      {error && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">{error}</p>}

      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative mb-5 overflow-hidden rounded-3xl bg-forest-950 p-6 text-white shadow-lift sm:p-8">
        <div className="dark-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-lime-400/20 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
          <div>
            <span className="chip border border-lime-300/25 bg-lime-400/10 text-lime-300"><Leaf className="h-3.5 w-3.5" /> Circular impact ledger</span>
            <h2 className="mt-4 font-display text-2xl font-extrabold leading-tight tracking-[-0.035em] sm:text-[2.25rem]">
              {formatKg(totals.total_diverted_kg)} diverted from waste.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-forest-100/70">
              Across {totals.recovery_events} completed recoveries, the network saved food for people and feed, returned organics to soil and energy, and avoided an estimated{' '}
              <span className="font-bold text-lime-300">{formatNumber(totals.co2_avoided_kg, 1)} kg CO₂e</span>.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {data.highlights.map((highlight) => (
                <div key={highlight.label} className="glass-dark min-w-[180px] flex-1 rounded-2xl px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-forest-100/50">{highlight.label}</p>
                  <p className="mt-1 font-display text-lg font-extrabold text-white">{highlight.value}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-forest-100/60">{highlight.detail}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="glass-dark rounded-2xl p-4">
              <Leaf className="h-5 w-5 text-lime-300" />
              <p className="mt-3 font-display text-[1.7rem] font-extrabold leading-none text-white"><AnimatedNumber value={totals.co2_avoided_kg} format={(v) => formatNumber(v, 1)} /></p>
              <p className="mt-1 text-[11px] font-medium text-forest-100/60">kg CO₂e avoided · estimate</p>
            </div>
            <div className="glass-dark rounded-2xl p-4">
              <TrendingUp className="h-5 w-5 text-lime-300" />
              <p className="mt-3 font-display text-[1.7rem] font-extrabold leading-none text-white"><AnimatedNumber value={totals.co2_per_kg_diverted} format={(v) => formatNumber(v, 2)} /></p>
              <p className="mt-1 text-[11px] font-medium text-forest-100/60">kg CO₂e avoided per kg diverted</p>
            </div>
            <div className="glass-dark col-span-2 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-lime-300"><Sprout className="h-4 w-4" /><p className="text-xs font-bold uppercase tracking-wider">Food saved for people & feed</p></div>
              <p className="mt-2 font-display text-2xl font-extrabold text-white">{formatKg(totals.food_saved_kg)}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-forest-100/60">Donation keeps edible surplus in the food system. Animal feed is counted only where local law permits it.</p>
            </div>
          </div>
        </div>
      </motion.section>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {summaryCards.map((card, index) => (
          <motion.div key={card.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * index, duration: 0.4 }} className="card flex items-start gap-3.5 p-5">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${card.tone}`}><card.icon className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted">{card.label}</p>
              <p className="mt-1 font-display text-[1.65rem] font-extrabold leading-none tracking-tight text-forest-950">
                <AnimatedNumber value={card.value} format={(v) => formatNumber(v, card.integer ? 0 : 1)} />
                {!card.integer && <span className="ml-1 text-xs font-bold text-muted">kg</span>}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{card.sub}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-12">
        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-7">
          <p className="eyebrow text-forest-600">Weekly recovery trend</p>
          <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Diverted kilograms by pathway · last 8 weeks</h2>
          <p className="mt-1 text-xs text-muted">Stacked completed recovery quantities. Weeks start on Monday.</p>
          <div className="mt-5 h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.weekly_trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="#E9EDE6" strokeDasharray="3 5" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} dy={8} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value: number, name: string) => [`${formatNumber(value, 1)} kg`, name]} cursor={{ fill: 'rgba(19,72,56,0.04)' }} />
                <Legend content={() => (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                    {(['DONATION', 'ANIMAL_FEED', 'COMPOST', 'BIOGAS'] as Pathway[]).map((pathway) => (
                      <LegendLabel key={pathway} value={PATHWAY_STYLES[pathway].label} color={PATHWAY_STYLES[pathway].hex} />
                    ))}
                  </div>
                )} />
                <Bar dataKey="donation_kg" name="Donation" stackId="a" fill={PATHWAY_STYLES.DONATION.hex} radius={[0, 0, 0, 0]} animationDuration={900} />
                <Bar dataKey="animal_feed_kg" name="Animal feed" stackId="a" fill={PATHWAY_STYLES.ANIMAL_FEED.hex} animationDuration={900} />
                <Bar dataKey="compost_kg" name="Compost" stackId="a" fill={PATHWAY_STYLES.COMPOST.hex} animationDuration={900} />
                <Bar dataKey="biogas_kg" name="Biogas" stackId="a" fill={PATHWAY_STYLES.BIOGAS.hex} radius={[5, 5, 0, 0]} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.45 }} className="card p-5 sm:p-6 xl:col-span-5">
          <p className="eyebrow text-forest-600">Pathway comparison</p>
          <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Recovery mix and estimated CO₂e</h2>
          <div className="relative mx-auto mt-3 h-[186px] w-full max-w-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pathwayData.filter((row) => row.quantity_kg > 0)} dataKey="quantity_kg" nameKey="label" cx="50%" cy="50%" innerRadius={56} outerRadius={84} paddingAngle={3} cornerRadius={6} stroke="none" animationDuration={900}>
                  {pathwayData.filter((row) => row.quantity_kg > 0).map((row) => <Cell key={row.pathway} fill={row.fill} />)}
                </Pie>
                <Tooltip formatter={(value: number, name: string) => [`${formatNumber(value, 1)} kg`, name]} contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-extrabold leading-none text-forest-950">{formatNumber(totals.total_diverted_kg, 0)}</span>
              <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-muted">kg diverted</span>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {pathwayData.map((row) => (
              <div key={row.pathway} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: row.fill }} />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-forest-950">{row.label}</p>
                    <p className="text-[10px] text-muted">{row.transactions} recover{row.transactions === 1 ? 'y' : 'ies'} · {row.share_percent}% share</p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold tabular-nums text-forest-950">{formatKg(row.quantity_kg)}</p>
                  <p className="text-[10px] text-muted">≈ {formatNumber(row.co2_avoided_kg, 1)} kg CO₂e</p>
                </div>
              </div>
            ))}
          </div>
        </motion.section>
      </div>

      <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16, duration: 0.45 }} className="card mb-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-forest-600">Monthly impact trend</p>
            <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Diverted kilograms and estimated CO₂e · last 6 months</h2>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-semibold text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-forest-700" /> Diverted kg</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-lime-500" /> CO₂e avoided kg (estimate)</span>
          </div>
        </div>
        <div className="mt-5 h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="impactTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1B5C46" stopOpacity={0.26} />
                  <stop offset="100%" stopColor="#1B5C46" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="impactCo2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#9BD246" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#9BD246" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#E9EDE6" strokeDasharray="3 5" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} dy={8} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#66746D' }} />
              <Tooltip contentStyle={tooltipStyle} formatter={(value: number, name: string) => [`${formatNumber(value, 1)} kg`, name === 'total_kg' ? 'Diverted' : 'CO₂e avoided (estimate)']} />
              <Area type="monotone" dataKey="total_kg" stroke="#1B5C46" strokeWidth={2.5} fill="url(#impactTotal)" animationDuration={1000} dot={{ r: 3, fill: '#1B5C46', strokeWidth: 0 }} />
              <Area type="monotone" dataKey="co2_avoided_kg" stroke="#7CB22E" strokeWidth={2.5} fill="url(#impactCo2)" animationDuration={1000} animationBegin={180} dot={{ r: 3, fill: '#7CB22E', strokeWidth: 0 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.section>

      <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.45 }} className="card p-5 sm:p-6">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="eyebrow text-forest-600">Estimation methodology</p>
            <h2 className="mt-1 font-display text-xl font-extrabold text-forest-950">Transparent, configurable factors</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              CO₂e avoided is calculated as confirmed recovery kilograms multiplied by a pathway factor. Factors are planning estimates and can be changed with environment variables before restarting the API.
            </p>
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p className="text-xs leading-relaxed text-amber-900">{data.methodology.disclaimer}</p>
            </div>
            <ul className="mt-4 space-y-1.5">
              {data.methodology.notes.map((note) => (
                <li key={note} className="flex items-start gap-2 text-xs leading-relaxed text-muted"><span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-forest-500" />{note}</li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {data.methodology.factors.map((factor) => (
              <div key={factor.pathway} className="rounded-2xl border border-line bg-forest-50/30 p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-bold text-forest-950">
                    <span className={`h-2.5 w-2.5 rounded-full ${PATHWAY_STYLES[factor.pathway as Pathway]?.dot ?? 'bg-slate-400'}`} />
                    {factor.label}
                  </span>
                  <span className="chip border border-amber-200 bg-amber-50 text-[10px] text-amber-800">Planning estimate</span>
                </div>
                <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-forest-950">
                  {factor.kg_co2e_per_kg}<span className="ml-1.5 text-xs font-semibold text-muted">kg CO₂e / kg</span>
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">{factor.description}</p>
                <p className="mt-2 text-[10px] font-medium uppercase tracking-wider text-forest-500">{factor.source}</p>
              </div>
            ))}
          </div>
        </div>
      </motion.section>
    </div>
  );
}
