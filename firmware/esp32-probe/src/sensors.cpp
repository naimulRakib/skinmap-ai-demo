#include "sensors.h"

#include <Arduino.h>
#include <math.h>

#include "config.h"
#include "optics.h"

#if !SKINMAP_SYNTHETIC_SENSORS
#include <Adafruit_ADS1X15.h>
#include <Adafruit_AS7341.h>
#include <Adafruit_MLX90614.h>
#include <Adafruit_SHT4x.h>
#include <Wire.h>
#endif

namespace sm {

#if SKINMAP_SYNTHETIC_SENSORS
// ──────────────────────── synthetic sensors (BLE bring-up, no hardware) ────────────────────────
struct ProbeSensors::Impl {
  uint8_t zone = SM_ZONE_LEFT_CHEEK;
  uint32_t seq = 0;
  uint32_t approachSinceMs = 0;
};

bool ProbeSensors::begin() {
  impl_ = new Impl();
  impl_->approachSinceMs = millis();
  Serial.println("[sensors] SYNTHETIC mode: no hardware is read");
  return true;
}
void ProbeSensors::setZone(uint8_t zone) {
  impl_->zone = zone;
  impl_->approachSinceMs = millis();  // probe lifted: contact resumes after the approach delay
}
bool ProbeSensors::calibrate(uint8_t) { return true; }

void ProbeSensors::sample(ProbeSample& s) {
  static const float melK[10] = {1.6f, 1.35f, 1.1f, 0.9f, 0.75f, 0.6f, 0.45f, 0.35f, 0.8f, 0.2f};
  static const float hbK[10] = {1.2f, 0.4f, 0.3f, 0.55f, 0.9f, 0.8f, 0.1f, 0.05f, 0.35f, 0.02f};
  const uint32_t now = millis();
  const bool contact = now - impl_->approachSinceMs > 1500;
  const float t = now / 1000.0f;
  s = {};
  s.contact = contact;
  s.zone = impl_->zone;
  s.batteryPct = 90;
  s.seq = impl_->seq++;
  s.uptimeMs = now;
  s.ambientTempC = 28.0f + 0.3f * sinf(t / 30.0f);
  s.ambientRH = 65.0f + 2.0f * sinf(t / 20.0f);
  s.skinTempC = contact ? 32.5f + 0.1f * sinf(t) : s.ambientTempC + 1.0f;
  s.hydrationAU = contact ? 52.0f + 3.0f * sinf(t / 4.0f) : 1.5f;
  for (int i = 0; i < kSpectralChannels; i++) {
    s.spectral[i] = contact ? SM_OPTICS_SCATTER * expf(-(melK[i] * 0.45f + hbK[i] * 0.2f)) : 0.03f;
  }
  if (contact) {
    s.hasTewl = s.hasPh = s.hasSebum = s.hasIndices = true;
    s.tewl = 9.0f + 0.5f * sinf(t / 5.0f);
    s.ph = 5.0f + 0.05f * sinf(t / 7.0f);
    s.sebumUgCm2 = 90.0f;
    s.melaninIndex = melaninIndex(s.spectral);
    s.erythemaIndex = erythemaIndex(s.spectral);
  }
}

#else
// ──────────────────────── real hardware ────────────────────────
namespace {

// Minimal TI FDC1004 capacitance-to-digital driver (single-ended, one channel, CAPDAC = 0).
class Fdc1004 {
 public:
  bool begin(TwoWire& w) {
    w_ = &w;
    uint16_t id = 0;
    return read16(0x7F, id) && id == 0x1004;  // device ID register
  }
  bool readPf(uint8_t ch, float& pf) {
    // CONF_MEASn: CHA = ch, CHB = disabled (0b100), CAPDAC = 0
    if (!write16(0x08 + ch, (static_cast<uint16_t>(ch) << 13) | (0b100 << 10))) return false;
    // FDC_CONF: 100 S/s, one-shot, start measurement n (bit 7-ch)
    if (!write16(0x0C, (0b01 << 10) | (1 << (7 - ch)))) return false;
    for (int i = 0; i < 30; i++) {  // DONE_n is bit 3-ch
      uint16_t conf = 0;
      if (!read16(0x0C, conf)) return false;
      if (conf & (1 << (3 - ch))) break;
      delay(1);
      if (i == 29) return false;
    }
    uint16_t msb = 0, lsb = 0;
    if (!read16(0x00 + 2 * ch, msb) || !read16(0x01 + 2 * ch, lsb)) return false;
    int32_t raw = (static_cast<int32_t>(msb) << 8) | (lsb >> 8);  // 24-bit two's complement
    if (raw & 0x800000) raw |= 0xFF000000;
    pf = raw / 524288.0f;  // 2^19; datasheet: C(pF) = raw / 2^19 + CAPDAC * 3.125
    return true;
  }

