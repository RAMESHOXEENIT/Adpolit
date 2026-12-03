import type { JsonBase } from "@/types/database";

/**
 * Module 06 — Industry Configuration
 *
 * Industry contexts are explicit assumptions; observed account history
 * remains the source of truth for customer-specific seasonality.
 * Each industry config gives the AI grounded context:
 *   common services, KPIs, conversion types, terminology,
 *   campaign structures, seasonal patterns.
 *
 */

export interface IndustryConfig {
  id: string;
  label: string;
  commonServices: string[];
  /** KPIs that matter most for this industry, in priority order. */
  priorityKpis: string[];
  conversionTypes: string[];
  terminology: Record<string, string>;
  commonCampaignStructures: string[];
  seasonalPatterns: string[];
  defaultPrimaryGoal: string;
}

export const INDUSTRY_CONFIGS: Record<string, IndustryConfig> = {
  chiropractic: {
    id: "chiropractic",
    label: "Chiropractic / Local Services",
    commonServices: [
      "Spinal adjustment",
      "Back pain treatment",
      "Neck pain treatment",
      "Sports injury care",
      "Auto accident recovery",
      "Massage therapy",
      "Sciatica treatment",
    ],
    priorityKpis: ["cpl", "cpa", "cvr", "cpc", "leads"],
    conversionTypes: ["Phone call", "Web form", "Appointment booking", "Direction request"],
    terminology: {
      lead: "A new patient inquiry (call or form)",
      CPL: "Cost per new patient inquiry",
      "new patient": "A conversion counted as a booked or requested appointment",
    },
    commonCampaignStructures: [
      "Brand campaigns (practice name)",
      "Service campaigns (back pain, neck pain, etc.)",
      "Location campaigns (city + chiropractor)",
      "Emergency/urgent campaigns",
      "Negative keyword lists for job seekers and DIY searches",
    ],
    seasonalPatterns: [
      "New Year: higher intent for pain relief and posture goals",
      "Back-to-school: posture-related queries rise",
      "Winter holidays: slower appointment intent late December",
    ],
    defaultPrimaryGoal: "Generate leads",
  },
  dental: {
    id: "dental",
    label: "Dental",
    commonServices: ["General dentistry", "Cosmetic dentistry", "Dental implants", "Orthodontics", "Emergency dentistry"],
    priorityKpis: ["cpl", "leads", "cvr", "cpa", "cpc"],
    conversionTypes: ["Appointment request", "Phone call", "Online booking", "Emergency inquiry"],
    terminology: { lead: "A prospective patient inquiry", CPL: "Cost per patient inquiry", conversion: "A tracked appointment or patient inquiry" },
    commonCampaignStructures: ["Practice brand", "Service line", "Emergency care", "Location and neighborhood"],
    seasonalPatterns: ["Industry assumption: elective treatment interest may rise around benefit-year changes; verify against account history."],
    defaultPrimaryGoal: "Generate qualified patient appointments",
  },
  med_spa: {
    id: "med_spa",
    label: "Medical Spa",
    commonServices: ["Injectables", "Laser treatments", "Skin rejuvenation", "Body contouring", "Consultations"],
    priorityKpis: ["cpl", "cvr", "cpa", "leads", "roas"],
    conversionTypes: ["Consultation request", "Online booking", "Phone call", "Treatment purchase"],
    terminology: { lead: "A prospective client inquiry", CPL: "Cost per consultation inquiry", conversion: "A booked consultation or completed purchase" },
    commonCampaignStructures: ["Brand", "Treatment category", "Consultation offer", "Local service area"],
    seasonalPatterns: ["Industry assumption: demand may vary around holidays and event seasons; verify against account history."],
    defaultPrimaryGoal: "Generate consultation bookings",
  },
  salon: {
    id: "salon",
    label: "Salon and Beauty",
    commonServices: ["Haircuts", "Color services", "Styling", "Nails", "Beauty treatments"],
    priorityKpis: ["cpl", "cpa", "cvr", "cpc", "leads"],
    conversionTypes: ["Online booking", "Phone call", "Appointment request", "Gift card purchase"],
    terminology: { lead: "A prospective customer inquiry or booking", CPL: "Cost per booking inquiry", conversion: "A tracked booking or purchase" },
    commonCampaignStructures: ["Brand", "Service category", "New-customer offer", "Local area"],
    seasonalPatterns: ["Industry assumption: booking demand may rise before holidays and special events; verify against account history."],
    defaultPrimaryGoal: "Generate profitable appointments",
  },
  hvac: {
    id: "hvac",
    label: "HVAC",
    commonServices: ["Air conditioning repair", "Heating repair", "System installation", "Maintenance", "Indoor air quality"],
    priorityKpis: ["leads", "cpl", "cpa", "cvr", "cpc"],
    conversionTypes: ["Phone call", "Service request", "Estimate request", "Maintenance booking"],
    terminology: { lead: "A service or estimate inquiry", CPL: "Cost per service inquiry", conversion: "A tracked call or service request" },
    commonCampaignStructures: ["Emergency repair", "Installation", "Maintenance", "City/service-area campaigns"],
    seasonalPatterns: ["Industry assumption: demand may rise during local heating or cooling extremes; verify against account history."],
    defaultPrimaryGoal: "Generate qualified service calls",
  },
  plumbing: {
    id: "plumbing",
    label: "Plumbing",
    commonServices: ["Emergency plumbing", "Drain cleaning", "Water heater service", "Leak repair", "Fixture installation"],
    priorityKpis: ["leads", "cpl", "cpa", "cvr", "cpc"],
    conversionTypes: ["Phone call", "Emergency request", "Quote request", "Online booking"],
    terminology: { lead: "A service or estimate inquiry", CPL: "Cost per plumbing inquiry", conversion: "A tracked call or service request" },
    commonCampaignStructures: ["Emergency services", "Repair type", "Installation", "City/service-area campaigns"],
    seasonalPatterns: ["Industry assumption: weather-related incidents may affect demand; verify against account history."],
    defaultPrimaryGoal: "Generate qualified service calls",
  },
  roofing: {
    id: "roofing",
    label: "Roofing",
    commonServices: ["Roof replacement", "Roof repair", "Storm damage inspection", "Gutter service", "Commercial roofing"],
    priorityKpis: ["leads", "cpl", "cpa", "cvr", "roas"],
    conversionTypes: ["Inspection request", "Estimate request", "Phone call", "Insurance inquiry"],
    terminology: { lead: "A property inspection or estimate inquiry", CPL: "Cost per roofing inquiry", conversion: "A tracked inspection or estimate request" },
    commonCampaignStructures: ["Repair", "Replacement", "Storm damage", "Residential/commercial", "Service area"],
    seasonalPatterns: ["Industry assumption: weather and construction seasons may influence demand; verify against account history."],
    defaultPrimaryGoal: "Generate qualified inspection requests",
  },
  legal: {
    id: "legal",
    label: "Legal Services",
    commonServices: ["Family law", "Personal injury", "Estate planning", "Business law", "Immigration services"],
    priorityKpis: ["cpl", "cpa", "leads", "cvr", "cpc"],
    conversionTypes: ["Consultation request", "Phone call", "Contact form", "Appointment booking"],
    terminology: { lead: "A prospective client inquiry", CPL: "Cost per qualified inquiry", conversion: "A tracked consultation or contact request" },
    commonCampaignStructures: ["Practice area", "Brand", "Consultation intent", "Location/service area"],
    seasonalPatterns: ["Industry assumption: demand may vary with legal deadlines and local events; verify against account history."],
    defaultPrimaryGoal: "Generate qualified consultation requests",
  },
};

export function getIndustryConfig(industryId: string): IndustryConfig {
  return INDUSTRY_CONFIGS[industryId] ?? INDUSTRY_CONFIGS.chiropractic;
}

/** Shape stored in the `industry_configs` JSON column of business_profiles context. */
export function industryConfigAsJson(config: IndustryConfig): JsonBase {
  return config as unknown as JsonBase;
}
