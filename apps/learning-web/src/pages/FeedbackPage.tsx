import { Link, useSearchParams } from "react-router";
import { MessageSquarePlus } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LearnerFeedbackHistory } from "@/features/feedback/components/LearnerFeedbackHistory";
import { isLearnerFeedbackUnread } from "@/features/feedback/services/firestore-feedback.service";
import { useLearnerFeedbackStore } from "@/features/feedback/stores/learner-feedback.store";
import { SupportMessagesPanel } from "@/features/support/components/SupportMessagesPanel";
import { useSupportInboxStore } from "@/features/support/stores/support-inbox.store";
import { requestLearnerFeedbackOpen } from "@/features/feedback/components/feedback-modal-events";

type FeedbackTab = "feedback" | "messages";

function parseActiveTab(value: string | null): FeedbackTab {
  return value === "messages" ? "messages" : "feedback";
}

export default function FeedbackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseActiveTab(searchParams.get("tab"));
  const unreadSupportCount = useSupportInboxStore((state) => state.unreadCount);
  const feedbackItems = useLearnerFeedbackStore((state) => state.items);
  const unreadFeedbackCount = feedbackItems.filter(
    isLearnerFeedbackUnread,
  ).length;

  function onTabChange(value: string) {
    const nextParams = new URLSearchParams(searchParams);

    if (value === "messages") {
      nextParams.set("tab", "messages");
    } else {
      nextParams.delete("tab");
    }

    setSearchParams(nextParams, { replace: true });
  }

  return (
    <div className="grid gap-5" data-motion-item>
      <Tabs
        value={activeTab}
        onValueChange={onTabChange}
        className="grid gap-5"
      >
        <header className="rounded-md border border-stone-200/80 bg-white/90 p-5 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/80 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-red-600 dark:text-red-400">
                Support inbox
              </p>
              <h1 className="mt-2 text-3xl font-black tracking-tight text-stone-900 dark:text-slate-100">
                Feedback & messages
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600 dark:text-slate-300">
                Follow up on your reports, read updates from the team, and chat
                directly with support. Direct messages arrive here instantly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={requestLearnerFeedbackOpen}
                className="inline-flex h-9 items-center gap-2 rounded-md bg-red-600 px-3 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                <MessageSquarePlus size={15} />Send feedback
              </button>
              <Link
                to="/"
                className="inline-flex h-9 items-center rounded-md border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-700 hover:border-red-200 hover:text-red-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-red-400/60 dark:hover:text-red-300"
              >
                Back to learning
              </Link>
            </div>
          </div>

          <TabsList className="mt-5">
            <TabsTrigger value="feedback" className="gap-2">
              My feedback
              {unreadFeedbackCount > 0 ? (
                <span className="grid min-w-4 place-items-center rounded-md bg-red-600 px-1 text-[10px] font-black text-white">
                  {unreadFeedbackCount > 9 ? "9+" : unreadFeedbackCount}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="messages" className="gap-2">
              Messages
              {unreadSupportCount > 0 ? (
                <span className="grid min-w-4 place-items-center rounded-md bg-red-600 px-1 text-[10px] font-black text-white">
                  {unreadSupportCount > 9 ? "9+" : unreadSupportCount}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </header>

        <TabsContent value="feedback" className="mt-0">
          <LearnerFeedbackHistory active={activeTab === "feedback"} />
        </TabsContent>

        <TabsContent value="messages" className="mt-0">
          <SupportMessagesPanel active={activeTab === "messages"} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
