export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Event: {slug}</h1>
    </div>
  );
}
