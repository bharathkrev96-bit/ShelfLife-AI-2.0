export type Role = 'business' | 'retailer' | 'ngo' | 'admin';
export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type Pathway = 'DONATION' | 'COMPOST' | 'BIOGAS' | 'ANIMAL_FEED' | 'HUMAN_REVIEW';
export type EligibilityStatus = 'Eligible' | 'Conditional' | 'Blocked';
export type ApprovalStatus = 'Pending' | 'Inspection Requested' | 'Approved' | 'Rejected';

export interface User {
  id: number;
  email: string;
  full_name: string;
  organization_name: string;
  role: Role;
  role_label: string;
  is_active: boolean;
  created_at: string;
}

export interface RiskFactor {
  key: string;
  label: string;
  points: number;
  max_points: number;
  impact: 'none' | 'low' | 'medium' | 'high';
  detail: string;
}

export interface RiskAssessment {
  batch_id?: number | null;
  batch_code?: string;
  food_name?: string;
  score: number;
  level: RiskLevel;
  remaining_days: number;
  expired: boolean;
  category: string;
  typical_shelf_life_days: number;
  storage_requirement: string;
  storage_compliant: boolean;
  temperature_status: 'within' | 'above' | 'below';
  temperature_points: number;
  temperature_range: [number, number];
  signed_temperature_delta: string;
  condition: string;
  factors: RiskFactor[];
  immediate_action: string;
  explanation: string;
  disclaimer: string;
}

export interface Alternative {
  pathway: Pathway;
  label: string;
  note: string;
}

export interface DonationCheck {
  name: string;
  state: 'pass' | 'review' | 'fail';
  detail: string;
}

export interface Recommendation {
  id?: number | null;
  batch_id?: number;
  batch_code?: string;
  food_name?: string;
  recommended_pathway: Pathway;
  pathway_label: string;
  risk_score: number;
  risk_level: RiskLevel;
  reason: string;
  alternatives: Alternative[];
  eligibility_status: EligibilityStatus;
  eligibility_label: string;
  donation_eligible: boolean;
  factors: RiskFactor[];
  human_approval_required: boolean;
  created_at?: string | null;
  disclaimer: string;
  stored?: boolean;
  risk?: RiskAssessment;
  donation_checks?: DonationCheck[];
  blocked_reasons?: string[];
  review_reasons?: string[];
  human_approval_note?: string;
  engine?: string;
}

export interface BatchApprovalRef {
  id: number;
  status: ApprovalStatus;
  pathway: Pathway;
  pathway_label: string;
  created_at: string;
}

export interface Batch {
  id: number;
  batch_code: string;
  food_name: string;
  category: string;
  quantity_kg: number;
  storage_type: string;
  storage_temp_c: number;
  condition: string;
  received_date: string;
  expiry_date: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  supplier: string;
  status: 'Available' | 'Recovered' | string;
  created_by: number | null;
  creator: { id: number; full_name: string; organization_name: string; role: Role; role_label: string } | null;
  created_at: string;
  updated_at: string;
  risk: RiskAssessment;
  available_recovery_options: Pathway[];
  latest_recommendation: Recommendation | null;
  latest_approval: BatchApprovalRef | null;
  can_manage: boolean;
}

export interface Recipient {
  id: number;
  name: string;
  org_type: string;
  contact_email: string;
  phone: string;
  address: string;
  latitude: number;
  longitude: number;
  accepted_categories: string[];
  accepted_pathways: Pathway[];
  accepted_pathway_labels: string[];
  required_quantity_kg: number;
  max_capacity_kg: number;
  current_load_kg: number;
  available_capacity_kg: number;
  has_cold_storage: boolean;
  operating_status: 'Active' | 'Limited' | 'Suspended' | string;
  operating_hours: string;
}

export interface Match extends Recipient {
  match_score: number;
  distance_km: number;
  factors: { key: string; label: string; score: number; max_score: number; detail: string }[];
  reasons: string[];
  warnings: string[];
  capacity_after_kg: number;
}

export interface MatchingResponse {
  batch_id: number;
  batch: Batch;
  requested_pathway: Pathway | null;
  evaluated_pathway: Pathway;
  pathway_label: string;
  recommended_pathway: Pathway;
  recommended_label: string;
  alternative_pathways: { pathway: Pathway; label: string }[];
  blocked: boolean;
  message: string;
  donation_eligible: boolean;
  eligibility_status: EligibilityStatus;
  matches: Match[];
  count: number;
  generated_at: string;
  safety_note: string;
}

export interface PublicUser {
  id: number;
  full_name: string;
  organization_name: string;
  role: Role;
  role_label: string;
}

