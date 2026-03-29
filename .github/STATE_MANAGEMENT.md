# State Management Guide — RoyalAquatic Frontend

> **Stack**: Zustand (client state) + TanStack Query (server state)  
> Conventions derived from [State-Management-Demystified](https://github.com/Stack-Learner/State-Management-Demystified)

---

## Table of Contents

1. [Core Principle: Server State vs Client State](#1-core-principle-server-state-vs-client-state)
2. [TanStack Query — Server State](#2-tanstack-query--server-state)
3. [Zustand — Client State](#3-zustand--client-state)
4. [Folder Structure](#4-folder-structure)
5. [Complete Examples for Our App](#5-complete-examples-for-our-app)
6. [Rules & Best Practices](#6-rules--best-practices)

---

## 1. Core Principle: Server State vs Client State

| Concern                                             | Tool           | Examples in Our App                                          |
| --------------------------------------------------- | -------------- | ------------------------------------------------------------ |
| **Server state** — data fetched from API            | TanStack Query | Products, categories, orders, reviews, user profile          |
| **Client state** — UI-only or cross-component state | Zustand        | Auth tokens, cart (optimistic), sidebar open, theme, filters |

**Rule**: Never duplicate server data into Zustand. Let TanStack Query own it via its cache.

---

## 2. TanStack Query — Server State

### 2.1 Setup — QueryClient Provider

```tsx
// src/lib/query-client.ts
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 10, // 10 minutes (garbage collection)
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
```

```tsx
// src/main.tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query-client";

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>,
);
```

### 2.2 API Client — Single Fetch Wrapper

```ts
// src/lib/api-client.ts
const BASE_URL = import.meta.env.VITE_API_URL ?? "/api";

type RequestOptions = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
};

export async function apiClient<T>(
  endpoint: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, headers = {} } = options;

  const token = localStorage.getItem("accessToken");

  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.message ?? "Something went wrong");
  }

  return res.json();
}
```

### 2.3 Query Keys — Consistent & Type-safe

```ts
// src/lib/query-keys.ts
export const queryKeys = {
  products: {
    all: ["products"] as const,
    list: (filters?: Record<string, unknown>) =>
      ["products", "list", filters] as const,
    detail: (id: string) => ["products", "detail", id] as const,
  },
  categories: {
    all: ["categories"] as const,
    list: () => ["categories", "list"] as const,
    detail: (id: string) => ["categories", "detail", id] as const,
  },
  cart: {
    all: ["cart"] as const,
  },
  orders: {
    all: ["orders"] as const,
    list: (filters?: Record<string, unknown>) =>
      ["orders", "list", filters] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
  },
  wishlist: {
    all: ["wishlist"] as const,
  },
  reviews: {
    all: ["reviews"] as const,
    byProduct: (productId: string) =>
      ["reviews", "product", productId] as const,
  },
  user: {
    me: ["user", "me"] as const,
  },
} as const;
```

### 2.4 Custom Query Hooks — One Hook per API Concern

Each module gets its own hooks file. The hook encapsulates the query key, the fetcher, and any transformations.

```ts
// src/features/product/hooks/useProducts.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Product } from "../types";

type ProductListResponse = {
  success: boolean;
  data: Product[];
  meta: { total: number; page: number; limit: number };
};

export function useProducts(filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.products.list(filters),
    queryFn: () =>
      apiClient<ProductListResponse>("/products", {
        method: "GET",
      }),
  });
}
```

```ts
// src/features/product/hooks/useProduct.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Product } from "../types";

export function useProduct(id: string) {
  return useQuery({
    queryKey: queryKeys.products.detail(id),
    queryFn: () =>
      apiClient<{ success: boolean; data: Product }>(`/products/${id}`),
    enabled: !!id,
  });
}
```

### 2.5 Mutation Hooks — Create, Update, Delete

```ts
// src/features/product/hooks/useCreateProduct.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

type CreateProductInput = {
  name: string;
  description: string;
  price: number;
  category: string;
  stock: number;
  images: string[];
};

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateProductInput) =>
      apiClient("/products", { method: "POST", body: data }),
    onSuccess: () => {
      // Invalidate product list so it refetches
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
    },
  });
}
```

```ts
// src/features/cart/hooks/useAddToCart.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

type AddToCartInput = { product: string; quantity: number };

export function useAddToCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: AddToCartInput) =>
      apiClient("/cart/add", { method: "POST", body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.all });
    },
  });
}
```

### 2.6 Using Hooks in Components

```tsx
// src/features/product/components/ProductList.tsx
import { useProducts } from "../hooks/useProducts";

export function ProductList() {
  const { data, isLoading, isError, error } = useProducts();

  if (isLoading) return <div>Loading products...</div>;
  if (isError) return <div>Error: {error.message}</div>;

  return (
    <ul>
      {data?.data.map((product) => (
        <li key={product._id}>
          {product.name} — ${product.price}
        </li>
      ))}
    </ul>
  );
}
```

---

## 3. Zustand — Client State

Following the convention from State-Management-Demystified: **separate State types from Action types**, compose them, and use selectors.

### 3.1 Auth Store — with Persist + Immer

```ts
// src/stores/auth.store.ts
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";

// ---------- Types ----------
type AuthUser = {
  _id: string;
  email: string;
  name: string;
  role: string;
};

type AuthState = {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
};

type AuthActions = {
  login: (user: AuthUser, token: string) => void;
  logout: () => void;
  updateUser: (updates: Partial<AuthUser>) => void;
};

type AuthStore = AuthState & AuthActions;

// ---------- Store ----------
export const useAuthStore = create<AuthStore>()(
  persist(
    immer((set) => ({
      // State
      user: null,
      accessToken: null,
      isAuthenticated: false,

      // Actions
      login: (user, token) => {
        set((state) => {
          state.user = user;
          state.accessToken = token;
          state.isAuthenticated = true;
        });
        localStorage.setItem("accessToken", token);
      },

      logout: () => {
        set((state) => {
          state.user = null;
          state.accessToken = null;
          state.isAuthenticated = false;
        });
        localStorage.removeItem("accessToken");
      },

      updateUser: (updates) => {
        set((state) => {
          if (state.user) {
            Object.assign(state.user, updates);
          }
        });
      },
    })),
    {
      name: "auth-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
```

### 3.2 UI Store — Sidebar, Theme, Modals (No Persist)

```ts
// src/stores/ui.store.ts
import { create } from "zustand";

type UIState = {
  sidebarOpen: boolean;
  theme: "light" | "dark";
};

type UIActions = {
  toggleSidebar: () => void;
  setTheme: (theme: "light" | "dark") => void;
};

type UIStore = UIState & UIActions;

export const useUIStore = create<UIStore>((set) => ({
  sidebarOpen: false,
  theme: "light",

  toggleSidebar: () => {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }));
  },

  setTheme: (theme) => {
    set({ theme });
  },
}));
```

### 3.3 Filter Store — Product Filters

```ts
// src/stores/filter.store.ts
import { create } from "zustand";

type FilterState = {
  search: string;
  category: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  sortBy: string;
  page: number;
};

type FilterActions = {
  setSearch: (search: string) => void;
  setCategory: (category: string | null) => void;
  setPriceRange: (min: number | null, max: number | null) => void;
  setSortBy: (sortBy: string) => void;
  setPage: (page: number) => void;
  resetFilters: () => void;
};

type FilterStore = FilterState & FilterActions;

const initialFilters: FilterState = {
  search: "",
  category: null,
  minPrice: null,
  maxPrice: null,
  sortBy: "createdAt",
  page: 1,
};

export const useFilterStore = create<FilterStore>((set) => ({
  ...initialFilters,

  setSearch: (search) => set({ search, page: 1 }),
  setCategory: (category) => set({ category, page: 1 }),
  setPriceRange: (minPrice, maxPrice) => set({ minPrice, maxPrice, page: 1 }),
  setSortBy: (sortBy) => set({ sortBy }),
  setPage: (page) => set({ page }),
  resetFilters: () => set(initialFilters),
}));
```

### 3.4 Using Zustand with Selectors (Prevent Unnecessary Re-renders)

```tsx
// GOOD — subscribe to only what you need
const user = useAuthStore((state) => state.user);
const logout = useAuthStore((state) => state.logout);

// BAD — whole store subscription, re-renders on ANY change
const { user, logout } = useAuthStore();
```

### 3.5 Connecting Zustand Filters → TanStack Query

```tsx
// src/features/product/components/ProductPage.tsx
import { useProducts } from "../hooks/useProducts";
import { useFilterStore } from "@/stores/filter.store";

export function ProductPage() {
  // Read filters from Zustand
  const search = useFilterStore((s) => s.search);
  const category = useFilterStore((s) => s.category);
  const minPrice = useFilterStore((s) => s.minPrice);
  const maxPrice = useFilterStore((s) => s.maxPrice);
  const sortBy = useFilterStore((s) => s.sortBy);
  const page = useFilterStore((s) => s.page);

  // Pass filters to TanStack Query — the query key changes → auto refetch
  const { data, isLoading } = useProducts({
    search,
    category,
    minPrice,
    maxPrice,
    sortBy,
    page,
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div>
      <ProductFilters />
      <ul>
        {data?.data.map((p) => (
          <li key={p._id}>{p.name}</li>
        ))}
      </ul>
    </div>
  );
}
```

---

## 4. Folder Structure

```
src/
├── lib/
│   ├── api-client.ts          # Fetch wrapper with auth headers
│   ├── query-client.ts        # QueryClient singleton
│   ├── query-keys.ts          # Centralized query key factory
│   └── utils.ts               # cn() etc.
├── stores/                    # Zustand stores (client-only state)
│   ├── auth.store.ts
│   ├── ui.store.ts
│   └── filter.store.ts
├── features/                  # Feature-based modules
│   ├── product/
│   │   ├── types.ts           # Product, ProductListResponse
│   │   ├── hooks/
│   │   │   ├── useProducts.ts
│   │   │   ├── useProduct.ts
│   │   │   └── useCreateProduct.ts
│   │   └── components/
│   │       ├── ProductList.tsx
│   │       ├── ProductCard.tsx
│   │       └── ProductDetail.tsx
│   ├── cart/
│   │   ├── types.ts
│   │   ├── hooks/
│   │   │   ├── useCart.ts
│   │   │   ├── useAddToCart.ts
│   │   │   └── useRemoveFromCart.ts
│   │   └── components/
│   │       └── CartDrawer.tsx
│   ├── auth/
│   │   ├── types.ts
│   │   ├── hooks/
│   │   │   ├── useLogin.ts
│   │   │   └── useRegister.ts
│   │   └── components/
│   │       ├── LoginForm.tsx
│   │       └── RegisterForm.tsx
│   └── order/
│       ├── types.ts
│       ├── hooks/
│       │   ├── useOrders.ts
│       │   └── useCreateOrder.ts
│       └── components/
│           └── OrderList.tsx
```

---

## 5. Complete Examples for Our App

### 5.1 Auth — Login Mutation + Zustand Store

```ts
// src/features/auth/types.ts
export type AuthUser = {
  _id: string;
  email: string;
  name: string;
  role: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type AuthResponse = {
  success: boolean;
  data: {
    token: string;
    user: AuthUser;
  };
};
```

```ts
// src/features/auth/hooks/useLogin.ts
import { useMutation } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import type { LoginInput, AuthResponse } from "../types";

export function useLogin() {
  const login = useAuthStore((s) => s.login);

  return useMutation({
    mutationFn: (data: LoginInput) =>
      apiClient<AuthResponse>("/auth/login", { method: "POST", body: data }),
    onSuccess: (res) => {
      login(res.data.user, res.data.token);
    },
  });
}
```

```tsx
// src/features/auth/components/LoginForm.tsx
import { useLogin } from "../hooks/useLogin";

export function LoginForm() {
  const { mutate, isPending, isError, error } = useLogin();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    mutate({
      email: form.get("email") as string,
      password: form.get("password") as string,
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Password" required />
      <button type="submit" disabled={isPending}>
        {isPending ? "Logging in..." : "Login"}
      </button>
      {isError && <p>{error.message}</p>}
    </form>
  );
}
```

### 5.2 Cart — Full CRUD with TanStack Query

```ts
// src/features/cart/types.ts
export type CartItem = {
  product: string;
  quantity: number;
  price: number;
  name: string;
  image: string;
};

export type Cart = {
  _id: string;
  user: string;
  items: CartItem[];
  total: number;
};
```

```ts
// src/features/cart/hooks/useCart.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Cart } from "../types";

export function useCart() {
  return useQuery({
    queryKey: queryKeys.cart.all,
    queryFn: () => apiClient<{ success: boolean; data: Cart }>("/cart"),
  });
}
```

```ts
// src/features/cart/hooks/useAddToCart.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export function useAddToCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { product: string; quantity: number }) =>
      apiClient("/cart/add", { method: "POST", body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.all });
    },
  });
}
```

```ts
// src/features/cart/hooks/useRemoveFromCart.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export function useRemoveFromCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) =>
      apiClient("/cart/remove", {
        method: "POST",
        body: { product: productId },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.all });
    },
  });
}
```

### 5.3 Categories — Simple Query Hook

```ts
// src/features/category/hooks/useCategories.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Category } from "../types";

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories.list(),
    queryFn: () =>
      apiClient<{ success: boolean; data: Category[] }>("/categories"),
    staleTime: 1000 * 60 * 30, // Categories rarely change — 30 min
  });
}
```

### 5.4 Reviews — Query by Product + Create Mutation

```ts
// src/features/review/hooks/useProductReviews.ts
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

export function useProductReviews(productId: string) {
  return useQuery({
    queryKey: queryKeys.reviews.byProduct(productId),
    queryFn: () => apiClient(`/reviews?product=${productId}`),
    enabled: !!productId,
  });
}
```

```ts
// src/features/review/hooks/useCreateReview.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

type CreateReviewInput = {
  product: string;
  rating: number;
  comment: string;
};

export function useCreateReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateReviewInput) =>
      apiClient("/reviews", { method: "POST", body: data }),
    onSuccess: (_res, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.reviews.byProduct(variables.product),
      });
    },
  });
}
```

---

## 6. Rules & Best Practices

### When to use Zustand

- Auth state (user, token, isAuthenticated)
- UI state (sidebar, modals, theme)
- Filter/search state that drives query parameters
- Anything that does NOT come from the API

### When to use TanStack Query

- Any data fetched from the backend API
- CRUD operations via mutations
- Cache invalidation after mutations

### Selectors — Always Use Them

```ts
// Pick individual fields — component only re-renders when THAT field changes
const user = useAuthStore((state) => state.user);
```

### Naming Conventions

| Item              | Pattern                            | Example                                |
| ----------------- | ---------------------------------- | -------------------------------------- |
| Query hook        | `use{Resource}s` / `use{Resource}` | `useProducts()`, `useProduct(id)`      |
| Mutation hook     | `use{Action}{Resource}`            | `useCreateProduct()`, `useAddToCart()` |
| Zustand store     | `use{Domain}Store`                 | `useAuthStore`, `useUIStore`           |
| Query key factory | `queryKeys.{resource}.{scope}`     | `queryKeys.products.list(filters)`     |
| Store file        | `{domain}.store.ts`                | `auth.store.ts`                        |
| Hook file         | `use{Name}.ts`                     | `useProducts.ts`                       |

### Middleware Usage (Zustand)

- **immer** — Use when store has nested objects (auth user, cart items). Allows mutable-style updates.
- **persist** — Use for state that must survive page refresh (auth, settings). Always use `partialize` to avoid persisting actions.
- No middleware needed for simple flat stores (UI, filters).

### Cache Invalidation Pattern

```
mutate → onSuccess → invalidateQueries → auto refetch → UI updates
```

Always invalidate at the broadest reasonable scope:

```ts
// Invalidate ALL product queries after creating one
queryClient.invalidateQueries({ queryKey: queryKeys.products.all });
```
