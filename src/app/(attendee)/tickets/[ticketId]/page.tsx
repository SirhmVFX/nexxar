export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Ticket: {ticketId}</h1>
    </div>
  );
}
