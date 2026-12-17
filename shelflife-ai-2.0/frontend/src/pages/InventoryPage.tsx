import { motion } from 'framer-motion';
import { AlertTriangle, ArrowUpDown, Boxes, Eye, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BatchFormModal } from '../components/BatchFormModal';
import { PathwayBadge, RiskBadge, StatusBadge } from '../components/Badges';
import { Modal } from '../components/Modal';
import { EmptyState, ErrorPanel, PageHeader, Skeleton, Spinner } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errorMessage } from '../lib/api';
import { CATEGORIES, cx, expiryText, formatDate, formatKg, RISK_STYLES } from '../lib/format';
import type { Batch, BatchListResponse } from '../lib/types';

const SORT_LABELS: Record<string, string> = {
  expiry_asc: 'Expiry: soonest first',
  expiry_desc: 'Expiry: latest first',
  risk_desc: 'Risk: highest first',
  newest: 'Newest added first',
};

export default function InventoryPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') ?? 'all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState(searchParams.get('risk') ?? 'all');
  const [sort, setSort] = useState('expiry_asc');

  const [data, setData] = useState<BatchListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(searchParams.get('add') === '1');
  const [editing, setEditing] = useState<Batch | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const canAdd = user?.role !== 'ngo';

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (category !== 'all') params.set('category', category);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (riskFilter !== 'all') params.set('risk_level', riskFilter);
    params.set('sort', sort);
    try {
      setData(await api.get<BatchListResponse>(`/batches?${params.toString()}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category, statusFilter, riskFilter, sort]);

  useEffect(() => {
    load();
  }, [load]);

  const hasActiveFilters = search.trim() !== '' || category !== 'all' || statusFilter !== 'all' || riskFilter !== 'all' || sort !== 'expiry_asc';

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setStatusFilter('all');
    setRiskFilter('all');
    setSort('expiry_asc');
    if (searchParams.get('add') || searchParams.get('risk') || searchParams.get('category')) setSearchParams({}, { replace: true });
  };

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (batch: Batch) => {
    setEditing(batch);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    if (searchParams.get('add')) setSearchParams({}, { replace: true });
  };

  const handleSaved = (saved: Batch) => {
    if (editing) {
      load();
    } else {
      navigate(`/app/inventory/${saved.id}`);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      const result = await api.delete<{ message: string }>(`/batches/${deleteTarget.id}`);
      toast('success', 'Batch deleted', result.message);
      setDeleteTarget(null);
      load();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items ?? [];
  const highRiskInView = items.filter((b) => ['High', 'Critical'].includes(b.risk.level)).length;
  const availableInView = items.filter((b) => b.status === 'Available').length;

  return (
    <div>
      <PageHeader
        eyebrow="Smart inventory"
        title="Every batch, with its risk in view"
        description="Search, filter and sort surplus batches. Open a batch to run the expiry risk and Circular AI engines. Food businesses, retailers and administrators can add or edit their own batches."
        actions={
          canAdd ? (
            <button type="button" onClick={openAdd} className="btn-primary"><Plus className="h-4 w-4" /> Add batch</button>
          ) : (
            <span className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs font-medium text-muted">NGO account · read-only inventory</span>
          )
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Batches in inventory', value: data?.inventory_total ?? '—', icon: Boxes, tone: 'bg-forest-50 text-forest-700' },
          { label: 'Matching current view', value: data ? data.total : '—', icon: SlidersHorizontal, tone: 'bg-sky-50 text-sky-700' },
          { label: 'High or critical in view', value: data ? highRiskInView : '—', icon: AlertTriangle, tone: 'bg-orange-50 text-orange-700' },
        ].map((item) => (
          <div key={item.label} className="card flex items-center gap-3.5 p-4">
            <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', item.tone)}><item.icon className="h-4 w-4" /></span>
            <div>
              <p className="font-display text-xl font-extrabold leading-none text-forest-950">{item.value}</p>
              <p className="mt-1 text-[11px] font-medium text-muted">{item.label}{item.label.includes('current view') && data ? ` · ${availableInView} available` : ''}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card mb-5 p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,0.75fr))_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
            <input
              className="field !pl-10"
              placeholder="Search food, batch code, supplier or location…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search batches"
            />
            {search && (
              <button type="button" onClick={() => setSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-forest-50" aria-label="Clear search">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select className="field" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} aria-label="Filter by risk level">
            <option value="all">All risk levels</option>
            {['Low', 'Medium', 'High', 'Critical'].map((item) => <option key={item}>{item}</option>)}
          </select>
          <select className="field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            <option value="Available">Available</option>
            <option value="Recovered">Recovered</option>
          </select>
          <select className="field" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort batches">
            {Object.entries(SORT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {hasActiveFilters ? (
            <button type="button" onClick={resetFilters} className="btn-ghost !px-3" title="Clear filters"><X className="h-4 w-4" /> Clear</button>
          ) : (
            <span className="hidden items-center justify-center text-muted/50 lg:flex"><ArrowUpDown className="h-4 w-4" /></span>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="card space-y-3 p-5">
          {Array.from({ length: 7 }).map((_, index) => <Skeleton key={index} className="h-14" />)}
        </div>
      ) : error && !data ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-5 w-5" />}
          title={hasActiveFilters ? 'No batches match these filters' : 'No surplus batches yet'}
          description={hasActiveFilters ? 'Try a different search, category, risk level or status. Your inventory data is unchanged.' : 'Add the first surplus batch to start expiry risk scoring and circular recovery.'}
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="btn-secondary">Clear filters</button>
            ) : canAdd ? (
              <button type="button" onClick={openAdd} className="btn-primary"><Plus className="h-4 w-4" /> Add batch</button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="mb-2.5 flex items-center justify-between gap-3 px-1">
            <p className="text-xs font-medium text-muted">
              Showing <span className="font-bold text-forest-950">{items.length}</span> of {data?.inventory_total ?? items.length} batches
              {loading && <Spinner className="ml-2 inline h-3 w-3 text-forest-600" />}
            </p>
            {error && <p className="text-xs text-red-600">{error}</p>}
          </div>

          {/* Desktop table */}
          <div className="card hidden overflow-hidden xl:block">
            <div className="thin-scroll overflow-x-auto">
              <table className="w-full min-w-[1050px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-forest-50/40 text-[11px] font-bold uppercase tracking-wider text-muted">
                    <th className="table-cell py-3">Batch</th>
                    <th className="table-cell py-3">Food</th>
                    <th className="table-cell py-3">Quantity</th>
                    <th className="table-cell py-3">Storage & condition</th>
                    <th className="table-cell py-3">Expiry</th>
                    <th className="table-cell py-3">Risk</th>
                    <th className="table-cell py-3">Latest AI pathway</th>
                    <th className="table-cell py-3">Status</th>
                    <th className="table-cell py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((batch) => (
                    <tr key={batch.id} className="group transition hover:bg-forest-50/35">
                      <td className="table-cell whitespace-nowrap">
                        <Link to={`/app/inventory/${batch.id}`} className="font-mono text-xs font-semibold text-forest-700 hover:underline">{batch.batch_code}</Link>
                        <p className="mt-0.5 max-w-[150px] truncate text-[11px] text-muted" title={batch.location}>{batch.location.split(',')[0]}</p>
                      </td>
                      <td className="table-cell">
                        <Link to={`/app/inventory/${batch.id}`} className="font-display text-sm font-bold text-forest-950 hover:text-forest-700">{batch.food_name}</Link>
                        <p className="mt-0.5 text-[11px] text-muted">{batch.category} · {batch.supplier}</p>
                      </td>
                      <td className="table-cell whitespace-nowrap font-semibold text-forest-950">{formatKg(batch.quantity_kg)}</td>
                      <td className="table-cell whitespace-nowrap">
                        <p className="text-xs font-medium text-forest-950">{batch.condition} · {batch.storage_type}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{batch.storage_temp_c} °C</p>
                      </td>
                      <td className="table-cell whitespace-nowrap">
                        <p className="text-xs font-semibold text-forest-950">{formatDate(batch.expiry_date, { day: '2-digit', month: 'short' })}</p>
                        <p className={cx('mt-0.5 text-[11px] font-medium', batch.risk.expired ? 'text-red-600' : batch.risk.remaining_days <= 2 ? 'text-orange-600' : 'text-muted')}>{expiryText(batch.risk.remaining_days, batch.risk.expired)}</p>
                      </td>
                      <td className="table-cell"><RiskBadge level={batch.risk.level} score={batch.risk.score} /></td>
                      <td className="table-cell">
                        {batch.latest_recommendation ? (
                          <>
                            <PathwayBadge pathway={batch.latest_recommendation.recommended_pathway} label={batch.latest_recommendation.pathway_label} />
                            {batch.latest_approval && <p className="mt-1 text-[10px] font-medium text-muted">Approval: {batch.latest_approval.status}</p>}
                          </>
                        ) : (
                          <span className="text-[11px] font-medium text-muted">Not run yet</span>
                        )}
                      </td>
                      <td className="table-cell"><StatusBadge status={batch.status} /></td>
                      <td className="table-cell">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/app/inventory/${batch.id}`} className="rounded-lg p-2 text-forest-700 transition hover:bg-forest-50" title="View batch details" aria-label={`View ${batch.food_name}`}><Eye className="h-4 w-4" /></Link>
                          {batch.can_manage && batch.status === 'Available' && (
                            <>
                              <button type="button" onClick={() => openEdit(batch)} className="rounded-lg p-2 text-forest-700 transition hover:bg-forest-50" title="Edit batch" aria-label={`Edit ${batch.food_name}`}><Pencil className="h-4 w-4" /></button>
                              <button type="button" onClick={() => { setDeleteError(''); setDeleteTarget(batch); }} className="rounded-lg p-2 text-muted transition hover:bg-red-50 hover:text-red-600" title="Delete batch" aria-label={`Delete ${batch.food_name}`}><Trash2 className="h-4 w-4" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile / tablet cards */}
          <div className="grid gap-3 md:grid-cols-2 xl:hidden">
            {items.map((batch) => (
              <motion.article key={batch.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-semibold text-forest-600">{batch.batch_code}</p>
                    <Link to={`/app/inventory/${batch.id}`} className="mt-0.5 block truncate font-display text-base font-extrabold text-forest-950 hover:text-forest-700">{batch.food_name}</Link>
                    <p className="mt-0.5 text-xs text-muted">{batch.category} · {formatKg(batch.quantity_kg)}</p>
                  </div>
                  <RiskBadge level={batch.risk.level} score={batch.risk.score} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-forest-50/50 p-3 text-xs">
                  <div><p className="text-[10px] uppercase tracking-wider text-muted">Expiry</p><p className="mt-0.5 font-semibold text-forest-950">{formatDate(batch.expiry_date, { day: '2-digit', month: 'short' })}</p><p className={cx('text-[11px]', batch.risk.expired ? 'text-red-600' : 'text-muted')}>{expiryText(batch.risk.remaining_days, batch.risk.expired)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-muted">Storage</p><p className="mt-0.5 font-semibold text-forest-950">{batch.storage_type} · {batch.storage_temp_c} °C</p><p className="text-[11px] text-muted">{batch.condition} condition</p></div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={batch.status} />
                    {batch.latest_recommendation && <PathwayBadge pathway={batch.latest_recommendation.recommended_pathway} label={batch.latest_recommendation.pathway_label} />}
                  </div>
                  <div className="flex items-center gap-1">
                    <Link to={`/app/inventory/${batch.id}`} className="btn-secondary !px-3 !py-1.5 text-xs"><Eye className="h-3.5 w-3.5" /> Open</Link>
                    {batch.can_manage && batch.status === 'Available' && (
                      <>
                        <button type="button" onClick={() => openEdit(batch)} className="rounded-lg p-2 text-forest-700 hover:bg-forest-50" aria-label={`Edit ${batch.food_name}`}><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => { setDeleteError(''); setDeleteTarget(batch); }} className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${batch.food_name}`}><Trash2 className="h-4 w-4" /></button>
                      </>
                    )}
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        </>
      )}

      <BatchFormModal open={formOpen} onClose={closeForm} batch={editing} onSaved={handleSaved} />

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
        title="Delete this batch?"
        size="sm"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</button>
            <button type="button" className="btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 className="h-4 w-4" />}
              {deleting ? 'Deleting…' : 'Delete batch'}
            </button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          You are about to delete <span className="font-semibold text-forest-950">{deleteTarget?.food_name}</span> ({deleteTarget?.batch_code}, {deleteTarget ? formatKg(deleteTarget.quantity_kg) : ''}).
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Batches with approval or recovery history are kept for the audit trail and cannot be deleted. Available batches with no approval history are removed permanently.
        </p>
        {deleteError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {deleteError}
          </div>
        )}
      </Modal>
    </div>
  );
}
