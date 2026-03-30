type TMongoErrorLike = {
  message?: unknown;
  errorResponse?: {
    errmsg?: unknown;
  };
};

const STORAGE_QUOTA_PATTERN =
  /over your space quota|space quota|storage quota/i;

const hasStorageQuotaText = (value: unknown): boolean => {
  return typeof value === "string" && STORAGE_QUOTA_PATTERN.test(value);
};

export const isMongoStorageQuotaError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") {
    return false;
  }

  const mongoError = error as TMongoErrorLike;

  return (
    hasStorageQuotaText(mongoError.message) ||
    hasStorageQuotaText(mongoError.errorResponse?.errmsg)
  );
};
