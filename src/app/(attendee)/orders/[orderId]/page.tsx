export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold">Order: {orderId}</h1>
    </div>
  );
}
