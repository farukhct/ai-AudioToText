import { useMemo, useState } from "react";
import {
  Calendar,
  ExternalLink,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  formatEventDateLabel,
  formatEventTimeRange,
  getEventEndMs,
  getEventMeetUrl,
  getEventStartMs,
  isAllDayEvent,
  toInclusiveEndDate,
  toLocalDateTimeInput,
  type CalendarEventInput,
  type GoogleCalendarEvent,
} from "../lib/googleWorkspace";
import type { ConfirmRequest } from "../types";
import { WorkspaceConnectPanel } from "./GoogleSignInButton";

interface GoogleCalendarPanelProps {
  isCheckingAuth: boolean;
  needsAuth: boolean;
  userEmail: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;

  events: GoogleCalendarEvent[];
  calendarTitle?: string | null;
  calendarTimeZone?: string | null;
  lastSyncedAt?: string | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateEvent: (input: CalendarEventInput) => Promise<void>;
  onUpdateEvent: (eventId: string, input: CalendarEventInput) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onRequestConfirm: (req: ConfirmRequest) => void;
}

type RangeFilter = "upcoming" | "today" | "week" | "past" | "all";

function defaultStartEnd(): { start: string; end: string; date: string } {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
  return {
    start: toLocalDateTimeInput(start.toISOString()),
    end: toLocalDateTimeInput(end.toISOString()),
    date,
  };
}

function formatSyncTime(iso?: string | null): string {
  if (!iso) return "Not synced yet";
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "Synced";
  }
}

function rsvpBadge(status?: string): { label: string; cls: string } {
  if (status === "accepted") {
    return { label: "Going", cls: "text-[#00ff88] border-[#00ff88]/40 bg-emerald-950/35" };
  }
  if (status === "declined") {
    return { label: "Declined", cls: "text-red-300 border-red-400/40 bg-red-950/35" };
  }
  if (status === "tentative") {
    return { label: "Maybe", cls: "text-amber-200 border-amber-400/40 bg-amber-950/35" };
  }
  return { label: "Pending", cls: "text-[#8bc8db] border-[var(--hud-cyan)]/25 bg-[#00060a]" };
}

