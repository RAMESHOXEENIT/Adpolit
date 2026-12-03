"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function TeamMemberRoleSelect({
  userId,
  initialRole,
  roles,
}: {
  userId: string;
  initialRole: "admin" | "member" | "viewer";
  roles: Array<"admin" | "member" | "viewer">;
}) {
  const router = useRouter();
  const [role, setRole] = useState(initialRole);
  const [error, setError] = useState<string | null>(null);

  async function updateRole(nextRole: "admin" | "member" | "viewer") {
    const previousRole = role;
    setRole(nextRole);
    setError(null);
    try {
      const response = await fetch("/api/organizations/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, role: nextRole }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Failed to update role");
      router.refresh();
    } catch (err) {
      setRole(previousRole);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div>
      <select
        className="h-8 rounded-md border border-input bg-transparent px-2 text-xs"
        value={role}
        aria-label="Change role"
        onChange={(event) => void updateRole(event.target.value as "admin" | "member" | "viewer")}
      >
        {roles.map((availableRole) => (
          <option key={availableRole} value={availableRole}>
            {availableRole}
          </option>
        ))}
      </select>
      {error && <p role="alert" className="mt-1 max-w-48 text-xs text-destructive">{error}</p>}
    </div>
  );
}
