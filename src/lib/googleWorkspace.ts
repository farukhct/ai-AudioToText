export class GoogleAuthExpiredError extends Error {
  constructor(message = "Google session expired. Please sign in again.") {
    super(message);
    this.name = "GoogleAuthExpiredError";
  }
}

export interface GoogleCalendarAttendee {
  email?: string;
  displayName?: string;
  responseStatus?: "needsAction" | "declined" | "tentative" | "accepted";
  organizer?: boolean;
  self?: boolean;
}

export interface GoogleCalendarConferenceEntry {
  entryPointType?: string;
  uri?: string;
  label?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  status?: string;
  updated?: string;
  colorId?: string;
  recurringEventId?: string;
  recurrence?: string[];
  organizer?: {
    email?: string;
    displayName?: string;
    self?: boolean;
  };
  attendees?: GoogleCalendarAttendee[];
  conferenceData?: {
    entryPoints?: GoogleCalendarConferenceEntry[];
  };
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
}

export interface CalendarSyncResult {
  events: GoogleCalendarEvent[];
  calendarTitle: string;
  timeZone: string;
  syncedAt: string;
}

export interface CalendarEventInput {
  summary: string;
  description?: string;
  location?: string;
  allDay?: boolean;
  startDateTime: string;
  endDateTime: string;
}

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: "needsAction" | "completed";
  updated?: string;
  completed?: string;
  position?: string;
}

export interface TaskInput {
  title: string;
  notes?: string;
  due?: string;
  status?: "needsAction" | "completed";
}

async function googleFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new GoogleAuthExpiredError();
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Google API returned HTTP ${res.status}.`);
    }
  }

  if (!res.ok) {
    const errObj = parsed.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `Google API request failed (HTTP ${res.status}).`);
  }

  return parsed as T;
}

// ---------------- Google Calendar v3 ----------------

export function toExclusiveEndDate(inclusiveDate: string): string {
  const [y, m, d] = inclusiveDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

export function toInclusiveEndDate(exclusiveDate?: string, fallbackStartDate?: string): string {
  if (!exclusiveDate) return fallbackStartDate || "";
  const [y, m, d] = exclusiveDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() - 1);
  const result = dt.toISOString().slice(0, 10);
  if (fallbackStartDate && result < fallbackStartDate) return fallbackStartDate;
  return result;
}

function buildEventTimePayload(input: CalendarEventInput): {
  start: Record<string, string>;
  end: Record<string, string>;
} {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  if (input.allDay) {
    const startDate = input.startDateTime.slice(0, 10);
    const endInclusive = input.endDateTime.slice(0, 10) || startDate;
    if (endInclusive < startDate) {
      throw new Error("End date must be on or after the start date.");
    }
    return {
      start: { date: startDate },
      end: { date: toExclusiveEndDate(endInclusive) },
    };
  }
  const startDate = new Date(input.startDateTime);
  const endDate = new Date(input.endDateTime);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new Error("Please enter valid start and end dates.");
  }
  if (endDate.getTime() <= startDate.getTime()) {
    throw new Error("End time must be after the start time.");
  }
  return {
    start: { dateTime: startDate.toISOString(), timeZone },
    end: { dateTime: endDate.toISOString(), timeZone },
  };
}

export async function syncAllCalendarEvents(
  token: string,
  options: { timeMin?: string; timeMax?: string; maxPages?: number; query?: string } = {}
): Promise<CalendarSyncResult> {
  const allEvents: GoogleCalendarEvent[] = [];
  let pageToken: string | undefined;
  let calendarTitle = "Primary Calendar";
  let timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const maxPages = options.maxPages ?? 5;

  const defaultMin = new Date();
  defaultMin.setDate(defaultMin.getDate() - 30);
  defaultMin.setHours(0, 0, 0, 0);

  const defaultMax = new Date();
  defaultMax.setDate(defaultMax.getDate() + 180);
  defaultMax.setHours(23, 59, 59, 999);

  const timeMin = options.timeMin || defaultMin.toISOString();
  const timeMax = options.timeMax || defaultMax.toISOString();

  for (let page = 0; page < maxPages; page += 1) {
    const params = new URLSearchParams({
      singleEvents: "true",
      showDeleted: "false",
      orderBy: "startTime",
      maxResults: "100",
      timeMin,
      timeMax,
    });
    if (options.query?.trim()) params.set("q", options.query.trim());
    if (pageToken) params.set("pageToken", pageToken);

    const data = await googleFetch<{
      summary?: string;
      timeZone?: string;
      items?: GoogleCalendarEvent[];
      nextPageToken?: string;
    }>(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      token
    );

    if (page === 0) {
      if (data.summary) calendarTitle = data.summary;
      if (data.timeZone) timeZone = data.timeZone;
    }

    if (Array.isArray(data.items)) {
      for (const item of data.items) {
        if (item.status !== "cancelled") {
          allEvents.push(item);
        }
      }
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return {
    events: allEvents,
    calendarTitle,
    timeZone,
    syncedAt: new Date().toISOString(),
  };
}

export async function listCalendarEvents(
  token: string,
  options: { timeMin?: string; timeMax?: string; maxResults?: number; query?: string } = {}
): Promise<GoogleCalendarEvent[]> {
  const result = await syncAllCalendarEvents(token, {
    timeMin: options.timeMin,
    timeMax: options.timeMax,
    query: options.query,
    maxPages: 1,
  });
  return options.maxResults ? result.events.slice(0, options.maxResults) : result.events;
}

export async function createCalendarEvent(
  token: string,
  input: CalendarEventInput
): Promise<GoogleCalendarEvent> {
  const timing = buildEventTimePayload(input);
  return googleFetch<GoogleCalendarEvent>(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events",
    token,
    {
      method: "POST",
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.description?.trim() || undefined,
        location: input.location?.trim() || undefined,
        ...timing,
      }),
    }
  );
}

export async function updateCalendarEvent(
  token: string,
  eventId: string,
  input: CalendarEventInput
): Promise<GoogleCalendarEvent> {
  const timing = buildEventTimePayload(input);
  return googleFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify({
        summary: input.summary.trim(),
        description: input.description?.trim() || "",
        location: input.location?.trim() || "",
        ...timing,
      }),
    }
  );
}

export async function deleteCalendarEvent(token: string, eventId: string): Promise<void> {
  await googleFetch<void>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}`,
    token,
    { method: "DELETE" }
  );
}

