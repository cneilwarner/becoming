// Meeting notes source (Granola). v1: a stub with sample meetings plus a
// heuristic action-item extractor that also powers "paste meeting notes".

import type { Size } from "../capacity";

export interface MeetingNote {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  areaSlug: string;
  text: string;
}

export interface ProposedItem {
  title: string;
  size: Size;
  deadlineHint: string | null; // raw phrase like "by Friday", parsed later
  sourceRef: string;
}

export interface MeetingNotesProvider {
  readonly name: string;
  listRecentMeetings(): Promise<MeetingNote[]>;
}

const SAMPLE_MEETINGS: MeetingNote[] = [
  {
    id: "granola-sample-1",
    title: "Origin Social weekly product sync",
    date: "2026-11-24",
    areaSlug: "origin-social",
    text: `Attendees: Neil, Priya, Marcus
Discussed onboarding drop-off between step 2 and 3. Priya shared funnel numbers.
Action items:
- Neil to write up the onboarding experiment brief by Friday
- Marcus to pull last month's retention cohort
- Neil: review Priya's pricing page copy
Next sync Monday.`,
  },
  {
    id: "granola-sample-2",
    title: "Startup shutdown check-in with accountant",
    date: "2026-11-25",
    areaSlug: "startup-shutdown",
    text: `Talked through final tax filings and the dissolution timeline.
TODO: Neil send the 2025 bank statements to the accountant
TODO: Neil file the certificate of dissolution draft for lawyer review by Dec 12
Accountant will prepare the final 1120.
Action: Neil to cancel remaining SaaS subscriptions`,
  },
  {
    id: "granola-sample-3",
    title: "Identity House volunteer coordination",
    date: "2026-11-26",
    areaSlug: "identity-house",
    text: `Covered December shift coverage and the new intake form.
- [ ] Neil to swap the Dec 17 shift with Jordan
- [ ] Draft a short welcome note for new peer counselors
Jordan will update the shared calendar.`,
  },
];

export class StubNotesProvider implements MeetingNotesProvider {
  readonly name = "Sample Granola meetings (stub)";
  async listRecentMeetings(): Promise<MeetingNote[]> {
    return SAMPLE_MEETINGS;
  }
}

class SyncedNotesProvider implements MeetingNotesProvider {
  // Real Granola to-dos arrive through /api/ingest/granola (pushed by the daily sync).
  readonly name = "Granola, synced each morning";
  async listRecentMeetings(): Promise<MeetingNote[]> {
    return [];
  }
}

export function getNotesProvider(): MeetingNotesProvider {
  // Never import sample meetings into the live database.
  if (process.env.VERCEL || process.env.NODE_ENV === "production") return new SyncedNotesProvider();
  return new StubNotesProvider();
}

// GUESS: the owner's first name, used to keep only action items assigned to them.
const OWNER = (process.env.OWNER_FIRST_NAME || "Neil").toLowerCase();

/**
 * Pull action items for the owner out of free-form meeting notes. Lines
 * assigned to someone else ("Marcus to …") are skipped; unassigned checklist
 * lines are kept so nothing slips.
 */
export function extractActionItems(text: string, refPrefix: string): ProposedItem[] {
  const lines = text.split(/\r?\n/);
  const out: ProposedItem[] = [];
  let inActionSection = false;

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    if (/^(action items?|next steps|to-?dos?)\s*:?\s*$/i.test(line)) {
      inActionSection = true;
      return;
    }
    let body: string | null = null;
    const marker = line.match(/^(?:-\s*\[ \]|\[ \]|todo:|action:|ai:)\s*(.+)$/i);
    if (marker) body = marker[1];
    else if (inActionSection && /^[-*•]\s+/.test(line)) body = line.replace(/^[-*•]\s+/, "");
    else if (new RegExp(`^${OWNER}\\s+(to|will)\\s+`, "i").test(line)) body = line;
    else if (/^i'?ll\s+/i.test(line)) body = line.replace(/^i'?ll\s+/i, "");
    else if (!/^[-*•]/.test(line)) inActionSection = inActionSection && /^[-*•]/.test(line);
    if (!body) return;

    // Assigned to someone other than the owner? skip.
    const assignee = body.match(/^([A-Z][a-z]+)(?:\s+(?:to|will)\s+[a-z]|:\s)/);
    if (assignee && assignee[1].toLowerCase() !== OWNER) return;
    let title = body.replace(new RegExp(`^${OWNER}\\s*(?:to\\s+|will\\s+|:\\s*|\\s)`, "i"), "").trim();

    let deadlineHint: string | null = null;
    const dl = title.match(/\s+(?:by|before|due)\s+(.+)$/i);
    if (dl) {
      deadlineHint = dl[1].trim();
      title = title.slice(0, dl.index).trim();
    }
    title = title.charAt(0).toUpperCase() + title.slice(1);
    out.push({ title, size: guessSize(title), deadlineHint, sourceRef: `${refPrefix}:${idx}` });
  });
  return out;
}

/** GUESS: word-based sizing; the triage step lets the user correct it. */
export function guessSize(title: string): Size {
  const t = title.toLowerCase();
  if (/\b(write( up)?|draft|brief|proposal|plan|build|prepare|file|paper|report)\b/.test(t)) {
    return /\b(short|quick|note)\b/.test(t) ? "XS" : "S";
  }
  if (/\b(send|email|cancel|swap|review|reply|book|call|pull|check)\b/.test(t)) return "XS";
  return "S";
}
