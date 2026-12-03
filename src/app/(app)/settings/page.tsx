import { redirect } from "next/navigation";

/** Settings index → Business section. */
export default function SettingsIndexPage() {
  redirect("/settings/business");
}
