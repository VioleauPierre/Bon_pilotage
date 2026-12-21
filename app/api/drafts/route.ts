import { NextResponse } from "next/server";
import { z } from "zod";
import { getEmployee } from "@/lib/employee-auth";
import { getSupabaseAdminClient } from "@/lib/supabase";
import { privateHeaders, privateError } from "@/lib/admin-auth";
import { bonDraftSchema } from "@/lib/bon-drafts";

export const runtime = "nodejs";
const table = "bon_pilotage_drafts";
const unavailable = () => privateError("Synchronisation des brouillons indisponible.", 503);

async function owner(request: Request) {
  if (process.env.PILOTAGE_EMPLOYEE_LOGIN !== "1") return null;
  const employee = await getEmployee();
  return employee && request.headers.get("X-Pilotage-Employee") === employee.user_id ? employee : null;
}

export async function GET(request: Request) {
  try {
    const employee = await owner(request);
    if (!employee) return privateError("Connexion salarié requise.", 401);
    const { data, error } = await getSupabaseAdminClient().from(table)
      .select("id, details, step, updated_at").eq("employee_id", employee.user_id)
      .order("updated_at", { ascending: false });
    if (error) return unavailable();
    const records = data.flatMap(row => {
      const parsed = bonDraftSchema.safeParse({
        id: row.id, draft: row.details, step: row.step, updatedAt: new Date(row.updated_at).toISOString(),
      });
      return parsed.success ? [parsed.data] : [];
    });
    return NextResponse.json({ records }, { headers: privateHeaders });
  } catch {
    return unavailable();
  }
}

export async function PUT(request: Request) {
  try {
    const employee = await owner(request);
    if (!employee) return privateError("Connexion salarié requise.", 401);
    const parsed = bonDraftSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return privateError("Brouillon invalide.", 400);
    const { id, draft, step } = parsed.data;
    const updatedAt = new Date().toISOString();
    const { error } = await getSupabaseAdminClient().from(table).upsert({
      employee_id: employee.user_id, id, details: draft, step, updated_at: updatedAt,
    }, { onConflict: "employee_id,id" });
    if (error) return unavailable();
    return NextResponse.json({ record: { ...parsed.data, updatedAt } }, { headers: privateHeaders });
  } catch {
    return unavailable();
  }
}

export async function DELETE(request: Request) {
  try {
    const employee = await owner(request);
    if (!employee) return privateError("Connexion salarié requise.", 401);
    const body = await request.json().catch(() => null);
    const parsed = z.object({ id: z.uuid() }).safeParse(body);
    if (!parsed.success) return privateError("Brouillon invalide.", 400);
    const { error } = await getSupabaseAdminClient().from(table).delete()
      .eq("employee_id", employee.user_id).eq("id", parsed.data.id);
    if (error) return unavailable();
    return NextResponse.json({ ok: true }, { headers: privateHeaders });
  } catch {
    return unavailable();
  }
}
