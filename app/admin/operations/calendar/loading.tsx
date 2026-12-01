import { CardSkeleton } from "@/components/admin/mobile/CardSkeleton";

export default function Loading() {
  return <CardSkeleton cards={5} label="Loading calendar" />;
}
