/**
 * Shared domain types mirroring the Supabase schema.
 * When the schema changes, regenerate with:
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 * and replace this file with the generated `Database` type.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Provider = "google" | "meta" | "microsoft";
export type SyncStatus = "pending" | "running" | "completed" | "partial" | "failed";
export type Severity = "info" | "warning" | "critical";
export type Confidence = "high" | "medium" | "low";
export type OrgRole = "owner" | "admin" | "member" | "viewer";
export type RecommendationStatus = "open" | "accepted" | "rejected" | "dismissed" | "completed";
export type AdActionType =
  | "pause_campaign"
  | "enable_campaign"
  | "change_budget"
  | "change_bid"
  | "modify_targeting";
export type AdActionStatus =
  | "proposed"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "executing"
  | "verified"
  | "failed";

export interface JsonBase {
  [key: string]: Json | undefined;
}

interface TableBase {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface Organization extends TableBase {
  name: string;
  slug: string;
  industry: string | null;
  settings: JsonBase;
}

export interface OrganizationUser extends TableBase {
  organization_id: string;
  user_id: string;
  role: OrgRole;
}

export interface BusinessProfile extends TableBase {
  organization_id: string;
  business_name: string;
  website: string | null;
  phone: string | null;
  address: string | null;
  services: string[];
  service_area: string | null;
  business_hours: JsonBase | null;
  industry: string;
  target_audience: string | null;
  monthly_ad_budget: number | null;
  primary_goal: string | null;
  primary_conversion: string | null;
}

export interface AdConnection extends TableBase {
  organization_id: string;
  provider: Provider;
  provider_account_id: string;
  account_label: string | null;
  status: "connected" | "expired" | "disconnected";
  credentials: JsonBase; // encrypted blob — never returned to the client
  connected_by: string | null;
  last_synced_at: string | null;
}

export interface Campaign extends TableBase {
  organization_id: string;
  connection_id: string;
  provider: Provider;
  external_id: string;
  name: string;
  status: "enabled" | "paused" | "removed" | "archived";
  objective: string | null;
  budget: number | null;
  currency: string;
  start_date: string | null;
  end_date: string | null;
  metadata: JsonBase;
}

export interface AdGroup extends TableBase {
  organization_id: string;
  campaign_id: string;
  provider: Provider;
  external_id: string;
  name: string;
  status: string;
  metadata: JsonBase;
}

export interface Ad extends TableBase {
  organization_id: string;
  ad_group_id: string;
  provider: Provider;
  external_id: string;
  name: string;
  status: string;
  type: string | null;
  headlines: string[];
  descriptions: string[];
  final_url: string | null;
  metadata: JsonBase;
}

export interface PerformanceData extends TableBase {
  organization_id: string;
  entity_type: "campaign" | "ad_group" | "ad";
  campaign_id: string | null;
  ad_group_id: string | null;
  ad_id: string | null;
  provider: Provider;
  date: string;
  hour: number | null;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  conversions: number;
  conversion_value: number;
}

export interface CampaignChange extends TableBase {
  organization_id: string;
  campaign_id: string;
  provider: Provider;
  field: string;
  old_value: JsonBase | null;
  new_value: JsonBase | null;
  change_type: string;
  changed_by: string | null;
  detected_at: string;
}

export interface Anomaly extends TableBase {
  organization_id: string;
  entity_type: string;
  entity_id: string | null;
  metric: string;
  current_value: number;
  previous_value: number;
  percentage_change: number;
  severity: Severity;
  detected_at: string;
  acknowledged_at: string | null;
}

export interface BusinessEvent extends TableBase {
  organization_id: string;
  title: string;
  description: string | null;
  event_type: string;
  start_date: string;
  end_date: string | null;
  created_by: string | null;
}

export interface Recommendation extends TableBase {
  organization_id: string;
  anomaly_id: string | null;
  title: string;
  problem: string;
  evidence: JsonBase;
  possible_cause: string;
  recommendation: string;
  risk: Severity;
  confidence: Confidence;
  status: RecommendationStatus;
  decided_by: string | null;
  decided_at: string | null;
}

export interface AiConversation extends TableBase {
  organization_id: string;
  user_id: string;
  title: string | null;
}

export interface AiMessage extends TableBase {
  conversation_id: string;
  organization_id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  structured: JsonBase | null;
}

export interface Report extends TableBase {
  organization_id: string;
  type: string;
  title: string;
  period_start: string;
  period_end: string;
  status: "generating" | "ready" | "failed";
  content: JsonBase | null;
  generated_by: string | null;
}

export interface Notification extends TableBase {
  organization_id: string;
  type: string;
  title: string;
  body: string | null;
  read_at: string | null;
}

export interface Payment extends TableBase {
  organization_id: string;
  user_id: string;
  amount: number; // cents
  currency: "usd" | "inr";
  status: "paid" | "failed" | "refunded";
  gateway: "stripe" | "razorpay" | "paypal" | "cashfree" | "payu";
  provider_payment_id: string | null;
  description: string | null;
}

export interface AuditLog extends TableBase {
  organization_id: string | null;
  actor_user_id: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata: JsonBase;
  ip_address: string | null;
}

export interface SyncJob extends TableBase {
  organization_id: string;
  connection_id: string;
  type: "initial" | "scheduled" | "manual" | "historical";
  status: SyncStatus;
  started_at: string | null;
  finished_at: string | null;
  records_synced: number;
  error: string | null;
}

export interface SystemMetric {
  id: number;
  metric: string;
  value: number;
  recorded_at: string;
}

export interface AdAction extends TableBase {
  organization_id: string;
  connection_id: string;
  campaign_id: string;
  action_type: AdActionType;
  payload: JsonBase;
  risk: Severity;
  status: AdActionStatus;
  requested_by: string;
  approved_by: string | null;
  executed_at: string | null;
}

export interface VisibilityAudit extends TableBase {
  organization_id: string;
  url: string;
  status: "pending" | "completed" | "failed";
  overall_score: number;
  category_scores: JsonBase;
  findings: JsonBase[];
  recommendations: JsonBase[];
}

/** Minimal `Database` shape compatible with @supabase/supabase-js generics. */
type Table<T> = { Row: T; Insert: Partial<T>; Update: Partial<T> };

export interface Database {
  public: {
    Tables: {
      organizations: Table<Organization>;
      organization_users: Table<OrganizationUser>;
      business_profiles: Table<BusinessProfile>;
      ad_connections: Table<AdConnection>;
      campaigns: Table<Campaign>;
      ad_groups: Table<AdGroup>;
      ads: Table<Ad>;
      performance_data: Table<PerformanceData>;
      campaign_changes: Table<CampaignChange>;
      anomalies: Table<Anomaly>;
      business_events: Table<BusinessEvent>;
      recommendations: Table<Recommendation>;
      ai_conversations: Table<AiConversation>;
      ai_messages: Table<AiMessage>;
      reports: Table<Report>;
      visibility_audits: Table<VisibilityAudit>;
      notifications: Table<Notification>;
      payments: Table<Payment>;
      audit_logs: Table<AuditLog>;
      sync_jobs: Table<SyncJob>;
      system_metrics: Table<SystemMetric>;
      ad_actions: Table<AdAction>;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
