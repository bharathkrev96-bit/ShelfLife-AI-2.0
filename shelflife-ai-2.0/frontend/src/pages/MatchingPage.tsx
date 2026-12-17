import { motion } from 'framer-motion';
import { Ban, Building2, CheckCircle2, Gauge, MapPin, RefreshCw, Search, Snowflake, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PathwayBadge, RiskBadge } from '../components/Badges';
import { RecipientMap, type MapMarker } from '../components/RecipientMap';
import { EmptyState, ErrorPanel, PageHeader, Skeleton, Spinner } from '../components/ui';
import { api, errorMessage } from '../lib/api';
import { cx, expiryText, formatKg, PATHWAY_STYLES } from '../lib/format';
import type { BatchListResponse, Batch, MatchingResponse, Pathway, RecipientListResponse } from '../lib/types';

const PATHWAY_OPTIONS: { value: 'AUTO' | Pathway; label: string }[] = [
  { value: 'AUTO', label: 'Recommended pathway (auto)' },
  { value: 'DONATION', label: 'Donation' },
  { value: 'COMPOST', label: 'Compost' },
  { value: 'BIOGAS', label: 'Biogas' },
  { value: 'ANIMAL_FEED', label: 'Animal feed' },
];

export default function MatchingPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [recipients, setRecipients] = useState<RecipientListResponse | null>(null);
  const [orgTypes, setOrgTypes] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  const [pathway, setPathway] = useState<'AUTO' | Pathway>('AUTO');
  const [matching, setMatching] = useState<MatchingResponse | null>(null);
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);

  const [directoryType, setDirectoryType] = useState('all');
  const [directoryPathway, setDirectoryPathway] = useState('all');
  const [directorySearch, setDirectorySearch] = useState('');

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [batchData, recipientData] = await Promise.all([
        api.get<BatchListResponse>('/batches?status=Available&sort=risk_desc'),
        api.get<RecipientListResponse>('/recipients'),
      ]);
      setBatches(batchData.items);
      setRecipients(recipientData);
      setOrgTypes(recipientData.org_types);
      setSelectedBatchId((current) => (current && batchData.items.some((b) => b.id === current) ? current : batchData.items[0]?.id ?? null));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedBatchId) {
      setMatching(null);
      return;
    }
    let cancelled = false;
    setMatchingLoading(true);
    setMatchError('');
    api
      .post<MatchingResponse>(`/matching/recommend/${selectedBatchId}`, pathway === 'AUTO' ? {} : { pathway })
      .then((data) => {
        if (cancelled) return;
        setMatching(data);
        setSelectedMatchId(data.matches[0]?.id ?? null);
      })
      .catch((err) => {
        if (cancelled) return;
        setMatchError(errorMessage(err));
        setMatching(null);
      })
      .finally(() => {
        if (!cancelled) setMatchingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedBatchId, pathway]);

  const batch = batches.find((item) => item.id === selectedBatchId) ?? matching?.batch ?? null;

  const runPathway = (next: 'AUTO' | Pathway) => {
    setPathway(next);
  };

  const retryMatch = () => {
    if (!selectedBatchId) return;
    setMatchingLoading(true);
    setMatchError('');
    api
      .post<MatchingResponse>(`/matching/recommend/${selectedBatchId}`, pathway === 'AUTO' ? {} : { pathway })
      .then((data) => {
        setMatching(data);
        setSelectedMatchId(data.matches[0]?.id ?? null);
      })
      .catch((err) => setMatchError(errorMessage(err)))
      .finally(() => setMatchingLoading(false));
  };

  const mapMarkers: MapMarker[] = useMemo(() => {
    if (matching && matching.matches.length > 0) {
      const list: MapMarker[] = [];
      if (batch?.latitude != null && batch?.longitude != null) {
        list.push({
          id: `batch-${batch.id}`,
          name: batch.food_name,
          subtitle: `Pickup · ${batch.location}`,
          meta: `${formatKg(batch.quantity_kg)} · ${expiryText(batch.risk.remaining_days, batch.risk.expired)}`,
          lat: batch.latitude,
          lng: batch.longitude,
          kind: 'batch',
        });
      }
      matching.matches.forEach((match, index) => {
        list.push({
          id: `match-${match.id}`,
          name: match.name,
          subtitle: `${match.org_type} · ${match.address}`,
          meta: `${match.match_score}% match · ${match.distance_km} km · ${match.available_capacity_kg} kg free`,
          lat: match.latitude,
          lng: match.longitude,
          kind: 'match',
          rank: index + 1,
          selected: match.id === selectedMatchId,
        });
      });
      return list;
    }
    return (recipients?.items ?? []).filter((r) => r.operating_status !== 'Suspended').map((recipient) => ({
      id: `recipient-${recipient.id}`,
      name: recipient.name,
      subtitle: `${recipient.org_type} · ${recipient.address}`,
      meta: `${recipient.operating_status} · ${recipient.available_capacity_kg} kg free · ${recipient.accepted_pathway_labels.join(', ')}`,
      lat: recipient.latitude,
      lng: recipient.longitude,
      kind: 'recipient',
    }));
  }, [matching, recipients, batch, selectedMatchId]);

  const activeMatch = matching?.matches.find((item) => item.id === selectedMatchId) ?? null;

  const directoryItems = useMemo(() => {
    const text = directorySearch.trim().toLowerCase();
    return (recipients?.items ?? []).filter((recipient) => {
      if (directoryType !== 'all' && recipient.org_type !== directoryType) return false;
      if (directoryPathway !== 'all' && !recipient.accepted_pathways.includes(directoryPathway as Pathway)) return false;
      if (text && !`${recipient.name} ${recipient.address} ${recipient.org_type}`.toLowerCase().includes(text)) return false;
      return true;
    });
  }, [recipients, directoryType, directoryPathway, directorySearch]);

  return (
    <div>
      <PageHeader
        eyebrow="Smart recipient matching"
        title="Connect surplus to the right recipient"
        description="Rank food banks, NGOs, community kitchens and recovery facilities by category fit, pathway acceptance, distance, free capacity, storage compatibility and operating status. Food safety eligibility always comes first."
        actions={<Link to="/app/circular" className="btn-secondary"><RefreshCw className="h-4 w-4" /> Run Circular AI</Link>}
      />

      <div className="card mb-5 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,0.9fr)_auto]">
          <div>
            <label className="field-label" htmlFor="match-batch">Batch to match</label>
            <select
              id="match-batch"
              className="field"
              value={selectedBatchId ?? ''}
              onChange={(event) => {
                setSelectedBatchId(event.target.value ? Number(event.target.value) : null);
                setPathway('AUTO');
              }}
              disabled={loading || batches.length === 0}
            >
              {batches.length === 0 && <option value="">No active batches</option>}
              {batches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.food_name} · {item.batch_code} · {item.risk.level} risk · {expiryText(item.risk.remaining_days, item.risk.expired)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="match-pathway">Pathway</label>
            <select id="match-pathway" className="field" value={pathway} onChange={(event) => runPathway(event.target.value as 'AUTO' | Pathway)} disabled={!selectedBatchId}>
              {PATHWAY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="flex items-end">
            <button type="button" onClick={retryMatch} disabled={!selectedBatchId || matchingLoading} className="btn-primary w-full md:w-auto">
              {matchingLoading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
              {matchingLoading ? 'Matching…' : 'Refresh matches'}
            </button>
          </div>
        </div>
        {batch && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5 text-xs text-muted">
            <span className="font-semibold text-forest-950">{batch.food_name}</span>
            <span>·</span>
            <span>{batch.category}</span>
            <span>·</span>
            <span>{formatKg(batch.quantity_kg)}</span>
            <span>·</span>
            <span>{batch.condition} condition · {batch.storage_type} {batch.storage_temp_c} °C</span>
            <RiskBadge level={batch.risk.level} score={batch.risk.score} />
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <Skeleton className="h-[520px]" />
          <Skeleton className="h-[520px]" />
        </div>
      ) : error ? (
        <ErrorPanel message={error} onRetry={loadInitial} />
      ) : batches.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No active surplus to match"
          description="All batches are recovered. Add a new surplus batch and run the Circular AI engine to match recipients."
          action={<Link to="/app/inventory?add=1" className="btn-primary">Add surplus batch</Link>}
        />
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <section className="card overflow-hidden p-2">
              <RecipientMap markers={mapMarkers} height={560} />
              <p className="px-3 py-2 text-[11px] text-muted">
                {matching && matching.matches.length > 0
                  ? 'Numbered pins are ranked matches. The lime pin is the pickup batch. Map data © OpenStreetMap contributors.'
                  : 'Showing active recovery recipients. Map data © OpenStreetMap contributors.'}
              </p>
            </section>

            <section className="card flex max-h-[604px] flex-col p-5">
              {matchingLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16" />
                  <Skeleton className="h-24" />
                  <Skeleton className="h-24" />
                  <Skeleton className="h-24" />
                </div>
              ) : matchError ? (
                <ErrorPanel message={matchError} onRetry={retryMatch} />
              ) : matching ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="eyebrow text-forest-600">Matching result</p>
                      <h2 className="mt-1 font-display text-lg font-extrabold text-forest-950">
                        {matching.blocked ? 'Blocked by the safety gate' : matching.matches.length > 0 ? `${matching.count} recipient${matching.count === 1 ? '' : 's'} for ${matching.pathway_label}` : `No matches for ${matching.pathway_label}`}
                      </h2>
                    </div>
                    <PathwayBadge pathway={matching.evaluated_pathway} />
                  </div>
                  <p className={cx('mt-2 rounded-xl px-3.5 py-2.5 text-xs leading-relaxed', matching.blocked ? 'bg-red-50 text-red-800' : 'bg-forest-50/70 text-forest-800/85')}>
                    {matching.message}
                  </p>
                  {matching.alternative_pathways.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-muted">Explore allowed pathways:</span>
                      <button type="button" onClick={() => runPathway('AUTO')} className={cx('chip border transition', pathway === 'AUTO' ? 'border-forest-700 bg-forest-800 text-white' : 'border-line bg-white text-forest-800 hover:bg-forest-50')}>
                        {matching.recommended_label} (recommended)
                      </button>
                      {matching.alternative_pathways.map((alt) => (
                        <button key={alt.pathway} type="button" onClick={() => runPathway(alt.pathway)} className={cx('chip border transition', pathway === alt.pathway ? 'border-forest-700 bg-forest-800 text-white' : 'border-line bg-white text-forest-800 hover:bg-forest-50')}>
                          {alt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="thin-scroll mt-4 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                    {matching.matches.length === 0 ? (
                      <EmptyState
                        icon={matching.blocked ? <Ban className="h-5 w-5" /> : <Users className="h-5 w-5" />}
                        title={matching.evaluated_pathway === 'HUMAN_REVIEW' ? 'Human review must come first' : matching.blocked ? 'This pathway is not allowed' : 'No eligible recipient available'}
                        description={matching.message}
                        className="!py-8"
                      />
                    ) : (
                      matching.matches.map((match, index) => {
                        const selected = match.id === selectedMatchId;
                        return (
                          <button
                            key={match.id}
                            type="button"
                            onClick={() => setSelectedMatchId(match.id)}
                            className={cx('w-full rounded-2xl border p-3.5 text-left transition', selected ? 'border-forest-700 bg-forest-50/50 shadow-soft ring-2 ring-forest-600/10' : 'border-line bg-white hover:border-forest-300 hover:bg-forest-50/30')}
                          >
                            <div className="flex items-start gap-3">
                              <span className={cx('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold', selected ? 'bg-forest-800 text-lime-300' : 'bg-forest-50 text-forest-800')}>{index + 1}</span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="truncate font-display text-sm font-bold text-forest-950">{match.name}</p>
                                    <p className="text-xs text-muted">{match.org_type} · {match.address}</p>
                                  </div>
                                  <div className="shrink-0 rounded-xl bg-forest-900 px-2.5 py-1.5 text-center">
                                    <p className="font-display text-sm font-extrabold leading-none text-lime-300">{Math.round(match.match_score)}</p>
                                    <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-forest-100/70">match</p>
                                  </div>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-forest-800/80">
                                  <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {match.distance_km} km</span>
                                  <span className="inline-flex items-center gap-1"><Gauge className="h-3 w-3" /> {match.available_capacity_kg} kg available</span>
                                  <span className="inline-flex items-center gap-1"><Snowflake className="h-3 w-3" /> {match.has_cold_storage ? 'Cold storage' : 'No cold storage'}</span>
                                  <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> {match.operating_status}</span>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {match.accepted_categories.map((category) => (
                                    <span key={category} className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted ring-1 ring-line">{category}</span>
                                  ))}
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
                                            <p key={warning} className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800">{warning}</p>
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
                      })
                    )}
                  </div>
                  {matching.matches.length > 0 && activeMatch && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <p className="text-xs text-muted">Next step: send the decision for human approval.</p>
                      <Link to={`/app/inventory/${matching.batch_id}`} className="btn-secondary !px-3.5 !py-2 text-xs">
                        Open batch & request approval
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <EmptyState icon={<Users className="h-5 w-5" />} title="Select a batch to begin" description="Choose an active surplus batch to rank recipients. The map shows the active recovery network until then." />
              )}
            </section>
          </div>

          <section className="mt-8">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="eyebrow text-forest-600">Recovery network directory</p>
                <h2 className="mt-1 font-display text-xl font-extrabold text-forest-950">All recipients and facilities</h2>
                <p className="mt-1 text-xs text-muted">{directoryItems.length} of {recipients?.directory_total ?? 0} organisations · synthetic demonstration locations around Bengaluru</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted/60" />
                  <input className="field !py-2 !pl-9 text-xs" placeholder="Search network…" value={directorySearch} onChange={(e) => setDirectorySearch(e.target.value)} aria-label="Search recipients" />
                </div>
                <select className="field !py-2 text-xs" value={directoryType} onChange={(e) => setDirectoryType(e.target.value)} aria-label="Filter recipients by organization type">
                  <option value="all">All organisation types</option>
                  {orgTypes.map((type) => <option key={type}>{type}</option>)}
                </select>
                <select className="field !py-2 text-xs" value={directoryPathway} onChange={(e) => setDirectoryPathway(e.target.value)} aria-label="Filter recipients by accepted pathway">
                  <option value="all">All pathways</option>
                  {(recipients?.pathways ?? []).map((item) => <option key={item.pathway} value={item.pathway}>{item.label}</option>)}
                </select>
              </div>
            </div>
            {directoryItems.length === 0 ? (
              <EmptyState icon={<Building2 className="h-5 w-5" />} title="No recipients match these filters" description="Try another organisation type, pathway or search term." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {directoryItems.map((recipient, index) => {
                  const capacityPct = Math.round((recipient.available_capacity_kg / recipient.max_capacity_kg) * 100);
                  return (
                    <motion.article key={recipient.id} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.025 * index, duration: 0.35 }} className="card flex flex-col p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-extrabold text-forest-950">{recipient.name}</p>
                          <p className="mt-0.5 text-xs text-muted">{recipient.org_type}</p>
                        </div>
                        <span className={cx('chip border shrink-0', recipient.operating_status === 'Active' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : recipient.operating_status === 'Limited' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-red-200 bg-red-50 text-red-700')}>
                          {recipient.operating_status}
                        </span>
                      </div>
                      <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {recipient.address}</p>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-muted">Available capacity</span>
                          <span className="font-bold text-forest-950">{recipient.available_capacity_kg} / {recipient.max_capacity_kg} kg</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-forest-900/[0.07]">
                          <div className={cx('h-full rounded-full', capacityPct > 30 ? 'bg-forest-500' : 'bg-amber-500')} style={{ width: `${Math.min(100, capacityPct)}%` }} />
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {recipient.accepted_pathways.map((item) => <PathwayBadge key={item} pathway={item} />)}
                        {recipient.has_cold_storage && <span className="chip border border-sky-200 bg-sky-50 text-sky-700"><Snowflake className="h-3 w-3" /> Cold storage</span>}
                      </div>
                      <p className="mt-3 text-[11px] leading-relaxed text-muted">
                        <span className="font-semibold text-forest-900">Accepts:</span> {recipient.accepted_categories.join(', ')}
                      </p>
                      <p className="mt-2 text-[11px] text-muted">Hours: {recipient.operating_hours} · Min need: {recipient.required_quantity_kg} kg</p>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
