# SkinMap skin probe: ESP32-S3 firmware

Samples skin temperature, ambient temperature/humidity, TEWL, hydration, pH and pigment (melanin / erythema)
at 5 Hz and streams 50-byte frames over Bluetooth LE to the web app (Web Bluetooth).

**Status:** compiles for the ESP32-S3 (both environments below) and its core logic is covered by host tests.
**It has not been run on real hardware yet.** Expect to debug wiring, driver settings and calibration on the bench.

## Try it without sensors (BLE bring-up)

```bash
cd firmware/esp32-probe
python3 -m venv .venv && .venv/bin/pip install platformio
.venv/bin/pio run -e esp32s3_synthetic -t upload     # streams plausible synthetic readings
.venv/bin/pio device monitor
```

Then in the app: **Sensor -> Bluetooth probe -> Connect probe**, pick `SkinMap-Probe-XXXX`.
Needs Chrome/Edge on a computer or Android (Web Bluetooth does not exist on iOS or Firefox) over `localhost` or HTTPS.

## Hardware (prototype BOM, about $60-90)

| Measures | Part | Bus / address | Notes |
|---|---|---|---|
| MCU + BLE | ESP32-S3-DevKitC-1 | | NimBLE stack |
| Ambient T / RH | SHT45 | I2C0 `0x44` | |
| TEWL chamber | 2nd SHT45 | **I2C1** `0x44` | same address, hence the second bus; 1 cm tall closed chamber on the skin |
| Skin temperature | MLX90614 | I2C0 `0x5A` | IR, aimed at the contact window |
| Hydration + contact | FDC1004 + interdigitated electrode | I2C0 `0x50` | electrode on CIN1, shield on SHLD1 |
| pH | flat pH electrode + amplifier + ADS1115 | I2C0 `0x48` | differential A0-A1 |
| Pigment | AS7341 + white LED behind a black shroud | I2C0 `0x39`, LED GPIO 4 | LED switched by a MOSFET |
| Battery | LiPo + TP4056 | ADC GPIO 1 | 1:2 divider |

Default pins (override with `-D` in `platformio.ini`, see `src/config.h`): I2C0 SDA 8 / SCL 9, I2C1 SDA 17 / SCL 18.

## Build and flash

```bash
.venv/bin/pio run -e esp32s3 -t upload       # real hardware
make test                                    # host tests, no board needed
```

The firmware degrades instead of refusing to start: a missing chamber SHT45 disables TEWL, a missing ADS1115
disables pH, and so on. It prints what is missing on the serial monitor and reports a `sensorFault` event to the app.

## Calibrate (do this before trusting any number)

Use the app's **Probe calibration** panel (or send the 2-byte commands directly). Values persist in NVS.

1. **Dry**: probe in air -> sets the contact baseline for the hydration electrode.
2. **White tile**: probe on a white reference tile -> reflectance reference for pigment indices.
3. **pH 4 buffer**, then **pH 7 buffer**: electrode submerged in each -> two-point slope. pH stays off until both are done.

Known gaps: hydration gain (`auPerPf`) is a placeholder until compared against a Corneometer; the sebum module is not built
(`hasSebum` stays false); the TEWL chamber has no purge fan, so readings drift if the chamber saturates.

## How it fits together

- `packages/contracts/ble-protocol.json` is the single definition of UUIDs, the frame layout, commands and events.
  `npm run ble:gen` generates `include/protocol_gen.h` from it; `npm run ble:gen -- --check` fails when it is stale.
- `src/packet.*`, `src/optics.*`: pure C++ (frame encoder, command parser, TEWL / pH / hydration / reflectance math).
- `src/sensors.*`: drivers + measurement pipeline (`SKINMAP_SYNTHETIC_SENSORS=1` swaps in fake readings).
- `src/ble_link.*`: NimBLE GATT server. `src/main.cpp`: 5 Hz loop and command handling.
- Frames carry device **uptime**, not wall-clock time; the browser anchors it to real time on the first frame.

## How correctness is checked

| Layer | Check |
|---|---|
| Frame bytes | `packages/contracts/ble-golden.json` is produced by the Python codec; the TypeScript codec and the C++ encoder must reproduce every vector **byte for byte** (`npm test`, `make test`) |
| Optics | firmware melanin/erythema must match `services/device-sim/device_sim/physics.py` on golden spectra |
| Web adapter | `src/adapters/sensor/ble.test.ts` against a fake Web Bluetooth stack (gesture rule, reconnect, truncated frames, commands) |
| Firmware build | `pio run -e esp32s3` and `-e esp32s3_synthetic` |

## Troubleshooting

- **No data / "data incomplete" notice:** the ATT MTU is too small for the 50-byte frame. The firmware requests 247; the serial log prints the negotiated MTU.
- **Device not in the chooser:** the app filters by the SkinMap service UUID; check the probe is advertising (`[ble] advertising as ...`).
- **pH reads nothing:** calibrate both buffers; a calibration where pH 4 and 7 read within 20 mV is rejected.
