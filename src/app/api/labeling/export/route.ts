import { expertOf, unauthorized } from "@/server/labeling/auth";
import { labeling } from "@/server/labeling/store";

export const runtime = "nodejs";

/** Writes .dataset/export.json for ml/acne/prepare_bd.py and returns a short summary. */
export async function POST(req: Request) {
  const expert = expertOf(req);
  if (!expert || expert.demo) return unauthorized();
  const { images } = await labeling.export();
  const n = (s: string) => images.filter((i) => i.split === s).length;
  return Response.json({ images: images.length, train: n("train"), val: n("val"), test: n("test") });
}
