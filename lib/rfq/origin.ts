/**
 * Where an enquiry came from (rfqs.source) and the Xero quote status shown in
 * the enquiry list. One list for every channel: website forms, WhatsApp,
 * email and phone enquiries entered by staff, and quotes sent straight from Xero.
 */
export const RFQ_ORIGINS = ["website", "whatsapp", "email", "phone", "xero_import"] as const;
export type RfqOrigin = (typeof RFQ_ORIGINS)[number];

/** Origins staff can choose on the "New enquiry" form. */
export const MANUAL_ORIGINS = ["whatsapp", "email", "phone"] as const;
export type ManualOrigin = (typeof MANUAL_ORIGINS)[number];

export function originLabel(origin: string | null | undefined): string {
  switch (origin) {
    case "website":
      return "Website";
    case "whatsapp":
      return "WhatsApp";
    case "email":
      return "Email";
    case "phone":
      return "Phone";
    case "xero_import":
      return "Sent from Xero";
    default:
      return origin ? origin.replace(/_/g, " ") : "Unknown";
  }
}

export const XERO_QUOTE_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "DECLINED", "INVOICED"] as const;

export function xeroStatusLabel(status: string | null | undefined): string {
  switch (status) {
    case "won": return "Accepted or invoiced";
    case "not_won": return "Excluding wins";
    case "DRAFT":
      return "Draft";
    case "SENT":
      return "Sent";
    case "ACCEPTED":
      return "Accepted";
    case "DECLINED":
      return "Declined";
    case "INVOICED":
      return "Invoiced";
    default:
      return status ?? "";
  }
}
