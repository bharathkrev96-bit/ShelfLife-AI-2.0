import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { CATEGORIES, CONDITIONS, cx, LOCATION_PRESETS, STORAGE_TYPES, todayISO } from '../lib/format';
import type { Batch, BatchPayload } from '../lib/types';
import { Modal } from './Modal';
import { Spinner } from './ui';

interface BatchFormModalProps {
  open: boolean;
  onClose: () => void;
  batch?: Batch | null;
  onSaved: (batch: Batch) => void;
}

interface FormState {
  food_name: string;
  category: string;
  quantity_kg: string;
  storage_type: string;
  storage_temp_c: string;
  condition: string;
  received_date: string;
  expiry_date: string;
  location: string;
  supplier: string;
}

const DEFAULT_TEMPS: Record<string, string> = { Refrigerated: '4', Frozen: '-18', Ambient: '20' };

function emptyForm(): FormState {
  return {
    food_name: '',
    category: 'Produce',
    quantity_kg: '',
    storage_type: 'Refrigerated',
    storage_temp_c: '4',
    condition: 'Good',
    received_date: todayISO(0),
    expiry_date: todayISO(3),
    location: LOCATION_PRESETS[0].address,
    supplier: '',
  };
}

function fromBatch(batch: Batch): FormState {
  return {
    food_name: batch.food_name,
    category: batch.category,
    quantity_kg: String(batch.quantity_kg),
    storage_type: batch.storage_type,
    storage_temp_c: String(batch.storage_temp_c),
    condition: batch.condition,
    received_date: batch.received_date,
    expiry_date: batch.expiry_date,
    location: batch.location,
    supplier: batch.supplier,
  };
}

