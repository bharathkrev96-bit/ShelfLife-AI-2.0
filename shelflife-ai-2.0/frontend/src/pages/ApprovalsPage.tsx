import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Snowflake,
  Thermometer,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EligibilityBadge, PathwayBadge, RiskBadge, StatusBadge } from '../components/Badges';
import { Modal } from '../components/Modal';
import { RiskGauge } from '../components/RiskGauge';
import { EmptyState, ErrorPanel, PageHeader, Skeleton, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { api, errorMessage, notifyBellChanged } from '../lib/api';
import { cx, expiryText, formatDate, formatDateTime, formatKg, formatNumber, timeAgo } from '../lib/format';
import type { Approval, ApprovalList, DashboardSummary } from '../lib/types';

type Tab = 'pending' | 'Approved' | 'Rejected' | 'all';
type ActionKind = 'approve' | 'inspect' | 'reject';

const TABS: { value: Tab; label: string }[] = [
  { value: 'pending', label: 'Awaiting decision' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'all', label: 'All requests' },
];

export default function ApprovalsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('pending');
  const [data, setData] = useState<ApprovalList | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Approval | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [actionError, setActionError] = useState('');
  const [acting, setActing] = useState<ActionKind | null>(null);

  const load = useCallback(async (nextTab: Tab = tab) => {
    setLoading(true);
    setError('');
    try {
      setData(await api.get<ApprovalList>(`/approvals?status=${nextTab}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  const openDetail = (approval: Approval) => {
    setSelected(approval);
    setDecisionNotes('');
    setActionError('');
  };

  const handleAction = async (kind: ActionKind) => {
    if (!selected) return;
    const notes = decisionNotes.trim();
    if ((kind === 'reject' || kind === 'inspect') && notes.length < 3) {
      setActionError(kind === 'reject' ? 'Add a short reason so the requester understands the rejection.' : 'Describe what the reviewer should inspect.');
      return;
    }
    setActing(kind);
    setActionError('');
    try {
      const updated = await api.post<Approval>(`/approvals/${selected.id}/${kind}`, { notes: notes || undefined });
      setSelected(updated);
      setDecisionNotes('');
      const messages: Record<ActionKind, string> = {
        approve: updated.review_only ? 'Human review closed. The batch remains available for a new decision.' : `Recovery approved. Request #${updated.id} is recorded in the audit trail and impact analytics.`,
        reject: `Request #${updated.id} was rejected. The requester has been notified.`,
        inspect: `Inspection requested for request #${updated.id}. The request stays open.`,
      };
      toast(kind === 'approve' ? 'success' : kind === 'inspect' ? 'info' : 'warning', kind === 'approve' ? 'Decision recorded' : kind === 'inspect' ? 'Inspection requested' : 'Request rejected', messages[kind]);
      notifyBellChanged();
      await load(tab);
    } catch (err) {
      setActionError(errorMessage(err));
      load(tab);
    } finally {
      setActing(null);
    }
  };

  const items = (data?.items ?? []).filter((item) => {
    const text = search.trim().toLowerCase();
    if (!text) return true;
    return `${item.batch.food_name} ${item.batch.batch_code} ${item.pathway_label} ${item.requester?.full_name ?? ''} ${item.requester?.organization_name ?? ''} ${item.recipient?.name ?? ''}`.toLowerCase().includes(text);
  });

  const counts = data?.counts;

  return (
    <div>
      <PageHeader
        eyebrow="Human oversight"
        title="Approval centre"
        description="Review every request with its batch data, live risk factors, AI recommendation and recipient detail. Administrators approve, reject or request more inspection. Every decision is written to the audit log."
      />

      <div className="card mb-5 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="thin-scroll flex gap-1.5 overflow-x-auto">
            {TABS.map((item) => {
              const count = item.value === 'pending' ? counts?.awaiting_decision : item.value === 'all' ? counts?.all : counts?.[item.value.toLowerCase() as 'approved' | 'rejected'];
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTab(item.value)}
                  className={cx(
                    'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition',
                    tab === item.value ? 'bg-forest-800 text-white shadow-soft' : 'text-forest-800 hover:bg-forest-50',
                  )}
                >
                  {item.label}
                  {typeof count === 'number' && (
                    <span className={cx('rounded-full px-1.5 py-0.5 text-[10px] font-extrabold', tab === item.value ? 'bg-lime-400 text-forest-950' : 'bg-forest-900/[0.07] text-forest-700')}>{count}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/60" />
            <input className="field !py-2.5 !pl-10 text-sm" placeholder="Search batch, requester, recipient…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search approval requests" />
          </div>
        </div>
        {data && !data.viewer_can_decide && (
          <p className="mt-3.5 flex items-start gap-2 rounded-xl bg-forest-50 px-3.5 py-2.5 text-xs leading-relaxed text-forest-800">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Read-only view. Only an administrator can approve, reject or request additional inspection. Sign in with the demo administrator account to make decisions.
          </p>
        )}
      </div>

      {loading && !data ? (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-[112px]" />)}</div>
      ) : error && !data ? (
        <ErrorPanel message={error} onRetry={() => load(tab)} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title={tab === 'pending' ? 'No requests are waiting for a decision' : 'No requests in this view'}
          description={tab === 'pending' ? 'When a food business or retailer sends a recommendation for approval, it appears here. Nothing is ever auto-approved.' : 'Try another tab or clear the search.'}
          action={search ? <button type="button" className="btn-secondary" onClick={() => setSearch('')}>Clear search</button> : undefined}
        />
      ) : (
        <div className="space-y-3">
          {loading && <p className="flex items-center gap-2 px-1 text-xs text-muted"><Spinner className="h-3 w-3" /> Refreshing queue…</p>}
          {error && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">{error}</p>}
          {items.map((item, index) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.03 * index, duration: 0.35 }}
              className={cx('card flex flex-col gap-4 p-4 transition hover:shadow-lift sm:p-5 xl:flex-row xl:items-center', item.is_pending && 'border-l-4 border-l-amber-400')}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <span className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl', item.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : item.status === 'Rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>
                  {item.status === 'Approved' ? <CheckCircle2 className="h-5 w-5" /> : item.status === 'Rejected' ? <XCircle className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-base font-extrabold text-forest-950">{item.batch.food_name}</h3>
                    <span className="font-mono text-[11px] font-semibold text-forest-600">{item.batch.batch_code}</span>
                    <span className="text-[11px] text-muted">· Request #{item.id}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                    <span>{formatKg(item.batch.quantity_kg)} · {item.batch.category}</span>
                    <span>Requested by <span className="font-semibold text-forest-900">{item.requester?.organization_name ?? 'Unknown partner'}</span> · {timeAgo(item.created_at)}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <PathwayBadge pathway={item.pathway} label={item.pathway_label} />
                    <StatusBadge status={item.status} />
                    <RiskBadge level={item.risk.level} score={item.risk.score} />
                    {item.recipient ? (
                      <span className="chip border border-line bg-white text-muted">{item.recipient.name}</span>
                    ) : (
                      <span className="chip border border-line bg-white text-muted">{item.pathway === 'HUMAN_REVIEW' ? 'No recipient needed' : 'No recipient named'}</span>
                    )}
                    {item.pathway === 'DONATION' && !item.recipient && <span className="chip border border-red-200 bg-red-50 text-red-700">Recipient required</span>}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-between gap-3 xl:justify-end">
                <div className="text-left text-[11px] text-muted xl:hidden">
                  <p>Risk {Math.round(item.risk.score)}/100 · {expiryText(item.risk.remaining_days, item.risk.expired)}</p>
                </div>
                <button type="button" onClick={() => openDetail(item)} className={cx(item.is_pending && data?.viewer_can_decide ? 'btn-primary' : 'btn-secondary', '!px-4 !py-2.5 text-xs')}>
                  {item.is_pending && data?.viewer_can_decide ? <ShieldCheck className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                  {item.is_pending && data?.viewer_can_decide ? 'Review & decide' : 'View details'}
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => { if (!acting) setSelected(null); }}
        title={selected ? `Review request #${selected.id}` : 'Review request'}
        description={selected ? `${selected.batch.food_name} · ${selected.batch.batch_code} · ${selected.pathway_label}` : undefined}
        size="xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} />
              <PathwayBadge pathway={selected.pathway} label={selected.pathway_label} />
              <EligibilityBadge status={selected.recommendation?.eligibility_status ?? (selected.risk.level === 'Low' || selected.risk.level === 'Medium' ? 'Eligible' : 'Conditional')} label={selected.recommendation?.eligibility_label ?? `Current risk: ${selected.risk.level}`} />
              {selected.risk.expired && <span className="chip border border-red-200 bg-red-50 text-red-700">Batch expired</span>}
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)]">
              {/* LEFT COLUMN */}
              <div className="space-y-5">
                {/* Batch information */}
                <section className="rounded-2xl border border-line bg-white p-4">
                  <p className="eyebrow text-forest-600">Batch information</p>
                  <div className="mt-3 flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-extrabold text-forest-950">{selected.batch.food_name}</h3>
                      <p className="mt-0.5 text-xs text-muted">{selected.batch.category} · {selected.batch.supplier}</p>
                    </div>
                    <span className="chip border border-line bg-forest-50 font-mono text-forest-700">{selected.batch.batch_code}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                    {[
                      { icon: Package, label: 'Quantity', value: formatKg(selected.batch.quantity_kg) },
                      { icon: Thermometer, label: 'Storage', value: `${selected.batch.storage_type} · ${selected.batch.storage_temp_c} °C` },
                      { icon: Snowflake, label: 'Condition', value: selected.batch.condition },
                      { icon: MapPin, label: 'Location', value: selected.batch.location },
                      { icon: Clock3, label: 'Expiry', value: `${formatDate(selected.batch.expiry_date)} · ${expiryText(selected.risk.remaining_days, selected.risk.expired)}` },
                      { icon: Clock3, label: 'Received', value: formatDate(selected.batch.received_date) },
                    ].map((item) => (
                      <div key={item.label} className="flex items-start gap-2 rounded-xl bg-forest-50/50 px-3 py-2.5">
                        <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-600" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">{item.label}</p>
                          <p className="mt-0.5 break-words font-semibold text-forest-950">{item.value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Risk */}
                <section className="rounded-2xl border border-line bg-white p-4">
                  <p className="eyebrow text-forest-600">Live risk assessment</p>
                  <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row">
                    <RiskGauge score={selected.risk.score} level={selected.risk.level} size={148} caption={expiryText(selected.risk.remaining_days, selected.risk.expired)} />
                    <div className="min-w-0 flex-1">
                      <p className="rounded-xl bg-forest-50 px-3.5 py-3 text-xs font-medium leading-relaxed text-forest-900">{selected.risk.immediate_action}</p>
                      <div className="mt-3 space-y-2.5">
                        {selected.risk.factors.filter((factor) => factor.points > 0).map((factor) => (
                          <div key={factor.key}>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-forest-950">{factor.label}</span>
                              <span className="font-display font-bold tabular-nums text-forest-700">+{factor.points} pts</span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-forest-900/[0.07]">
                              <div className={cx('h-full rounded-full', factor.impact === 'high' ? 'bg-red-500' : factor.impact === 'medium' ? 'bg-amber-500' : 'bg-forest-500')} style={{ width: `${Math.min(100, (factor.points / factor.max_points) * 100)}%` }} />
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-muted">{factor.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN */}
              <div className="space-y-5">
                {/* AI recommendation */}
                <section className="rounded-2xl border border-forest-200 bg-forest-50/40 p-4">
                  <p className="eyebrow text-forest-600">AI recommendation</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <PathwayBadge pathway={selected.recommendation?.recommended_pathway ?? selected.pathway} label={selected.recommendation?.pathway_label ?? selected.pathway_label} />
                    {selected.recommendation && (
                      <span className="text-[11px] font-medium text-muted">Risk {selected.recommendation.risk_score}/{100} · {selected.recommendation.risk_level}</span>
                    )}
                  </div>
                  {selected.recommendation ? (
                    <>
                      <p className="mt-3 text-xs leading-relaxed text-forest-900/85">{selected.recommendation.reason}</p>
                      {selected.recommendation.alternatives.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">Alternatives:</span>
                          {selected.recommendation.alternatives.map((alt) => <span key={alt.pathway} className="rounded-lg border border-line bg-white px-2 py-0.5 text-[10px] font-semibold text-forest-800">{alt.label}</span>)}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="mt-3 text-xs text-muted">No stored recommendation is attached to this request.</p>
                  )}
                  <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-white/80 px-3 py-2 text-[11px] leading-relaxed text-forest-800/80">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Rule-based decision support. Not a food-safety certificate.
                  </p>
                </section>

                {/* Recipient */}
                <section className="rounded-2xl border border-line bg-white p-4">
                  <p className="eyebrow text-forest-600">Recipient</p>
                  {selected.recipient ? (
                    <div className="mt-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-sm font-extrabold text-forest-950">{selected.recipient.name}</p>
                          <p className="text-xs text-muted">{selected.recipient.org_type} · {selected.recipient.address}</p>
                        </div>
                        <span className={cx('chip border shrink-0', selected.recipient.operating_status === 'Active' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800')}>{selected.recipient.operating_status}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                        <div className="rounded-lg bg-forest-50/60 px-2.5 py-2"><p className="text-muted">Free capacity</p><p className="mt-0.5 font-bold text-forest-950">{selected.recipient.available_capacity_kg} kg</p></div>
                        <div className="rounded-lg bg-forest-50/60 px-2.5 py-2"><p className="text-muted">Cold storage</p><p className="mt-0.5 font-bold text-forest-950">{selected.recipient.has_cold_storage ? 'Available' : 'Not available'}</p></div>
                        <div className="rounded-lg bg-forest-50/60 px-2.5 py-2"><p className="text-muted">Hours</p><p className="mt-0.5 font-bold text-forest-950">{selected.recipient.operating_hours}</p></div>
                        <div className="rounded-lg bg-forest-50/60 px-2.5 py-2"><p className="text-muted">Contact</p><p className="mt-0.5 truncate font-bold text-forest-950" title={selected.recipient.contact_email}>{selected.recipient.contact_email}</p></div>
                      </div>
                      <p className="mt-2.5 text-[11px] leading-relaxed text-muted">Accepts: {selected.recipient.accepted_categories.join(', ')}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs leading-relaxed text-muted">{selected.pathway === 'HUMAN_REVIEW' ? 'No recipient is required. This request asks for a human review before a recovery pathway is chosen.' : 'No recipient was named with this request. The administrator can still decide the pathway.'}</p>
                  )}
                </section>

                {/* Notes and timeline */}
                <section className="rounded-2xl border border-line bg-white p-4">
                  <p className="eyebrow text-forest-600">Request trail</p>
                  <div className="mt-3 space-y-3 text-xs">
                    <div>
                      <p className="font-semibold text-forest-950">Requester note</p>
                      <p className="mt-1 leading-relaxed text-muted">{selected.notes || 'No note was added by the requester.'}</p>
                    </div>
                    <div className="flex items-center gap-2 border-t border-line pt-3 text-[11px] text-muted">
                      <Clock3 className="h-3.5 w-3.5" /> Requested {formatDateTime(selected.created_at)} by {selected.requester?.full_name ?? 'a partner'} ({selected.requester?.organization_name ?? '—'})
                    </div>
                    {selected.reviewed_at && (
                      <div className="flex items-center gap-2 text-[11px] text-muted">
                        <ShieldCheck className="h-3.5 w-3.5" /> Last reviewed {formatDateTime(selected.reviewed_at)} by {selected.reviewer?.full_name ?? 'administrator'}
                      </div>
                    )}
                    {selected.decision_notes && (
                      <div className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${selected.status === 'Rejected' ? 'bg-red-50 text-red-800' : selected.status === 'Inspection Requested' ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
                        <span className="font-bold">{selected.status === 'Rejected' ? 'Rejection reason: ' : selected.status === 'Inspection Requested' ? 'Inspection note: ' : 'Decision note: '}</span>
                        {selected.decision_notes}
                      </div>
                    )}
                    {selected.transaction && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
                        <p className="font-bold">Recovery recorded</p>
                        <p className="mt-1">{formatKg(selected.transaction.quantity_kg)} through {selected.transaction.pathway_label} · estimated CO₂e avoided {formatNumber(selected.transaction.co2_avoided_kg, 1)} kg</p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>

            {/* Decision area */}
            {selected.is_pending ? (
              data?.viewer_can_decide ? (
                <section className="rounded-2xl border border-forest-700/20 bg-forest-50/50 p-4 sm:p-5">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-800 text-lime-300"><ShieldCheck className="h-4 w-4" /></span>
                    <div>
                      <h3 className="font-display text-base font-extrabold text-forest-950">Administrator decision</h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {selected.pathway === 'HUMAN_REVIEW'
                          ? 'Approving closes this review escalation without moving food. The batch stays available for a new decision.'
                          : selected.pathway === 'DONATION'
                            ? 'The donation safety gate runs again at approval time. If the batch has expired or failed a check, approval is blocked.'
                            : 'Approval records the recovery transaction and updates impact analytics.'}{' '}
                        A note is required to reject or request inspection.
                      </p>
                    </div>
                  </div>
                  {actionError && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700" role="alert">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {actionError}
                    </div>
                  )}
                  <label className="field-label mt-4" htmlFor="decision-notes">Decision note <span className="font-normal text-muted">(required for reject or inspection)</span></label>
                  <textarea
                    id="decision-notes"
                    className="field min-h-[84px] resize-y"
                    value={decisionNotes}
                    onChange={(event) => setDecisionNotes(event.target.value)}
                    maxLength={1000}
                    placeholder="Record what you checked, why you decided this, or what needs inspection."
                    disabled={acting !== null}
                  />
                  <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                    <button type="button" className="btn-primary" onClick={() => handleAction('approve')} disabled={acting !== null}>
                      {acting === 'approve' ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />}
                      {acting === 'approve' ? 'Recording decision…' : selected.pathway === 'HUMAN_REVIEW' ? 'Approve (close review)' : 'Approve'}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => handleAction('inspect')} disabled={acting !== null}>
                      {acting === 'inspect' ? <Spinner /> : <Search className="h-4 w-4" />}
                      Request additional inspection
                    </button>
                    <button type="button" className="btn-danger" onClick={() => handleAction('reject')} disabled={acting !== null}>
                      {acting === 'reject' ? <Spinner /> : <XCircle className="h-4 w-4" />}
                      Reject
                    </button>
                  </div>
                </section>
              ) : (
                <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-forest-50/60 p-4 text-sm text-forest-800">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" /> This request is waiting for an administrator. You are viewing it in read-only mode.
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-forest-50/50 px-4 py-3 text-sm">
                <span className="text-forest-800">This request is closed as <span className="font-bold">{selected.status}</span>. It cannot be decided again.</span>
                <button type="button" className="btn-secondary !px-4 !py-2 text-xs" onClick={() => setSelected(null)}>Close</button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
