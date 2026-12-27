import { useMemo, useState } from "react";
import {
  Check,
  CheckSquare,
  FolderPlus,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  GoogleTask,
  GoogleTaskList,
  TaskInput,
} from "../lib/googleWorkspace";
import type { ConfirmRequest } from "../types";
import { WorkspaceConnectPanel } from "./GoogleSignInButton";

interface GoogleTasksPanelProps {
  isCheckingAuth: boolean;
  needsAuth: boolean;
  userEmail: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;

  taskLists: GoogleTaskList[];
  selectedListId: string;
  onSelectList: (listId: string) => void;
  onCreateList: (title: string) => Promise<void>;

  tasks: GoogleTask[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onCreateTask: (input: TaskInput) => Promise<void>;
  onUpdateTask: (taskId: string, patch: Partial<TaskInput>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onRequestConfirm: (req: ConfirmRequest) => void;
}

function formatDueDate(iso?: string): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

export function GoogleTasksPanel({
  isCheckingAuth,
  needsAuth,
  userEmail,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  taskLists,
  selectedListId,
  onSelectList,
  onCreateList,
  tasks,
  loading,
  error,
  onRefresh,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onRequestConfirm,
}: GoogleTasksPanelProps) {
  const [filter, setFilter] = useState<"active" | "all" | "completed">("active");
  const [newTitle, setNewTitle] = useState("");
  const [newDue, setNewDue] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);

  const [showNewList, setShowNewList] = useState(false);
  const [newListTitle, setNewListTitle] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDue, setEditDue] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const filteredTasks = useMemo(() => {
    return tasks.filter((tk) => {
      if (filter === "active") return tk.status !== "completed";
      if (filter === "completed") return tk.status === "completed";
      return true;
    });
  }, [tasks, filter]);

