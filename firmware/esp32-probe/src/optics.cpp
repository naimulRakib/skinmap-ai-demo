#include "optics.h"

#include <algorithm>
#include <cmath>

namespace sm {

void reflectance(const uint16_t counts[kSpectralChannels], const uint16_t white[kSpectralChannels], float out[kSpectralChannels]) {
  for (int i = 0; i < kSpectralChannels; i++) {
    float r = white[i] == 0 ? 0.0f : static_cast<float>(counts[i]) / static_cast<float>(white[i]);
    out[i] = std::min(1.5f, std::max(0.0f, r));
  }
}

float melaninIndex(const float r[kSpectralChannels]) {
  return std::max(0.0f, 100.0f * std::log10(1.0f / std::max(r[F680], 1e-4f)));
}

float erythemaIndex(const float r[kSpectralChannels]) {
  const float raw = 100.0f * std::log10(std::max(r[F630], 1e-4f) / std::max(r[F555], 1e-4f));
  // remove the melanin cross-talk, estimated from MI with the constant scatter offset removed
  const float melSignal = melaninIndex(r) + 100.0f * std::log10(SM_OPTICS_SCATTER);
  const float cross = (SM_OPTICS_MEL_F555 - SM_OPTICS_MEL_F630) / SM_OPTICS_MEL_F680 * melSignal;
  return std::max(0.0f, raw - cross);
}

float absoluteHumidity(float tempC, float rhPercent) {
  const float svp = 6.112f * std::exp(17.62f * tempC / (243.12f + tempC));  // hPa
  return 216.7f * (rhPercent / 100.0f * svp) / (273.15f + tempC);
}

float tewlFromChamber(const ChamberPoint* pts, int n, float chamberHeightM) {
  if (n < 3) return -1.0f;
  double sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (int i = 0; i < n; i++) {
    const double x = pts[i].tSeconds, y = absoluteHumidity(pts[i].tempC, pts[i].rh);
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const double denom = n * sxx - sx * sx;
  if (std::fabs(denom) < 1e-9) return -1.0f;
  const double slopePerSecond = (n * sxy - sx * sy) / denom;                // g/m^3/s
  return static_cast<float>(std::max(0.0, slopePerSecond * 3600.0 * chamberHeightM));  // g/m^2/h
}

float phFromMillivolts(float mv, const PhCal& cal) {
  if (!cal.valid || std::fabs(cal.mv4 - cal.mv7) < 1.0f) return -1.0f;
  const float mvPerPh = (cal.mv7 - cal.mv4) / (7.0f - 4.0f);
  return 7.0f + (mv - cal.mv7) / mvPerPh;
}

float hydrationAU(float pf, const HydrationCal& cal) {
  return std::min(120.0f, std::max(0.0f, (pf - cal.dryPf) * cal.auPerPf));
}

uint8_t batteryPercent(float v) {
  static const float curve[][2] = {{3.30f, 0}, {3.50f, 5}, {3.70f, 30}, {3.80f, 55}, {3.90f, 70}, {4.00f, 82}, {4.10f, 93}, {4.20f, 100}};
  const int n = sizeof(curve) / sizeof(curve[0]);
  if (v <= curve[0][0]) return 0;
  if (v >= curve[n - 1][0]) return 100;
  for (int i = 1; i < n; i++) {
    if (v <= curve[i][0]) {
      const float f = (v - curve[i - 1][0]) / (curve[i][0] - curve[i - 1][0]);
      return static_cast<uint8_t>(std::lround(curve[i - 1][1] + f * (curve[i][1] - curve[i - 1][1])));
    }
  }
  return 100;
}

}  // namespace sm
