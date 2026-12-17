import { motion } from 'framer-motion';
import { ArrowLeft, CalendarDays, Clock3, MapPin, Package, Pencil, Snowflake, Thermometer, Truck, UserRound } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BatchFormModal } from '../components/BatchFormModal';
import { PathwayBadge, RiskBadge, StatusBadge } from '../components/Badges';
import { DecisionWorkbench } from '../components/DecisionWorkbench';
import { ErrorPanel, PageLoader } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { expiryText, formatDate, formatKg, PATHWAY_STYLES } from '../lib/format';
import type { Batch, Pathway } from '../lib/types';

export default function BatchDetailPage() {
  const { id } = useParams();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!id) return;
    if (!quiet) setLoading(true);
    setError('');
    try {
      setBatch(await api.get<Batch>(`/batches/${id}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoader label="Loading batch intelligence…" />;
  if (error || !batch) {
    return (
      <div>
        <Link to="/app/inventory" className="btn-ghost mb-4 !px-2"><ArrowLeft className="h-4 w-4" /> Back to inventory</Link>
        <ErrorPanel message={error || 'Batch not found.'} onRetry={() => load()} />
      </div>
    );
  }

  const details = [
    { icon: Package, label: 'Quantity', value: formatKg(batch.quantity_kg) },
    { icon: Thermometer, label: 'Storage', value: `${batch.storage_type} · ${batch.storage_temp_c} °C` },
    { icon: Snowflake, label: 'Condition', value: `${batch.condition} on intake` },
    { icon: Clock3, label: 'Shelf life', value: expiryText(batch.risk.remaining_days, batch.risk.expired) },
    { icon: CalendarDays, label: 'Expiry date', value: formatDate(batch.expiry_date) },
    { icon: MapPin, label: 'Pickup location', value: batch.location },
    { icon: Truck, label: 'Supplier', value: batch.supplier },
    { icon: UserRound, label: 'Recorded by', value: batch.creator ? `${batch.creator.full_name} · ${batch.creator.organization_name}` : 'ShelfLife network' },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/app/inventory" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-700 transition hover:text-forest-950">
          <ArrowLeft className="h-4 w-4" /> Back to inventory
        </Link>
        {batch.can_manage && batch.status === 'Available' && (
          <button type="button" onClick={() => setEditOpen(true)} className="btn-secondary !px-3.5 !py-2 text-xs"><Pencil className="h-3.5 w-3.5" /> Edit batch</button>
        )}
      </div>

      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card relative mb-6 overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-lime-200/40 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip border border-forest-200 bg-forest-50 font-mono text-forest-700">{batch.batch_code}</span>
              <StatusBadge status={batch.status} />
              <span className="chip border border-line bg-white text-muted">{batch.category}</span>
            </div>
            <h1 className="mt-3 font-display text-[1.9rem] font-extrabold leading-tight tracking-[-0.035em] text-forest-950 sm:text-[2.4rem]">{batch.food_name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5"><Package className="h-3.5 w-3.5" /> {formatKg(batch.quantity_kg)}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {batch.location}</span>
              <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> {expiryText(batch.risk.remaining_days, batch.risk.expired)}</span>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <RiskBadge level={batch.risk.level} score={batch.risk.score} className="!px-3 !py-1.5 !text-xs" />
            {batch.latest_recommendation && <PathwayBadge pathway={batch.latest_recommendation.recommended_pathway} label={batch.latest_recommendation.pathway_label} className="!px-3 !py-1.5 !text-xs" />}
          </div>
        </div>

        <div className="relative mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-2 xl:grid-cols-4">
          {details.map((item) => (
            <div key={item.label} className="flex items-start gap-2.5 rounded-xl bg-forest-50/40 px-3 py-2.5">
              <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{item.label}</p>
                <p className="mt-0.5 break-words text-xs font-semibold text-forest-950">{item.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Available recovery options</span>
          {batch.available_recovery_options.map((pathway: Pathway) => (
            <span key={pathway} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-forest-800">
              <span className={`h-1.5 w-1.5 rounded-full ${PATHWAY_STYLES[pathway].dot}`} />
              {PATHWAY_STYLES[pathway].label}
            </span>
          ))}
        </div>
      </motion.section>

      <DecisionWorkbench key={batch.id} batch={batch} onUpdated={() => load(true)} />
      <BatchFormModal open={editOpen} onClose={() => setEditOpen(false)} batch={batch} onSaved={(saved) => { setBatch(saved); load(true); }} />
    </div>
  );
}
