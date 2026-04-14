import { useState } from "react";
import { PageScaffold } from "@/components/admin/PageScaffold";
import { AdminsManagementPanel } from "@/features/users/components/AdminsManagementPanel";
import { LearnersManagementPanel } from "@/features/users/components/LearnersManagementPanel";

type UsersManagerProps = {
  accessToken: string;
};

type UsersTab = "learners" | "admins";

export function UsersManager({ accessToken }: UsersManagerProps) {
  const [activeTab, setActiveTab] = useState<UsersTab>("learners");

  return (
    <PageScaffold
      title="Users & Admins"
      description="Manage learner profiles and admin access records from one place."
      actions={
        <div className="flex items-center gap-2">
          <button
            className={[
              "admin-button",
              activeTab === "learners" ? "admin-button-primary" : "",
            ].join(" ")}
            type="button"
            onClick={() => setActiveTab("learners")}
          >
            Learners
          </button>
          <button
            className={[
              "admin-button",
              activeTab === "admins" ? "admin-button-primary" : "",
            ].join(" ")}
            type="button"
            onClick={() => setActiveTab("admins")}
          >
            Admins
          </button>
        </div>
      }
    >
      {activeTab === "learners" ? (
        <LearnersManagementPanel accessToken={accessToken} />
      ) : (
        <AdminsManagementPanel accessToken={accessToken} />
      )}
    </PageScaffold>
  );
}
