"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ProfileInput {
  business_name?: string;
  website?: string;
  phone?: string;
  address?: string;
  services?: string[];
  service_area?: string;
  industry?: string;
  target_audience?: string;
  monthly_ad_budget?: number;
  primary_goal?: string;
  primary_conversion?: string;
}

const TEXT_FIELDS: Array<{ key: keyof ProfileInput; label: string; span?: boolean }> = [
  { key: "business_name", label: "Business name", span: true },
  { key: "website", label: "Website" },
  { key: "phone", label: "Phone" },
  { key: "address", label: "Address", span: true },
  { key: "service_area", label: "Service area" },
  { key: "target_audience", label: "Target audience", span: true },
  { key: "primary_conversion", label: "Primary conversion" },
  { key: "primary_goal", label: "Primary advertising goal" },
];

/** Module 05 — Business Profile form (reused from Settings → Business). */
export function BusinessProfileForm({
  organizationId,
  initial,
  industries,
  selectedPlan,
}: {
  organizationId: string;
  initial?: ProfileInput | null;
  industries: Array<{ id: string; label: string }>;
  selectedPlan?: "pro" | "agency" | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileInput>({
    business_name: initial?.business_name ?? "",
    website: initial?.website ?? "",
    phone: initial?.phone ?? "",
    address: initial?.address ?? "",
    services: initial?.services ?? [],
    service_area: initial?.service_area ?? "",
    industry: initial?.industry ?? industries[0]?.id ?? "chiropractic",
    target_audience: initial?.target_audience ?? "",
    monthly_ad_budget: initial?.monthly_ad_budget ?? 2000,
    primary_goal: initial?.primary_goal ?? "Generate leads",
    primary_conversion: initial?.primary_conversion ?? "Phone calls",
  });

  function set<K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/business-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId, ...form }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Failed to save profile");
      setLoading(false);
      return;
    }
    router.push(selectedPlan ? `/settings/billing?plan=${selectedPlan}` : "/connections");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Business information</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map((f) => (
            <div key={f.key} className={`space-y-2 ${f.span ? "sm:col-span-2" : ""}`}>
              <Label htmlFor={f.key}>{f.label}</Label>
              <Input
                id={f.key}
                value={(form[f.key] as string | undefined) ?? ""}
                onChange={(e) => set(f.key, e.target.value as never)}
              />
            </div>
          ))}
          <div className="space-y-2">
            <Label htmlFor="industry">Industry</Label>
            <select
              id="industry"
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm"
              value={form.industry}
              onChange={(e) => set("industry", e.target.value)}
            >
              {industries.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="monthly_ad_budget">Monthly ad budget (USD)</Label>
            <Input
              id="monthly_ad_budget"
              type="number"
              min={0}
              value={form.monthly_ad_budget ?? 0}
              onChange={(e) => set("monthly_ad_budget", Number(e.target.value))}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="services">Services (comma separated)</Label>
            <Input
              id="services"
              value={(form.services ?? []).join(", ")}
              onChange={(e) =>
                set("services", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))
              }
            />
          </div>
          {error && <p className="text-sm text-destructive sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Button type="submit" disabled={loading}>
              {loading ? "Saving…" : "Save and continue"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
