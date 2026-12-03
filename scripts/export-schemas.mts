// Generates packages/contracts/schemas/*.json from the zod contracts.
// Run: npm run contracts:export
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import {
  SensorPacketSchema,
  DeviceCommandSchema,
  DeviceEventSchema,
  SensorMeasurementSchema,
  VisionResultSchema,
  SkinStateSchema,
} from "../src/contracts/index.ts";

const out = new URL("../packages/contracts/schemas/", import.meta.url);
mkdirSync(out, { recursive: true });

const all = {
  "sensor-packet": SensorPacketSchema,
  "device-command": DeviceCommandSchema,
  "device-event": DeviceEventSchema,
  "sensor-measurement": SensorMeasurementSchema,
  "vision-result": VisionResultSchema,
  "skin-state": SkinStateSchema,
};
for (const [name, schema] of Object.entries(all)) {
  const json = z.toJSONSchema(schema, { target: "draft-2020-12" });
  writeFileSync(new URL(`${name}.schema.json`, out), JSON.stringify(json, null, 2) + "\n");
  console.log("wrote", `${name}.schema.json`);
}
