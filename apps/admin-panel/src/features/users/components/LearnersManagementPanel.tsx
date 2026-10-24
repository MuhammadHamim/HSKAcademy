import { FormEvent, useMemo, useState } from "react";
import { MessageSquare } from "lucide-react";
import { useQueryClient } from "@/lib/realtime-query-client";
import type { IUser } from "@repo/types";
import { toast } from "sonner";
import { AdminCard } from "@/components/admin/PageScaffold";
import { useAdminLearnersFirestoreQuery } from "@/features/content/shared/admin-firestore-queries";
import { SendMessageDialog } from "@/features/support/components/SendMessageDialog";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import {
  createAdminLearnerData,
  deleteAdminLearnerData,
  setLearnerManagerStatusData,
  updateAdminLearnerData,
} from "@/features/users/services/admin-user-data.service";

type LearnersManagementPanelProps = {
  accessToken: string;
};

type LearnerDraft = {
  name: string;
  email: string;
  password: string;
};

type EditDraft = {
  name: string;
  email: string;
  status: "active" | "inactive";
  password: string;
};

const EMPTY_CREATE_DRAFT: LearnerDraft = {
  name: "",
  email: "",
  password: "",
};

function formatDateLabel(value?: string): string {
  if (!value) {
    return "-";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleString();
}

export function LearnersManagementPanel({
  accessToken,
}: LearnersManagementPanelProps) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">(
    "",
  );
  const [createDraft, setCreateDraft] =
    useState<LearnerDraft>(EMPTY_CREATE_DRAFT);
  const [creating, setCreating] = useState(false);

  const [editingUserId, setEditingUserId] = useState("");
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState("");
  const [messageRecipient, setMessageRecipient] = useState<IUser | null>(null);
  const debouncedSearch = useDebouncedValue(search, 260);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch.trim() || undefined,
      status: statusFilter || undefined,
      sort: "-createdAt",
      page: 1,
      limit: 100,
    }),
    [debouncedSearch, statusFilter],
  );

  const usersQuery = useAdminLearnersFirestoreQuery(queryParams, {
    enabled: Boolean(accessToken),
  });

  const learners = usersQuery.data?.data ?? [];
  const learnersErrorMessage =
    usersQuery.isError && usersQuery.error instanceof Error
      ? usersQuery.error.message
      : "Unable to load learners.";

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: ["admin", "users"],
    });
  }

  function beginEdit(user: IUser) {
    setEditingUserId(user._id);
    setEditDraft({
      name: user.name,
      email: user.email,
      status: user.status,
      password: "",
    });
  }

  function cancelEdit() {
    setEditingUserId("");
    setEditDraft(null);
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!createDraft.name.trim() || !createDraft.email.trim()) {
      toast.error("Missing fields", {
        description: "Name and email are required.",
      });
      return;
    }

    if (createDraft.password.length < 8) {
      toast.error("Weak password", {
        description: "Password must be at least 8 characters.",
      });
      return;
    }

    try {
      setCreating(true);
      await createAdminLearnerData(
        {
          name: createDraft.name.trim(),
          email: createDraft.email.trim().toLowerCase(),
          password: createDraft.password,
        },
        accessToken,
      );

      setCreateDraft(EMPTY_CREATE_DRAFT);
      toast.success("Learner created", {
        description: "Learner profile was created successfully.",
      });
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create learner";
      toast.error("Create failed", {
        description: message,
      });
    } finally {
      setCreating(false);
    }
  }

  async function onSaveEdit() {
    if (!editDraft || !editingUserId) {
      return;
    }

    if (!editDraft.name.trim() || !editDraft.email.trim()) {
      toast.error("Missing fields", {
        description: "Name and email are required.",
      });
      return;
    }

    if (editDraft.password && editDraft.password.length < 8) {
      toast.error("Weak password", {
        description: "Password must be at least 8 characters.",
      });
      return;
    }

    try {
      setSavingEdit(true);
      await updateAdminLearnerData(
        editingUserId,
        {
          name: editDraft.name.trim(),
          email: editDraft.email.trim().toLowerCase(),
          status: editDraft.status,
          password: editDraft.password || undefined,
        },
        accessToken,
      );

      toast.success("Learner updated", {
        description: "Changes saved successfully.",
      });
      cancelEdit();
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to update learner";
      toast.error("Update failed", {
        description: message,
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function onDeleteLearner(user: IUser) {
    const confirmed = window.confirm(
      `Delete learner profile for ${user.email}? This removes the user document from Firestore.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingUserId(user._id);
      await deleteAdminLearnerData(user._id, accessToken);
      toast.success("Learner deleted", {
        description: `${user.name} was removed from users collection.`,
      });
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to delete learner";
      toast.error("Delete failed", {
        description: message,
      });
    } finally {
      setDeletingUserId("");
    }
  }

  async function onSetManagerStatus(
    user: IUser,
    status: "approved" | "revoked",
  ) {
    try {
      await setLearnerManagerStatusData(user._id, status);
      toast.success(
        status === "approved" ? "Manager approved" : "Manager access revoked",
        {
          description: `${user.name} can ${status === "approved" ? "now" : "no longer"} access content management.`,
        },
      );
      await refresh();
    } catch (error) {
      toast.error("Manager access update failed", {
        description:
          error instanceof Error
            ? error.message
            : "Unable to update manager access.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <AdminCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">Create Learner</h3>
          <span className="admin-pill">
            {usersQuery.data?.meta?.total ?? learners.length} learners
          </span>
        </div>

        <form className="admin-form-grid" onSubmit={onCreate}>
          <div className="xl:col-span-4">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Name
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.name}
              onChange={(event) =>
                setCreateDraft((previous) => ({
                  ...previous,
                  name: event.target.value,
                }))
              }
              placeholder="Learner name"
              required
            />
          </div>
          <div className="xl:col-span-4">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Email
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.email}
              onChange={(event) =>
                setCreateDraft((previous) => ({
                  ...previous,
                  email: event.target.value,
                }))
              }
              type="email"
              placeholder="learner@example.com"
              required
            />
          </div>
          <div className="xl:col-span-4">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Password
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.password}
              onChange={(event) =>
                setCreateDraft((previous) => ({
                  ...previous,
                  password: event.target.value,
                }))
              }
              type="password"
              placeholder="At least 8 chars"
              required
            />
          </div>
          <div className="xl:col-span-12 mt-1">
            <button
              className="admin-button admin-button-primary"
              type="submit"
              disabled={creating}
            >
              {creating ? "Creating..." : "Create Learner"}
            </button>
          </div>
        </form>
      </AdminCard>

      <AdminCard className="space-y-4">
        <h3 className="text-lg font-bold text-foreground">Manage Learners</h3>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px]">
          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Search
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email or id"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Status
            </label>
            <select
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value as "" | "active" | "inactive",
                )
              }
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {usersQuery.isError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Unable to load learners. {learnersErrorMessage}
            </div>
          ) : (
            <>
              {learners.map((user) => {
                const isEditing = editingUserId === user._id && editDraft;
                const isDeleting = deletingUserId === user._id;

                return (
                  <div key={user._id} className="admin-subtle-card space-y-3">
                    {!isEditing ? (
                      <>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <strong className="text-base font-bold text-foreground">
                              {user.name}
                            </strong>
                            <p className="truncate text-sm text-muted-foreground">
                              {user.email}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              UID: {user._id}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Created: {formatDateLabel(user.createdAt)} |
                              Updated: {formatDateLabel(user.updatedAt)}
                            </p>
                            <p className="text-xs font-semibold text-muted-foreground">
                              Manager access: {user.managerStatus ?? "none"}
                            </p>
                          </div>
                          <span className="admin-pill self-start sm:self-auto">
                            {user.status}
                          </span>
                        </div>

                        <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                          <button
                            className="admin-button w-full justify-center gap-2 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary sm:w-auto"
                            type="button"
                            onClick={() => setMessageRecipient(user)}
                          >
                            <MessageSquare size={14} aria-hidden />
                            Send message
                          </button>
                          <button
                            className="admin-button w-full justify-center sm:w-auto"
                            type="button"
                            onClick={() => beginEdit(user)}
                          >
                            Edit
                          </button>
                          <button
                            className="admin-button w-full justify-center sm:w-auto"
                            type="button"
                            onClick={async () => {
                              try {
                                await updateAdminLearnerData(
                                  user._id,
                                  {
                                    status:
                                      user.status === "active"
                                        ? "inactive"
                                        : "active",
                                  },
                                  accessToken,
                                );
                                toast.success("Status updated", {
                                  description: `${user.name} is now ${user.status === "active" ? "inactive" : "active"}.`,
                                });
                                await refresh();
                              } catch (error) {
                                const message =
                                  error instanceof Error
                                    ? error.message
                                    : "Failed to update learner status";
                                toast.error("Status update failed", {
                                  description: message,
                                });
                              }
                            }}
                          >
                            {user.status === "active"
                              ? "Deactivate"
                              : "Activate"}
                          </button>
                          {user.managerStatus === "approved" ? (
                            <button
                              className="admin-button w-full justify-center sm:w-auto"
                              type="button"
                              onClick={() =>
                                void onSetManagerStatus(user, "revoked")
                              }
                            >
                              Revoke manager
                            </button>
                          ) : (
                            <button
                              className="admin-button admin-button-primary w-full justify-center sm:w-auto"
                              type="button"
                              onClick={() =>
                                void onSetManagerStatus(user, "approved")
                              }
                            >
                              {user.managerStatus === "pending"
                                ? "Approve manager"
                                : "Upgrade to manager"}
                            </button>
                          )}
                          <button
                            className="admin-button w-full justify-center border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                            type="button"
                            disabled={isDeleting}
                            onClick={() => {
                              void onDeleteLearner(user);
                            }}
                          >
                            {isDeleting ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="admin-form-grid">
                        <div className="xl:col-span-4">
                          <label className="mb-1 block text-sm font-semibold text-foreground">
                            Name
                          </label>
                          <input
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                            value={editDraft.name}
                            onChange={(event) =>
                              setEditDraft((previous) =>
                                previous
                                  ? { ...previous, name: event.target.value }
                                  : previous,
                              )
                            }
                          />
                        </div>
                        <div className="xl:col-span-4">
                          <label className="mb-1 block text-sm font-semibold text-foreground">
                            Email
                          </label>
                          <input
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                            type="email"
                            value={editDraft.email}
                            onChange={(event) =>
                              setEditDraft((previous) =>
                                previous
                                  ? { ...previous, email: event.target.value }
                                  : previous,
                              )
                            }
                          />
                        </div>
                        <div className="xl:col-span-2">
                          <label className="mb-1 block text-sm font-semibold text-foreground">
                            Status
                          </label>
                          <select
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                            value={editDraft.status}
                            onChange={(event) =>
                              setEditDraft((previous) =>
                                previous
                                  ? {
                                      ...previous,
                                      status: event.target.value as
                                        | "active"
                                        | "inactive",
                                    }
                                  : previous,
                              )
                            }
                          >
                            <option value="active">active</option>
                            <option value="inactive">inactive</option>
                          </select>
                        </div>
                        <div className="xl:col-span-2">
                          <label className="mb-1 block text-sm font-semibold text-foreground">
                            New password
                          </label>
                          <input
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                            value={editDraft.password}
                            onChange={(event) =>
                              setEditDraft((previous) =>
                                previous
                                  ? {
                                      ...previous,
                                      password: event.target.value,
                                    }
                                  : previous,
                              )
                            }
                            type="password"
                            placeholder="Leave blank to keep"
                          />
                        </div>
                        <div className="xl:col-span-12 mt-1 flex gap-2">
                          <button
                            className="admin-button admin-button-primary w-full justify-center sm:w-auto"
                            type="button"
                            onClick={() => {
                              void onSaveEdit();
                            }}
                            disabled={savingEdit}
                          >
                            {savingEdit ? "Saving..." : "Save"}
                          </button>
                          <button
                            className="admin-button w-full justify-center sm:w-auto"
                            type="button"
                            onClick={cancelEdit}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {learners.length === 0 ? (
                <div className="rounded-md border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
                  No learners found for the current filter.
                </div>
              ) : null}
            </>
          )}
        </div>
      </AdminCard>

      <SendMessageDialog
        recipient={messageRecipient}
        onClose={() => setMessageRecipient(null)}
      />
    </div>
  );
}