 private:
  static constexpr uint8_t kAddr = 0x50;
  TwoWire* w_ = nullptr;
  bool write16(uint8_t reg, uint16_t v) {
    w_->beginTransmission(kAddr);
    w_->write(reg);
    w_->write(v >> 8);
    w_->write(v & 0xff);
    return w_->endTransmission() == 0;
  }
  bool read16(uint8_t reg, uint16_t& v) {
    w_->beginTransmission(kAddr);
    w_->write(reg);
    if (w_->endTransmission(false) != 0) return false;
    if (w_->requestFrom(kAddr, static_cast<uint8_t>(2)) != 2) return false;
    v = (w_->read() << 8) | w_->read();
    return true;
  }
};

}  // namespace

struct ProbeSensors::Impl {
  Adafruit_SHT4x shtAmbient, shtChamber;
  Adafruit_MLX90614 mlx;
  Adafruit_AS7341 as7341;
  Adafruit_ADS1115 ads;
  Fdc1004 fdc;
  Calibration cal;
  bool hasMlx = false, hasAs7341 = false, hasAds = false, hasFdc = false, hasChamber = false;
  bool havePh4 = false, havePh7 = false;  // restored from NVS: a stored valid calibration has both points

  uint8_t zone = SM_ZONE_LEFT_CHEEK;
  uint32_t seq = 0;
  bool contact = false;
  uint32_t contactSinceMs = 0;
  ChamberPoint ring[cfg::kChamberWindow];
  int ringCount = 0, ringHead = 0;
  float lastPf = 0;
  bool ledOn = false;

