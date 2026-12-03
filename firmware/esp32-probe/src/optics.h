// Measurement math for the probe. Pure C++ (no Arduino), host-testable.
// The optics are demo-grade and must agree with services/device-sim/device_sim/physics.py (checked by golden vectors).
#pragma once
#include <stdint.h>

#include "packet.h"

namespace sm {

// Spectral channel indices (same order as the frame / contract).
enum SpectralIdx { F415, F445, F480, F515, F555, F590, F630, F680, CLEAR, NIR };

// Raw AS7341 counts -> reflectance relative to the white-tile counts, clamped to 0..1.5.
// A zero white reference yields 0 (uncalibrated).
void reflectance(const uint16_t counts[kSpectralChannels], const uint16_t white[kSpectralChannels], float out[kSpectralChannels]);

float melaninIndex(const float r[kSpectralChannels]);   // MI = 100*log10(1/R680)
float erythemaIndex(const float r[kSpectralChannels]);  // EI = 100*log10(R630/R555) minus melanin cross-talk

// Absolute humidity (g/m^3) from temperature (C) and relative humidity (%), Magnus formula.
float absoluteHumidity(float tempC, float rhPercent);

struct ChamberPoint {
  float tSeconds;
  float tempC;
  float rh;
};
// Closed-chamber TEWL: slope of absolute humidity over time, times chamber volume/area (= height in m).
// Returns g/m^2/h, or -1 if there are fewer than 3 points or no time spread.
float tewlFromChamber(const ChamberPoint* pts, int n, float chamberHeightM);

// pH electrode: two-point calibration at pH 4 and pH 7 (millivolts).
struct PhCal {
  float mv4;
  float mv7;
  bool valid;
};
float phFromMillivolts(float mv, const PhCal& cal);  // returns -1 if the calibration is invalid

// Capacitive hydration electrode: pF -> Corneometer-like arbitrary units.
struct HydrationCal {
  float dryPf;     // reading with the probe in air
  float auPerPf;   // gain; set during calibration against a reference
};
float hydrationAU(float pf, const HydrationCal& cal);  // clamped to 0..120

// Single-cell LiPo voltage -> percent (piecewise-linear discharge curve).
uint8_t batteryPercent(float volts);

}  // namespace sm
