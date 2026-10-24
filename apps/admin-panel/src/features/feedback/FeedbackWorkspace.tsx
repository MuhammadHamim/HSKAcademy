import { useSearchParams } from "react-router";
import { PageScaffold } from "@/components/admin/PageScaffold";
import { FeedbackManager } from "@/features/feedback/FeedbackManager";
import { SupportMessagesManager } from "@/features/support/components/SupportMessagesManager";

type FeedbackWorkspaceProps = {
  accessToken: string;
};

type FeedbackTab = "feedback" | "messages";

export function FeedbackWorkspace({ accessToken }: FeedbackWorkspaceProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: FeedbackTab =
    searchParams.get("tab") === "messages" ? "messages" : "feedback";

  function setTab(tab: FeedbackTab) {
    const nextParams = new URLSearchParams(searchParams);

    if (tab === "messages") {
      nextParams.set("tab", "messages");
    } else {
      nextParams.delete("tab");
    }

    setSearchParams(nextParams, { replace: true });
  }

  return (
    <PageScaffold
      title="Feedback"
      description="Review learner feedback and hold private, realtime support conversations with learners."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={[
              "admin-button",
              activeTab === "feedback" ? "admin-button-primary" : "",
            ].join(" ")}
            onClick={() => setTab("feedback")}
          >
            Learner Feedback
          </button>
          <button
            type="button"
            className={[
              "admin-button",
              activeTab === "messages" ? "admin-button-primary" : "",
            ].join(" ")}
            onClick={() => setTab("messages")}
          >
            Direct Messages
          </button>
        </div>
      }
    >
      {activeTab === "feedback" ? (
        <FeedbackManager accessToken={accessToken} embedded />
      ) : (
        <SupportMessagesManager />
      )}
    </PageScaffold>
  );
}
