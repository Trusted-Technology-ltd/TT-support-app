"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { StatusPill, TrustPackPill } from "@/components/pills";
import {
  PRIORITIES,
  PRIORITY_LABEL,
  STATUSES,
  STATUS_LABEL,
  TYPES,
  TYPE_LABEL,
  URGENCIES,
  URGENCY_LABEL,
  type Status,
} from "@/lib/constants";
import { groupBoardRows, type BoardGroupId, type BoardRow, type BoardSortKey } from "@/lib/board";
import { formatDay, formatTicketNumber, formatWhen } from "@/lib/format";
import { timerState } from "@/lib/timer";

type Staff = { id: string; name: string };

export function OfficeBoard({
  rows,
  staff,
  shadow,
  returnTo,
  sort,
  direction,
  mode,
  openId,
  inlineAction,
  bulkAction,
}: {
  rows: BoardRow[];
  staff: Staff[];
  shadow: boolean;
  returnTo: string;
  sort: BoardSortKey;
  direction: "asc" | "desc";
  mode: "table" | "kanban";
  openId: string | null;
  inlineAction: (formData: FormData) => Promise<void>;
  bulkAction: (formData: FormData) => Promise<void>;
}) {
  const groups = useMemo(() => groupBoardRows(rows), [rows]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((group) => [group.id, group.rows.length === 0 || group.id === "resolved" || group.id === "closed"])),
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState("");
  const [bulkAssignee, setBulkAssignee] = useState("");
  const [assignTouched, setAssignTouched] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<"" | "RESOLVED" | "CLOSED">("");

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleGroup(id: BoardGroupId, ids: string[], on: boolean) {
    setSelected((current) => {
      const rest = current.filter((item) => !ids.includes(item));
      return on ? [...rest, ...ids] : rest;
    });
  }

  const queryFor = (nextSort: BoardSortKey) => {
    const params = new URLSearchParams(returnTo.split("?")[1] || "");
    const nextDir = sort === nextSort && direction === "asc" ? "desc" : "asc";
    params.set("sort", nextSort);
    params.set("dir", nextDir);
    params.delete("notice");
    params.delete("error");
    return `/board?${params.toString()}`;
  };

  return (
    <div>
      {selected.length > 0 ? (
        <form action={bulkAction} className="mb-4 flex flex-wrap items-end gap-2 border border-ink bg-white p-3">
          {selected.map((id) => (
            <input key={id} type="hidden" name="ids" value={id} />
          ))}
          <input type="hidden" name="returnTo" value={returnTo} />
          <input type="hidden" name="confirm" value={bulkConfirm ? "yes" : ""} />
          <p className="pb-2 text-sm font-semibold">{selected.length} selected</p>
          <label className="text-xs font-semibold uppercase tracking-wide text-mute">
            Status
            <select name="status" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)} className="mt-1 block border border-line bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-ink">
              <option value="">Leave status</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-wide text-mute">
            Assignee
            <select
              name="assignee"
              value={bulkAssignee}
              onChange={(event) => {
                setBulkAssignee(event.target.value);
                setAssignTouched(true);
              }}
              className="mt-1 block border border-line bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-ink"
            >
              <option value="">Unassigned</option>
              {staff.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>
          <input type="hidden" name="assigneeSet" value={assignTouched ? "yes" : ""} />
          {bulkConfirm ? (
            <p className="max-w-sm text-sm">
              {bulkConfirm === "RESOLVED"
                ? shadow
                  ? "Resolved would email each client. Shadow mode saves those emails and does not send them."
                  : "Resolved emails each client once, from support@."
                : "Closed does not email anyone."}
            </p>
          ) : null}
          <button
            type="submit"
            className="bg-ink px-3 py-2 text-sm font-semibold text-white"
            onClick={(event) => {
              const closing = bulkStatus === "CLOSED" || (event.currentTarget.dataset.close === "yes" && !bulkStatus);
              const resolving = bulkStatus === "RESOLVED";
              if ((closing || resolving) && !bulkConfirm) {
                event.preventDefault();
                if (closing && !bulkStatus) setBulkStatus("CLOSED");
                setBulkConfirm(resolving ? "RESOLVED" : "CLOSED");
              }
            }}
          >
            {bulkConfirm ? "Confirm" : "Apply"}
          </button>
          <button
            type="submit"
            data-close="yes"
            className="border border-ink px-3 py-2 text-sm font-semibold"
            onClick={(event) => {
              if (bulkConfirm !== "CLOSED") {
                event.preventDefault();
                setBulkStatus("CLOSED");
                setBulkConfirm("CLOSED");
              }
            }}
          >
            Close selected
          </button>
          <button type="button" className="px-3 py-2 text-sm text-mute" onClick={() => { setSelected([]); setBulkConfirm(""); }}>
            Clear
          </button>
        </form>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Layout</span>
        <LayoutLink returnTo={returnTo} mode="table" current={mode} label="Table" />
        <LayoutLink returnTo={returnTo} mode="kanban" current={mode} label="Kanban" />
      </div>

      {mode === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto pb-4">
          {groups.map((group) => (
            <section key={group.id} className="w-72 shrink-0 bg-white">
              <header className="flex items-center justify-between border-b border-line px-3 py-2">
                <h2 className="text-sm font-semibold">{group.label}</h2>
                <span className="text-xs text-mute">{group.rows.length}</span>
              </header>
              <ul className="space-y-2 p-2">
                {group.rows.map((row) => (
                  <li key={row.id}>
                    <Link href={ticketHref(returnTo, row.id)} className={`block border p-3 ${openId === row.id ? "border-teal" : "border-line"}`}>
                      <p className="text-xs font-semibold text-teal-dark">{formatTicketNumber(row.number)}</p>
                      <p className="mt-1 font-semibold">{row.subject}</p>
                      <p className="mt-1 text-sm text-mute">{row.clientName}</p>
                      <div className="mt-2">
                        <StatusPill status={row.status} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto border border-line bg-white">
          <table className="w-full min-w-[1280px] border-collapse text-left text-sm">
            <thead className="bg-paper text-xs uppercase tracking-wide text-mute">
              <tr>
                <th className="w-10 px-2 py-2" />
                <Sortable label="TT" sortKey="number" sort={sort} direction={direction} href={queryFor("number")} />
                <Sortable label="Ticket" sortKey="name" sort={sort} direction={direction} href={queryFor("name")} />
                <Sortable label="Client" sortKey="client" sort={sort} direction={direction} href={queryFor("client")} />
                <Sortable label="Status" sortKey="status" sort={sort} direction={direction} href={queryFor("status")} />
                <Sortable label="Assignee" sortKey="assignee" sort={sort} direction={direction} href={queryFor("assignee")} />
                <Sortable label="Type" sortKey="type" sort={sort} direction={direction} href={queryFor("type")} />
                <Sortable label="Priority" sortKey="priority" sort={sort} direction={direction} href={queryFor("priority")} />
                <Sortable label="Urgency" sortKey="urgency" sort={sort} direction={direction} href={queryFor("urgency")} />
                <Sortable label="Raised" sortKey="raised" sort={sort} direction={direction} href={queryFor("raised")} />
                <Sortable label="Timer" sortKey="timer" sort={sort} direction={direction} href={queryFor("timer")} />
                <Sortable label="Updated" sortKey="updated" sort={sort} direction={direction} href={queryFor("updated")} />
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const ids = group.rows.filter((row) => !row.readOnly).map((row) => row.id);
                const allOn = ids.length > 0 && ids.every((id) => selected.includes(id));
                const isCollapsed = collapsed[group.id];
                return (
                  <Fragment key={group.id}>
                    <tr className="bg-ink text-white">
                      <td className="px-2 py-2">
                        {ids.length > 0 ? (
                          <input
                            type="checkbox"
                            aria-label={`Select ${group.label}`}
                            checked={allOn}
                            onChange={(event) => toggleGroup(group.id, ids, event.target.checked)}
                          />
                        ) : null}
                      </td>
                      <td colSpan={11} className="px-2 py-2">
                        <button type="button" className="flex w-full items-center gap-2 text-left font-semibold" onClick={() => setCollapsed((current) => ({ ...current, [group.id]: !current[group.id] }))}>
                          <span aria-hidden="true">{isCollapsed ? "▸" : "▾"}</span>
                          {group.label}
                          <span className="text-white/70">{group.rows.length}</span>
                        </button>
                      </td>
                    </tr>
                    {isCollapsed
                      ? null
                      : group.rows.map((row) => (
                          <tr key={row.id} className={openId === row.id ? "bg-teal-soft" : "border-b border-line"}>
                            <td className="px-2 py-2">
                              {row.readOnly ? null : (
                                <input type="checkbox" aria-label={`Select ${formatTicketNumber(row.number)}`} checked={selected.includes(row.id)} onChange={() => toggle(row.id)} />
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 font-semibold">
                              <Link href={ticketHref(returnTo, row.id)} className="text-teal-dark">
                                {formatTicketNumber(row.number)}
                              </Link>
                            </td>
                            <td className="max-w-[220px] px-2 py-2">
                              <Link href={ticketHref(returnTo, row.id)} className="font-semibold">
                                {row.subject}
                              </Link>
                            </td>
                            <td className="px-2 py-2">
                              <div className="font-medium">{row.clientName}</div>
                              <div className="mt-1">
                                <TrustPackPill trustPack={row.trustPack} renewal={row.tpRenewal ? new Date(row.tpRenewal) : null} compact />
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              {row.readOnly ? (
                                <StatusPill status={row.status} />
                              ) : (
                                <InlineSelect
                                  action={inlineAction}
                                  ticketId={row.id}
                                  field="status"
                                  value={row.status}
                                  returnTo={returnTo}
                                  shadow={shadow}
                                  options={STATUSES.map((status) => [status, STATUS_LABEL[status]] as [string, string])}
                                />
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <InlineSelect
                                action={inlineAction}
                                ticketId={row.id}
                                field="assignee"
                                value={row.assigneeId || ""}
                                returnTo={returnTo}
                                shadow={shadow}
                                disabled={row.readOnly}
                                options={[["", "Unassigned"], ...staff.map((person) => [person.id, person.name] as [string, string])]}
                              />
                            </td>
                            <td className="px-2 py-2">
                              <InlineSelect action={inlineAction} ticketId={row.id} field="type" value={row.type} returnTo={returnTo} shadow={shadow} disabled={row.readOnly} options={TYPES.map((type) => [type, TYPE_LABEL[type]] as [string, string])} />
                            </td>
                            <td className="px-2 py-2">
                              <InlineSelect action={inlineAction} ticketId={row.id} field="priority" value={row.priority} returnTo={returnTo} shadow={shadow} disabled={row.readOnly} options={PRIORITIES.map((priority) => [priority, PRIORITY_LABEL[priority]] as [string, string])} />
                            </td>
                            <td className="px-2 py-2">
                              <InlineSelect action={inlineAction} ticketId={row.id} field="urgency" value={row.urgency} returnTo={returnTo} shadow={shadow} disabled={row.readOnly} options={URGENCIES.map((urgency) => [urgency, URGENCY_LABEL[urgency]] as [string, string])} />
                            </td>
                            <td className="whitespace-nowrap px-2 py-2">{formatDay(new Date(row.raisedAt))}</td>
                            <td className="whitespace-nowrap px-2 py-2 font-medium text-teal-dark">
                              {timerState({ startedAt: new Date(row.timerStartedAt), stoppedAt: row.timerStoppedAt ? new Date(row.timerStoppedAt) : null, status: row.status }).short}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2 text-mute">{formatWhen(new Date(row.updatedAt))}</td>
                          </tr>
                        ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ticketHref(returnTo: string, id: string) {
  const params = new URLSearchParams(returnTo.split("?")[1] || "");
  params.set("ticket", id);
  params.delete("notice");
  params.delete("error");
  return `/board?${params.toString()}`;
}

function LayoutLink({ returnTo, mode, current, label }: { returnTo: string; mode: "table" | "kanban"; current: string; label: string }) {
  const params = new URLSearchParams(returnTo.split("?")[1] || "");
  if (mode === "kanban") params.set("view", "kanban");
  else params.delete("view");
  const href = `/board?${params.toString()}`;
  const on = current === mode;
  return (
    <Link href={href} className={`px-3 py-1 font-semibold ${on ? "bg-ink text-white" : "bg-white text-ink"}`}>
      {label}
    </Link>
  );
}

function Sortable({ label, sortKey, sort, direction, href }: { label: string; sortKey: BoardSortKey; sort: BoardSortKey; direction: "asc" | "desc"; href: string }) {
  const on = sort === sortKey;
  return (
    <th className="px-2 py-2 font-semibold">
      <Link href={href}>
        {label}
        {on ? (direction === "asc" ? " ↑" : " ↓") : ""}
      </Link>
    </th>
  );
}

function InlineSelect({
  action,
  ticketId,
  field,
  value,
  options,
  returnTo,
  shadow,
  disabled,
}: {
  action: (formData: FormData) => Promise<void>;
  ticketId: string;
  field: string;
  value: string;
  options: [string, string][];
  returnTo: string;
  shadow: boolean;
  disabled?: boolean;
}) {
  const [confirm, setConfirm] = useState<"" | "RESOLVED" | "CLOSED">("");
  if (disabled) {
    const label = options.find((option) => option[0] === value)?.[1] || value || "—";
    return <span>{label}</span>;
  }
  if (confirm) {
    return (
      <form action={action} className="space-y-1">
        <input type="hidden" name="ticketId" value={ticketId} />
        <input type="hidden" name="field" value="status" />
        <input type="hidden" name="value" value={confirm} />
        <input type="hidden" name="confirm" value="yes" />
        <input type="hidden" name="returnTo" value={returnTo} />
        <p className="max-w-[220px] text-xs normal-case tracking-normal">
          {confirm === "RESOLVED"
            ? shadow
              ? "Resolved would email the client. Shadow mode saves it and does not send."
              : "Resolved emails the client once."
            : "Closed does not email anyone."}
        </p>
        <button type="submit" className="bg-ink px-2 py-1 text-xs font-semibold text-white">
          Confirm {STATUS_LABEL[confirm as Status]}
        </button>
        <button type="button" className="ml-1 text-xs text-mute" onClick={() => setConfirm("")}>
          Cancel
        </button>
      </form>
    );
  }
  return (
    <form action={action}>
      <input type="hidden" name="ticketId" value={ticketId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <select
        name="value"
        aria-label={field}
        defaultValue={value}
        className="max-w-[150px] border border-line bg-white px-1 py-1"
        onChange={(event) => {
          const next = event.target.value;
          if (field === "status" && (next === "RESOLVED" || next === "CLOSED")) {
            event.target.value = value;
            setConfirm(next);
            return;
          }
          event.currentTarget.form?.requestSubmit();
        }}
      >
        {options.map(([optionValue, label]) => (
          <option key={optionValue || "none"} value={optionValue}>
            {label}
          </option>
        ))}
      </select>
    </form>
  );
}
