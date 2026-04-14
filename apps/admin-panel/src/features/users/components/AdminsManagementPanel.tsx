import { FormEvent, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { IUser, UserStatus } from "@repo/types";
import { toast } from "sonner";
import { AdminCard } from "@/components/admin/PageScaffold";
import { firebaseAuth } from "@/lib/firebase/client";
import {
  createAdminProfileData,
  deleteAdminProfileData,
  fetchAdminProfilesData,
  updateAdminProfileData,
} from "@/features/users/services/admin-admin-data.service";

type AdminsManagementPanelProps = {
  accessToken: string;
};

type CreateAdminDraft = {
  uid: string;
  name: string;
  email: string;
  status: UserStatus;
};

type EditAdminDraft = {
  name: string;
  email: string;
  status: UserStatus;
};

const EMPTY_CREATE_DRAFT: CreateAdminDraft = {
  uid: "",
  name: "",
  email: "",
  status: "active",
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

export function AdminsManagementPanel({
  accessToken,
}: AdminsManagementPanelProps) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | UserStatus>("");
  const [createDraft, setCreateDraft] =
    useState<CreateAdminDraft>(EMPTY_CREATE_DRAFT);
  const [creating, setCreating] = useState(false);

  const [editingAdminId, setEditingAdminId] = useState("");
  const [editDraft, setEditDraft] = useState<EditAdminDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingAdminId, setDeletingAdminId] = useState("");

  const currentAdminUid = firebaseAuth.currentUser?.uid ?? "";

  const queryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: statusFilter || undefined,
      page: 1,
      limit: 100,
    }),
    [search, statusFilter],
  );

  const adminsQuery = useQuery({
    queryKey: ["admin", "users", "admins", queryParams],
    queryFn: () => fetchAdminProfilesData(accessToken, queryParams),
    enabled: Boolean(accessToken),
  });

  const admins = adminsQuery.data?.data ?? [];

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: ["admin", "users"],
    });
  }

  function beginEdit(profile: IUser) {
    setEditingAdminId(profile._id);
    setEditDraft({
      name: profile.name,
      email: profile.email,
      status: profile.status,
    });
  }

  function cancelEdit() {
    setEditingAdminId("");
    setEditDraft(null);
  }

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!createDraft.uid.trim() || !createDraft.name.trim() || !createDraft.email.trim()) {
      toast.error("Missing fields", {
        description: "Firebase UID, name and email are required.",
      });
      return;
    }

    try {
      setCreating(true);
      await createAdminProfileData(
        {
          uid: createDraft.uid.trim(),
          name: createDraft.name.trim(),
          email: createDraft.email.trim().toLowerCase(),
          status: createDraft.status,
        },
        accessToken,
      );

      setCreateDraft(EMPTY_CREATE_DRAFT);
      toast.success("Admin profile created", {
        description: "Admin profile was added to admins collection.",
      });
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to create admin profile";
      toast.error("Create failed", {
        description: message,
      });
    } finally {
      setCreating(false);
    }
  }

  async function onSaveEdit() {
    if (!editDraft || !editingAdminId) {
      return;
    }

    if (!editDraft.name.trim() || !editDraft.email.trim()) {
      toast.error("Missing fields", {
        description: "Name and email are required.",
      });
      return;
    }

    try {
      setSavingEdit(true);
      await updateAdminProfileData(
        editingAdminId,
        {
          name: editDraft.name.trim(),
          email: editDraft.email.trim().toLowerCase(),
          status: editDraft.status,
        },
        accessToken,
      );

      toast.success("Admin profile updated", {
        description: "Changes saved successfully.",
      });
      cancelEdit();
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to update admin profile";
      toast.error("Update failed", {
        description: message,
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function onDeleteAdmin(profile: IUser) {
    if (profile._id === currentAdminUid) {
      toast.error("Action blocked", {
        description: "You cannot delete your own admin profile from this panel.",
      });
      return;
    }

    const confirmed = window.confirm(
      `Delete admin profile for ${profile.email}? This removes the admins/${profile._id} document.`,
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingAdminId(profile._id);
      await deleteAdminProfileData(profile._id, accessToken);
      toast.success("Admin profile deleted", {
        description: `${profile.name} was removed from admins collection.`,
      });
      await refresh();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Failed to delete admin profile";
      toast.error("Delete failed", {
        description: message,
      });
    } finally {
      setDeletingAdminId("");
    }
  }

  return (
    <div className="space-y-6">
      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Create Admin Profile</h3>
        <p className="text-sm text-muted-foreground">
          Use an existing Firebase Auth UID. Ensure the same account has role=admin custom claim.
        </p>

        <form className="admin-form-grid" onSubmit={onCreate}>
          <div className="xl:col-span-3">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Firebase UID
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.uid}
              onChange={(event) =>
                setCreateDraft((previous) => ({
                  ...previous,
                  uid: event.target.value,
                }))
              }
              placeholder="firebase-auth-uid"
              required
            />
          </div>
          <div className="xl:col-span-3">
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
              placeholder="Admin name"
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
              placeholder="admin@example.com"
              required
            />
          </div>
          <div className="xl:col-span-2">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Status
            </label>
            <select
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={createDraft.status}
              onChange={(event) =>
                setCreateDraft((previous) => ({
                  ...previous,
                  status: event.target.value as UserStatus,
                }))
              }
            >
              <option value="active">active</option>
              <option value="inactive">inactive</option>
            </select>
          </div>
          <div className="xl:col-span-12 mt-1">
            <button
              className="admin-button admin-button-primary"
              type="submit"
              disabled={creating}
            >
              {creating ? "Creating..." : "Create Admin Profile"}
            </button>
          </div>
        </form>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">Manage Admin Profiles</h3>
          <span className="admin-pill">
            {adminsQuery.data?.meta?.total ?? admins.length} admins
          </span>
        </div>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px]">
          <div>
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Search
            </label>
            <input
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name, email or uid"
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
                setStatusFilter(event.target.value as "" | UserStatus)
              }
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {admins.map((profile) => {
            const isEditing = editingAdminId === profile._id && editDraft;
            const isDeleting = deletingAdminId === profile._id;
            const isSelf = profile._id === currentAdminUid;

            return (
              <div key={profile._id} className="admin-subtle-card space-y-3">
                {!isEditing ? (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <strong className="text-base font-bold text-foreground">
                          {profile.name}
                        </strong>
                        <p className="truncate text-sm text-muted-foreground">
                          {profile.email}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          UID: {profile._id}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Created: {formatDateLabel(profile.createdAt)} | Updated: {formatDateLabel(profile.updatedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {isSelf ? <span className="admin-pill">current</span> : null}
                        <span className="admin-pill">{profile.status}</span>
                      </div>
                    </div>

                    <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
                      <button
                        className="admin-button w-full justify-center sm:w-auto"
                        type="button"
                        onClick={() => beginEdit(profile)}
                      >
                        Edit
                      </button>
                      <button
                        className="admin-button w-full justify-center sm:w-auto"
                        type="button"
                        onClick={async () => {
                          try {
                            await updateAdminProfileData(
                              profile._id,
                              {
                                status:
                                  profile.status === "active"
                                    ? "inactive"
                                    : "active",
                              },
                              accessToken,
                            );
                            toast.success("Status updated", {
                              description: `${profile.name} is now ${profile.status === "active" ? "inactive" : "active"}.`,
                            });
                            await refresh();
                          } catch (error) {
                            const message =
                              error instanceof Error
                                ? error.message
                                : "Failed to update admin status";
                            toast.error("Status update failed", {
                              description: message,
                            });
                          }
                        }}
                      >
                        {profile.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        className="admin-button w-full justify-center border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                        type="button"
                        disabled={isDeleting || isSelf}
                        onClick={() => {
                          void onDeleteAdmin(profile);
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
                                  status: event.target.value as UserStatus,
                                }
                              : previous,
                          )
                        }
                      >
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                      </select>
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

          {admins.length === 0 ? (
            <div className="rounded-md border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
              No admin profiles found for the current filter.
            </div>
          ) : null}
        </div>
      </AdminCard>
    </div>
  );
}
