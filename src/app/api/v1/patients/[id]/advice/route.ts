import { getBlock } from "@/core/routine/builder";
import { clinic } from "@/server/clinic/store";
import { describeRoutine, json, mayActAsPatient } from "@/server/clinic/http";

export const runtime = "nodejs";

/** GET /api/v1/patients/{id}/advice : the latest consultation for the patient app, with block details for each change */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await mayActAsPatient(req, id))) return json({ error: "not_found" }, 404);
  const p = await clinic.patient(id);
  if (!p) return json({ error: "not_found" }, 404);
  const latest = (await clinic.consultations(id))[0] ?? null;
  return json({
    patientId: id,
    consultation: latest && {
      ...latest,
      routineChanges: latest.routineChanges.map((c) => {
        const b = getBlock(c.blockId);
        return { ...c, nameBn: b?.nameBn ?? c.blockId, nameEn: b?.nameEn ?? c.blockId };
      }),
    },
    routine: describeRoutine(p),
    views: clinic.views(id),
  });
}
