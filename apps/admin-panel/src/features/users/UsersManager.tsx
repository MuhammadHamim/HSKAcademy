import { FormEvent, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLearner,
  fetchLearners,
  hskQueryKeys,
  updateLearner,
} from "@repo/queries";
import type { IUser } from "@repo/types";
import { toast } from "sonner";
import { AdminCard, PageScaffold } from "@/components/admin/PageScaffold";

type UsersManagerProps = {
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

export function UsersManager({ accessToken }: UsersManagerProps) {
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

  const queryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: statusFilter || undefined,
      sort: "-createdAt",
      page: 1,
      limit: 100,
    }),
    [search, statusFilter],
  );

  const usersQuery = useQuery({
    queryKey: [...hskQueryKeys.adminList("users"), queryParams],
    queryFn: () => fetchLearners(accessToken, queryParams),
    enabled: Boolean(accessToken),
  });

  const learners = usersQuery.data?.data ?? [];

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: hskQueryKeys.adminList("users"),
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
      await createLearner(
        {
          name: createDraft.name.trim(),
          email: createDraft.email.trim().toLowerCase(),
          password: createDraft.password,
        },
        accessToken,
      );
      setCreateDraft(EMPTY_CREATE_DRAFT);
      toast.success("Learner created", {
        description: "New learner account is ready.",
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
    if (!editDraft || !editingUserId) return;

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
      await updateLearner(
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

  return (
    <PageScaffold
      title="Learner Management"
      description="Create learner accounts, update status, and maintain profile access."
      actions={
        <span className="admin-pill">
          {usersQuery.data?.meta?.total ?? learners.length} learners
        </span>
      }
    >
      <AdminCard className="space-y-4">
        <h3 className="text-lg font-bold text-foreground">Create Learner</h3>
        <form className="admin-form-grid" onSubmit={onCreate}>
          <div className="xl:col-span-4">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Name
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.name}
              onChange={(event) =>
                setCreateDraft((prev) => ({
                  ...prev,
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
                setCreateDraft((prev) => ({
                  ...prev,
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
                setCreateDraft((prev) => ({
                  ...prev,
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
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px]">
          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Search
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email"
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
          {learners.map((user) => {
            const isEditing = editingUserId === user._id && editDraft;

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
                      </div>
                      <span className="admin-pill self-start sm:self-auto">
                        {user.status}
                      </span>
                    </div>

                    <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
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
                            await updateLearner(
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
                        {user.status === "active" ? "Deactivate" : "Activate"}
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
                          setEditDraft((prev) =>
                            prev ? { ...prev, name: event.target.value } : prev,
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
                          setEditDraft((prev) =>
                            prev
                              ? { ...prev, email: event.target.value }
                              : prev,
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
                          setEditDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  status: event.target.value as
                                    | "active"
                                    | "inactive",
                                }
                              : prev,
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
                          setEditDraft((prev) =>
                            prev
                              ? { ...prev, password: event.target.value }
                              : prev,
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
        </div>
      </AdminCard>
    </PageScaffold>
  );
}