export function BatchFormModal({ open, onClose, batch, onSaved }: BatchFormModalProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(batch);

  useEffect(() => {
    if (!open) return;
    setForm(batch ? fromBatch(batch) : emptyForm());
    setErrors({});
    setServerError('');
    setSaving(false);
  }, [open, batch]);

  const selectedLocation = useMemo(
    () => LOCATION_PRESETS.find((preset) => preset.address === form.location),
    [form.location],
  );

  const set = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setServerError('');
  };

  const handleStorageChange = (value: string) => {
    setForm((current) => ({ ...current, storage_type: value, storage_temp_c: DEFAULT_TEMPS[value] ?? current.storage_temp_c }));
  };

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (form.food_name.trim().length < 2) next.food_name = 'Enter a food name with at least 2 characters.';
    if (!CATEGORIES.includes(form.category)) next.category = 'Choose a valid category.';
    const qty = Number(form.quantity_kg);
    if (!form.quantity_kg || Number.isNaN(qty) || qty <= 0) next.quantity_kg = 'Enter a quantity greater than 0 kg.';
    if (qty > 100000) next.quantity_kg = 'Quantity must be 100,000 kg or less.';
    const temp = Number(form.storage_temp_c);
    if (form.storage_temp_c === '' || Number.isNaN(temp) || temp < -40 || temp > 60) next.storage_temp_c = 'Storage temperature must be between -40 and 60 °C.';
    if (!CONDITIONS.includes(form.condition)) next.condition = 'Choose a valid condition.';
    if (!form.received_date) next.received_date = 'Received date is required.';
    if (!form.expiry_date) next.expiry_date = 'Expiry date is required.';
    if (form.received_date && form.expiry_date && form.expiry_date < form.received_date) next.expiry_date = 'Expiry date cannot be before the received date.';
    if (!selectedLocation) next.location = 'Choose a pickup location.';
    if (form.supplier.trim().length < 2) next.supplier = 'Enter a supplier or source label.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate() || !selectedLocation) return;
    const payload: BatchPayload = {
      food_name: form.food_name.trim(),
      category: form.category,
      quantity_kg: Number(form.quantity_kg),
      storage_type: form.storage_type,
      storage_temp_c: Number(form.storage_temp_c),
      condition: form.condition,
      received_date: form.received_date,
      expiry_date: form.expiry_date,
      location: selectedLocation.address,
      latitude: selectedLocation.latitude,
      longitude: selectedLocation.longitude,
      supplier: form.supplier.trim(),
    };
    setSaving(true);
    setServerError('');
    try {
      const saved = batch
        ? await api.put<Batch>(`/batches/${batch.id}`, payload)
        : await api.post<Batch>('/batches', payload);
      toast('success', batch ? 'Batch updated' : 'Batch added to inventory', `${saved.food_name} · ${saved.batch_code} is saved. ${batch ? '' : 'Run the Circular AI engine from the batch page.'}`);
      onSaved(saved);
      onClose();
    } catch (error) {
      setServerError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={isEdit ? 'Edit food batch' : 'Add surplus food batch'}
      description={isEdit ? 'Keep the batch record accurate. Risk and recommendations are recalculated after saving.' : 'Record the surplus. Risk scoring happens when you open the batch, and no recovery is automatic.'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="batch-form" className="btn-primary" disabled={saving}>
            {saving && <Spinner />}
            {saving ? 'Saving batch…' : isEdit ? 'Save changes' : 'Add batch'}
          </button>
        </>
      }
    >
      <form id="batch-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {serverError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {serverError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="bf-name">Food name</label>
            <input id="bf-name" className={cx('field', errors.food_name && 'field-error')} value={form.food_name} onChange={(e) => set('food_name', e.target.value)} placeholder="e.g. Fresh Tomatoes" maxLength={120} />
            {errors.food_name && <p className="mt-1 text-xs text-red-600">{errors.food_name}</p>}
          </div>
          <div>
            <label className="field-label" htmlFor="bf-category">Food category</label>
            <select id="bf-category" className="field" value={form.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="bf-qty">Quantity (kg)</label>
            <input id="bf-qty" className={cx('field', errors.quantity_kg && 'field-error')} type="number" min="0.1" step="0.1" inputMode="decimal" value={form.quantity_kg} onChange={(e) => set('quantity_kg', e.target.value)} placeholder="e.g. 45" />
            {errors.quantity_kg && <p className="mt-1 text-xs text-red-600">{errors.quantity_kg}</p>}
          </div>

          <div>
            <label className="field-label" htmlFor="bf-storage">Storage type</label>
            <select id="bf-storage" className="field" value={form.storage_type} onChange={(e) => handleStorageChange(e.target.value)}>
              {STORAGE_TYPES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="bf-temp">Storage temperature (°C)</label>
            <input id="bf-temp" className={cx('field', errors.storage_temp_c && 'field-error')} type="number" step="0.5" inputMode="decimal" value={form.storage_temp_c} onChange={(e) => set('storage_temp_c', e.target.value)} />
            {errors.storage_temp_c && <p className="mt-1 text-xs text-red-600">{errors.storage_temp_c}</p>}
          </div>

          <div>
            <label className="field-label" htmlFor="bf-condition">Current condition</label>
            <select id="bf-condition" className="field" value={form.condition} onChange={(e) => set('condition', e.target.value)}>
              {CONDITIONS.map((item) => <option key={item}>{item}</option>)}
            </select>
            {form.condition === 'Fair' && <p className="mt-1.5 text-xs text-violet-700">Fair condition routes donation to human review.</p>}
            {(form.condition === 'Poor' || form.condition === 'Spoiled') && <p className="mt-1.5 text-xs text-red-600">Donation is blocked for {form.condition.toLowerCase()} condition.</p>}
          </div>
          <div>
            <label className="field-label" htmlFor="bf-supplier">Supplier or source label</label>
            <input id="bf-supplier" className={cx('field', errors.supplier && 'field-error')} value={form.supplier} onChange={(e) => set('supplier', e.target.value)} placeholder="e.g. Local Farm Collective" maxLength={160} />
            {errors.supplier && <p className="mt-1 text-xs text-red-600">{errors.supplier}</p>}
          </div>

          <div>
            <label className="field-label" htmlFor="bf-received">Date received</label>
            <input id="bf-received" className={cx('field', errors.received_date && 'field-error')} type="date" value={form.received_date} max={todayISO(0)} onChange={(e) => set('received_date', e.target.value)} />
            {errors.received_date && <p className="mt-1 text-xs text-red-600">{errors.received_date}</p>}
          </div>
          <div>
            <label className="field-label" htmlFor="bf-expiry">Expiry date</label>
            <input id="bf-expiry" className={cx('field', errors.expiry_date && 'field-error')} type="date" value={form.expiry_date} min={form.received_date} onChange={(e) => set('expiry_date', e.target.value)} />
            {errors.expiry_date && <p className="mt-1 text-xs text-red-600">{errors.expiry_date}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted">Quick set:</span>
              {[1, 2, 3, 5].map((days) => (
                <button key={days} type="button" onClick={() => set('expiry_date', todayISO(days))} className="rounded-lg border border-line px-2 py-0.5 text-[11px] font-semibold text-forest-700 transition hover:border-forest-300 hover:bg-forest-50">
                  +{days} day{days === 1 ? '' : 's'}
                </button>
              ))}
              <button type="button" onClick={() => { setForm((current) => ({ ...current, received_date: todayISO(-3), expiry_date: todayISO(-1) })); setErrors({}); setServerError(''); }} title="Sets the expiry date to yesterday and moves the received date earlier for the failure demo" className="rounded-lg border border-red-200 px-2 py-0.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50">
                Expired
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="field-label" htmlFor="bf-location">Pickup location</label>
            <select id="bf-location" className={cx('field', errors.location && 'field-error')} value={form.location} onChange={(e) => set('location', e.target.value)}>
              {LOCATION_PRESETS.map((preset) => (
                <option key={preset.address} value={preset.address}>{preset.area} — Bengaluru</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-muted">Coordinates for distance matching are attached automatically.</p>
            {errors.location && <p className="mt-1 text-xs text-red-600">{errors.location}</p>}
          </div>
        </div>
      </form>
    </Modal>
  );
}
