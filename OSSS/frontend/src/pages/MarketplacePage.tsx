import { useNavigate } from "react-router";
import { z } from "zod";
import {
  GenericForm,
  SelectField,
  SubmitButton,
  TextField,
} from "@/components/forms";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

const searchSchema = z.object({
  query: z.string().optional(),
  condition: z.string().optional(),
});

type SearchFormValues = z.infer<typeof searchSchema>;

const initialValues: SearchFormValues = {
  query: "",
  condition: "",
};

const sampleItems = [
  {
    id: "1",
    title: "Desk lamp",
    price: "$18",
    condition: "Good",
    location: "Dhanmondi",
  },
  {
    id: "2",
    title: "Vintage chair",
    price: "$45",
    condition: "Fair",
    location: "Banani",
  },
  {
    id: "3",
    title: "Bluetooth speaker",
    price: "$30",
    condition: "Like new",
    location: "Gulshan",
  },
];

export function MarketplacePage() {
  const navigate = useNavigate();
  const onSubmit = (_values: SearchFormValues) => {};

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Marketplace</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Search for second-hand items available right now.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <GenericForm
            schema={searchSchema}
            initialValues={initialValues}
            onSubmit={onSubmit}
            className="grid gap-4 md:grid-cols-[2fr_1fr_auto] md:items-end"
          >
            <TextField
              name="query"
              label="Search"
              placeholder="Try desk lamp"
            />
            <SelectField
              name="condition"
              label="Condition"
              placeholder="All conditions"
              options={[
                { value: "new", label: "New" },
                { value: "like_new", label: "Like new" },
                { value: "good", label: "Good" },
                { value: "fair", label: "Fair" },
              ]}
            />
            <div className="md:pt-6">
              <SubmitButton label="Search listings" width="auto" />
            </div>
          </GenericForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Sell something today
          </CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Upload photos, describe your item, and connect with buyers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button type="button" onClick={() => navigate("/sell")}>
            Create a listing
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Latest listings
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {sampleItems.map((item) => (
            <Card key={item.id}>
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  {item.title}
                </CardTitle>
                <CardDescription className="text-sm text-gray-500">
                  {item.condition} | {item.location}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-3 h-32 rounded-md border border-gray-200 bg-gray-50" />
                <p className="text-base">{item.price}</p>
                <Button
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => navigate(`/products/${item.id}`)}
                >
                  View details
                </Button>
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
