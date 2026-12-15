import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { FilePlus2, LayoutDashboard } from "lucide-react";

import { ConfirmHost } from "../components/ncr/confirm";
import { Toaster } from "../components/ui/sonner";
import { initStore } from "../lib/ncr/store";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "MRPL-GRPL NCR PDF Builder" },
      { name: "description", content: "Create, manage and export MRPL-GRPL Non-Conformance Reports as PDFs in the original NCR format." },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "MRPL-GRPL NCR PDF Builder" },
      { property: "og:description", content: "Create, manage and export MRPL-GRPL Non-Conformance Reports as PDFs in the original NCR format." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    initStore();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-primary text-primary-foreground">
          <div className="mx-auto grid max-w-[1500px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5">
            <Link to="/" className="flex min-w-0 items-center gap-3">
              <img src="/favicon.svg" alt="" className="size-9 shrink-0 rounded-md ring-1 ring-primary-foreground/30" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-wide sm:text-base">
                  MRPL-GRPL NCR PDF Builder
                </span>
                <span className="hidden text-xs text-primary-foreground/70 sm:block">
                  Non-Conformance Report management
                </span>
              </span>
            </Link>
            <nav className="flex shrink-0 items-center gap-1 text-sm">
              <Link
                to="/"
                activeOptions={{ exact: true }}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium hover:bg-primary-foreground/10 data-[status=active]:bg-primary-foreground/15"
              >
                <LayoutDashboard className="size-4" />
                <span className="hidden sm:inline">Dashboard</span>
              </Link>
              <Link
                to="/ncr/new"
                className="flex items-center gap-1.5 rounded-md bg-primary-foreground px-2.5 py-1.5 font-semibold text-primary hover:bg-primary-foreground/90"
              >
                <FilePlus2 className="size-4" />
                <span className="hidden sm:inline">Create New NCR</span>
                <span className="sm:hidden">New</span>
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1">
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
        </main>
      </div>
      <ConfirmHost />
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}
