import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { datasetDir } from "./store";

/** Real faces are behind this: one shared access code + a signed, http-only cookie carrying the expert's id. */
const COOKIE = "skinmap_expert";

export async function accessCode(): Promise<string> {
  if (process.env.LABEL_ACCESS_CODE) return process.env.LABEL_ACCESS_CODE;
  const file = path.join(datasetDir(), "access-code.txt");
  await mkdir(datasetDir(), { recursive: true });
  try {
    await writeFile(file, randomBytes(5).toString("hex"), { flag: "wx", mode: 0o600 }); // only if it does not exist yet
  } catch { /* already there */ }
  return (await readFile(file, "utf8")).trim();
}

const same = (a: string, b: string) => {
  const h = (s: string) => createHmac("sha256", "cmp").update(s).digest();
  return timingSafeEqual(h(a), h(b));
};
const sign = (id: string, code: string) => createHmac("sha256", code).update(`expert:${id}`).digest("hex");

export async function login(name: string, code: string): Promise<string | null> {
  const real = await accessCode();
  if (!same(code.trim(), real)) return null;
  const id = encodeURIComponent(name.trim().normalize("NFC").toLowerCase());
  return `${COOKIE}=${id}.${sign(id, real)}; Path=/api/labeling; HttpOnly; SameSite=Strict; Max-Age=43200${process.env.NODE_ENV === "production" && process.env.LABEL_COOKIE_SECURE === "true" ? "; Secure" : ""}`;
}

/** The signed-in expert's id, or null. */
export async function expertOf(req: Request): Promise<string | null> {
  const raw = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const dot = raw?.lastIndexOf(".") ?? -1;
  if (!raw || dot < 1) return null;
  const id = raw.slice(0, dot);
  return same(raw.slice(dot + 1), sign(id, await accessCode())) ? decodeURIComponent(id) : null;
}
export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
