export default async function EventManagePage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = await params;
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Event: {eventId}</h1>
    </div>
  );
}
