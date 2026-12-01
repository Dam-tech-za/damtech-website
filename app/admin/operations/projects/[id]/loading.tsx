import { CardSkeleton } from "@/components/admin/mobile/CardSkeleton";

export default function Loading() {
  return <CardSkeleton cards={3} label="Loading project" />;
}
