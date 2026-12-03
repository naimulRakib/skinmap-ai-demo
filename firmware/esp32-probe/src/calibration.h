// Calibration persisted in NVS (survives reboot). Arduino-only.
#pragma once
#include "optics.h"

namespace sm {

struct Calibration {
  PhCal ph;
  HydrationCal hyd;
  uint16_t white[kSpectralChannels];  // AS7341 counts on the white reference tile
  bool whiteValid;
};

Calibration defaultCalibration();
Calibration loadCalibration();
void saveCalibration(const Calibration& c);

}  // namespace sm