export function GoogleCalendarPanel({
  isCheckingAuth,
  needsAuth,
  userEmail,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  events,
  calendarTitle,
  calendarTimeZone,
  lastSyncedAt,
  loading,
  error,
  onRefresh,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onRequestConfirm,
}: GoogleCalendarPanelProps) {
  const defaults = useMemo(() => defaultStartEnd(), []);
  const [showCreate, setShowCreate] = useState(false);
  const [summary, setSummary] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [startVal, setStartVal] = useState(defaults.start);
  const [endVal, setEndVal] = useState(defaults.end);
  const [startDateVal, setStartDateVal] = useState(defaults.date);
  const [endDateVal, setEndDateVal] = useState(defaults.date);
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>("upcoming");
  const [expandedAttendeesId, setExpandedAttendeesId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSummary, setEditSummary] = useState("");
  const [editAllDay, setEditAllDay] = useState(false);
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayEnd = todayStart + 24 * 60 * 60 * 1000;
    const weekEnd = todayStart + 7 * 24 * 60 * 60 * 1000;

    const list = events.filter((ev) => {
      if (q) {
        const attendeeText = (ev.attendees || [])
          .map((a) => `${a.displayName || ""} ${a.email || ""}`)
          .join(" ");
        const hay = `${ev.summary || ""} ${ev.location || ""} ${ev.description || ""} ${
          ev.organizer?.displayName || ""
        } ${ev.organizer?.email || ""} ${attendeeText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      const startMs = getEventStartMs(ev);
      const endMs = getEventEndMs(ev);
      if (rangeFilter === "upcoming") return endMs >= todayStart;
      if (rangeFilter === "today") return startMs < todayEnd && endMs > todayStart;
      if (rangeFilter === "week") return startMs < weekEnd && endMs > todayStart;
      if (rangeFilter === "past") return endMs < todayStart;
      return true;
    });

    if (rangeFilter === "past") {
      return [...list].sort((a, b) => getEventStartMs(b) - getEventStartMs(a));
    }
    return list;
  }, [events, searchQuery, rangeFilter]);

  if (isCheckingAuth) {
    return (
      <div className="py-10 flex flex-col items-center gap-3 font-hud-mono text-xs text-[#8bc8db]">
        <div className="w-7 h-7 rounded-full border-2 border-[var(--hud-cyan)]/30 border-t-[var(--hud-cyan)] animate-spin" />
        <span>Checking Google connection...</span>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <WorkspaceConnectPanel
        title="Connect Google Calendar"
        description="Sign in with your Google account to sync all events, times, locations, descriptions, attendees, and Google Meet links from your primary calendar."
        icon={<Calendar className="w-5 h-5" />}
        services={["Google Calendar Events"]}
        onSignIn={onSignIn}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!summary.trim()) return;

    if (allDay) {
      if (!startDateVal || !endDateVal || endDateVal < startDateVal) {
        setFormError("End date must be on or after the start date.");
        return;
      }
    } else {
      const sMs = new Date(startVal).getTime();
      const eMs = new Date(endVal).getTime();
      if (!startVal || !endVal || Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= sMs) {
        setFormError("End time must be after the start time.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await onCreateEvent({
        summary: summary.trim(),
        allDay,
        startDateTime: allDay ? startDateVal : startVal,
        endDateTime: allDay ? endDateVal : endVal,
        location: location.trim(),
        description: description.trim(),
      });
      setSummary("");
      setLocation("");
      setDescription("");
      setAllDay(false);
      setShowCreate(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create event.");
    } finally {
      setSubmitting(false);
    }
  };

  const beginEdit = (ev: GoogleCalendarEvent) => {
    const fallback = defaultStartEnd();
    const isAll = isAllDayEvent(ev);
    setEditError(null);
    setEditingId(ev.id);
    setEditSummary(ev.summary || "");
    setEditAllDay(isAll);
    if (isAll) {
      const startD = ev.start?.date || fallback.date;
      const endD = toInclusiveEndDate(ev.end?.date, startD) || startD;
      setEditStart(startD);
      setEditEnd(endD);
    } else {
      setEditStart(toLocalDateTimeInput(ev.start?.dateTime) || fallback.start);
      setEditEnd(toLocalDateTimeInput(ev.end?.dateTime) || fallback.end);
    }
    setEditLocation(ev.location || "");
    setEditDescription(ev.description || "");
  };

  const requestSaveEdit = (ev: GoogleCalendarEvent) => {
    setEditError(null);
    if (!editSummary.trim() || !editStart || !editEnd) {
      setEditError("Title, start, and end are required.");
      return;
    }
    if (editAllDay) {
      if (editEnd < editStart) {
        setEditError("End date must be on or after the start date.");
        return;
      }
    } else {
      const sMs = new Date(editStart).getTime();
      const eMs = new Date(editEnd).getTime();
      if (Number.isNaN(sMs) || Number.isNaN(eMs) || eMs <= sMs) {
        setEditError("End time must be after the start time.");
        return;
      }
    }

    const payload: CalendarEventInput = {
      summary: editSummary.trim(),
      allDay: editAllDay,
      startDateTime: editStart,
      endDateTime: editEnd,
      location: editLocation.trim(),
      description: editDescription.trim(),
    };
    onRequestConfirm({
      title: "Update Google Calendar event",
      detail: `Save changes to "${ev.summary || "Untitled event"}" in your Google Calendar?`,
      confirmLabel: "Save Update",
      onConfirm: () => {
        void onUpdateEvent(ev.id, payload).then(() => setEditingId(null));
      },
    });
  };

  const requestDelete = (ev: GoogleCalendarEvent) => {
    onRequestConfirm({
      title: "Delete Google Calendar event",
      detail: `Permanently remove "${ev.summary || "Untitled event"}" from your Google Calendar?`,
      confirmLabel: "Delete Event",
      danger: true,
      onConfirm: () => {
        void onDeleteEvent(ev.id);
      },
    });
  };

  return (
    <div className="space-y-3 font-hud-mono text-xs">
      {/* Account & Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hud-cyan)]/22">
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-[#00ff88] shrink-0" />
            <span className="text-white truncate">{userEmail || "Google Account"}</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#7ab6cc] truncate tabular-nums">
            {`${calendarTitle || "Primary Calendar"}${
              calendarTimeZone ? ` · ${calendarTimeZone}` : ""
            } · ${events.length} synced · ${
              loading ? "Syncing..." : `Updated ${formatSyncTime(lastSyncedAt)}`
            }`}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowCreate((v) => !v);
            }}
            className="hud-btn-cut px-2.5 py-1 bg-[var(--hud-cyan)] text-[#000810] font-display text-[9.5px] font-extrabold tracking-[0.1em] uppercase flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>{showCreate ? "Close" : "New Event"}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-2 py-1 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-[#9be4f8] hover:text-white hover:border-[var(--hud-cyan)] flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
            title="Sync all events from Google Calendar"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-2 py-1 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#8bc8db] hover:text-red-300 hover:border-red-400/50 flex items-center gap-1 whitespace-nowrap"
            title="Sign out of Google"
          >
            <LogOut className="w-3 h-3" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Create Event Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="border border-[var(--hud-cyan)]/40 bg-[#00070d]/92 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="font-display text-[10px] font-bold tracking-[0.14em] text-[var(--hud-cyan)] uppercase">
              Schedule New Google Calendar Event
            </div>
            <label className="flex items-center gap-1.5 text-[10.5px] text-[#9be4f8] cursor-pointer">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="accent-[var(--hud-cyan)]"
              />
              <span>All day</span>
            </label>
          </div>
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Event title..."
            className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-[#7ab6cc]">{allDay ? "Start Date" : "Start"}</span>
              <input
                type={allDay ? "date" : "datetime-local"}
                value={allDay ? startDateVal : startVal}
                onChange={(e) =>
                  allDay ? setStartDateVal(e.target.value) : setStartVal(e.target.value)
                }
                className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                required
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-[#7ab6cc]">{allDay ? "End Date" : "End"}</span>
              <input
                type={allDay ? "date" : "datetime-local"}
                value={allDay ? endDateVal : endVal}
                onChange={(e) =>
                  allDay ? setEndDateVal(e.target.value) : setEndVal(e.target.value)
                }
                className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
                required
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (optional)"
              className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (optional)"
              className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
            />
          </div>
          {formError && <p className="text-[11px] text-amber-300">{formError}</p>}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-1.5 border border-[var(--hud-cyan)]/25 text-[#8bc8db] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !summary.trim()}
              className="hud-btn-cut px-4 py-1.5 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold tracking-[0.12em] uppercase disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create Event"}
            </button>
          </div>
        </form>
      )}

      {/* Search & Range Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="w-3.5 h-3.5 text-[#6aa7bd] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, attendee, location..."
            className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/30 pl-8 pr-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: "upcoming", label: "Upcoming" },
              { id: "today", label: "Today" },
              { id: "week", label: "7 Days" },
              { id: "past", label: "Past 30d" },
              { id: "all", label: "All" },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRangeFilter(r.id)}
              className={`px-2 py-1.5 border text-[10px] uppercase tracking-[0.06em] whitespace-nowrap shrink-0 ${
                rangeFilter === r.id
                  ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                  : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="border border-red-400/55 bg-red-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-red-100">
          <span className="min-w-0">{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-2.5 py-1 border border-red-300/60 text-[10px] uppercase hover:bg-red-900/40 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && events.length === 0 ? (
        <div className="space-y-2 py-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-16 border border-[var(--hud-cyan)]/18 bg-[#00070d]/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="border border-[var(--hud-cyan)]/20 bg-[#00070d]/60 py-8 px-4 text-center text-[#7ab6cc]">
          {searchQuery || rangeFilter !== "upcoming"
            ? "No synced Google Calendar events match this filter."
            : "No upcoming events found in your Google Calendar. Click New Event to schedule one."}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredEvents.map((ev) => {
            const isEditing = editingId === ev.id;
            const meetUrl = getEventMeetUrl(ev);
            const attendees = ev.attendees || [];
            const attendeesExpanded = expandedAttendeesId === ev.id;
            const isRecurring = Boolean(ev.recurringEventId || ev.recurrence?.length);
            const showOrganizer = Boolean(
              ev.organizer && !ev.organizer.self && (ev.organizer.displayName || ev.organizer.email)
            );
            const allDayEv = isAllDayEvent(ev);

            return (
              <div
                key={ev.id}
                className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85 space-y-2"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--hud-cyan)]">
                        Edit Event
                      </span>
                      <label className="flex items-center gap-1.5 text-[10.5px] text-[#9be4f8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editAllDay}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setEditAllDay(next);
                            if (next) {
                              setEditStart(editStart.slice(0, 10) || defaults.date);
                              setEditEnd(editEnd.slice(0, 10) || defaults.date);
                            } else {
                              setEditStart(
                                editStart.length === 10
                                  ? `${editStart}T09:00`
                                  : editStart || defaults.start
                              );
                              setEditEnd(
                                editEnd.length === 10
                                  ? `${editEnd}T10:00`
                                  : editEnd || defaults.end
                              );
                            }
                          }}
                          className="accent-[var(--hud-cyan)]"
                        />
                        <span>All day</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/40 px-2 py-1 text-white"
                      placeholder="Event title"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type={editAllDay ? "date" : "datetime-local"}
                        value={editStart}
                        onChange={(e) => setEditStart(e.target.value)}
                        className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                      />
                      <input
                        type={editAllDay ? "date" : "datetime-local"}
                        value={editEnd}
                        onChange={(e) => setEditEnd(e.target.value)}
                        className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="Location"
                        className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                      />
                      <input
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder="Description"
                        className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                      />
                    </div>
                    {editError && <p className="text-[11px] text-amber-300">{editError}</p>}
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-2.5 py-1 border border-[var(--hud-cyan)]/25 text-[#8bc8db] hover:text-white flex items-center gap-1"
                      >
                        <X className="w-3 h-3" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => requestSaveEdit(ev)}
                        className="px-3 py-1 bg-[var(--hud-cyan)] text-[#000810] font-bold"
                      >
                        Review &amp; Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="px-2 py-1 border border-[var(--hud-cyan)]/35 bg-[#031326] text-center shrink-0 min-w-[78px]">
                          <div className="text-[10px] font-bold text-[var(--hud-cyan)] tabular-nums">
                            {formatEventDateLabel(ev)}
                          </div>
                          <div className="text-[9px] text-[#b4e6f5] tabular-nums">
                            {allDayEv
                              ? "ALL DAY"
                              : ev.start?.dateTime
                              ? new Date(ev.start.dateTime).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "--:--"}
                          </div>
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-[12px] text-white font-medium truncate">
                              {ev.summary || "Untitled event"}
                            </span>
                            {isRecurring && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[9px] text-[var(--hud-cyan)] uppercase tracking-[0.06em]"
                                title="Recurring event"
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                <span>Recurring</span>
                              </span>
                            )}
                          </div>

                          <div className="text-[10px] text-[#9be4f8] tabular-nums">
                            {formatEventTimeRange(ev)}
                          </div>

                          {ev.location && (
                            <div className="text-[10px] text-[#8bc8db] flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 text-[var(--hud-cyan)] shrink-0" />
                              <span className="truncate">{ev.location}</span>
                            </div>
                          )}

                          {showOrganizer && (
                            <div className="text-[10px] text-[#7ab6cc] truncate">
                              {`Organizer: ${ev.organizer?.displayName || ev.organizer?.email}`}
                            </div>
                          )}

                          {ev.description && (
                            <div className="text-[10px] text-[#6faec4] whitespace-pre-line line-clamp-3 pt-0.5">
                              {ev.description}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {meetUrl && (
                              <a
                                href={meetUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#00ff88]/50 bg-emerald-950/35 text-[#c7ffe4] hover:text-white text-[10px]"
                              >
                                <Video className="w-3 h-3 shrink-0" />
                                <span>Join Meet</span>
                              </a>
                            )}

                            {attendees.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedAttendeesId(attendeesExpanded ? null : ev.id)
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--hud-cyan)]/30 bg-[#00060a] text-[#9be4f8] hover:text-white text-[10px] tabular-nums"
                              >
                                <Users className="w-3 h-3 shrink-0" />
                                <span>{`${attendees.length} attendee${attendees.length === 1 ? "" : "s"}`}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {ev.htmlLink && (
                          <a
                            href={ev.htmlLink}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-[#7ab6cc] hover:text-white border border-transparent hover:border-[var(--hud-cyan)]/30"
                            title="Open in Google Calendar"
                            aria-label="Open in Google Calendar"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => beginEdit(ev)}
                          className="p-1.5 text-[#7ab6cc] hover:text-white border border-transparent hover:border-[var(--hud-cyan)]/30"
                          title="Edit event"
                          aria-label={`Edit ${ev.summary || "event"}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(ev)}
                          className="p-1.5 text-[#7ab6cc] hover:text-red-300 border border-transparent hover:border-red-400/40"
                          title="Delete event"
                          aria-label={`Delete ${ev.summary || "event"}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {attendeesExpanded && attendees.length > 0 && (
                      <div className="ml-0 sm:ml-[88px] border-t border-[var(--hud-cyan)]/18 pt-1.5 space-y-1">
                        {attendees.map((att, idx) => {
                          const badge = rsvpBadge(att.responseStatus);
                          return (
                            <div
                              key={att.email || `${ev.id}_att_${idx}`}
                              className="flex items-center justify-between gap-2 text-[10px]"
                            >
                              <span className="text-[#c9f0ff] truncate">
                                {att.displayName || att.email || "Guest"}
                                {att.self ? " (You)" : ""}
                              </span>
                              <span className={`px-1.5 py-0 border shrink-0 ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
