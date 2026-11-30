export type InboundEmail = {
  internetMessageId: string;
  graphMessageId?: string | null;
  fromEmail: string;
  fromName?: string;
  toEmail?: string;
  subject: string;
  body: string;
  inReplyTo?: string | null;
  references?: string[];
  receivedAt: Date | string;
};
