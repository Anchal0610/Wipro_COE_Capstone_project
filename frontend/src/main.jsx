import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { SessionProvider } from "./context/Session";
import { ThemeProvider } from "./context/Theme";
import App from "./App";
import "./index.css";

const client = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <SessionProvider>
          <App />
          <Toaster position="bottom-right" richColors />
        </SessionProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
