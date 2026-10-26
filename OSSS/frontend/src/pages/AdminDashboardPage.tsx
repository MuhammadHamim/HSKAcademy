import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Admin dashboard</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Manage users and listings from one place.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button variant="outline">Review listings</Button>
          <Button variant="outline">Manage users</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Pending admin approvals
          </CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Approve or reject new admin requests.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {["Sarah", "Nayeem"].map((name) => (
            <Card key={name}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                <div>
                  <p className="text-sm font-medium text-gray-900">{name}</p>
                  <p className="text-xs text-gray-400">Requested 2 hours ago</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button">Approve</Button>
                  <Button type="button" variant="outline">
                    Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Listings moderation
          </CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Update, archive, or remove listings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {["Desk lamp", "Bluetooth speaker"].map((title) => (
            <Card key={title}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
                <div>
                  <p className="text-sm font-medium text-gray-900">{title}</p>
                  <p className="text-xs text-gray-400">Active listing</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline">
                    Edit
                  </Button>
                  <Button type="button" variant="secondary">
                    Remove
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-semibold">
            Moderation queue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500">
            Pending approvals will show up here.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
