import { FormEvent, useMemo, useState } from "react";
import { useQueryClient } from "@/lib/realtime-query-client";
import type { IUser, UserStatus } from "@repo/types";
import { toast } from "sonner";
import { AdminCard } from "@/components/admin/PageScaffold";
import { firebaseAuth } from "@/lib/firebase/client";
import { useAdminProfilesFirestoreQuery } from "@/features/content/shared/admin-firestore-queries";
import { copyText } from "@/features/content/shared/helpers";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import {
  createAdminProfileData,
  deleteAdminProfileData,
  updateAdminProfileData,
} from "@/features/users/services/admin-admin-data.service";

type AdminsManagementPanelProps = {
  accessToken: string;
};

type CreateAdminDraft = {
  name: string;
  email: string;
  password: string;
  status: UserStatus;
};

type EditAdminDraft = {
  name: string;
  email: string;
  password: string;
  status: UserStatus;
};

const EMPTY_CREATE_DRAFT: CreateAdminDraft = {
  name: "",
  email: "",
  password: "",
  status: "active",
};

const PASSWORD_CHARSET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

function generateStrongPassword(length = 12): string {
  const targetLength = Math.max(8, Math.min(15, length));
  const buffer = new Uint32Array(targetLength);
  crypto.getRandomValues(buffer);

  let password = "";

  for (const value of buffer) {
    password += PASSWORD_CHARSET[value % PASSWORD_CHARSET.length] ?? "A";
  }

  return password;
}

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
  const [autoCopyPassword, setAutoCopyPassword] = useState(true);
  const [creating, setCreating] = useState(false);

  const [editingAdminId, setEditingAdminId] = useState("");
  const [editDraft, setEditDraft] = useState<EditAdminDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingAdminId, setDeletingAdminId] = useState("");

  const currentAdminUid = firebaseAuth.currentUser?.uid ?? "";
  const debouncedSearch = useDebouncedValue(search, 260);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch.trim() || undefined,
      status: statusFilter || undefined,
      page: 1,
      limit: 100,
    }),
    [debouncedSearch, statusFilter],
  );

  const adminsQuery = useAdminProfilesFirestoreQuery(queryParams, {
    enabled: Boolean(accessToken),
  });

  const admins = adminsQuery.data?.data ?? [];
  const adminsErrorMessage =
    adminsQuery.isError && adminsQuery.error instanceof Error
      ? adminsQuery.error.message
      : "Unable to load admin profiles.";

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
      password: "",
      status: profile.status,
    });
  }

  function cancelEdit() {
    setEditingAdminId("");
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

    if (!/^[A-Za-z0-9]{8,15}$/.test(createDraft.password)) {
      toast.error("Invalid password", {
        description:
          "Password must be 8-15 chars and include only A-Z, a-z, 0-9.",
      });
      return;
    }

    try {
      setCreating(true);
      await createAdminProfileData(
        {
          name: createDraft.name.trim(),
          email: createDraft.email.trim().toLowerCase(),
          password: createDraft.password,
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

    if (editDraft.password && !/^[A-Za-z0-9]{8,15}$/.test(editDraft.password)) {
      toast.error("Invalid password", {
        description:
          "Password must be 8-15 chars and include only A-Z, a-z, 0-9.",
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
          password: editDraft.password || undefined,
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
        description:
          "You cannot delete your own admin profile from this panel.",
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

  async function onGeneratePassword() {
    const generated = generateStrongPassword(12);
    setCreateDraft((previous) => ({
      ...previous,
      password: generated,
    }));

    if (!autoCopyPassword) {
      return;
    }

    if (!(typeof navigator !== "undefined" && navigator.clipboard)) {
      toast.error("Clipboard unavailable", {
        description:
          "Password generated. Copy it manually from the password field.",
      });
      return;
    }

    try {
      await copyText(generated);
      toast.success("Password copied", {
        description: "Generated password has been copied to clipboard.",
      });
    } catch {
      toast.error("Copy failed", {
        description: "Password generated but clipboard write failed.",
      });
    }
  }

  async function onCopyPassword() {
    if (!createDraft.password) {
      return;
    }

    if (!(typeof navigator !== "undefined" && navigator.clipboard)) {
      toast.error("Clipboard unavailable", {
        description: "Copy is not supported in this browser context.",
      });
      return;
    }

    try {
      await copyText(createDraft.password);
      toast.success("Copied", {
        description: "Password copied to clipboard.",
      });
    } catch {
      toast.error("Copy failed", {
        description: "Could not copy password to clipboard.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <AdminCard className="space-y-3">
        <h3 className="text-lg font-bold text-foreground">Create Admin</h3>
        <p className="text-sm text-muted-foreground">
          Enter name + email + password and the system will create both the
          Firebase Auth account and admins collection profile.
        </p>

        <form className="admin-form-grid" onSubmit={onCreate}>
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
          <div className="xl:col-span-3">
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
          <div className="xl:col-span-3">
            <label className="mb-1 block text-sm font-semibold text-foreground">
              Password
            </label>
            <div className="flex gap-2">
              <input
                className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                value={createDraft.password}
                onChange={(event) =>
                  setCreateDraft((previous) => ({
                    ...previous,
                    password: event.target.value,
                  }))
                }
                type="text"
                inputMode="text"
                autoComplete="off"
                placeholder="8-15 letters/numbers"
                required
              />
              <button
                className="admin-button"
                type="button"
                onClick={() => {
                  void onCopyPassword();
                }}
                disabled={!createDraft.password}
              >
                Copy
              </button>
            </div>
          </div>
          <div className="xl:col-span-3">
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
          <div className="xl:col-span-9 mt-1 flex flex-wrap items-center gap-2">
            <button
              className="admin-button"
              type="button"
              onClick={() => {
                void onGeneratePassword();
              }}
            >
              Generate Strong Password
            </button>

            <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <input
                className="h-4 w-4 rounded-md border border-border"
                type="checkbox"
                checked={autoCopyPassword}
                onChange={(event) => setAutoCopyPassword(event.target.checked)}
              />
              Auto copy generated password
            </label>
          </div>
          <div className="xl:col-span-12 mt-1">
            <button
              className="admin-button admin-button-primary"
              type="submit"
              disabled={creating}
            >
              {creating ? "Creating..." : "Create Admin"}
            </button>
          </div>
        </form>
      </AdminCard>

      <AdminCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-foreground">
            Manage Admin Profiles
          </h3>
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
          {adminsQuery.isError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              Unable to load admin profiles. {adminsErrorMessage}
            </div>
          ) : (
            <>
              {admins.map((profile) => {
                const isEditing = editingAdminId === profile._id && editDraft;
                const isDeleting = deletingAdminId === profile._id;
                const isSelf = profile._id === currentAdminUid;

                return (
                  <div
                    key={profile._id}
                    className="admin-subtle-card space-y-3"
                  >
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
                              Created: {formatDateLabel(profile.createdAt)} |
                              Updated: {formatDateLabel(profile.updatedAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {isSelf ? (
                              <span className="admin-pill">current</span>
                            ) : null}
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
                            {profile.status === "active"
                              ? "Deactivate"
                              : "Activate"}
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
                            New Password
                          </label>
                          <input
                            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
                            type="text"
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
                            placeholder="Leave blank to keep"
                            autoComplete="off"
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
            </>
          )}
        </div>
      </AdminCard>
    </div>
  );
}
