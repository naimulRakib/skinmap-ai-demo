// Wire format of the probe's BLE frames, commands and events. Pure C++ (no Arduino), host-testable.
// Layout constants come from include/protocol_gen.h, generated from packages/contracts/ble-protocol.json.
#pragma once
#include <stddef.h>
#include <stdint.h>

#include "protocol_gen.h"

namespace sm {

constexpr int kSpectralChannels = 10;  // F1..F8 (415..680 nm), clear, NIR; same order as the contract

// One measurement as the firmware knows it (physical units).
struct ProbeSample {
  bool contact;
  uint8_t zone;
  uint8_t batteryPct;
  uint32_t seq;
  uint32_t uptimeMs;  // device uptime; the browser maps it to wall-clock time
  float skinTempC;
  float ambientTempC;
  float ambientRH;
  float hydrationAU;
  bool hasTewl;
  float tewl;
  bool hasPh;
  float ph;
  bool hasSebum;
  float sebumUgCm2;
  float spectral[kSpectralChannels];  // reflectance relative to the white tile
  bool hasIndices;
  float melaninIndex;
  float erythemaIndex;
};

// Writes SM_FRAME_BYTES into `out`; returns that size, or 0 if `cap` is too small.
// Values outside a field's range saturate instead of failing (a glitching sensor must not stop the stream).
size_t encodeFrame(const ProbeSample& s, uint8_t* out, size_t cap);

struct Command {
  uint8_t id;
  uint8_t arg;
};
enum class ParseResult { Ok, BadCommand, BadArgument };
ParseResult parseCommand(const uint8_t* data, size_t len, Command& out);

// Event characteristic payload: 2 bytes [event, arg].
size_t encodeEvent(uint8_t event, uint8_t arg, uint8_t* out, size_t cap);

}  // namespace sm
