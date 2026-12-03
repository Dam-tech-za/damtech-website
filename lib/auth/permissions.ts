import type { AdminNavItem, AdminNavItemId, AdminRole } from "./types";

const ROLE_RANK: Record<AdminRole, number> = {
  viewer: 1,
  estimator: 2,
  sales: 3,
  admin: 4,
  owner: 5,
};

/** True if `role` meets or exceeds the minimum required role rank. */
export function roleAtLeast(role: AdminRole, minimum: AdminRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export function hasAnyRole(
  role: AdminRole,
  allowed: readonly AdminRole[],
): boolean {
  return allowed.includes(role);
}

/** Nav items each role may see. Mutations are still enforced server-side + RLS. */
const NAV_ACCESS: Record<AdminNavItemId, readonly AdminRole[]> = {
  dashboard: ["owner", "admin", "sales", "estimator", "viewer"],
  operations: ["owner", "admin", "sales", "estimator", "viewer"],
  "ops-projects": ["owner", "admin", "sales", "estimator", "viewer"],
  "online-purchases": ["owner", "admin", "sales", "estimator", "viewer"],
  // Same roles as manageOrders: the page only quotes, so viewers have nothing to do there.
  "liner-courier": ["owner", "admin", "sales", "estimator"],
  "ops-calendar": ["owner", "admin", "sales", "estimator", "viewer"],
  "xero-review": ["owner", "admin", "sales", "estimator"],
  procurement: ["owner", "admin", "sales", "estimator", "viewer"],
  "reservoir-boq": ["owner", "admin", "sales", "estimator", "viewer"],
  financials: ["owner", "admin"],
  rfqs: ["owner", "admin", "sales", "estimator", "viewer"],
  quotes: ["owner", "admin", "sales", "estimator", "viewer"],
  // Full-access admins approve quotes (owner decision, 1 Dec 2026).
  approvals: ["owner", "admin"],
  customers: ["owner", "admin", "sales", "viewer"],
  pricing: ["owner", "admin", "estimator", "viewer"],
  // Cost and margin data: same roles as can_view_internal_costs() in the database.
  "price-bands": ["owner", "admin", "estimator"],
  "reservoir-calculator": ["owner", "admin", "estimator"],
  "project-templates": ["owner", "admin", "estimator", "viewer"],
  suppliers: ["owner", "admin", "viewer"],
  settings: ["owner", "admin"],
  audit: ["owner", "admin"],
  automation: ["owner", "admin"],
  // Who may sign in, and with which role: the owner only.
  team: ["owner"],
  // Everyone with a login may install the DamTech Ops phone app.
  "install-app": ["owner", "admin", "sales", "estimator", "viewer"],
};

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: "dashboard",
    label: "Overview",
    href: "/admin/",
    description: "What needs attention",
  },
  {
    id: "operations",
    label: "What needs attention",
    href: "/admin/operations/",
    description: "Overdue and upcoming actions on jobs",
  },
  {
    id: "ops-projects",
    label: "Projects",
    href: "/admin/operations/projects/",
    description: "Every job, board or table; add a project",
  },
  {
    id: "online-purchases",
    label: "Online Purchases",
    href: "/admin/operations/online-purchases/",
    description: "Shop orders, payment and delivery tracking",
  },
  {
    id: "liner-courier",
    label: "Liner courier",
    href: "/admin/operations/liner-courier/",
    description: "Courier Guy rate for a custom liner, onto a quotation",
  },
  {
    id: "ops-calendar",
    label: "Calendar",
    href: "/admin/operations/calendar/",
    description: "Team schedule and jobs to book",
  },
  {
    id: "xero-review",
    label: "Unmatched Xero",
    href: "/admin/operations/xero-review/",
    description: "Invoices to link to a project",
  },
  {
    id: "procurement",
    label: "Procurement",
    href: "/admin/operations/procurement/",
    description: "Supplier orders across jobs",
  },
  {
    id: "reservoir-boq",
    label: "Reservoir BOQ",
    href: "/admin/operations/reservoir-boq/",
    description: "Materials and truss design per reservoir",
  },
  {
    id: "financials",
    label: "Financials",
    href: "/admin/operations/financials/",
    description: "Xero results, debtors, cash",
  },
  {
    id: "rfqs",
    label: "Enquiries",
    href: "/admin/rfqs/",
    description: "Website quote requests (RFQs)",
  },
  {
    id: "quotes",
    label: "Quotations",
    href: "/admin/quotes/",
    description: "Draft and sent quotes",
  },
  {
    id: "customers",
    label: "Customers",
    href: "/admin/customers/",
    description: "Customer records",
  },
  {
    id: "pricing",
    label: "Pricing",
    href: "/admin/pricing/",
    description: "Materials and labour",
  },
  {
    id: "price-bands",
    label: "Price bands",
    href: "/admin/pricing/bands/",
    description: "List and floor prices, pricing rules",
  },
  {
    id: "reservoir-calculator",
    label: "Reservoir calculator",
    href: "/admin/pricing/reservoir-calculator/",
    description: "Reservoir prices and supplier costs",
  },
  {
    id: "project-templates",
    label: "Project templates",
    href: "/admin/pricing/project-templates/",
    description: "Reusable estimating content",
  },
  {
    id: "suppliers",
    label: "Suppliers",
    href: "/admin/pricing/suppliers/",
    description: "Supplier directory",
  },
  {
    id: "settings",
    label: "Settings",
    href: "/admin/settings/",
    description: "Company and system",
  },
  {
    id: "audit",
    label: "Activity log",
    href: "/admin/audit/",
    description: "Change history",
  },
  {
    id: "approvals",
    label: "Approvals",
    href: "/admin/operations/approvals/",
    description: "Quotes waiting for approval",
  },
  {
    id: "automation",
    label: "Automation",
    href: "/admin/settings/automation/",
    description: "Auto-send switch and rules",
  },
  {
    id: "team",
    label: "Team",
    href: "/admin/settings/team/",
    description: "Who can sign in, and their role",
  },
  {
    id: "install-app",
    label: "Install Damtech App",
    href: "/admin/app/",
    description: "The DamTech Ops phone app and its notifications",
  },
];

