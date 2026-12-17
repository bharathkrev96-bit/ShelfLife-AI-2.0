import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardList,
  Flame,
  Gauge,
  HeartHandshake,
  Info,
  MapPin,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sprout,
  Users,
  Wheat,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, errorMessage, notifyBellChanged } from '../lib/api';
import { cx, expiryText, formatKg, PATHWAY_STYLES, RISK_STYLES } from '../lib/format';
import type {
  Approval,
  Batch,
  BatchApprovalRef,
  DonationCheck,
  MatchingResponse,
  Pathway,
  Recommendation,
  RiskAssessment,
} from '../lib/types';
import { EligibilityBadge, PathwayBadge, RiskBadge } from './Badges';
import { Modal } from './Modal';
import { RecipientMap, type MapMarker } from './RecipientMap';
import { RiskGauge } from './RiskGauge';
import { Disclaimer, EmptyState, ErrorPanel, Skeleton, Spinner } from './ui';

const PATHWAY_ICONS: Record<Pathway, ComponentType<{ className?: string }>> = {
  DONATION: HeartHandshake,
  COMPOST: Sprout,
  BIOGAS: Flame,
  ANIMAL_FEED: Wheat,
  HUMAN_REVIEW: ShieldAlert,
};

type NodeState = 'done' | 'review' | 'blocked' | 'active';

const NODE_STYLES: Record<NodeState, string> = {
  done: 'border-emerald-200 bg-emerald-50/70 text-emerald-800',
  review: 'border-violet-200 bg-violet-50/70 text-violet-800',
  blocked: 'border-red-200 bg-red-50/70 text-red-800',
  active: 'border-amber-200 bg-amber-50/70 text-amber-900',
};

const CHECK_ICON: Record<DonationCheck['state'], { icon: ComponentType<{ className?: string }>; className: string; label: string }> = {
  pass: { icon: CheckCircle2, className: 'text-emerald-600', label: 'Pass' },
  review: { icon: AlertTriangle, className: 'text-amber-600', label: 'Review' },
  fail: { icon: XCircle, className: 'text-red-600', label: 'Blocked' },
};

interface DecisionWorkbenchProps {
  batch: Batch;
  onUpdated?: () => void;
}

