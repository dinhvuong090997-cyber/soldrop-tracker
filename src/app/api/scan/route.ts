import { NextResponse } from "next/server";
import { isValidSolanaAddress, scanWallet } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let address: unknown;
  try {
    ({ address } = await request.json());
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  if (typeof address !== "string" || !isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "That is not a valid Solana address." },
      { status: 400 },
    );
  }

  try {
    const snapshot = await scanWallet(address);
    return NextResponse.json({ snapshot });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown RPC error";
    // Public RPCs throttle aggressively; surface that instead of a generic failure.
    const throttled = /429|rate|limit|too many/i.test(message);
    return NextResponse.json(
      {
        error: throttled
          ? "The public Solana RPC is rate-limiting us. Wait a moment and scan again."
          : `Could not read that wallet: ${message}`,
      },
      { status: throttled ? 429 : 502 },
    );
  }
}
