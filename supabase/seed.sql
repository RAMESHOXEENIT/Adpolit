-- ============================================================
-- Seed — Module 06: initial industry (Chiropractic / Local Services)
-- ============================================================

insert into public.industry_configs (id, label, config) values
(
  'chiropractic',
  'Chiropractic / Local Services',
  '{
    "commonServices": ["Spinal adjustment","Back pain treatment","Neck pain treatment","Sports injury care","Auto accident recovery","Massage therapy","Sciatica treatment"],
    "priorityKpis": ["cpl","cpa","cvr","cpc","leads"],
    "conversionTypes": ["Phone call","Web form","Appointment booking","Direction request"],
    "terminology": {"lead":"A new patient inquiry (call or form)","CPL":"Cost per new patient inquiry"},
    "commonCampaignStructures": ["Brand campaigns","Service campaigns","Location campaigns","Emergency campaigns","Negative keyword lists"],
    "seasonalPatterns": ["New Year: higher intent for pain relief","Back-to-school: posture queries rise","Late December: slower appointment intent"],
    "defaultPrimaryGoal": "Generate leads"
  }'::jsonb
)
on conflict (id) do nothing;

-- TODO(Module 06): dental, med_spa, salon, hvac, plumbing, roofing, legal
