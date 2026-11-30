import { STATUS_LABEL, TYPE_LABEL, type Status, type TicketType } from "@/lib/constants";
import { formatDay } from "@/lib/format";
import { trustPackBadge } from "@/lib/trustpack";

const statusTone: Record<Status, string> = {
  NEW: "bg-teal-soft text-teal-dark",
  NEW_REPLY: "bg-teal text-white",
  IN_PROGRESS: "bg-ink text-white",
  TT_ACTION_NEEDED: "bg-rose-soft text-rose",
  AWAITING_CUSTOMER: "bg-amber-soft text-amber",
  VISIT_NEEDED: "bg-amber text-white",
  VISIT_BOOKED: "bg-moss-soft text-moss",
  RESOLVED: "bg-moss text-white",
  CLOSED: "bg-line text-mute",
};

export function StatusPill({ status }: { status: string }) {
  const tone = statusTone[status as Status] ?? "bg-line text-ink";
  const label = STATUS_LABEL[status as Status] ?? status;
  return <span className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold tracking-wide ${tone}`}>{label}</span>;
}

export function TrustPackPill({
  trustPack,
  renewal,
  compact = false,
}: {
  trustPack: string | null | undefined;
  renewal: Date | null | undefined;
  compact?: boolean;
}) {
  const badge = trustPackBadge({ trustPack, renewal });
  const planLabel = badge.plan === "MONTHLY" ? "TrustPack Monthly" : badge.plan === "ANNUAL" ? "TrustPack Annual" : "No plan";
  const when = renewal ? formatDay(renewal) : null;
  let text = badge.label;
  if (badge.expired) text = compact ? "Expired" : `${planLabel} · renewal date passed${when ? ` (${when})` : ""}`;
  else if (!compact && when && badge.plan) text = `${planLabel} · renews ${when}`;
  else if (!compact && badge.plan) text = planLabel;

  const tone =
    badge.kind === "expired"
      ? "bg-amber-soft text-amber"
      : badge.kind === "none"
        ? "bg-line text-mute"
        : "bg-teal-soft text-teal-dark";
  return <span className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold tracking-wide ${tone}`}>{text}</span>;
}

export function TypePill({ type }: { type: string }) {
  return (
    <span className="inline-flex items-center bg-paper px-2.5 py-1 text-xs font-medium tracking-wide text-ink">
      {TYPE_LABEL[type as TicketType] ?? type}
    </span>
  );
}
