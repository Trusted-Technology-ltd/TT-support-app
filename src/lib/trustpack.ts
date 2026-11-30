import { renewalHasPassed } from "./london";

export type TrustPackValue = "MONTHLY" | "ANNUAL" | null;

export type TrustPackBadge = {
  kind: "monthly" | "annual" | "expired" | "none";
  label: string;
  detail: string;
  plan: TrustPackValue;
  expired: boolean;
};

export function parseTrustPack(raw: string | null | undefined): TrustPackValue {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (!value || value === "none" || value === "no" || value === "no plan" || value === "-") return null;
  if (value.includes("month")) return "MONTHLY";
  if (value.includes("annual") || value.includes("year")) return "ANNUAL";
  return null;
}

export function trustPackBadge(input: {
  trustPack: string | null | undefined;
  renewal: Date | null | undefined;
  now?: Date;
}): TrustPackBadge {
  const now = input.now ?? new Date();
  const plan = parseTrustPack(input.trustPack);
  if (!plan) {
    return { kind: "none", label: "No plan", detail: "No TrustPack", plan: null, expired: false };
  }
  const planLabel = plan === "MONTHLY" ? "TrustPack Monthly" : "TrustPack Annual";
  const expired = input.renewal ? renewalHasPassed(input.renewal, now) : false;
  if (expired) {
    return {
      kind: "expired",
      label: "Expired",
      detail: `${planLabel} · renewal date passed`,
      plan,
      expired: true,
    };
  }
  return {
    kind: plan === "MONTHLY" ? "monthly" : "annual",
    label: plan === "MONTHLY" ? "TrustPack Monthly" : "TrustPack Annual",
    detail: input.renewal ? `${planLabel} · renews ${input.renewal.toISOString().slice(0, 10)}` : planLabel,
    plan,
    expired: false,
  };
}

/** Active TrustPack suggests TYPE TrustPack. A lapsed plan does not. */
export function suggestTicketType(badge: TrustPackBadge): "TRUSTPACK" | "SUPPORT" {
  if (badge.kind === "monthly" || badge.kind === "annual") return "TRUSTPACK";
  return "SUPPORT";
}