  const activeCount = useMemo(
    () => tasks.filter((tk) => tk.status !== "completed").length,
    [tasks]
  );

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
        title="Connect Google Tasks"
        description="Sign in with your Google account to manage your real Google Task lists, due dates, notes, and completed items."
        icon={<CheckSquare className="w-5 h-5" />}
        services={["Google Tasks"]}
        onSignIn={onSignIn}
        isSigningIn={isSigningIn}
        notice={authNotice}
      />
    );
  }

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !selectedListId) return;
    setCreating(true);
    try {
      await onCreateTask({
        title: newTitle.trim(),
        due: newDue || undefined,
        notes: newNotes.trim() || undefined,
      });
      setNewTitle("");
      setNewDue("");
      setNewNotes("");
    } finally {
      setCreating(false);
    }
  };

  const handleAddList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    await onCreateList(newListTitle.trim());
    setNewListTitle("");
    setShowNewList(false);
  };

  const requestToggleStatus = (tk: GoogleTask) => {
    const nextStatus = tk.status === "completed" ? "needsAction" : "completed";
    onRequestConfirm({
      title: nextStatus === "completed" ? "Complete Google Task" : "Reopen Google Task",
      detail:
        nextStatus === "completed"
          ? `Mark "${tk.title}" as completed in Google Tasks?`
          : `Move "${tk.title}" back to active in Google Tasks?`,
      confirmLabel: nextStatus === "completed" ? "Mark Done" : "Reopen",
      onConfirm: () => {
        void onUpdateTask(tk.id, { status: nextStatus });
      },
    });
  };

  const beginEdit = (tk: GoogleTask) => {
    setEditingId(tk.id);
    setEditTitle(tk.title);
    setEditDue(tk.due ? tk.due.slice(0, 10) : "");
    setEditNotes(tk.notes || "");
  };

  const requestSaveEdit = (tk: GoogleTask) => {
    if (!editTitle.trim()) return;
    const patch: Partial<TaskInput> = {
      title: editTitle.trim(),
      notes: editNotes.trim(),
      due: editDue,
    };
    onRequestConfirm({
      title: "Update Google Task",
      detail: `Save edits to "${tk.title}" in Google Tasks?`,
      confirmLabel: "Save Update",
      onConfirm: () => {
        void onUpdateTask(tk.id, patch).then(() => setEditingId(null));
      },
    });
  };

  const requestDelete = (tk: GoogleTask) => {
    onRequestConfirm({
      title: "Delete Google Task",
      detail: `Permanently delete "${tk.title}" from Google Tasks?`,
      confirmLabel: "Delete Task",
      danger: true,
      onConfirm: () => {
        void onDeleteTask(tk.id);
      },
    });
  };

  return (
    <div className="space-y-3 font-hud-mono text-xs">
      {/* Account & List Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hud-cyan)]/22">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#00ff88] shrink-0" />
          <span className="text-white truncate">{userEmail || "Google Account"}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowNewList((v) => !v)}
            className="px-2 py-1 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-[#9be4f8] hover:text-white flex items-center gap-1 whitespace-nowrap"
          >
            <FolderPlus className="w-3 h-3" />
            <span>New List</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-2 py-1 border border-[var(--hud-cyan)]/35 bg-[#00070d]/85 text-[#9be4f8] hover:text-white flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
            title="Refresh Google Tasks"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Sync</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="px-2 py-1 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85 text-[#8bc8db] hover:text-red-300 hover:border-red-400/50 flex items-center gap-1 whitespace-nowrap"
          >
            <LogOut className="w-3 h-3" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* New Task List Creator */}
      {showNewList && (
        <form onSubmit={handleAddList} className="flex items-center gap-2">
          <input
            type="text"
            value={newListTitle}
            onChange={(e) => setNewListTitle(e.target.value)}
            placeholder="New Google Task list name..."
            className="flex-1 bg-[#00060a] border border-[var(--hud-cyan)]/40 px-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
            required
          />
          <button
            type="submit"
            className="hud-btn-cut px-3 py-1.5 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold uppercase whitespace-nowrap"
          >
            Create List
          </button>
        </form>
      )}

      {/* List Switcher + Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={selectedListId}
          onChange={(e) => onSelectList(e.target.value)}
          className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-white focus:outline-none focus:border-[var(--hud-cyan)] min-w-[160px]"
          aria-label="Select Google Task list"
          disabled={taskLists.length === 0}
        >
          {taskLists.length === 0 ? (
            <option value="">No task lists</option>
          ) : (
            taskLists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.title}
              </option>
            ))
          )}
        </select>

        <div className="flex items-center gap-1">
          {(
            [
              { id: "active", label: `Active (${activeCount})` },
              { id: "all", label: `All (${tasks.length})` },
              { id: "completed", label: "Done" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 border text-[10px] uppercase whitespace-nowrap tabular-nums ${
                filter === f.id
                  ? "border-[var(--hud-cyan)] bg-[var(--hud-cyan)]/16 text-white"
                  : "border-[var(--hud-cyan)]/22 bg-[#00070d]/70 text-[#8bc8db] hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Add Task Form */}
      <form
        onSubmit={handleAddTask}
        className="border border-[var(--hud-cyan)]/30 bg-[#00070d]/85 p-2.5 space-y-2"
      >
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add a task to Google Tasks..."
            className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2.5 py-1.5 text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
            required
          />
          <input
            type="date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1.5 text-white focus:outline-none focus:border-[var(--hud-cyan)]"
            aria-label="Due date"
          />
          <button
            type="submit"
            disabled={creating || !newTitle.trim() || !selectedListId}
            className="hud-btn-cut px-3.5 py-1.5 bg-[var(--hud-cyan)] text-[#000810] font-display text-[10px] font-extrabold tracking-[0.1em] uppercase flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? "Adding..." : "Add"}</span>
          </button>
        </div>
        <input
          type="text"
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/25 px-2.5 py-1 text-[11px] text-white placeholder:text-[#558da3] focus:outline-none focus:border-[var(--hud-cyan)]"
        />
      </form>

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

      {/* Task Items */}
      {loading && tasks.length === 0 ? (
        <div className="space-y-2 py-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-12 border border-[var(--hud-cyan)]/18 bg-[#00070d]/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="border border-[var(--hud-cyan)]/20 bg-[#00070d]/60 py-8 px-4 text-center text-[#7ab6cc]">
          {filter === "active"
            ? "All caught up! No active tasks in this Google Task list."
            : "No tasks found in this list."}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTasks.map((tk) => {
            const done = tk.status === "completed";
            const dueLabel = formatDueDate(tk.due);
            const isEditing = editingId === tk.id;
            return (
              <div
                key={tk.id}
                className="p-2.5 border border-[var(--hud-cyan)]/25 bg-[#00070d]/85"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="bg-[#00060a] border border-[var(--hud-cyan)]/40 px-2 py-1 text-white"
                      />
                      <input
                        type="date"
                        value={editDue}
                        onChange={(e) => setEditDue(e.target.value)}
                        className="bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Notes"
                      className="w-full bg-[#00060a] border border-[var(--hud-cyan)]/35 px-2 py-1 text-white"
                    />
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
                        onClick={() => requestSaveEdit(tk)}
                        className="px-3 py-1 bg-[var(--hud-cyan)] text-[#000810] font-bold"
                      >
                        Review &amp; Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => requestToggleStatus(tk)}
                        className={`mt-0.5 w-5 h-5 border flex items-center justify-center shrink-0 transition-colors ${
                          done
                            ? "border-[#00ff88]/80 bg-emerald-950/60 text-[#00ff88]"
                            : "border-[var(--hud-cyan)]/45 bg-[#00060a] text-transparent hover:border-[var(--hud-cyan)]"
                        }`}
                        title={done ? "Reopen task" : "Mark completed"}
                        aria-label={done ? `Reopen ${tk.title}` : `Complete ${tk.title}`}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <div className="min-w-0">
                        <div
                          className={`text-[12px] truncate ${
                            done ? "text-[#6faec4] line-through" : "text-white"
                          }`}
                        >
                          {tk.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[10px] text-[#7ab6cc]">
                          {dueLabel && (
                            <span className="text-[var(--hud-cyan)] tabular-nums">
                              {`Due ${dueLabel}`}
                            </span>
                          )}
                          {tk.notes && <span className="truncate">{tk.notes}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => beginEdit(tk)}
                        className="p-1.5 text-[#7ab6cc] hover:text-white border border-transparent hover:border-[var(--hud-cyan)]/30"
                        title="Edit task"
                        aria-label={`Edit ${tk.title}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(tk)}
                        className="p-1.5 text-[#7ab6cc] hover:text-red-300 border border-transparent hover:border-red-400/40"
                        title="Delete task"
                        aria-label={`Delete ${tk.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
