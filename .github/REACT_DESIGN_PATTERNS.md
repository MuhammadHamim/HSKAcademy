# React Design Patterns Guide — RoyalAquatic Frontend

> Conventions derived from [react-design-patterns](https://github.com/Stack-Learner/react-design-patterns) (Lectures 1–5)  
> Applied to our ecommerce app with real examples.

---

## Table of Contents

1. [Single Responsibility Principle (SRP)](#1-single-responsibility-principle-srp)
2. [Separation of Concerns (SOC)](#2-separation-of-concerns-soc)
3. [Custom Hooks — Extract Logic from Components](#3-custom-hooks--extract-logic-from-components)
4. [Higher-Order Components (HOC)](#4-higher-order-components-hoc)
5. [Render Props / Children as Function](#5-render-props--children-as-function)
6. [Compound Component Pattern (CCP)](#6-compound-component-pattern-ccp)
7. [Function as Child / Prop Pattern (FACP)](#7-function-as-child--prop-pattern-facp)
8. [Controlled & Presentational Components (CPP)](#8-controlled--presentational-components-cpp)
9. [Dependency Injection via Context (Provider Pattern)](#9-dependency-injection-via-context-provider-pattern)
10. [Hook Factory Pattern](#10-hook-factory-pattern)
11. [Error Boundaries & Effect Cleanup](#11-error-boundaries--effect-cleanup)
12. [Component Structure Rules](#12-component-structure-rules)
13. [Folder Structure](#13-folder-structure)

---

## 1. Single Responsibility Principle (SRP)

**Rule**: Every component should do ONE thing. If it fetches data AND renders UI AND handles user input — split it.

### Bad — One Component Doing Everything

```tsx
// DON'T do this
function ProductPage() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then(setProducts)
      .finally(() => setLoading(false));
  }, []);

  const filtered = products.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <input value={search} onChange={(e) => setSearch(e.target.value)} />
      <ul>
        {filtered.map((p) => (
          <li key={p._id}>
            {p.name} - ${p.price}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### Good — SRP Applied

```tsx
// SearchBar only handles search input
function ProductSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const [query, setQuery] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(query);
      }}
    >
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search products..."
      />
      <button type="submit">Search</button>
    </form>
  );
}

// ProductList only renders a list
function ProductList({ products }: { products: Product[] }) {
  return (
    <ul>
      {products.map((p) => (
        <li key={p._id}>
          {p.name} — ${p.price}
        </li>
      ))}
    </ul>
  );
}

// Page composes them
function ProductPage() {
  const { data, isLoading } = useProducts();
  const [search, setSearch] = useState("");

  const filtered =
    data?.data.filter((p) =>
      p.name.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];

  if (isLoading) return <div>Loading...</div>;

  return (
    <div>
      <ProductSearch onSearch={setSearch} />
      <ProductList products={filtered} />
    </div>
  );
}
```

---

## 2. Separation of Concerns (SOC)

**Rule**: Separate data fetching, business logic, and presentation into different layers.

| Layer         | Responsibility               | Location                             |
| ------------- | ---------------------------- | ------------------------------------ |
| **Hook**      | Data fetching + server state | `features/{module}/hooks/`           |
| **Store**     | Client state                 | `stores/`                            |
| **Component** | Rendering UI                 | `features/{module}/components/`      |
| **Util**      | Pure logic / formatting      | `lib/` or `features/{module}/utils/` |

### Example — Product Detail Page

```ts
// Hook — data fetching
// src/features/product/hooks/useProduct.ts
export function useProduct(id: string) {
  return useQuery({
    queryKey: queryKeys.products.detail(id),
    queryFn: () => apiClient<{ data: Product }>(`/products/${id}`),
    enabled: !!id,
  });
}
```

```ts
// Util — price formatting
// src/features/product/utils/format-price.ts
export function formatPrice(price: number, salePrice?: number) {
  if (salePrice && salePrice < price) {
    return { original: `$${price}`, sale: `$${salePrice}`, hasDiscount: true };
  }
  return { original: `$${price}`, sale: null, hasDiscount: false };
}
```

```tsx
// Component — only rendering
// src/features/product/components/ProductDetail.tsx
import { useProduct } from "../hooks/useProduct";
import { formatPrice } from "../utils/format-price";

export function ProductDetail({ productId }: { productId: string }) {
  const { data, isLoading, isError } = useProduct(productId);

  if (isLoading) return <div>Loading...</div>;
  if (isError) return <div>Product not found</div>;

  const product = data!.data;
  const price = formatPrice(product.price, product.salePrice);

  return (
    <div>
      <h1>{product.name}</h1>
      <p>{product.description}</p>
      {price.hasDiscount ? (
        <p>
          <del>{price.original}</del> <strong>{price.sale}</strong>
        </p>
      ) : (
        <p>{price.original}</p>
      )}
    </div>
  );
}
```

---

## 3. Custom Hooks — Extract Logic from Components

**Rule**: If a component has more than ~5 lines of non-JSX logic, extract it into a custom hook.

### useDebounce — For Search Inputs

```ts
// src/hooks/useDebounce.ts
import { useEffect, useState } from "react";

export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
```

```tsx
// Usage in ProductSearch
function ProductSearch() {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebounce(query, 300);
  const setSearch = useFilterStore((s) => s.setSearch);

  useEffect(() => {
    setSearch(debouncedQuery);
  }, [debouncedQuery, setSearch]);

  return (
    <input
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      placeholder="Search products..."
    />
  );
}
```

### useClickOutside — For Dropdowns / Modals

```ts
// src/hooks/useClickOutside.ts
import { useEffect, useRef } from "react";

export function useClickOutside<T extends HTMLElement>(handler: () => void) {
  const ref = useRef<T>(null);

  useEffect(() => {
    function listener(event: MouseEvent) {
      if (!ref.current || ref.current.contains(event.target as Node)) return;
      handler();
    }
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [handler]);

  return ref;
}
```

```tsx
// Usage in CartDropdown
function CartDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false));

  return (
    <div>
      <button onClick={() => setOpen((o) => !o)}>Cart</button>
      {open && (
        <div ref={ref}>
          <CartItems />
        </div>
      )}
    </div>
  );
}
```

---

## 4. Higher-Order Components (HOC)

**Rule**: Use sparingly. Prefer custom hooks for most logic sharing. Use HOCs when you need to wrap a component with loading/auth/error handling across many pages.

### withAuth — Protect Routes

```tsx
// src/hoc/withAuth.tsx
import { useAuthStore } from "@/stores/auth.store";
import { Navigate } from "react-router";

export function withAuth<P extends object>(
  WrappedComponent: React.ComponentType<P>,
) {
  return function AuthenticatedComponent(props: P) {
    const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

    if (!isAuthenticated) {
      return <Navigate to="/login" replace />;
    }

    return <WrappedComponent {...props} />;
  };
}
```

```tsx
// Usage
const ProtectedDashboard = withAuth(Dashboard);
// In router: <Route path="/dashboard" element={<ProtectedDashboard />} />
```

### withLoading — Add Loading State

```tsx
// src/hoc/withLoading.tsx
export function withLoading<P extends object>(
  WrappedComponent: React.ComponentType<P>,
) {
  return function WithLoadingComponent(props: P & { loading: boolean }) {
    const { loading, ...rest } = props;
    if (loading) return <div>Loading...</div>;
    return <WrappedComponent {...(rest as P)} />;
  };
}
```

---

## 5. Render Props / Children as Function

**Rule**: Use when you need to share stateful logic and the parent needs to control the rendering.

### Toggle — Reusable Boolean State

```tsx
// src/components/Toggle.tsx
type ToggleProps = {
  children: (on: boolean, toggle: () => void) => React.ReactNode;
};

function Toggle({ children }: ToggleProps) {
  const [on, setOn] = useState(false);
  return <>{children(on, () => setOn((o) => !o))}</>;
}
```

```tsx
// Usage — Theme toggle
<Toggle>
  {(isDark, toggle) => (
    <button onClick={toggle}>{isDark ? "🌙 Dark" : "☀ Light"}</button>
  )}
</Toggle>
```

### ListFilter — Generic Filtering

```tsx
// src/components/ListFilter.tsx
function ListFilter<T>({
  items,
  filterFn,
  children,
}: {
  items: T[];
  filterFn: (item: T, query: string) => boolean;
  children: (
    filtered: T[],
    query: string,
    setQuery: (q: string) => void,
  ) => React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const filtered = items.filter((item) => filterFn(item, query));
  return <>{children(filtered, query, setQuery)}</>;
}
```

```tsx
// Usage — Filter categories
<ListFilter
  items={categories}
  filterFn={(cat, q) => cat.name.toLowerCase().includes(q.toLowerCase())}
>
  {(filtered, query, setQuery) => (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      {filtered.map((c) => (
        <div key={c._id}>{c.name}</div>
      ))}
    </div>
  )}
</ListFilter>
```

---

## 6. Compound Component Pattern (CCP)

**Rule**: Use when building UI components that must work together (Accordion, Tabs, Dropdown).

### Accordion

```tsx
// src/components/ui/accordion.tsx
import { createContext, useContext, useState } from "react";

type AccordionContextType = {
  openItem: string | null;
  toggle: (id: string) => void;
};

const AccordionContext = createContext<AccordionContextType | null>(null);

function useAccordion() {
  const ctx = useContext(AccordionContext);
  if (!ctx)
    throw new Error("Accordion components must be used within Accordion");
  return ctx;
}

function Accordion({ children }: { children: React.ReactNode }) {
  const [openItem, setOpenItem] = useState<string | null>(null);
  const toggle = (id: string) =>
    setOpenItem((prev) => (prev === id ? null : id));

  return (
    <AccordionContext.Provider value={{ openItem, toggle }}>
      <div>{children}</div>
    </AccordionContext.Provider>
  );
}

function AccordionItem({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  const { openItem, toggle } = useAccordion();
  const isOpen = openItem === id;

  return (
    <div>
      <button onClick={() => toggle(id)}>{title}</button>
      {isOpen && <div>{children}</div>}
    </div>
  );
}

Accordion.Item = AccordionItem;

export { Accordion };
```

```tsx
// Usage in ProductFAQ
<Accordion>
  <Accordion.Item id="shipping" title="Shipping Info">
    <p>We ship within 3-5 business days.</p>
  </Accordion.Item>
  <Accordion.Item id="returns" title="Return Policy">
    <p>30-day return policy on all items.</p>
  </Accordion.Item>
</Accordion>
```

### Tabs

```tsx
// src/components/ui/tabs.tsx
import { createContext, useContext, useState } from "react";

type TabsContextType = {
  active: string;
  setActive: (id: string) => void;
};

const TabsContext = createContext<TabsContextType | null>(null);

function useTabs() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("Tab components must be used within Tabs");
  return ctx;
}

function Tabs({
  defaultTab,
  children,
}: {
  defaultTab: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(defaultTab);

  return (
    <TabsContext.Provider value={{ active, setActive }}>
      <div>{children}</div>
    </TabsContext.Provider>
  );
}

function TabList({ children }: { children: React.ReactNode }) {
  return <div style={{ display: "flex", gap: 8 }}>{children}</div>;
}

function Tab({ id, children }: { id: string; children: React.ReactNode }) {
  const { active, setActive } = useTabs();
  return (
    <button
      onClick={() => setActive(id)}
      style={{ fontWeight: active === id ? "bold" : "normal" }}
    >
      {children}
    </button>
  );
}

function TabPanel({ id, children }: { id: string; children: React.ReactNode }) {
  const { active } = useTabs();
  if (active !== id) return null;
  return <div>{children}</div>;
}

Tabs.List = TabList;
Tabs.Tab = Tab;
Tabs.Panel = TabPanel;

export { Tabs };
```

```tsx
// Usage in ProductDetail — Description / Reviews / Q&A tabs
<Tabs defaultTab="description">
  <Tabs.List>
    <Tabs.Tab id="description">Description</Tabs.Tab>
    <Tabs.Tab id="reviews">Reviews</Tabs.Tab>
    <Tabs.Tab id="questions">Q&A</Tabs.Tab>
  </Tabs.List>
  <Tabs.Panel id="description">
    <ProductDescription product={product} />
  </Tabs.Panel>
  <Tabs.Panel id="reviews">
    <ProductReviews productId={product._id} />
  </Tabs.Panel>
  <Tabs.Panel id="questions">
    <ProductQuestions productId={product._id} />
  </Tabs.Panel>
</Tabs>
```

---

## 7. Function as Child / Prop Pattern (FACP)

**Rule**: Use when a component controls logic but the parent decides what to render.

### FeatureFlag — Conditional Rendering

```tsx
// src/components/FeatureFlag.tsx
type FeatureFlagProps = {
  enabled: boolean;
  children: React.ReactNode;
};

export function FeatureFlag({ enabled, children }: FeatureFlagProps) {
  if (!enabled) return null;
  return <>{children}</>;
}
```

```tsx
// Usage
<FeatureFlag enabled={siteSettings.enableWishlist}>
  <WishlistButton productId={product._id} />
</FeatureFlag>
```

### ABTesting — Variant Rendering

```tsx
// src/components/ABTesting.tsx
type ABTestingProps = {
  variantA: React.ReactNode;
  variantB: React.ReactNode;
};

export function ABTesting({ variantA, variantB }: ABTestingProps) {
  const [variant] = useState(() => (Math.random() > 0.5 ? "A" : "B"));
  return <>{variant === "A" ? variantA : variantB}</>;
}
```

```tsx
// Usage — Test different checkout button styles
<ABTesting
  variantA={<button className="bg-blue-600">Checkout</button>}
  variantB={<button className="bg-green-600">Buy Now</button>}
/>
```

---

## 8. Controlled & Presentational Components (CPP)

**Rule**: Separate "smart" (connected to data) from "dumb" (pure UI) components.

### Presentational — Only Props In, JSX Out

```tsx
// src/features/product/components/ProductCard.tsx
type ProductCardProps = {
  name: string;
  price: number;
  image: string;
  onAddToCart: () => void;
};

export function ProductCard({
  name,
  price,
  image,
  onAddToCart,
}: ProductCardProps) {
  return (
    <div className="border rounded p-4">
      <img src={image} alt={name} className="w-full h-48 object-cover" />
      <h3>{name}</h3>
      <p>${price}</p>
      <button onClick={onAddToCart}>Add to Cart</button>
    </div>
  );
}
```

### Container — Connects Data to Presentational

```tsx
// src/features/product/components/ProductCardContainer.tsx
import { ProductCard } from "./ProductCard";
import { useAddToCart } from "@/features/cart/hooks/useAddToCart";
import type { Product } from "../types";

export function ProductCardContainer({ product }: { product: Product }) {
  const { mutate: addToCart } = useAddToCart();

  return (
    <ProductCard
      name={product.name}
      price={product.salePrice ?? product.price}
      image={product.images[0]}
      onAddToCart={() => addToCart({ product: product._id, quantity: 1 })}
    />
  );
}
```

---

## 9. Dependency Injection via Context (Provider Pattern)

**Rule**: Use when you need to inject services (API clients, loggers) that can be swapped for testing.

```tsx
// src/providers/ServiceProvider.tsx
import { createContext, useContext } from "react";
import { apiClient } from "@/lib/api-client";

type Services = {
  api: typeof apiClient;
};

const ServiceContext = createContext<Services | null>(null);

export function ServiceProvider({ children }: { children: React.ReactNode }) {
  const services: Services = { api: apiClient };

  return (
    <ServiceContext.Provider value={services}>
      {children}
    </ServiceContext.Provider>
  );
}

export function useServices() {
  const ctx = useContext(ServiceContext);
  if (!ctx) throw new Error("useServices must be inside ServiceProvider");
  return ctx;
}
```

```tsx
// Usage — in tests you can wrap with a mock ServiceProvider
<ServiceProvider>
  <App />
</ServiceProvider>
```

---

## 10. Hook Factory Pattern

**Rule**: When you have repetitive hook patterns, create a factory function that generates hooks.

### createResourceHook — Generic CRUD Hook Factory

```ts
// src/lib/createResourceHook.ts
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export function createResourceHooks<T>(resourceName: string, basePath: string) {
  const keys = {
    all: [resourceName] as const,
    list: (filters?: Record<string, unknown>) =>
      [resourceName, "list", filters] as const,
    detail: (id: string) => [resourceName, "detail", id] as const,
  };

  function useList(filters?: Record<string, unknown>) {
    return useQuery({
      queryKey: keys.list(filters),
      queryFn: () => apiClient<{ data: T[] }>(basePath),
    });
  }

  function useDetail(id: string) {
    return useQuery({
      queryKey: keys.detail(id),
      queryFn: () => apiClient<{ data: T }>(`${basePath}/${id}`),
      enabled: !!id,
    });
  }

  function useCreate() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (data: Partial<T>) =>
        apiClient(basePath, { method: "POST", body: data }),
      onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
    });
  }

  function useUpdate() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: ({ id, data }: { id: string; data: Partial<T> }) =>
        apiClient(`${basePath}/${id}`, { method: "PUT", body: data }),
      onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
    });
  }

  function useDelete() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (id: string) =>
        apiClient(`${basePath}/${id}`, { method: "DELETE" }),
      onSuccess: () => qc.invalidateQueries({ queryKey: keys.all }),
    });
  }

  return { useList, useDetail, useCreate, useUpdate, useDelete, keys };
}
```

```ts
// Usage — generate all hooks for a resource in one line
// src/features/product/hooks/index.ts
import { createResourceHooks } from "@/lib/createResourceHook";
import type { Product } from "../types";

export const {
  useList: useProducts,
  useDetail: useProduct,
  useCreate: useCreateProduct,
  useUpdate: useUpdateProduct,
  useDelete: useDeleteProduct,
} = createResourceHooks<Product>("products", "/products");
```

---

## 11. Error Boundaries & Effect Cleanup

### ErrorBoundary — Catch Rendering Errors

```tsx
// src/components/ErrorBoundary.tsx
import React from "react";

type Props = {
  children: React.ReactNode;
  fallback: React.ReactNode;
};

type State = { hasError: boolean };

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}
```

```tsx
// Usage — wrap each feature section
<ErrorBoundary fallback={<div>Something went wrong loading products.</div>}>
  <ProductList />
