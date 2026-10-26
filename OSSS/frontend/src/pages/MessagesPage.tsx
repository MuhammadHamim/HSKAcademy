import { z } from "zod";
import { GenericForm, SubmitButton, TextareaField } from "@/components/forms";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const messageSchema = z.object({
  message: z.string().min(1, "Write a message before sending."),
});

type MessageFormValues = z.infer<typeof messageSchema>;

const initialValues: MessageFormValues = {
  message: "",
};

const threads = [
  {
    id: "1",
    name: "Ayesha",
    item: "Desk lamp",
    preview: "Can you do $15?",
    updated: "10m ago",
  },
  {
    id: "2",
    name: "Rafi",
    item: "Vintage chair",
    preview: "Pickup near Banani works.",
    updated: "2h ago",
  },
];

export function MessagesPage() {
  const onSubmit = (_values: MessageFormValues) => {};

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Messages</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Follow up with buyers and sellers.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_1.4fr]">
          <div className="space-y-3">
            {threads.map((thread) => (
              <Card key={thread.id}>
                <CardContent className="space-y-1 pt-6">
                  <p className="text-sm font-medium text-gray-900">
                    {thread.name}
                  </p>
                  <p className="text-xs text-gray-400">{thread.item}</p>
                  <p className="text-sm text-gray-500">{thread.preview}</p>
                  <p className="text-xs text-gray-400">{thread.updated}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg font-semibold">
                  Conversation
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-500">
                  Select a thread to view the conversation history.
                </p>
              </CardContent>
            </Card>
            <GenericForm
              schema={messageSchema}
              initialValues={initialValues}
              onSubmit={onSubmit}
              className="space-y-4"
            >
              <TextareaField name="message" label="New message" rows={4} />
              <SubmitButton label="Send message" width="auto" />
            </GenericForm>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