  void setLed(bool on) {
    ledOn = on;
    digitalWrite(PIN_AS7341_LED, on ? HIGH : LOW);
  }
  void resetChamber() { ringCount = ringHead = 0; }
  void pushChamber(float t, float c, float rh) {
    ring[ringHead] = {t, c, rh};
    ringHead = (ringHead + 1) % cfg::kChamberWindow;
    if (ringCount < cfg::kChamberWindow) ringCount++;
  }
  // chronological copy of the ring for the regression
  int ringCopy(ChamberPoint* out) const {
    const int start = (ringHead - ringCount + cfg::kChamberWindow) % cfg::kChamberWindow;
    for (int i = 0; i < ringCount; i++) out[i] = ring[(start + i) % cfg::kChamberWindow];
    return ringCount;
  }
  bool readSpectral(uint16_t counts[kSpectralChannels]) {
    if (!hasAs7341 || !as7341.readAllChannels()) return false;
    const as7341_color_channel_t ch[kSpectralChannels] = {
        AS7341_CHANNEL_415nm_F1, AS7341_CHANNEL_445nm_F2, AS7341_CHANNEL_480nm_F3, AS7341_CHANNEL_515nm_F4,
        AS7341_CHANNEL_555nm_F5, AS7341_CHANNEL_590nm_F6, AS7341_CHANNEL_630nm_F7, AS7341_CHANNEL_680nm_F8,
        AS7341_CHANNEL_CLEAR,    AS7341_CHANNEL_NIR};
    for (int i = 0; i < kSpectralChannels; i++) counts[i] = as7341.getChannel(ch[i]);
    return true;
  }
  float readPhMv() {
    if (!hasAds) return NAN;
    return ads.computeVolts(ads.readADC_Differential_0_1()) * 1000.0f;
  }
  float readBatteryV() { return analogReadMilliVolts(PIN_VBAT_ADC) * cfg::kBatteryDividerRatio / 1000.0f; }
};

bool ProbeSensors::begin() {
  impl_ = new Impl();
  Impl& d = *impl_;
  pinMode(PIN_AS7341_LED, OUTPUT);
  d.setLed(false);
  Wire.begin(PIN_I2C0_SDA, PIN_I2C0_SCL, 400000);
  Wire1.begin(PIN_I2C1_SDA, PIN_I2C1_SCL, 400000);
  d.cal = loadCalibration();
  d.havePh4 = d.havePh7 = d.cal.ph.valid;

  bool ok = true;
  if (!d.shtAmbient.begin(&Wire)) { fault_ = "ambient SHT45 not found"; ok = false; }
  else d.shtAmbient.setPrecision(SHT4X_HIGH_PRECISION);
  d.hasChamber = d.shtChamber.begin(&Wire1);
  if (d.hasChamber) d.shtChamber.setPrecision(SHT4X_HIGH_PRECISION);
  else Serial.println("[sensors] chamber SHT45 missing: TEWL disabled");
  d.hasMlx = d.mlx.begin(0x5A, &Wire);
  if (!d.hasMlx) Serial.println("[sensors] MLX90614 missing: skin temperature falls back to ambient");
  d.hasFdc = d.fdc.begin(Wire);
  if (!d.hasFdc) { fault_ = "FDC1004 not found (no hydration/contact)"; ok = false; }
  d.hasAds = d.ads.begin(ADS1X15_ADDRESS, &Wire);
  if (d.hasAds) d.ads.setGain(GAIN_TWO);  // +/-2.048 V: pH electrode swings about +/-0.4 V
  else Serial.println("[sensors] ADS1115 missing: pH disabled");
  d.hasAs7341 = d.as7341.begin(AS7341_I2CADDR_DEFAULT, &Wire);
  if (d.hasAs7341) {
    d.as7341.setATIME(29);
    d.as7341.setASTEP(599);  // ~50 ms integration per channel group
    d.as7341.setGain(AS7341_GAIN_64X);
  } else {
    Serial.println("[sensors] AS7341 missing: no spectral/pigment data");
  }
  Serial.printf("[sensors] cal: pH %s, white tile %s, dry %.2f pF\n", d.cal.ph.valid ? "ok" : "NONE", d.cal.whiteValid ? "ok" : "NONE", d.cal.hyd.dryPf);
  return ok;
}

void ProbeSensors::setZone(uint8_t zone) {
  Impl& d = *impl_;
  d.zone = zone;
  d.contact = false;  // the probe is being moved: wait for fresh contact
  d.resetChamber();
}

void ProbeSensors::sample(ProbeSample& s) {
  Impl& d = *impl_;
  s = {};
  const uint32_t now = millis();

  sensors_event_t hum, temp;
  float ambT = NAN, ambRH = NAN;
  if (d.shtAmbient.getEvent(&hum, &temp)) { ambT = temp.temperature; ambRH = hum.relative_humidity; }

  // contact: capacitance rise over the dry baseline, with hysteresis
  float pf = d.lastPf;
  if (d.hasFdc) d.fdc.readPf(cfg::kFdcChannel, pf);
  d.lastPf = pf;
  const float rise = pf - d.cal.hyd.dryPf;
  const bool wasContact = d.contact;
  d.contact = d.contact ? rise > cfg::kContactOffPf : rise > cfg::kContactOnPf;
  if (d.contact && !wasContact) { d.contactSinceMs = now; d.resetChamber(); d.setLed(true); }
  if (!d.contact && wasContact) { d.resetChamber(); d.setLed(false); }

  s.contact = d.contact;
  s.zone = d.zone;
  s.seq = d.seq++;
  s.uptimeMs = now;
  s.batteryPct = batteryPercent(d.readBatteryV());
  s.ambientTempC = isnan(ambT) ? 0.0f : ambT;
  s.ambientRH = isnan(ambRH) ? 0.0f : ambRH;
  s.skinTempC = d.hasMlx ? d.mlx.readObjectTempC() : s.ambientTempC;
  s.hydrationAU = hydrationAU(pf, d.cal.hyd);

  // reflectance is measured in air too (dark shroud) so the app can see the sensor is alive
  uint16_t counts[kSpectralChannels];
  const bool spectralOk = d.readSpectral(counts);
  if (spectralOk && d.cal.whiteValid) reflectance(counts, d.cal.white, s.spectral);

  if (!d.contact) return;

  if (d.hasChamber && d.shtChamber.getEvent(&hum, &temp)) {
    d.pushChamber((now - d.contactSinceMs) / 1000.0f, temp.temperature, hum.relative_humidity);
    if (d.ringCount >= cfg::kTewlMinPoints) {
      ChamberPoint pts[cfg::kChamberWindow];
      const int n = d.ringCopy(pts);
      const float tewl = tewlFromChamber(pts, n, cfg::kChamberHeightM);
      if (tewl >= 0) { s.hasTewl = true; s.tewl = tewl; }
    }
  }
  if (d.cal.ph.valid) {
    const float mv = d.readPhMv();
    const float ph = isnan(mv) ? -1.0f : phFromMillivolts(mv, d.cal.ph);
    if (ph > 0) { s.hasPh = true; s.ph = ph; }
  }
  if (spectralOk && d.cal.whiteValid) {
    s.hasIndices = true;
    s.melaninIndex = melaninIndex(s.spectral);
    s.erythemaIndex = erythemaIndex(s.spectral);
  }
  // sebum module (opaque tape + photodiode) is not built yet: hasSebum stays false
}

bool ProbeSensors::calibrate(uint8_t probe) {
  Impl& d = *impl_;
  switch (probe) {
    case SM_PROBE_PH4:
    case SM_PROBE_PH7: {
      if (!d.hasAds) { fault_ = "no ADS1115"; return false; }
      float sum = 0;
      for (int i = 0; i < 20; i++) { sum += d.readPhMv(); delay(50); }
      const float mv = sum / 20.0f;
      (probe == SM_PROBE_PH4 ? d.cal.ph.mv4 : d.cal.ph.mv7) = mv;
      (probe == SM_PROBE_PH4 ? d.havePh4 : d.havePh7) = true;
      d.cal.ph.valid = d.havePh4 && d.havePh7 && fabsf(d.cal.ph.mv4 - d.cal.ph.mv7) > 20.0f;
      if (d.havePh4 && d.havePh7 && !d.cal.ph.valid) { fault_ = "pH buffers read the same: check the electrode"; return false; }
      break;
    }
    case SM_PROBE_WHITE_TILE: {
      if (!d.hasAs7341) { fault_ = "no AS7341"; return false; }
      d.setLed(true);
      delay(100);
      uint32_t acc[kSpectralChannels] = {0};
      for (int n = 0; n < 5; n++) {
        uint16_t c[kSpectralChannels];
        if (!d.readSpectral(c)) { d.setLed(false); fault_ = "spectral read failed"; return false; }
        for (int i = 0; i < kSpectralChannels; i++) acc[i] += c[i];
      }
      d.setLed(d.contact);
      for (int i = 0; i < kSpectralChannels; i++) d.cal.white[i] = static_cast<uint16_t>(acc[i] / 5);
      d.cal.whiteValid = d.cal.white[F555] > 100 && d.cal.white[F680] > 100;  // a dark/absent tile is rejected
      if (!d.cal.whiteValid) { fault_ = "white tile too dark"; return false; }
      break;
    }
    case SM_PROBE_DRY: {
      float sum = 0;
      int n = 0;
      for (int i = 0; i < 20; i++) { float pf; if (d.hasFdc && d.fdc.readPf(cfg::kFdcChannel, pf)) { sum += pf; n++; } delay(20); }
      if (n == 0) { fault_ = "no FDC1004"; return false; }
      d.cal.hyd.dryPf = sum / n;
      break;
    }
    default:
      return false;
  }
  saveCalibration(d.cal);
  return true;
}
#endif  // SKINMAP_SYNTHETIC_SENSORS

}  // namespace sm
