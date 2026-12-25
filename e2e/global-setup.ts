import { execFileSync } from "node:child_process";

/** The first admin, made the way the README says. The tests read the password from the environment. */
export default function setup() {
  const out = execFileSync("node", ["scripts/create-admin.mts", "admin@example.com", "Admin"], { env: { ...process.env, SKINMAP_DATA_DIR: process.env.SKINMAP_E2E_DIR }, encoding: "utf8" });
  process.env.E2E_ADMIN_PASSWORD = /password: (\S+)/.exec(out)![1];
}
