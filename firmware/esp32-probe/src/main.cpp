// SkinMap skin probe: samples the sensors at 5 Hz and streams 50-byte frames over BLE.
#include <Arduino.h>
#include <atomic>

#include "ble_link.h"
#include "config.h"
#include "packet.h"
#include "sensors.h"

static sm::ProbeSensors sensors;
static sm::BleLink ble;

// BLE callbacks run on the NimBLE task: they only record the command; the loop executes it.
static std::atomic<uint32_t> pendingCommand{0};  // bit 16 = present, bits 8..15 = id, bits 0..7 = arg
static void onCommand(const sm::Command& c) { pendingCommand = 0x10000u | (static_cast<uint32_t>(c.id) << 8) | c.arg; }

static bool running = true;

static void handleCommand(uint8_t id, uint8_t arg) {
  switch (id) {
    case SM_CMD_START:
      running = true;
      ble.notifyEvent(SM_EVT_ACK, id);
      break;
    case SM_CMD_STOP:
      running = false;
      ble.notifyEvent(SM_EVT_ACK, id);
      break;
    case SM_CMD_SET_ZONE:
      sensors.setZone(arg);
      ble.notifyEvent(SM_EVT_ACK, id);
      break;
    case SM_CMD_CALIBRATE:
      if (sensors.calibrate(arg)) {
        ble.notifyEvent(SM_EVT_CALIBRATED, arg);
      } else {
        Serial.printf("[cal] failed: %s\n", sensors.lastFault());
        ble.notifyEvent(SM_EVT_ERROR, SM_ERR_CALIBRATION_FAILED);
      }
      break;
  }
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\nSkinMap probe " SKINMAP_FW_VERSION);

  const bool sensorsOk = sensors.begin();
  if (!sensorsOk) Serial.printf("[sensors] degraded: %s\n", sensors.lastFault());

  char name[40];
  const uint64_t mac = ESP.getEfuseMac();
  snprintf(name, sizeof(name), SM_DEVICE_NAME_PREFIX "-%02X%02X", static_cast<unsigned>((mac >> 32) & 0xff), static_cast<unsigned>((mac >> 40) & 0xff));
  ble.begin(name, onCommand);
}

void loop() {
  static uint32_t lastSample = 0;
  static bool sensorFaultReported = false;

  const uint32_t cmd = pendingCommand.exchange(0);
  if (cmd & 0x10000u) handleCommand((cmd >> 8) & 0xff, cmd & 0xff);

  if (ble.takeSubscribed()) {
    ble.notifyEvent(SM_EVT_HELLO, 0);
    sensorFaultReported = false;
    if (ble.payloadLimit() && ble.payloadLimit() < SM_FRAME_BYTES) Serial.println("[ble] WARNING: MTU too small for a frame; the app will drop data");
  }

  const uint32_t now = millis();
  if (now - lastSample < cfg::kSampleIntervalMs) {
    delay(1);
    return;
  }
  lastSample = now;
  if (!running || !ble.connected()) return;

  sm::ProbeSample s;
  sensors.sample(s);
  uint8_t frame[SM_FRAME_BYTES];
  const size_t n = sm::encodeFrame(s, frame, sizeof(frame));
  if (n) ble.notifyFrame(frame, n);

  if (*sensors.lastFault() && !sensorFaultReported) {  // tell the app once per connection that something is degraded
    ble.notifyEvent(SM_EVT_ERROR, SM_ERR_SENSOR_FAULT);
    sensorFaultReported = true;
  }
}
