import { useNavigate } from "react-router";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui";

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl font-bold">Page not found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-gray-500">
            The page you are looking for does not exist.
          </p>
          <Button type="button" onClick={() => navigate("/")}>
            Return to marketplace
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
