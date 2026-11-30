"use client";

import { useState } from "react";

export function ReplyBox({
  action,
  ticketId,
  draft,
  templates,
  shadow,
  returnTo,
}: {
  action: (formData: FormData) => Promise<void>;
  ticketId: string;
  draft: string;
  templates: { id: string; name: string; body: string }[];
  shadow: boolean;
  returnTo?: string;
}) {
  const [body, setBody] = useState(draft);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      {returnTo ? <input type="hidden" name="returnTo" value={returnTo} /> : null}
      <label className="block text-sm font-semibold" htmlFor="reply-template">
        Start from a template
      </label>
      <select
        id="reply-template"
        className="w-full rounded-xl border border-line bg-white px-3 py-3 text-base"
        defaultValue=""
        onChange={(event) => {
          const template = templates.find((item) => item.id === event.target.value);
          if (template) setBody(template.body);
        }}
      >
        <option value="">Write your own</option>
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name}
          </option>
        ))}
      </select>
      <label className="block text-sm font-semibold" htmlFor="reply-body">
        Reply to the client
      </label>
      <textarea
        id="reply-body"
        name="body"
        required
        rows={6}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        className="w-full rounded-2xl border border-line bg-white px-3 py-3 text-base"
        placeholder="Write the reply. The last email is quoted and your name is added when you send."
      />
      <p className="text-sm text-mute">
        {shadow
          ? "Shadow mode is on, so this is kept on the ticket and is not emailed."
          : "This sends from support@trustedtechnology.co.uk and is saved in Sent Items."}
      </p>
      <button type="submit" className="min-h-12 w-full rounded-2xl bg-teal px-4 py-3 text-base font-semibold text-white">
        {shadow ? "Save reply" : "Send from support@"}
      </button>
    </form>
  );
}
