import { ScanPage } from "@/components/scanner/ScanPage";

export default async function VolunteerScanPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return <ScanPage eventId={eventId} />;
}
