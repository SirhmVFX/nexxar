import { NextRequest, NextResponse } from "next/server";

// PDF generation placeholder — returns a simple text stub until a PDF library is integrated
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  const { ticketId } = await params;
  return new NextResponse(`Ticket PDF for ${ticketId} - coming soon`, {
    headers: {
      "Content-Type": "text/plain",
      "Content-Disposition": `attachment; filename="ticket-${ticketId}.txt"`,
    },
  });
}