</ErrorBoundary>
```

### Effect Cleanup — Always Clean Up Subscriptions

```tsx
// GOOD — cleanup prevents memory leaks and race conditions
useEffect(() => {
  let ignore = false;

  fetchProducts().then((data) => {
    if (!ignore) setProducts(data);
  });

  return () => {
    ignore = true;
  };
}, []);

// GOOD — cleanup interval
useEffect(() => {
  const id = setInterval(() => refetch(), 30000);
  return () => clearInterval(id);
}, [refetch]);
```

---

## 12. Component Structure Rules

### File Naming

| Type      | Convention                          | Example           |
| --------- | ----------------------------------- | ----------------- |
| Component | PascalCase                          | `ProductCard.tsx` |
| Hook      | camelCase with `use` prefix         | `useProducts.ts`  |
| Util      | kebab-case                          | `format-price.ts` |
| Store     | kebab-case with `.store` suffix     | `auth.store.ts`   |
| Types     | kebab-case or co-located `types.ts` | `types.ts`        |

### Component File Structure

```tsx
// 1. Imports — external first, then internal
import { useState } from "react";
import { useProducts } from "../hooks/useProducts";

// 2. Types (if not imported)
type Props = {
  categoryId: string;
};

// 3. Sub-components (if small and private)
function ProductItem({ name, price }: { name: string; price: number }) {
  return (
    <li>
      {name} — ${price}
    </li>
  );
}

