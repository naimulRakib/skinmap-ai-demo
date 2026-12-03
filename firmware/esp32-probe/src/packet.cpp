#include "packet.h"

#include <cmath>
#include <cstring>

namespace sm {
namespace {

void put8(uint8_t* o, size_t off, uint32_t v) { o[off] = static_cast<uint8_t>(v); }
void put16(uint8_t* o, size_t off, uint32_t v) {
  o[off] = static_cast<uint8_t>(v & 0xff);
  o[off + 1] = static_cast<uint8_t>((v >> 8) & 0xff);
}
void put32(uint8_t* o, size_t off, uint32_t v) {
  for (int i = 0; i < 4; i++) o[off + i] = static_cast<uint8_t>((v >> (8 * i)) & 0xff);
}

// round half away from zero (matches the Python/TS codecs), computed in double like they do
int64_t quantise(float v, int scale) { return std::llround(static_cast<double>(v) * scale); }

uint32_t u16(float v, int scale) {
  int64_t q = quantise(v, scale);
  return static_cast<uint32_t>(q < 0 ? 0 : (q > 65535 ? 65535 : q));
}
uint32_t i16(float v, int scale) {
  int64_t q = quantise(v, scale);
  q = q < -32768 ? -32768 : (q > 32767 ? 32767 : q);
  return static_cast<uint16_t>(static_cast<int16_t>(q));  // two's complement
}

const size_t kSpectralOff[kSpectralChannels] = {
    SM_OFF_SPECTRAL_F415, SM_OFF_SPECTRAL_F445, SM_OFF_SPECTRAL_F480, SM_OFF_SPECTRAL_F515, SM_OFF_SPECTRAL_F555,
    SM_OFF_SPECTRAL_F590, SM_OFF_SPECTRAL_F630, SM_OFF_SPECTRAL_F680, SM_OFF_SPECTRAL_CLEAR, SM_OFF_SPECTRAL_NIR};

}  // namespace

size_t encodeFrame(const ProbeSample& s, uint8_t* out, size_t cap) {
  if (cap < SM_FRAME_BYTES) return 0;
  std::memset(out, 0, SM_FRAME_BYTES);

  uint8_t flags = 0;
  if (s.contact) flags |= SM_FLAG_CONTACT;
  if (s.hasTewl) flags |= SM_FLAG_TEWL;
  if (s.hasPh) flags |= SM_FLAG_PH;
  if (s.hasSebum) flags |= SM_FLAG_SEBUM;
  if (s.hasIndices) flags |= SM_FLAG_INDICES;

  put8(out, SM_OFF_V, SM_PROTO_VERSION);
  put8(out, SM_OFF_FLAGS, flags);
  put8(out, SM_OFF_ZONE, s.zone < SM_ZONE_COUNT ? s.zone : 0);
  put8(out, SM_OFF_BATTERY_PCT, s.batteryPct > 100 ? 100 : s.batteryPct);
  put32(out, SM_OFF_SEQ, s.seq);
  put32(out, SM_OFF_UPTIME_MS, s.uptimeMs);

  put16(out, SM_OFF_SKIN_TEMP_C, i16(s.skinTempC, SM_SCALE_SKIN_TEMP_C));
  put16(out, SM_OFF_AMBIENT_TEMP_C, i16(s.ambientTempC, SM_SCALE_AMBIENT_TEMP_C));
  put16(out, SM_OFF_AMBIENT_RH, u16(s.ambientRH, SM_SCALE_AMBIENT_RH));
  put16(out, SM_OFF_HYDRATION_AU, u16(s.hydrationAU, SM_SCALE_HYDRATION_AU));
  if (s.hasTewl) put16(out, SM_OFF_TEWL, u16(s.tewl, SM_SCALE_TEWL));
  if (s.hasPh) put16(out, SM_OFF_PH, u16(s.ph, SM_SCALE_PH));
  if (s.hasSebum) put16(out, SM_OFF_SEBUM_UG_CM2, u16(s.sebumUgCm2, SM_SCALE_SEBUM_UG_CM2));

  for (int i = 0; i < kSpectralChannels; i++) put16(out, kSpectralOff[i], u16(s.spectral[i], SM_SCALE_SPECTRAL_F415));
  if (s.hasIndices) {
    put16(out, SM_OFF_MELANIN_INDEX, u16(s.melaninIndex, SM_SCALE_MELANIN_INDEX));
    put16(out, SM_OFF_ERYTHEMA_INDEX, u16(s.erythemaIndex, SM_SCALE_ERYTHEMA_INDEX));
  }
  return SM_FRAME_BYTES;
}

ParseResult parseCommand(const uint8_t* data, size_t len, Command& out) {
  if (len != 2) return ParseResult::BadCommand;
  switch (data[0]) {
    case SM_CMD_START:
    case SM_CMD_STOP:
      break;
    case SM_CMD_SET_ZONE:
      if (data[1] >= SM_ZONE_COUNT) return ParseResult::BadArgument;
      break;
    case SM_CMD_CALIBRATE:
      if (data[1] > SM_PROBE_DRY) return ParseResult::BadArgument;
      break;
    default:
      return ParseResult::BadCommand;
  }
  out = {data[0], data[1]};
  return ParseResult::Ok;
}

size_t encodeEvent(uint8_t event, uint8_t arg, uint8_t* out, size_t cap) {
  if (cap < 2) return 0;
  out[0] = event;
  out[1] = arg;
  return 2;
}

}  // namespace sm
