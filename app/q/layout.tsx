import type { ReactNode } from "react";
// Customer quote pages reuse admin table/form classes; admin CSS is not in app/globals.css.
import "@/styles/admin-theme.css";
import "@/styles/admin-layout.css";
import "@/styles/quote-templates.css";
import "@/styles/admin-reservoir-boq.css";
import "@/styles/admin-mobile-app.css";

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
