import { motion } from 'framer-motion';
import { BrainCircuit, Scale, Search, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RiskBadge } from '../components/Badges';
import { DecisionWorkbench } from '../components/DecisionWorkbench';
import { EmptyState, ErrorPanel, PageHeader, Skeleton } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { cx, expiryText, formatKg } from '../lib/format';
import type { Batch, BatchListResponse } from '../lib/types';

export default function CircularEnginePage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(async (keepSelected = true) => {
    setError('');
    try {
      const data = await api.get<BatchListResponse>('/batches?status=Available&sort=risk_desc');
      setBatches(data.items);
      setSelectedId((current) => {
        if (keepSelected && current && data.items.some((b) => b.id === current)) return current;
        return data.items[0]?.id ?? null;
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return batches;
    return batches.filter((batch) => `${batch.food_name} ${batch.batch_code} ${batch.category}`.toLowerCase().includes(text));
  }, [batches, query]);

  const selected = batches.find((batch) => batch.id === selectedId) ?? null;

  const handleUpdated = useCallback(async () => {
    try {
      const data = await api.get<BatchListResponse>('/batches?status=Available&sort=risk_desc');
      setBatches(data.items);
    } catch {
      // Keep the current workbench state if the list refresh fails.
    }
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Circular AI · core decision engine"
        title="Decide the best next step for every batch"
        description="Pick an active batch. The rule-based engine evaluates expiry, condition, storage and category eligibility, then recommends a recovery pathway with reasons and alternatives. No decision is automatic."
        actions={
          <span className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
            <ShieldCheck className="h-4 w-4" /> Human approval required for every pathway
          </span>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[310px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="card flex h-fit flex-col p-4 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow text-forest-600">Active batches</p>
              <p className="mt-0.5 text-xs text-muted">{batches.length} waiting for a decision</p>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-900 text-lime-300"><BrainCircuit className="h-4 w-4" /></span>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted/60" />
            <input className="field !py-2 !pl-9 text-xs" placeholder="Search batches…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search active batches" />
          </div>
          <div className="thin-scroll mt-3 min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {loading && Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-[74px]" />)}
            {!loading && error && <ErrorPanel message={error} onRetry={() => load(false)} />}
            {!loading && !error && filtered.length === 0 && (
              <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">No active batches match.</p>
            )}
            {filtered.map((batch) => {
              const active = batch.id === selectedId;
              return (
                <button
                  key={batch.id}
                  type="button"
                  onClick={() => setSelectedId(batch.id)}
                  className={cx(
                    'w-full rounded-xl border px-3 py-2.5 text-left transition',
                    active ? 'border-forest-700 bg-forest-800 text-white shadow-soft' : 'border-line bg-white hover:border-forest-300 hover:bg-forest-50/50',
                  )}
                  aria-pressed={active}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className={cx('truncate text-sm font-bold', active ? 'text-white' : 'text-forest-950')}>{batch.food_name}</p>
                      <p className={cx('mt-0.5 text-[11px]', active ? 'text-forest-100/65' : 'text-muted')}>{batch.batch_code} · {formatKg(batch.quantity_kg)}</p>
                    </div>
                    <RiskBadge level={batch.risk.level} score={batch.risk.score} className={active ? '!border-white/20 !bg-white/10 !text-white' : ''} />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className={cx('truncate text-[11px]', active ? 'text-forest-100/65' : 'text-muted')}>{batch.category} · {expiryText(batch.risk.remaining_days, batch.risk.expired)}</span>
                    {batch.latest_approval && ['Pending', 'Inspection Requested'].includes(batch.latest_approval.status) && (
                      <span className={cx('shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider', active ? 'bg-lime-400 text-forest-950' : 'bg-amber-100 text-amber-800')}>Pending</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-3 rounded-xl border border-line bg-forest-50/50 px-3 py-2.5 text-[11px] leading-relaxed text-forest-800/80">
            <Scale className="mb-1 h-3.5 w-3.5" /> A risk score supports decisions. It does not certify food safety.
          </div>
        </aside>

        <div className="min-w-0">
          {loading ? (
            <div className="space-y-5">
              <Skeleton className="h-[112px]" />
              <Skeleton className="h-[520px]" />
            </div>
          ) : !selected ? (
            <EmptyState
              icon={<BrainCircuit className="h-5 w-5" />}
              title="No active batches to evaluate"
              description="Every batch is recovered. Add a new surplus batch to run the Circular AI decision engine."
              action={<button type="button" className="btn-primary" onClick={() => navigate('/app/inventory?add=1')}>Add surplus batch</button>}
            />
          ) : (
            <motion.div key={selected.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <DecisionWorkbench key={selected.id} batch={selected} onUpdated={handleUpdated} />
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
