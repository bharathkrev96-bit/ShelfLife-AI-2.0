import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, Bell, BellOff, CheckCheck, CheckCircle2, Clock3, Info, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, Skeleton, Spinner } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { api, errorMessage, notifyBellChanged } from '../lib/api';
import { cx, timeAgo } from '../lib/format';
import type { NotificationItem, NotificationList } from '../lib/types';

type Tab = 'all' | 'unread';
type Severity = 'all' | 'critical' | 'warning' | 'success' | 'info';

const SEVERITY_STYLES: Record<string, { icon: ComponentType<{ className?: string }>; box: string; badge: string; border: string; label: string }> = {
  critical: { icon: ShieldAlert, box: 'bg-red-100 text-red-600', badge: 'bg-red-50 text-red-700 border-red-200', border: 'border-l-red-500', label: 'Critical' },
  warning: { icon: AlertTriangle, box: 'bg-amber-100 text-amber-700', badge: 'bg-amber-50 text-amber-800 border-amber-200', border: 'border-l-amber-400', label: 'Warning' },
  success: { icon: CheckCircle2, box: 'bg-emerald-100 text-emerald-700', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', border: 'border-l-emerald-500', label: 'Success' },
  info: { icon: Info, box: 'bg-sky-100 text-sky-700', badge: 'bg-sky-50 text-sky-700 border-sky-200', border: 'border-l-sky-400', label: 'Info' },
};

const SEVERITIES: Severity[] = ['all', 'critical', 'warning', 'success', 'info'];

export default function NotificationsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('all');
  const [severity, setSeverity] = useState<Severity>('all');
  const [data, setData] = useState<NotificationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [workingId, setWorkingId] = useState<number | 'all' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (tab === 'unread') params.set('unread_only', 'true');
    if (severity !== 'all') params.set('severity', severity);
    try {
      setData(await api.get<NotificationList>(`/notifications?${params.toString()}`));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [tab, severity]);

  useEffect(() => {
    load();
  }, [load]);

  const markRead = async (item: NotificationItem) => {
    if (item.is_read) return;
    setWorkingId(item.id);
    try {
      await api.post(`/notifications/${item.id}/read`, {});
      setData((current) => {
        if (!current) return current;
        const items = current.items
          .map((entry) => (entry.id === item.id ? { ...entry, is_read: true } : entry))
          .filter((entry) => !(tab === 'unread' && entry.id === item.id));
        return { ...current, items, total: tab === 'unread' ? current.total - 1 : current.total, unread_count: Math.max(0, current.unread_count - 1) };
      });
      notifyBellChanged();
    } catch (err) {
      toast('error', 'Could not mark as read', errorMessage(err));
    } finally {
      setWorkingId(null);
    }
  };

  const markAll = async () => {
    setWorkingId('all');
    try {
      const result = await api.post<{ updated: number }>('/notifications/read-all', {});
      toast('success', 'Notifications updated', result.updated ? `${result.updated} notification${result.updated === 1 ? '' : 's'} marked as read.` : 'Nothing new to mark.');
      notifyBellChanged();
      await load();
    } catch (err) {
      toast('error', 'Could not mark all as read', errorMessage(err));
    } finally {
      setWorkingId(null);
    }
  };

  const items = data?.items ?? [];
  const unread = data?.unread_count ?? 0;

  return (
    <div>
      <PageHeader
        eyebrow="Notification centre"
        title="Stay ahead of expiry and approvals"
        description="Alerts for approaching expiry, high-risk batches, pending approvals, successful recoveries, recipient matches and failed requests. Your role decides which alerts you see."
        actions={
          <button type="button" onClick={markAll} disabled={workingId !== null || unread === 0} className="btn-secondary">
            {workingId === 'all' ? <Spinner /> : <CheckCheck className="h-4 w-4" />}
            Mark all as read
          </button>
        }
      />

      <div className="card mb-5 flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 rounded-xl bg-forest-50/70 p-1">
          {(['all', 'unread'] as Tab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={cx('rounded-lg px-4 py-2 text-xs font-semibold transition', tab === item ? 'bg-white text-forest-950 shadow-sm' : 'text-forest-700 hover:text-forest-950')}
            >
              {item === 'all' ? 'All notifications' : 'Unread'}
              {item === 'unread' && unread > 0 && <span className="ml-1.5 rounded-full bg-lime-400 px-1.5 py-0.5 text-[10px] font-extrabold text-forest-950">{unread}</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-muted">Severity:</span>
          {SEVERITIES.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setSeverity(item)}
              className={cx('chip border capitalize transition', severity === item ? 'border-forest-700 bg-forest-800 text-white' : 'border-line bg-white text-forest-800 hover:border-forest-300 hover:bg-forest-50')}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="space-y-3">{Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-[96px]" />)}</div>
      ) : error && !data ? (
        <div className="rounded-2xl border border-red-100 bg-red-50/60 px-6 py-10 text-center">
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button type="button" onClick={load} className="btn-secondary mt-3">Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-600"><BellOff className="h-6 w-6" /></span>
          <h2 className="mt-4 font-display text-lg font-extrabold text-forest-950">{tab === 'unread' ? 'You are all caught up' : 'No notifications in this view'}</h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
            {tab === 'unread' ? 'Every visible notification has been read.' : 'Try another severity filter. New alerts appear when batches approach expiry, risk rises, or approvals change.'}
          </p>
          {(tab === 'unread' || severity !== 'all') && (
            <button type="button" onClick={() => { setTab('all'); setSeverity('all'); }} className="btn-secondary mt-4">Show all notifications</button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {loading && <p className="flex items-center gap-2 px-1 text-xs text-muted"><Spinner className="h-3 w-3" /> Updating…</p>}
          {items.map((item, index) => {
            const style = SEVERITY_STYLES[item.severity] ?? SEVERITY_STYLES.info;
            const Icon = style.icon;
            return (
              <motion.article
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.025 * index, duration: 0.3 }}
                className={cx(
                  'card flex flex-col gap-3 border-l-4 p-4 sm:flex-row sm:items-start sm:gap-4 sm:p-5',
                  style.border,
                  item.is_read ? 'bg-white/70' : 'bg-white',
                )}
              >
                <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', style.box)}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className={cx('font-display text-sm font-extrabold', item.is_read ? 'text-forest-950/75' : 'text-forest-950')}>{item.title}</h3>
                    <span className={cx('chip border !px-2 !py-0.5 !text-[10px]', style.badge)}>{style.label}</span>
                    {!item.is_read && <span className="h-2 w-2 rounded-full bg-lime-500" aria-label="Unread" />}
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.message}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3 w-3" /> {timeAgo(item.created_at)}</span>
                    {item.batch_code && <span className="font-mono font-semibold text-forest-700">{item.batch_code}</span>}
                    {item.link && (
                      <Link to={item.link} className="inline-flex items-center gap-1 font-semibold text-forest-700 transition hover:text-forest-950">
                        View batch <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                </div>
                {!item.is_read && (
                  <button type="button" onClick={() => markRead(item)} disabled={workingId !== null} className="btn-secondary shrink-0 !px-3 !py-2 text-xs">
                    {workingId === item.id ? <Spinner className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5" />}
                    Mark read
                  </button>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
