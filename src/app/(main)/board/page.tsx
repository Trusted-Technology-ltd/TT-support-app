import Link from "next/link";
import { boardBulk, boardDeleteView, boardInline, boardSaveView } from "@/app/actions";
import { BoardPanel } from "@/components/board-panel";
import { OfficeBoard } from "@/components/office-board";
import {
  BOARD_GROUPS,
  boardSummary,
  filterBoardRows,
  sortBoardRows,
  type BoardFilters,
  type BoardSortKey,
} from "@/lib/board";
import { STATUSES, STATUS_LABEL, TYPES, TYPE_LABEL } from "@/lib/constants";
import { prisma } from "@/server/db";
import { loadBoardRows } from "@/server/board";
import { requireOffice } from "@/server/guard";
import { isShadowMode } from "@/server/settings";

const SORTS = new Set(["number", "name", "client", "status", "assignee", "type", "priority", "urgency", "raised", "timer", "updated"]);

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireOffice();
  const params = await searchParams;
  const filters = readFilters(params, user.id);
  const sort = SORTS.has(String(params.sort || "")) ? (String(params.sort) as BoardSortKey) : "updated";
  const direction = params.dir === "asc" ? "asc" : "desc";
  const mode = params.view === "kanban" ? "kanban" : "table";
  const now = new Date();
  const [rows, staff, views, shadow] = await Promise.all([
    loadBoardRows(),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.boardView.findMany({ where: { userId: user.id }, orderBy: { name: "asc" } }),
    isShadowMode(),
  ]);
  const visible = sortBoardRows(filterBoardRows(rows, filters, now), sort, direction, now);
  const summary = boardSummary(rows, now);
  const ticketId = typeof params.ticket === "string" ? params.ticket : "";
  const selected = ticketId
    ? await prisma.ticket.findUnique({
        where: { id: ticketId },
        include: { client: true, assignee: true, messages: { orderBy: { createdAt: "asc" }, include: { author: true } } },
      })
    : null;
  const templates = await prisma.replyTemplate.findMany({ where: { purpose: "REPLY" }, orderBy: { sort: "asc" } });
  const returnTo = boardHref(params);
  const queryForView = currentQuery(params);

  return (
    <div style={selected ? { paddingRight: 456 } : undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Support tickets</h1>
          <p className="text-sm text-mute">Office board. The phone list is still there for engineers on site.</p>
        </div>
        <Link href="/tickets?stay=1" className="border border-ink px-3 py-2 text-sm font-semibold">
          Phone list
        </Link>
      </div>

      {params.notice ? <p className="mt-3 bg-teal-soft px-3 py-2 text-sm text-teal-dark">{String(params.notice)}</p> : null}
      {params.error ? <p className="mt-3 bg-rose-soft px-3 py-2 text-sm text-rose">{String(params.error)}</p> : null}

      <section className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_0.8fr_1fr]">
        <div className="bg-white p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-mute">Open</p>
          <p className="font-display text-3xl">{summary.open}</p>
          <ul className="mt-2 flex flex-wrap gap-2 text-sm">
            {summary.groups.map((group) => (
              <li key={group.id}>
                <Link href={withFilter(params, { group: group.id })} className="underline decoration-line underline-offset-2">
                  {group.label} {group.count}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="bg-white p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-mute">Overdue by timer</p>
          <Link href={withFilter(params, { overdue: "1" })} className="font-display text-3xl text-teal-dark">
            {summary.overdue}
          </Link>
          <p className="mt-1 text-sm text-mute">Open for 3 or more working days.</p>
        </div>
        <div className="bg-white p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-mute">Tickets per engineer</p>
          <ul className="mt-2 space-y-1 text-sm">
            {summary.engineers.length === 0 ? <li className="text-mute">None open.</li> : null}
            {summary.engineers.map((person) => (
              <li key={person.name} className="flex justify-between gap-3">
                <span>{person.name}</span>
                <span className="font-semibold">{person.count}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <form action="/board" className="mt-4 flex flex-wrap items-end gap-2 bg-white p-3">
        <input type="hidden" name="view" value={mode === "kanban" ? "kanban" : ""} />
        <Field label="Search" name="q" defaultValue={filters.q || ""} />
        <Select label="Assignee" name="assignee" defaultValue={filters.assigneeId || ""} options={[["", "Anyone"], ["unassigned", "Unassigned"], ...staff.map((person) => [person.id, person.name] as [string, string])]} />
        <Select label="Status" name="status" defaultValue={filters.status || ""} options={[["", "Any status"], ...STATUSES.map((status) => [status, STATUS_LABEL[status]] as [string, string])]} />
        <Select label="Group" name="group" defaultValue={filters.group || ""} options={[["", "All groups"], ...BOARD_GROUPS.map((group) => [group.id, group.label] as [string, string])]} />
        <Select label="Type" name="type" defaultValue={filters.type || ""} options={[["", "Any type"], ...TYPES.map((type) => [type, TYPE_LABEL[type]] as [string, string])]} />
        <Select
          label="TrustPack"
          name="trustpack"
          defaultValue={filters.trustpack || ""}
          options={[
            ["", "Any plan"],
            ["active", "Active"],
            ["monthly", "Monthly"],
            ["annual", "Annual"],
            ["expired", "Expired"],
            ["none", "No plan"],
          ]}
        />
        <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
          <input type="checkbox" name="urgent" value="1" defaultChecked={filters.urgent} /> Urgent
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
          <input type="checkbox" name="mine" value="1" defaultChecked={filters.mine} /> My tickets
        </label>
        <button type="submit" className="bg-ink px-3 py-2 text-sm font-semibold text-white">
          Filter
        </button>
        <Link href="/board" className="px-2 py-2 text-sm font-semibold text-mute">
          Reset
        </Link>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Views</span>
        <Link href="/board" className="bg-white px-2 py-1">
          All
        </Link>
        <Link href="/board?mine=1" className="bg-white px-2 py-1">
          Mine
        </Link>
        <Link href="/board?urgent=1" className="bg-white px-2 py-1">
          Urgent
        </Link>
        <Link href="/board?group=visit" className="bg-white px-2 py-1">
          Visit needed
        </Link>
        {views.map((view) => (
          <span key={view.id} className="inline-flex items-center bg-white">
            <Link href={`/board?${view.query}`} className="px-2 py-1 font-semibold">
              {view.name}
            </Link>
            <form action={boardDeleteView}>
              <input type="hidden" name="id" value={view.id} />
              <input type="hidden" name="returnTo" value={returnTo} />
              <button type="submit" className="px-2 text-mute" aria-label={`Remove view ${view.name}`}>
                ×
              </button>
            </form>
          </span>
        ))}
        <form action={boardSaveView} className="flex items-center gap-1">
          <input type="hidden" name="query" value={queryForView} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <label className="sr-only" htmlFor="view-name">
            Save this view
          </label>
          <input id="view-name" name="name" placeholder="Save this view" className="border border-line bg-white px-2 py-1" />
          <button type="submit" className="bg-teal px-2 py-1 text-sm font-semibold text-white">
            Save
          </button>
        </form>
      </div>

      <div className="mt-4">
        <OfficeBoard
          rows={visible}
          staff={staff}
          shadow={shadow}
          returnTo={returnTo}
          sort={sort}
          direction={direction}
          mode={mode}
          openId={selected?.id ?? null}
          inlineAction={boardInline}
          bulkAction={boardBulk}
        />
      </div>
      <p className="mt-2 text-sm text-mute">{visible.length} tickets in this view.</p>

      {selected ? (
        <BoardPanel
          ticket={selected}
          shadow={shadow}
          returnTo={returnTo}
          templates={templates.map((template) => ({ id: template.id, name: template.name, body: template.body }))}
        />
      ) : null}
    </div>
  );
}

function readFilters(params: Record<string, string | string[] | undefined>, userId: string): BoardFilters {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : "";
  };
  return {
    q: one("q"),
    assigneeId: one("assignee"),
    status: one("status"),
    group: one("group"),
    type: one("type"),
    trustpack: one("trustpack"),
    urgent: one("urgent") === "1",
    mine: one("mine") === "1",
    mineId: userId,
    overdue: one("overdue") === "1",
  };
}

function boardHref(params: Record<string, string | string[] | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string" && value && key !== "notice" && key !== "error") search.set(key, value);
  }
  const q = search.toString();
  return q ? `/board?${q}` : "/board";
}

function currentQuery(params: Record<string, string | string[] | undefined>) {
  const search = new URLSearchParams();
  for (const key of ["q", "assignee", "status", "group", "type", "trustpack", "urgent", "mine", "overdue", "sort", "dir", "view"]) {
    const value = params[key];
    if (typeof value === "string" && value) search.set(key, value);
  }
  return search.toString();
}

function withFilter(params: Record<string, string | string[] | undefined>, extra: Record<string, string>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(extra)) search.set(key, value);
  const view = params.view;
  if (typeof view === "string" && view) search.set("view", view);
  return `/board?${search.toString()}`;
}

function Field({ label, name, defaultValue }: { label: string; name: string; defaultValue: string }) {
  return (
    <label className="text-xs font-semibold uppercase tracking-wide text-mute">
      {label}
      <input name={name} defaultValue={defaultValue} className="mt-1 block border border-line bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-ink" />
    </label>
  );
}

function Select({
  label,
  name,
  defaultValue,
  options,
}: {
  label: string;
  name: string;
  defaultValue: string;
  options: [string, string][];
}) {
  return (
    <label className="text-xs font-semibold uppercase tracking-wide text-mute">
      {label}
      <select name={name} defaultValue={defaultValue} className="mt-1 block border border-line bg-white px-2 py-2 text-sm font-normal normal-case tracking-normal text-ink">
        {options.map(([value, text]) => (
          <option key={value || "any"} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