// ---------------- Google Tasks v1 ----------------

export async function listTaskLists(token: string): Promise<GoogleTaskList[]> {
  const data = await googleFetch<{ items?: GoogleTaskList[] }>(
    "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=50",
    token
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createTaskList(token: string, title: string): Promise<GoogleTaskList> {
  return googleFetch<GoogleTaskList>(
    "https://tasks.googleapis.com/tasks/v1/users/@me/lists",
    token,
    {
      method: "POST",
      body: JSON.stringify({ title: title.trim() }),
    }
  );
}

export async function listTasks(token: string, tasklistId: string): Promise<GoogleTask[]> {
  const params = new URLSearchParams({
    showCompleted: "true",
    showHidden: "false",
    maxResults: "100",
  });
  const data = await googleFetch<{ items?: GoogleTask[] }>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      tasklistId
    )}/tasks?${params.toString()}`,
    token
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createTask(
  token: string,
  tasklistId: string,
  input: TaskInput
): Promise<GoogleTask> {
  const body: Record<string, unknown> = {
    title: input.title.trim(),
    status: input.status || "needsAction",
  };
  if (input.notes?.trim()) body.notes = input.notes.trim();
  if (input.due) body.due = new Date(`${input.due}T00:00:00.000Z`).toISOString();

  return googleFetch<GoogleTask>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(tasklistId)}/tasks`,
    token,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
}

export async function updateTask(
  token: string,
  tasklistId: string,
  taskId: string,
  patch: Partial<TaskInput>
): Promise<GoogleTask> {
  const body: Record<string, unknown> = {};
  if (patch.title !== undefined) body.title = patch.title.trim();
  if (patch.notes !== undefined) body.notes = patch.notes.trim();
  if (patch.status !== undefined) body.status = patch.status;
  if (patch.due !== undefined) {
    body.due = patch.due ? new Date(`${patch.due}T00:00:00.000Z`).toISOString() : null;
  }

  return googleFetch<GoogleTask>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      tasklistId
    )}/tasks/${encodeURIComponent(taskId)}`,
    token,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    }
  );
}

export async function deleteTask(
  token: string,
  tasklistId: string,
  taskId: string
): Promise<void> {
  await googleFetch<void>(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      tasklistId
    )}/tasks/${encodeURIComponent(taskId)}`,
    token,
    { method: "DELETE" }
  );
}

export function isAllDayEvent(event: GoogleCalendarEvent): boolean {
  return Boolean(event.start?.date && !event.start?.dateTime);
}

export function getEventStartMs(event: GoogleCalendarEvent): number {
  const raw =
    event.start?.dateTime || (event.start?.date ? `${event.start.date}T00:00:00` : "");
  const ms = raw ? new Date(raw).getTime() : 0;
  return Number.isNaN(ms) ? 0 : ms;
}

export function getEventEndMs(event: GoogleCalendarEvent): number {
  const raw =
    event.end?.dateTime || (event.end?.date ? `${event.end.date}T00:00:00` : "");
  if (!raw) return getEventStartMs(event);
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? getEventStartMs(event) : ms;
}

export function getEventMeetUrl(event: GoogleCalendarEvent): string | null {
  if (event.hangoutLink) return event.hangoutLink;
  const video = event.conferenceData?.entryPoints?.find(
    (ep) => ep.entryPointType === "video" && ep.uri
  );
  return video?.uri || null;
}

export function formatEventTimeShort(event: GoogleCalendarEvent): string {
  const dt = event.start?.dateTime;
  if (dt) {
    try {
      return new Date(dt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "--:--";
    }
  }
  return event.start?.date ? "ALL DAY" : "--:--";
}

export function formatEventTimeRange(event: GoogleCalendarEvent): string {
  if (isAllDayEvent(event)) {
    const startD = event.start?.date || "";
    const endInc = toInclusiveEndDate(event.end?.date, startD);
    if (startD && endInc && endInc !== startD) {
      return `All day · ${startD} → ${endInc}`;
    }
    return "All day";
  }
  const s = event.start?.dateTime;
  const e = event.end?.dateTime;
  if (!s) return "Unscheduled";
  try {
    const fmt = (iso: string) =>
      new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return e ? `${fmt(s)} – ${fmt(e)}` : fmt(s);
  } catch {
    return s;
  }
}

export function formatEventDateLabel(event: GoogleCalendarEvent): string {
  const raw = event.start?.dateTime || event.start?.date;
  if (!raw) return "Unscheduled";
  try {
    const d = new Date(event.start?.date ? `${event.start.date}T00:00:00` : raw);
    const today = new Date();
    const isToday =
      d.getFullYear() === today.getFullYear() &&
      d.getMonth() === today.getMonth() &&
      d.getDate() === today.getDate();
    if (isToday) return "Today";
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const isTomorrow =
      d.getFullYear() === tomorrow.getFullYear() &&
      d.getMonth() === tomorrow.getMonth() &&
      d.getDate() === tomorrow.getDate();
    if (isTomorrow) return "Tomorrow";
    return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  } catch {
    return raw;
  }
}

export function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
