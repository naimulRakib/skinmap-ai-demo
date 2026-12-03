#include "calibration.h"

#include <Preferences.h>
#include <string.h>

#include "config.h"

namespace sm {
namespace {
constexpr const char* kNs = "skinmap";
constexpr uint8_t kVersion = 1;
}  // namespace

Calibration defaultCalibration() {
  Calibration c{};
  c.ph = {0.0f, 0.0f, false};
  c.hyd = {0.0f, cfg::kDefaultAuPerPf};
  c.whiteValid = false;
  return c;
}

Calibration loadCalibration() {
  Calibration c = defaultCalibration();
  Preferences p;
  if (!p.begin(kNs, true)) return c;  // read-only
  if (p.getUChar("ver", 0) == kVersion && p.getBytesLength("cal") == sizeof(Calibration)) {
    Calibration stored;
    p.getBytes("cal", &stored, sizeof(stored));
    c = stored;
  }
  p.end();
  return c;
}

void saveCalibration(const Calibration& c) {
  Preferences p;
  if (!p.begin(kNs, false)) return;
  p.putUChar("ver", kVersion);
  p.putBytes("cal", &c, sizeof(c));
  p.end();
}

}  // namespace sm