export function canAccessNavItem(role: AdminRole, itemId: AdminNavItemId): boolean {
  return hasAnyRole(role, NAV_ACCESS[itemId]);
}

export function getNavItemsForRole(role: AdminRole): AdminNavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => canAccessNavItem(role, item.id));
}

/** Mutation permission helpers — used by Server Actions before DB writes. */
export const PERMISSIONS = {
  manageAllowlist: ["owner"] as const satisfies readonly AdminRole[],
  changeRoles: ["owner"] as const satisfies readonly AdminRole[],
  manageSettings: ["owner", "admin"] as const satisfies readonly AdminRole[],
  manageEstimatingSettings: ["owner", "admin"] as const satisfies readonly AdminRole[],
  manageQuotes: ["owner", "admin", "sales", "estimator"] as const,
  approveQuotes: ["owner", "admin"] as const,
  sendQuotes: ["owner", "admin", "sales"] as const,
  viewQuoteMargin: ["owner", "admin", "estimator"] as const,
  manageBankDetails: ["owner", "admin"] as const,
  manageQuoteNumbering: ["owner", "admin"] as const,
  exportQuotes: ["owner", "admin", "sales"] as const,
  manageRfqs: ["owner", "admin", "sales", "estimator"] as const,
  manageOrders: ["owner", "admin", "sales", "estimator"] as const,
  deleteRfqs: ["owner", "admin"] as const,
  manageCustomers: ["owner", "admin", "sales"] as const,
  managePricing: ["owner", "admin", "estimator"] as const,
  viewCostPrices: ["owner", "admin", "estimator"] as const,
  viewSellPrices: ["owner", "admin", "sales", "estimator", "viewer"] as const,
  exportRfqs: ["owner", "admin", "sales", "estimator"] as const,
  archivePricing: ["owner", "admin"] as const,
  viewAudit: ["owner", "admin"] as const,
  viewPricing: ["owner", "admin", "estimator", "viewer"] as const,
  manageOperations: ["owner", "admin", "sales", "estimator"] as const,
  runXeroSync: ["owner", "admin"] as const,
  /** Approve supplier orders and link Xero supplier bills to them. */
  approveProcurement: ["owner", "admin"] as const,
  viewFinancials: ["owner", "admin"] as const,
} as const;

export function canPerform(
  role: AdminRole,
  permission: keyof typeof PERMISSIONS,
): boolean {
  return hasAnyRole(role, PERMISSIONS[permission]);
}