export function DecisionWorkbench({ batch, onUpdated }: DecisionWorkbenchProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [risk, setRisk] = useState<RiskAssessment>(batch.risk);
  const [rec, setRec] = useState<Recommendation | null>(batch.latest_recommendation);
  const [latestApproval, setLatestApproval] = useState<BatchApprovalRef | null>(batch.latest_approval);

  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState('');
  const [circularLoading, setCircularLoading] = useState(false);
  const [circularError, setCircularError] = useState('');

  const [matches, setMatches] = useState<MatchingResponse | null>(null);
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [selectedRecipientId, setSelectedRecipientId] = useState<number | null>(null);

  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [approvalError, setApprovalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isActive = batch.status === 'Available';
  const canRequest = user?.role !== 'ngo';
  const pendingApproval = latestApproval && ['Pending', 'Inspection Requested'].includes(latestApproval.status);

  const fetchMatches = useCallback(
    async (pathway?: Pathway) => {
      setMatchingLoading(true);
      setMatchError('');
      try {
        const data = await api.post<MatchingResponse>(`/matching/recommend/${batch.id}`, pathway ? { pathway } : {});
        setMatches(data);
        setSelectedRecipientId(data.matches[0]?.id ?? null);
      } catch (error) {
        setMatchError(errorMessage(error));
        setMatches(null);
        setSelectedRecipientId(null);
      } finally {
        setMatchingLoading(false);
      }
    },
    [batch.id],
  );

  useEffect(() => {
    setRisk(batch.risk);
    setRec(batch.latest_recommendation);
    setLatestApproval(batch.latest_approval);
    setRiskError('');
    setCircularError('');
    setMatchError('');
    setApprovalError('');
    setApprovalOpen(false);
    if (batch.status === 'Available' && batch.latest_recommendation) {
      fetchMatches();
    } else {
      setMatches(null);
      setSelectedRecipientId(null);
      setMatchingLoading(false);
    }
    // Reset only when a different batch is selected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch.id]);

  const runRisk = async () => {
    setRiskLoading(true);
    setRiskError('');
    try {
      const data = await api.post<RiskAssessment>(`/risk/evaluate/${batch.id}`, {});
      setRisk(data);
      toast('success', 'Risk assessment complete', `${data.score}/100 · ${data.level} risk. ${data.immediate_action}`);
    } catch (error) {
      setRiskError(errorMessage(error));
    } finally {
      setRiskLoading(false);
    }
  };

  const runCircular = async () => {
    setCircularLoading(true);
    setCircularError('');
    try {
      const data = await api.post<Recommendation>(`/circular/recommend/${batch.id}`, {});
      setRec(data);
      if (data.risk) setRisk(data.risk);
      toast(
        data.recommended_pathway === 'HUMAN_REVIEW' ? 'warning' : 'success',
        `Decision ready: ${data.pathway_label}`,
        data.recommended_pathway === 'HUMAN_REVIEW' ? 'A human reviewer must decide the next step.' : 'Recipient matching is running now. Human approval is still required.',
      );
      onUpdated?.();
      await fetchMatches();
    } catch (error) {
      setCircularError(errorMessage(error));
    } finally {
      setCircularLoading(false);
    }
  };

  const effectivePathway: Pathway | null = matches?.evaluated_pathway ?? rec?.recommended_pathway ?? null;
  const activeMatch = matches?.matches.find((item) => item.id === selectedRecipientId) ?? null;
  const effectiveLabel = PATHWAY_STYLES[effectivePathway ?? 'HUMAN_REVIEW']?.label ?? 'Recovery';
  const exploringAlternative = Boolean(
    rec && effectivePathway && effectivePathway !== rec.recommended_pathway && effectivePathway !== 'HUMAN_REVIEW',
  );

  const openApproval = () => {
    setApprovalNotes('');
    setApprovalError('');
    setApprovalOpen(true);
  };

  const submitApproval = async () => {
    if (!effectivePathway) return;
    if (effectivePathway === 'DONATION' && !selectedRecipientId) {
      setApprovalError('Select a matched recipient before sending a donation for approval.');
      return;
    }
    if (effectivePathway !== 'HUMAN_REVIEW' && matches && matches.matches.length > 0 && !selectedRecipientId) {
      setApprovalError('Select a matched recipient from the list before sending this request.');
      return;
    }
    setSubmitting(true);
    setApprovalError('');
    try {
      const created = await api.post<Approval>('/approvals', {
        batch_id: batch.id,
        recipient_id: effectivePathway === 'HUMAN_REVIEW' ? null : selectedRecipientId,
        pathway: effectivePathway,
        notes: approvalNotes.trim() || null,
      });
      setLatestApproval({
        id: created.id,
        status: created.status,
        pathway: created.pathway,
        pathway_label: created.pathway_label,
        created_at: created.created_at,
      });
      setApprovalOpen(false);
      toast(
        'success',
        effectivePathway === 'HUMAN_REVIEW' ? 'Sent for human review' : 'Sent for human approval',
        `Request #${created.id} is pending. It was not approved automatically.`,
      );
      notifyBellChanged();
      onUpdated?.();
    } catch (error) {
      setApprovalError(errorMessage(error));
      onUpdated?.();
    } finally {
      setSubmitting(false);
    }
  };

  const factorRows = risk.factors ?? rec?.factors ?? [];

  const resetToRecommended = () => {
    if (rec) fetchMatches();
  };

  return (
    <div className="space-y-6">
      {/* Decision flow */}
      <section className="card overflow-hidden p-4 sm:p-5" aria-label="Decision flow">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest-800 text-lime-300">
              <Scale className="h-3.5 w-3.5" />
            </span>
            <p className="font-display text-sm font-bold text-forest-950">Decision flow</p>
          </div>
          <p className="text-[11px] font-medium text-muted">Transparent rule-based pipeline · never auto-approved</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {[
            { icon: ClipboardList, title: '1 · Intake', state: 'done' as NodeState, detail: `${formatKg(batch.quantity_kg)} · ${batch.condition}` },
            { icon: Activity, title: '2 · Expiry risk', state: 'done' as NodeState, detail: `Score ${Math.round(risk.score)} · ${risk.level}` },
            {
              icon: ShieldCheck,
              title: '3 · Safety gates',
              state: (!rec ? 'done' : rec.eligibility_status === 'Eligible' ? 'done' : rec.eligibility_status === 'Conditional' ? 'review' : 'blocked') as NodeState,
              detail: rec ? rec.eligibility_label : 'Ready to evaluate',
            },
            {
              icon: Scale,
              title: '4 · Pathway',
              state: (rec ? 'done' : 'done') as NodeState,
              detail: rec ? rec.pathway_label : 'Not run yet',
            },
            {
              icon: ShieldAlert,
              title: '5 · Human approval',
              state: (!isActive ? 'done' : 'active') as NodeState,
              detail: !isActive ? 'Recovery recorded' : pendingApproval ? `Request #${latestApproval?.id} pending` : 'Required',
            },
          ].map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * index, duration: 0.35 }}
                className={cx('relative rounded-xl border px-3 py-2.5', NODE_STYLES[step.state])}
              >
                <div className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <p className="truncate text-[11px] font-bold uppercase tracking-wide">{step.title}</p>
                </div>
                <p className="mt-1 truncate text-xs font-medium opacity-80" title={step.detail}>{step.detail}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* No decision yet: launch pad */}
      {!rec && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl bg-forest-950 p-6 text-white shadow-lift sm:p-8"
        >
          <div className="dark-grid pointer-events-none absolute inset-0 opacity-70" />
          <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-lime-400/20 blur-3xl" />
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
            <div>
              <span className="chip border border-lime-300/30 bg-lime-400/10 text-lime-300">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-300" /> Circular AI Decision Engine
              </span>
              <h2 className="mt-4 max-w-xl font-display text-2xl font-extrabold leading-tight tracking-[-0.03em] sm:text-[2rem]">
                Turn this surplus into the right next step.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-forest-100/70">
                The engine checks expiry, condition, storage and category eligibility. It blocks unsafe donations and explains the recommended pathway. A person still decides.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="button" onClick={runCircular} disabled={circularLoading || !isActive} className="btn-lime !px-5 !py-3">
                  {circularLoading ? <Spinner /> : <Scale className="h-4 w-4" />}
                  {circularLoading ? 'Running decision engine…' : 'Run Circular AI decision'}
                </button>
                <button type="button" onClick={runRisk} disabled={riskLoading} className="btn border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]">
                  {riskLoading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                  Recalculate risk
                </button>
              </div>
              {circularError && (
                <p className="mt-4 flex items-start gap-2 rounded-xl border border-red-300/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-100" role="alert">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {circularError}
                </p>
              )}
            </div>
            <div className="glass-dark rounded-2xl p-4">
              <p className="eyebrow text-lime-300/80">What will be checked</p>
              <ul className="mt-3 space-y-2.5 text-sm text-forest-50/90">
                {[
                  'Expiry date and remaining shelf life',
                  'Recorded condition and cold-chain storage',
                  'Category donation eligibility and risk threshold',
                  'Allowed alternative recovery pathways',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 rounded-xl border border-white/10 bg-forest-950/50 px-3.5 py-3 text-xs leading-relaxed text-forest-100/70">
                <span className="font-semibold text-white">Current risk:</span> {Math.round(risk.score)}/100 ({risk.level}). {risk.immediate_action}
              </div>
            </div>
          </div>
        </motion.section>
      )}

      {/* Risk + Decision cards */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        {/* Expiry Risk Intelligence */}
        <section className="card flex flex-col p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-forest-600">Expiry Risk Intelligence</p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-forest-950">Why this score?</h2>
            </div>
            <button type="button" onClick={runRisk} disabled={riskLoading} className="btn-secondary !px-3 !py-2 text-xs">
              {riskLoading ? <Spinner /> : <RefreshCw className="h-3.5 w-3.5" />}
              {riskLoading ? 'Evaluating…' : 'Recalculate risk'}
            </button>
          </div>
          {riskError && <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700" role="alert">{riskError}</p>}

          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <RiskGauge score={risk.score} level={risk.level} caption={expiryText(risk.remaining_days, risk.expired)} />
            <div className="min-w-0 flex-1">
              <div className="rounded-2xl border border-forest-100 bg-forest-50/60 p-4">
                <p className="eyebrow text-forest-700">Recommended immediate action</p>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-forest-900">{risk.immediate_action}</p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-line bg-white px-3 py-2.5">
                  <p className="text-muted">Expiry date</p>
                  <p className="mt-0.5 font-semibold text-forest-950">{risk.remaining_days < 0 ? 'Expired' : `${risk.remaining_days} day(s) left`}</p>
                </div>
                <div className="rounded-xl border border-line bg-white px-3 py-2.5">
                  <p className="text-muted">Storage check</p>
                  <p className="mt-0.5 font-semibold text-forest-950">{risk.storage_compliant ? 'Compliant' : 'Not compliant'}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-3.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Factors influencing the score</p>
            {factorRows.map((factor, index) => {
              const width = Math.min(100, Math.round((factor.points / factor.max_points) * 100));
              const color = factor.impact === 'high' ? 'bg-red-500' : factor.impact === 'medium' ? 'bg-amber-500' : factor.impact === 'low' ? 'bg-forest-500' : 'bg-forest-200';
              return (
                <div key={factor.key}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-forest-950">{factor.label}</p>
                    <span className={cx('shrink-0 rounded-lg px-2 py-0.5 font-display text-xs font-bold tabular-nums', factor.points > 0 ? 'bg-forest-50 text-forest-800' : 'bg-slate-100 text-slate-500')}>
                      +{Number.isInteger(factor.points) ? factor.points : factor.points.toFixed(1)} pts
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-forest-900/[0.07]">
                    <motion.div
                      className={cx('h-full rounded-full', color)}
                      initial={{ width: 0 }}
                      animate={{ width: `${width}%` }}
                      transition={{ duration: 0.8, delay: 0.06 * index, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{factor.detail}</p>
                </div>
              );
            })}
          </div>
          <Disclaimer className="mt-5">{risk.disclaimer}</Disclaimer>
        </section>

        {/* Circular decision */}
        <section className="card flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4 sm:p-6 sm:pb-4">
            <div>
              <p className="eyebrow text-forest-600">Circular AI Decision Engine</p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-forest-950">
                {rec ? 'Recommended recovery pathway' : 'Awaiting a decision'}
              </h2>
            </div>
            {rec && <EligibilityBadge status={rec.eligibility_status} label={rec.eligibility_label} />}
          </div>

          {!rec ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 pb-10 pt-4 text-center">
              <div className="relative flex h-24 w-24 items-center justify-center">
                <motion.span className="absolute inset-0 rounded-full border border-dashed border-forest-300" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 24, ease: 'linear' }} />
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
                  <Scale className="h-6 w-6" />
                </span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted">
                No recovery decision has been generated for this batch yet. Run the engine to check donation eligibility and get an explainable pathway.
              </p>
              <button type="button" onClick={runCircular} disabled={circularLoading || !isActive} className="btn-primary mt-5">
                {circularLoading ? <Spinner /> : <Scale className="h-4 w-4" />}
                {circularLoading ? 'Evaluating all safety gates…' : 'Run Circular AI decision'}
              </button>
              {circularError && <p className="mt-3 text-sm text-red-600" role="alert">{circularError}</p>}
            </div>
          ) : (
            <motion.div
              key={`${rec.id ?? 'live'}-${rec.recommended_pathway}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-1 flex-col px-5 pb-5 sm:px-6 sm:pb-6"
            >
              <div className={cx('relative overflow-hidden rounded-2xl border p-5', PATHWAY_STYLES[rec.recommended_pathway].bg, PATHWAY_STYLES[rec.recommended_pathway].border)}>
                <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/50 blur-2xl" />
                <div className="relative flex flex-wrap items-center gap-4">
                  {(() => {
                    const Icon = PATHWAY_ICONS[rec.recommended_pathway];
                    const style = PATHWAY_STYLES[rec.recommended_pathway];
                    return (
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-soft" style={{ color: style.hex }}>
                        <Icon className="h-7 w-7" />
                      </span>
                    );
                  })()}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-forest-900/55">Recommended pathway</p>
                    <p className="font-display text-[1.7rem] font-extrabold leading-tight tracking-[-0.03em] text-forest-950">{rec.pathway_label}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <PathwayBadge pathway={rec.recommended_pathway} />
                    <span className="text-[11px] font-medium text-forest-900/60">{rec.stored && !rec.donation_checks ? 'Stored decision' : 'Fresh decision'}</span>
                  </div>
                </div>
                <p className="relative mt-4 text-sm leading-relaxed text-forest-950/80">{rec.reason}</p>
              </div>

              {circularError && <p className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700" role="alert">{circularError}</p>}

              {rec.blocked_reasons && rec.blocked_reasons.length > 0 && (
                <div className="mt-4 rounded-2xl border border-red-100 bg-red-50/70 p-4">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-700">
                    <Ban className="h-3.5 w-3.5" /> Why donation is blocked
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-red-900/85">
                    {rec.blocked_reasons.map((reason) => (
                      <li key={reason} className="flex items-start gap-2">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-red-500" />
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {rec.donation_checks && rec.donation_checks.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Eligibility checks</p>
                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {rec.donation_checks.map((check, index) => {
                      const meta = CHECK_ICON[check.state];
                      const Icon = meta.icon;
                      return (
                        <motion.div
                          key={check.name}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.04 * index, duration: 0.3 }}
                          className="flex items-start gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5"
                        >
                          <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', meta.className)} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs font-semibold text-forest-950">{check.name}</p>
                              <span className={cx('text-[10px] font-bold uppercase tracking-wide', meta.className)}>{meta.label}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{check.detail}</p>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              )}

              {rec.alternatives.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted">Alternative pathways</p>
                  <div className="mt-2 space-y-2">
                    {rec.alternatives.map((alt) => (
                      <div key={alt.pathway} className="flex items-start gap-3 rounded-xl border border-line bg-forest-50/30 px-3.5 py-2.5">
                        <PathwayBadge pathway={alt.pathway} className="mt-0.5 shrink-0" />
                        <p className="text-xs leading-relaxed text-muted">{alt.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-auto space-y-3 pt-5">
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50 px-3.5 py-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p className="text-xs leading-relaxed text-amber-900">
                    <span className="font-bold">Human approval required.</span>{' '}
                    {rec.human_approval_note ?? 'This recommendation is not executed or approved automatically. An administrator must decide the request.'}
                  </p>
                </div>
                {isActive && (
                  <button type="button" onClick={runCircular} disabled={circularLoading} className="btn-secondary w-full">
                    {circularLoading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                    {circularLoading ? 'Refreshing decision…' : 'Re-run Circular AI decision'}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </section>
      </div>

      {/* Recipient matching */}
      {rec && isActive && (
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-forest-600">Smart Recipient Matching</p>
              <h2 className="mt-1 font-display text-xl font-extrabold text-forest-950">
                {matches && !matches.blocked && matches.evaluated_pathway !== 'HUMAN_REVIEW'
                  ? `Recipients for ${matches.pathway_label.toLowerCase()}`
                  : 'Connect this decision to a recipient'}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {rec.alternatives.map((alt) => (
                <button
                  key={alt.pathway}
                  type="button"
                  onClick={() => fetchMatches(alt.pathway)}
                  disabled={matchingLoading}
                  className={cx(
                    'chip border transition disabled:opacity-50',
                    matches?.evaluated_pathway === alt.pathway ? 'border-forest-700 bg-forest-800 text-white' : 'border-line bg-white text-forest-800 hover:border-forest-300 hover:bg-forest-50',
                  )}
                >
                  {matches?.evaluated_pathway === alt.pathway ? 'Showing' : 'Explore'} {alt.label}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-2 max-w-3xl text-xs leading-relaxed text-muted">
            Matching only ranks recipients for a pathway the Circular AI engine permits. It never overrides expiry, condition or storage blocks.
          </p>

          {exploringAlternative && rec.recommended_pathway !== 'HUMAN_REVIEW' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>
                You are exploring <span className="font-bold">{effectiveLabel}</span> instead of the recommended{' '}
                <span className="font-bold">{rec.pathway_label}</span>. Any request you send will use {effectiveLabel}.
              </span>
              <button type="button" onClick={resetToRecommended} className="btn-secondary !px-3 !py-1.5 text-xs">
                Back to {rec.pathway_label}
              </button>
            </div>
          )}

          {matchingLoading ? (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <Skeleton className="h-[340px]" />
              <div className="space-y-3">
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </div>
            </div>
          ) : matchError ? (
            <ErrorPanel className="mt-5" message={matchError} onRetry={() => fetchMatches(matches?.requested_pathway ?? undefined)} />
          ) : matches ? (
            <div className="mt-5">
              {matches.blocked ? (
                <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4">
                  <Ban className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  <div>
                    <p className="font-display text-sm font-bold text-red-800">Matching blocked by the safety gate</p>
                    <p className="mt-1 text-sm leading-relaxed text-red-900/80">{matches.message}</p>
                  </div>
                </div>
              ) : matches.matches.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title={matches.evaluated_pathway === 'HUMAN_REVIEW' ? 'Human review comes before matching' : 'No eligible recipient right now'}
                  description={matches.message}
                  action={
                    rec.alternatives.length > 0 ? (
                      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                        {rec.alternatives.map((alt) => (
                          <button key={alt.pathway} type="button" onClick={() => fetchMatches(alt.pathway)} className="btn-secondary !px-3 !py-2 text-xs">
                            <ArrowRight className="h-3.5 w-3.5" /> Explore {alt.label} facilities
                          </button>
                        ))}
                      </div>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-forest-900">{matches.message}</p>
                    <span className="chip border border-line bg-forest-50 text-forest-800">
                      <ShieldCheck className="h-3.5 w-3.5" /> {matches.safety_note.split('.')[0]}.
                    </span>
                  </div>
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
                    <div>
                      <RecipientMap
                        height={410}
                        markers={[
                          ...(batch.latitude !== null && batch.longitude !== null
                            ? [{ id: `batch-${batch.id}`, name: batch.food_name, subtitle: `Pickup · ${batch.location}`, meta: `${formatKg(batch.quantity_kg)} · ${expiryText(risk.remaining_days, risk.expired)}`, lat: batch.latitude, lng: batch.longitude, kind: 'batch' as const }]
                            : []),
                          ...matches.matches.map((match, index) => ({
                            id: `match-${match.id}`,
                            name: match.name,
                            subtitle: `${match.org_type} · ${match.address}`,
                            meta: `${match.match_score}% match · ${match.distance_km} km · ${match.available_capacity_kg} kg free`,
                            lat: match.latitude,
                            lng: match.longitude,
                            kind: 'match' as const,
                            rank: index + 1,
                            selected: match.id === selectedRecipientId,
                          })),
                        ] satisfies MapMarker[]}
                      />
                      <p className="mt-2 text-[11px] text-muted">Map data © OpenStreetMap contributors. Numbers show match rank; the lime marker is the pickup batch.</p>
                    </div>
                    <div className="thin-scroll max-h-[430px] space-y-2.5 overflow-y-auto pr-1">
                      {matches.matches.map((match, index) => {
                        const selected = match.id === selectedRecipientId;
                        return (
                          <button
                            key={match.id}
                            type="button"
                            onClick={() => setSelectedRecipientId(match.id)}
                            className={cx(
                              'w-full rounded-2xl border p-3.5 text-left transition',
                              selected ? 'border-forest-700 bg-forest-50/50 shadow-soft ring-2 ring-forest-600/15' : 'border-line bg-white hover:border-forest-300 hover:bg-forest-50/30',
                            )}
                            aria-pressed={selected}
                          >
                            <div className="flex items-start gap-3">
                              <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold', selected ? 'bg-forest-800 text-lime-300' : 'bg-forest-50 text-forest-800')}>
                                {index + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="truncate font-display text-sm font-bold text-forest-950">{match.name}</p>
                                    <p className="text-xs text-muted">{match.org_type} · {match.address}</p>
                                  </div>
                                  <div className="shrink-0 rounded-xl bg-forest-900 px-2.5 py-1.5 text-center text-white">
                                    <p className="font-display text-sm font-extrabold leading-none text-lime-300">{Math.round(match.match_score)}</p>
                                    <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-forest-100/70">match</p>
                                  </div>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-forest-800/80">
                                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {match.distance_km} km</span>
                                  <span className="inline-flex items-center gap-1"><Gauge className="h-3 w-3" /> {match.available_capacity_kg} kg free</span>
                                  <span className="inline-flex items-center gap-1">{match.has_cold_storage ? 'Cold storage' : 'No cold storage'}</span>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {match.accepted_categories.slice(0, 4).map((category) => (
                                    <span key={category} className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted ring-1 ring-line">{category}</span>
                                  ))}
                                  {match.accepted_categories.length > 4 && (
                                    <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted ring-1 ring-line">+{match.accepted_categories.length - 4}</span>
                                  )}
                                </div>
                                {selected && (
                                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
                                    <div className="mt-3 border-t border-forest-200/60 pt-3">
                                      <p className="text-[11px] font-bold uppercase tracking-wider text-forest-700">Why this match</p>
                                      <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-forest-900/80">
                                        {match.reasons.map((reason) => (
                                          <li key={reason} className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />{reason}</li>
                                        ))}
                                      </ul>
                                      <div className="mt-2.5 grid gap-1.5">
                                        {match.factors.map((factor) => (
                                          <div key={factor.key} className="flex items-center gap-2 text-[11px]">
                                            <span className="w-28 shrink-0 text-muted">{factor.label}</span>
                                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white">
                                              <div className="h-full rounded-full bg-forest-500" style={{ width: `${(factor.score / factor.max_score) * 100}%` }} />
                                            </div>
                                            <span className="w-9 shrink-0 text-right font-semibold tabular-nums text-forest-800">{factor.score}/{factor.max_score}</span>
                                          </div>
                                        ))}
                                      </div>
                                      {match.warnings.length > 0 && (
                                        <div className="mt-2.5 space-y-1">
                                          {match.warnings.map((warning) => (
                                            <p key={warning} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-800"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{warning}</p>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </motion.div>
                                )}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* Human approval request */}
      {rec && (
        <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-forest-800 text-lime-300">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="eyebrow text-forest-600">Human approval workflow</p>
              {!isActive ? (
                <>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">This batch is recovered</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {batch.latest_approval ? `Request #${batch.latest_approval.id} was ${batch.latest_approval.status.toLowerCase()}.` : 'A recovery transaction has been recorded.'} The decision is kept in the audit trail and impact analytics.
                  </p>
                </>
              ) : pendingApproval ? (
                <>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Waiting for an administrator</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Request #{latestApproval?.id} is <span className="font-semibold text-amber-700">{latestApproval?.status}</span> for {latestApproval?.pathway_label}. Nothing is approved or executed until an administrator decides.
                  </p>
                </>
              ) : latestApproval?.status === 'Rejected' ? (
                <>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">The last request was rejected</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">Review the administrator's note in the Approval Centre, adjust the plan, then send a new request if appropriate.</p>
                </>
              ) : (
                <>
                  <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">Ready for human approval</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    {effectivePathway === 'HUMAN_REVIEW'
                      ? 'This escalation goes to an administrator. Approving it closes the review; it does not move food.'
                      : `Send the ${effectiveLabel.toLowerCase()} request${activeMatch ? ` with ${activeMatch.name}` : ''} to an administrator. The request stays pending until a person decides.`}
                  </p>
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:justify-end">
            {isActive && pendingApproval && (
              <Link to="/app/approvals" className="btn-secondary">
                Open Approval Centre <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {isActive && !pendingApproval && (
              canRequest ? (
                <button type="button" onClick={openApproval} disabled={matchingLoading} className="btn-primary">
                  <ShieldCheck className="h-4 w-4" />
                  {effectivePathway === 'HUMAN_REVIEW' ? 'Send for human review' : `Send ${effectiveLabel} for approval`}
                </button>
              ) : (
                <span className="rounded-xl bg-forest-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-forest-800">
                  Your NGO account can explore decisions. A food business, retailer or administrator sends approval requests.
                </span>
              )
            )}
          </div>
        </section>
      )}

      {/* Approval modal */}
      <Modal
        open={approvalOpen}
        onClose={() => {
          if (!submitting) setApprovalOpen(false);
        }}
        title={effectivePathway === 'HUMAN_REVIEW' ? 'Send for human review' : 'Send for human approval'}
        description="This creates a pending request. It does not approve or execute the recovery."
        size="md"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setApprovalOpen(false)} disabled={submitting}>Cancel</button>
            <button type="button" className="btn-primary" onClick={submitApproval} disabled={submitting}>
              {submitting ? <Spinner /> : <ShieldCheck className="h-4 w-4" />}
              {submitting ? 'Sending request…' : 'Send request'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {approvalError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700" role="alert">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {approvalError}
            </div>
          )}
          <div className="grid gap-3 rounded-2xl border border-line bg-forest-50/40 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Batch</p>
              <p className="mt-1 font-display text-sm font-bold text-forest-950">{batch.food_name}</p>
              <p className="text-xs text-muted">{batch.batch_code} · {formatKg(batch.quantity_kg)}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Pathway</p>
              <div className="mt-1.5"><PathwayBadge pathway={effectivePathway ?? rec?.recommended_pathway ?? 'HUMAN_REVIEW'} /></div>
              <p className="mt-1 text-xs text-muted">Risk {Math.round(risk.score)}/100 · {risk.level}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Recipient</p>
              {activeMatch ? (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-forest-950">{activeMatch.name}</p>
                    <p className="text-xs text-muted">{activeMatch.org_type} · {activeMatch.distance_km} km · {Math.round(activeMatch.match_score)}% match</p>
                  </div>
                  <span className="chip border border-emerald-200 bg-emerald-50 text-emerald-700">Selected</span>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  {effectivePathway === 'HUMAN_REVIEW'
                    ? 'No recipient is needed for a human-review escalation.'
                    : matches?.matches.length === 0
                      ? 'No eligible recipient matched. The administrator will review the pathway without a recipient.'
                      : 'Select a recipient from the matching list first if you want to name one.'}
                </p>
              )}
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="approval-notes">Notes for the reviewer <span className="font-normal text-muted">(optional)</span></label>
            <textarea
              id="approval-notes"
              className="field min-h-[100px] resize-y"
              value={approvalNotes}
              onChange={(event) => setApprovalNotes(event.target.value)}
              maxLength={1000}
              placeholder="Add pickup timing, packaging details or an inspection request."
            />
            <p className="mt-1 text-right text-[11px] text-muted">{approvalNotes.length}/1000</p>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-forest-50 px-3.5 py-3 text-xs leading-relaxed text-forest-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            An administrator must approve this request in the Approval Centre. For donations, the safety gate runs again at approval time.
          </div>
        </div>
      </Modal>
    </div>
  );
}
