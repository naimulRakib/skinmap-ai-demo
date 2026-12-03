# device-sim: virtual SkinMap probe

Emits the same `SensorPacket` stream as the ESP32 firmware, so the app can be built and demoed without hardware.
The wire format lives in `src/contracts` (zod). Regenerate the JSON Schemas this package validates against with
`npm run contracts:export` from the repo root.

```bash
cd services/device-sim
python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'
.venv/bin/python -m device_sim --scenario irritated      # ws://127.0.0.1:8765, 5 Hz
.venv/bin/python -m device_sim --stdout 10               # 10 s of NDJSON, no server
.venv/bin/pytest
```

**Scenarios:** balanced, oily_tzone, dehydrated, irritated, humid_dhaka (switch live with `{"cmd":"setScenario","scenario":"..."}`).

**Behaviour that mirrors real hardware:** after `start` or `setZone` the probe is "in air" for 1.5 s (`contact:false`, no pH/TEWL/sebum), then
contact begins and each sensor settles with its own time constant (pH electrode ~3 s, TEWL chamber ~4 s). The app's
`averagePackets()` therefore drops the first 3 s of each contact run.

**Honesty:** the optics (`physics.py`) are demo-grade and monotonic, not clinically calibrated.

**BLE reference codec:** `device_sim/ble_codec.py` encodes simulator packets into the exact 50-byte frames the ESP32 firmware sends
(`packages/contracts/ble-protocol.json`), and `python -m device_sim.ble_golden` regenerates the golden vectors that the TypeScript
codec and the firmware must reproduce byte for byte.
