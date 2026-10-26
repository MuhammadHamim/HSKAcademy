export type UserRole = "user" | "admin";

export type UserProfile = {
  id: string;
  email: string;
  displayName?: string | null;
  role: UserRole;
};

export type Product = {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  condition: string;
  status: string;
  imageUrls: string[];
  sellerId: string;
  createdAt: string;
};

export type Comment = {
  id: string;
  body: string;
  productId: string;
  authorId: string;
  createdAt: string;
};

export type Message = {
  id: string;
  senderId: string;
  receiverId: string;
  productId?: string | null;
  body: string;
  createdAt: string;
  readAt?: string | null;
};