// 4. Main component (named export)
export function ProductList({ categoryId }: Props) {
  const { data, isLoading } = useProducts({ category: categoryId });

  if (isLoading) return <div>Loading...</div>;

  return (
    <ul>
      {data?.data.map((p) => (
        <ProductItem key={p._id} name={p.name} price={p.price} />
      ))}
    </ul>
  );
}
```

### Rules Summary

1. **No inline data fetching** in components — use hooks
2. **No business logic** in JSX — extract to utils or hooks
3. **Props down, events up** — pass data via props, callbacks via handlers
4. **Composition over inheritance** — use compound components, not class hierarchies
5. **Named exports** for components — no `export default` except for lazy loading
6. **Co-locate related code** — keep hooks, types, and components in the same feature folder

---

## 13. Folder Structure

```
src/
├── components/              # Shared/reusable UI components
│   ├── ui/                  # Primitive components (Button, Input, etc.)
│   ├── ErrorBoundary.tsx
│   ├── FeatureFlag.tsx
│   └── Toggle.tsx
├── hooks/                   # Shared custom hooks
│   ├── useDebounce.ts
│   ├── useClickOutside.ts
│   └── useLocalStorage.ts
├── hoc/                     # Higher-order components (if needed)
│   ├── withAuth.tsx
│   └── withLoading.tsx
├── providers/               # Context providers
│   └── ServiceProvider.tsx
├── features/                # Feature modules (domain-driven)
│   ├── product/
│   │   ├── types.ts
│   │   ├── hooks/
│   │   │   ├── useProducts.ts
│   │   │   ├── useProduct.ts
│   │   │   └── useCreateProduct.ts
│   │   ├── components/
│   │   │   ├── ProductCard.tsx        # Presentational
│   │   │   ├── ProductCardContainer.tsx # Container
│   │   │   ├── ProductList.tsx
│   │   │   └── ProductDetail.tsx
│   │   └── utils/
│   │       └── format-price.ts
│   ├── cart/
│   │   ├── types.ts
│   │   ├── hooks/
│   │   └── components/
│   ├── auth/
│   │   ├── types.ts
│   │   ├── hooks/
│   │   └── components/
│   ├── order/
│   ├── wishlist/
│   ├── review/
│   └── category/
├── stores/                  # Zustand stores
│   ├── auth.store.ts
│   ├── ui.store.ts
│   └── filter.store.ts
├── lib/                     # Utilities and configs
│   ├── api-client.ts
│   ├── query-client.ts
│   ├── query-keys.ts
│   ├── createResourceHook.ts
│   └── utils.ts
├── pages/                   # Route-level page components
│   ├── HomePage.tsx
│   ├── ProductsPage.tsx
│   ├── ProductDetailPage.tsx
│   ├── CartPage.tsx
│   ├── CheckoutPage.tsx
│   └── DashboardPage.tsx
└── App.tsx
```

### Pattern Decision Guide

| Scenario                                   | Pattern to Use                       |
| ------------------------------------------ | ------------------------------------ |
| Share stateful logic between components    | Custom Hook                          |
| Build multi-part UI (accordion, tabs)      | Compound Component                   |
| Pure display component                     | Presentational Component             |
| Component connected to stores/hooks        | Container Component                  |
| Cross-cutting concern (auth guard)         | HOC                                  |
| Parent decides rendering, child owns logic | Render Props / Children as Function  |
| Conditional feature rendering              | FeatureFlag component                |
| Repetitive CRUD hooks                      | Hook Factory (`createResourceHooks`) |
| Swappable services for testing             | Provider / DI Pattern                |
| Catch render errors                        | ErrorBoundary                        |
