import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { NewEnquiryForm } from "@/components/admin/rfqs/NewEnquiryForm";
import { SERVICE_OPTIONS } from "@/lib/form";

export const metadata: Metadata = { title: "New enquiry" };

export default async function NewEnquiryPage() {
  await requireAdmin({ roles: [...PERMISSIONS.manageRfqs] });
  return (
    <div className="admin-stack--page">
      <AdminPageHeader
        title="New enquiry"
        description="For WhatsApp, email and phone enquiries. It goes into the same enquiry list as website requests and can be priced the same way."
        secondaryAction={{ href: "/admin/rfqs/", label: "Back to enquiries", variant: "secondary" }}
      />
      <AdminPanel>
        <NewEnquiryForm products={SERVICE_OPTIONS} />
      </AdminPanel>
    </div>
  );
}
