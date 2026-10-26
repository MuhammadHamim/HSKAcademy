import { useNavigate, useParams } from "react-router";
import { z } from "zod";
import { GenericForm, SubmitButton, TextareaField } from "@/components/forms";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const commentSchema = z.object({
  comment: z.string().min(1, "Add a comment before posting."),
});

type CommentFormValues = z.infer<typeof commentSchema>;

const initialValues: CommentFormValues = {
  comment: "",
};

const sampleComments = [
  {
    id: "1",
    author: "Ayesha",
    message: "Is the chair still available?",
    date: "2 hours ago",
  },
  {
    id: "2",
    author: "Rafi",
    message: "Can you share pickup details?",
    date: "Yesterday",
  },
];

export function ProductDetailPage() {
  const navigate = useNavigate();
  const { productId } = useParams();
  const onSubmit = (_values: CommentFormValues) => {};

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Product details</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Listing ID: {productId}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
            <div className="space-y-3">
              <div className="h-56 rounded-md border border-gray-200 bg-gray-50" />
              <p className="text-sm text-gray-500">
                Condition: Fair | Location: Banani | Listed 3 days ago
              </p>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-xl font-semibold">Vintage chair</p>
                <p className="text-sm text-gray-500">Seller: Rafiul (active)</p>
              </div>
              <p className="text-2xl font-bold">$45</p>
              <p className="text-sm text-gray-500">
                Solid wood chair with minor scratches. Pickup preferred.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => navigate("/messages")}>
                  Message seller
                </Button>
                <Button variant="outline" type="button">
                  Save listing
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Comments</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Public questions and answers about this listing.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-3">
            {sampleComments.map((comment) => (
              <Card key={comment.id}>
                <CardContent className="space-y-1 pt-6">
                  <p className="text-sm font-medium text-gray-900">
                    {comment.author}
                  </p>
                  <p className="text-sm text-gray-500">{comment.message}</p>
                  <p className="text-xs text-gray-400">{comment.date}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <GenericForm
            schema={commentSchema}
            initialValues={initialValues}
            onSubmit={onSubmit}
            className="space-y-4"
          >
            <TextareaField name="comment" label="Leave a comment" rows={4} />
            <SubmitButton label="Post comment" width="auto" />
          </GenericForm>
        </CardContent>
      </Card>
    </div>
  );
}