export interface Approval {
  id: number;
  batch_id: number;
  recommendation_id: number | null;
  recipient_id: number | null;
  pathway: Pathway;
  pathway_label: string;
  status: ApprovalStatus;
  notes: string | null;
  decision_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: number | null;
  is_pending: boolean;
  batch: {
    id: number;
    batch_code: string;
    food_name: string;
    category: string;
    quantity_kg: number;
    storage_type: string;
    storage_temp_c: number;
    condition: string;
    received_date: string;
    expiry_date: string;
    location: string;
    latitude: number | null;
    longitude: number | null;
    supplier: string;
    status: string;
  };
  risk: RiskAssessment;
  recipient: Recipient | null;
  requester: PublicUser | null;
  reviewer: PublicUser | null;
  recommendation: Recommendation | null;
  transaction?: {
    id: number;
    pathway: Pathway;
    pathway_label: string;
    quantity_kg: number;
    co2_avoided_kg: number;
    status: string;
    completed_at: string;
  } | null;
  review_only?: boolean;
}

export interface ApprovalCounts {
  pending: number;
  inspection_requested: number;
  awaiting_decision: number;
  approved: number;
  rejected: number;
  all: number;
}

export interface ApprovalList {
  items: Approval[];
  total: number;
  counts: ApprovalCounts;
  viewer_can_decide: boolean;
}

export interface Activity {
  id: number;
  action: string;
  title: string;
  description: string;
  actor_name: string;
  entity_type: string;
  entity_id: number | null;
  created_at: string;
}

export interface DashboardSummary {
  generated_at: string;
  metrics: {
    total_batches: number;
    active_batches: number;
    total_surplus_kg: number;
    food_saved_kg: number;
    food_waste_prevented_kg: number;
    co2_avoided_kg: number;
    pending_donations: number;
    pending_approvals: number;
    high_risk_batches: number;
    critical_batches: number;
    recovery_success_rate: number;
    active_recipients: number;
    unread_notifications: number;
  };
  trend: { week_start: string; label: string; recovered_kg: number; food_saved_kg: number; co2_avoided_kg: number }[];
  risk_distribution: { level: RiskLevel; label: string; count: number }[];
  pathway_distribution: { pathway: Pathway; label: string; quantity_kg: number; co2_avoided_kg: number; share_percent: number }[];
  urgent_batches: {
    id: number;
    batch_code: string;
    food_name: string;
    category: string;
    quantity_kg: number;
    expiry_date: string;
    remaining_days: number;
    expired: boolean;
    risk_score: number;
    risk_level: RiskLevel;
    recommended_pathway: Pathway;
    pathway_label: string;
    target: string;
  }[];
  recent_activities: Activity[];
  system_status: {
    overall: string;
    checked_at: string;
    services: { name: string; status: string; detail: string }[];
  };
  definitions: Record<string, string>;
  disclaimers: { risk: string; impact: string };
}

export interface PublicStats {
  batches_logged: number;
  active_batches: number;
  active_recipients: number;
  food_saved_kg: number;
  food_diverted_kg: number;
  co2_avoided_kg: number;
  recovery_rate_percent: number;
  disclaimer: string;
}

export interface ImpactTotals {
  total_diverted_kg: number;
  co2_avoided_kg: number;
  donation_kg: number;
  animal_feed_kg: number;
  compost_kg: number;
  biogas_kg: number;
  food_saved_kg: number;
  recovery_events: number;
  donation_share_percent: number;
  co2_per_kg_diverted: number;
}

export interface ImpactTrendRow {
  week_start?: string;
  period?: string;
  label: string;
  donation_kg: number;
  animal_feed_kg: number;
  compost_kg: number;
  biogas_kg: number;
  total_kg: number;
  co2_avoided_kg: number;
}

export interface ImpactAnalytics {
  generated_at: string;
  totals: ImpactTotals;
  active_batches: number;
  active_recipients: number;
  pathway_comparison: { pathway: Pathway; label: string; quantity_kg: number; co2_avoided_kg: number; transactions: number; share_percent: number }[];
  weekly_trend: ImpactTrendRow[];
  monthly_trend: ImpactTrendRow[];
  highlights: { label: string; value: string; detail: string }[];
  methodology: {
    factors: { pathway: Pathway; label: string; kg_co2e_per_kg: number; description: string; source: string; is_estimate: boolean }[];
    disclaimer: string;
    notes: string[];
  };
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  severity: 'critical' | 'warning' | 'success' | 'info' | string;
  type: string;
  batch_id: number | null;
  batch_code: string | null;
  audience_role: string | null;
  is_read: boolean;
  created_at: string;
  link: string | null;
}

export interface NotificationList {
  items: NotificationItem[];
  total: number;
  unread_count: number;
  severity_counts: Record<string, number>;
}

export interface BatchListResponse {
  items: Batch[];
  total: number;
  inventory_total: number;
  categories: string[];
  sort_options: string[];
}

export interface RecipientListResponse {
  items: Recipient[];
  total: number;
  directory_total: number;
  org_types: string[];
  pathways: { pathway: string; label: string }[];
}

export interface BatchPayload {
  food_name: string;
  category: string;
  quantity_kg: number;
  storage_type: string;
  storage_temp_c: number;
  condition: string;
  received_date: string;
  expiry_date: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  supplier: string;
}
