import { Navigate, useSearchParams } from "react-router";

export default function FirebaseAuthActionPage() {
  const [params] = useSearchParams();
  const mode = params.get("mode") ?? "";
  const targetPath =
    mode === "resetPassword" ? "/login/reset-password" : "/login";
  const query = params.toString();

  return (
    <Navigate to={query ? `${targetPath}?${query}` : targetPath} replace />
  );
}
