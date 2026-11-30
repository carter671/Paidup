import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeQboCode } from "@/lib/integrations";
import { appUrl } from "@/lib/email";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const realmId = url.searchParams.get("realmId");
  const state = url.searchParams.get("state");
  const jar = await cookies();
  const expected = jar.get("paidup_qbo_state")?.value;
  const workspaceId = jar.get("paidup_workspace")?.value;
  if (!code || !realmId || !state || !expected || state !== expected || !workspaceId) {
    return NextResponse.redirect(`${appUrl()}/integrations?error=qbo`);
  }
  await exchangeQboCode(workspaceId, code, realmId);
  jar.delete("paidup_qbo_state");
  return NextResponse.redirect(`${appUrl()}/integrations?connected=qbo`);
}
