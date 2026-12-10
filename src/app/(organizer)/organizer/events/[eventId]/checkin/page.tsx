export default async function EventCheckinPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Check-in for event {eventId}</h1>
    </div>
  );
}
