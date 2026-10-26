import { useState } from "react";
import { z } from "zod";
import {
  CheckboxField,
  FileField,
  GenericForm,
  NumberField,
  SelectField,
  SubmitButton,
  TextField,
  TextareaField,
} from "@/components/forms";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const listingSchema = z.object({
  title: z.string().min(3, "Enter a title for your listing."),
  price: z.coerce.number().min(1, "Enter a price greater than zero."),
  condition: z.string().min(1, "Select a condition."),
  description: z.string().min(10, "Add a short description."),
  location: z.string().min(2, "Add a pickup location."),
  image: z.any().optional(),
  confirmUsed: z.boolean().refine((value) => value === true, {
    message: "Confirm the item is second-hand.",
  }),
});

type ListingFormValues = z.infer<typeof listingSchema>;

const initialValues: ListingFormValues = {
  title: "",
  price: 0,
  condition: "",
  description: "",
  location: "",
  image: undefined,
  confirmUsed: false,
};

export function CreateListingPage() {
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = (_values: ListingFormValues) => {
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Listing created</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Your listing is now visible to buyers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button">View listing</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Create a listing</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Add details about the item you want to sell.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GenericForm
            schema={listingSchema}
            initialValues={initialValues}
            onSubmit={onSubmit}
            className="space-y-4"
          >
            <TextField name="title" label="Title" required />
            <div className="grid gap-4 md:grid-cols-2">
              <NumberField name="price" label="Price" required min={1} />
              <SelectField
                name="condition"
                label="Condition"
                placeholder="Select condition"
                required
                options={[
                  { value: "new", label: "New" },
                  { value: "like_new", label: "Like new" },
                  { value: "good", label: "Good" },
                  { value: "fair", label: "Fair" },
                  { value: "poor", label: "Poor" },
                ]}
              />
            </div>
            <TextField name="location" label="Pickup location" required />
            <TextareaField
              name="description"
              label="Description"
              rows={5}
              required
            />
            <FileField
              name="image"
              label="Upload photo"
              description="JPEG or PNG recommended."
              accept="image/*"
            />
            <CheckboxField
              name="confirmUsed"
              label="I confirm this item is second-hand."
            />
            <SubmitButton label="Publish listing" />
          </GenericForm>
        </CardContent>
      </Card>
    </div>
  );
}
