// Host-side unit tests (no board needed):  make test
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>

#include "../src/optics.h"
#include "../src/packet.h"
#include "golden_gen.h"

static int failures = 0, checks = 0;
#define CHECK(cond)                                                          \
  do {                                                                       \
    checks++;                                                                \
    if (!(cond)) { failures++; std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond); } \
  } while (0)
#define NEAR(a, b, tol)                                                      \
  do {                                                                       \
    checks++;                                                                \
    if (std::fabs((double)(a) - (double)(b)) > (tol)) {                      \
      failures++;                                                            \
      std::printf("FAIL %s:%d  %s=%g vs %s=%g (tol %g)\n", __FILE__, __LINE__, #a, (double)(a), #b, (double)(b), (double)(tol)); \
    }                                                                        \
  } while (0)

static std::string hexOf(const uint8_t* b, size_t n) {
  static const char* d = "0123456789abcdef";
  std::string s;
  for (size_t i = 0; i < n; i++) { s += d[b[i] >> 4]; s += d[b[i] & 15]; }
  return s;
}

static void testGoldenFrames() {
  for (const auto& g : GOLDEN_FRAMES) {
    uint8_t buf[SM_FRAME_BYTES];
    const size_t n = sm::encodeFrame(g.sample, buf, sizeof(buf));
    CHECK(n == SM_FRAME_BYTES);
    const std::string got = hexOf(buf, n);
    if (got != g.hex) std::printf("  golden '%s'\n    got  %s\n    want %s\n", g.name, got.c_str(), g.hex);
    CHECK(got == g.hex);
  }
}

static void testFrameBasics() {
  CHECK(SM_FRAME_BYTES == 50);
  uint8_t tiny[10];
  sm::ProbeSample s = GOLDEN_FRAMES[0].sample;
  CHECK(sm::encodeFrame(s, tiny, sizeof(tiny)) == 0);  // buffer too small

  // out-of-range values saturate, they do not wrap or crash
  s.hydrationAU = 7000.0f;
  s.skinTempC = -500.0f;
  s.batteryPct = 250;
  s.zone = 99;
  uint8_t b[SM_FRAME_BYTES];
  CHECK(sm::encodeFrame(s, b, sizeof(b)) == SM_FRAME_BYTES);
  CHECK(b[SM_OFF_HYDRATION_AU] == 0xff && b[SM_OFF_HYDRATION_AU + 1] == 0xff);
  CHECK(b[SM_OFF_BATTERY_PCT] == 100);
  CHECK(b[SM_OFF_ZONE] == 0);
  const int16_t skin = (int16_t)(b[SM_OFF_SKIN_TEMP_C] | (b[SM_OFF_SKIN_TEMP_C + 1] << 8));
  CHECK(skin == -32768);

  // absent optional fields leave their bytes zero and their flag bits clear
  sm::ProbeSample air = GOLDEN_FRAMES[1].sample;
  sm::encodeFrame(air, b, sizeof(b));
  CHECK((b[SM_OFF_FLAGS] & (SM_FLAG_TEWL | SM_FLAG_PH | SM_FLAG_SEBUM | SM_FLAG_INDICES | SM_FLAG_CONTACT)) == 0);
  CHECK(b[SM_OFF_PH] == 0 && b[SM_OFF_PH + 1] == 0);
}

static void testCommands() {
  sm::Command c{};
  const uint8_t start[] = {SM_CMD_START, 0}, zone[] = {SM_CMD_SET_ZONE, 4}, badZone[] = {SM_CMD_SET_ZONE, 5};
  const uint8_t cal[] = {SM_CMD_CALIBRATE, SM_PROBE_WHITE_TILE}, badCal[] = {SM_CMD_CALIBRATE, 9}, unknown[] = {77, 0}, one[] = {1};
  CHECK(sm::parseCommand(start, 2, c) == sm::ParseResult::Ok && c.id == SM_CMD_START);
  CHECK(sm::parseCommand(zone, 2, c) == sm::ParseResult::Ok && c.arg == 4);
  CHECK(sm::parseCommand(badZone, 2, c) == sm::ParseResult::BadArgument);
  CHECK(sm::parseCommand(cal, 2, c) == sm::ParseResult::Ok && c.arg == 2);
  CHECK(sm::parseCommand(badCal, 2, c) == sm::ParseResult::BadArgument);
  CHECK(sm::parseCommand(unknown, 2, c) == sm::ParseResult::BadCommand);
  CHECK(sm::parseCommand(one, 1, c) == sm::ParseResult::BadCommand);
  CHECK(sm::parseCommand(nullptr, 0, c) == sm::ParseResult::BadCommand);

  uint8_t ev[2];
  CHECK(sm::encodeEvent(SM_EVT_ACK, SM_CMD_SET_ZONE, ev, 2) == 2 && ev[0] == SM_EVT_ACK && ev[1] == SM_CMD_SET_ZONE);
  CHECK(sm::encodeEvent(SM_EVT_ACK, 0, ev, 1) == 0);
}

static void testOpticsMatchPython() {
  for (const auto& o : GOLDEN_OPTICS) {
    NEAR(sm::melaninIndex(o.reflectance), o.melaninIndex, 0.02);
    NEAR(sm::erythemaIndex(o.reflectance), o.erythemaIndex, 0.05);
  }
  // reflectance: counts / white, clamped, and zero white means "uncalibrated"
  uint16_t counts[10] = {500, 0, 0, 0, 0, 0, 0, 0, 0, 3000}, white[10] = {1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000};
  float r[10];
  sm::reflectance(counts, white, r);
  NEAR(r[0], 0.5, 1e-6);
  NEAR(r[9], 1.5, 1e-6);  // clamped
  uint16_t zeroWhite[10] = {0};
  sm::reflectance(counts, zeroWhite, r);
  NEAR(r[0], 0.0, 1e-9);
}

static void testTewl() {
  NEAR(sm::absoluteHumidity(25.0f, 50.0f), 11.5, 0.2);  // known: ~11.5 g/m^3 at 25 C / 50 %RH
  NEAR(sm::absoluteHumidity(32.0f, 80.0f), 27.0, 0.3);  // saturation at 32 C is ~33.8 g/m^3

  // build a chamber whose absolute humidity rises 0.12 g/m^3 per second; height 1 cm -> 0.12*3600*0.01 = 4.32 g/m^2/h
  sm::ChamberPoint pts[8];
  const float t = 32.0f;
  for (int i = 0; i < 8; i++) {
    const float ah = 10.0f + 0.12f * i * 0.5f;  // sampled every 0.5 s
    // invert AH -> RH at fixed temperature
    const float rh = ah / sm::absoluteHumidity(t, 100.0f) * 100.0f;
    pts[i] = {i * 0.5f, t, rh};
  }
  NEAR(sm::tewlFromChamber(pts, 8, 0.01f), 4.32, 0.1);
  CHECK(sm::tewlFromChamber(pts, 2, 0.01f) < 0);           // too few points
  sm::ChamberPoint same[3] = {{1, t, 50}, {1, t, 50}, {1, t, 50}};
  CHECK(sm::tewlFromChamber(same, 3, 0.01f) < 0);          // no time spread
  sm::ChamberPoint falling[4] = {{0, t, 60}, {1, t, 55}, {2, t, 50}, {3, t, 45}};
  NEAR(sm::tewlFromChamber(falling, 4, 0.01f), 0.0, 1e-9);  // drying chamber never reports negative water loss
}

static void testPh() {
  sm::PhCal cal{177.0f, 0.0f, true};  // typical electrode: +177 mV at pH 4, 0 mV at pH 7 (59 mV/pH)
  NEAR(sm::phFromMillivolts(177.0f, cal), 4.0, 1e-4);
  NEAR(sm::phFromMillivolts(0.0f, cal), 7.0, 1e-4);
  NEAR(sm::phFromMillivolts(59.0f, cal), 6.0, 1e-3);
  NEAR(sm::phFromMillivolts(-59.0f, cal), 8.0, 1e-3);
  CHECK(sm::phFromMillivolts(0.0f, sm::PhCal{0, 0, false}) < 0);        // not calibrated
  CHECK(sm::phFromMillivolts(0.0f, sm::PhCal{10, 10.2f, true}) < 0);    // degenerate calibration
}

static void testHydrationAndBattery() {
  sm::HydrationCal h{5.0f, 4.0f};
  NEAR(sm::hydrationAU(5.0f, h), 0.0, 1e-6);
  NEAR(sm::hydrationAU(15.0f, h), 40.0, 1e-5);
  NEAR(sm::hydrationAU(4.0f, h), 0.0, 1e-6);       // below dry -> clamped at 0
  NEAR(sm::hydrationAU(100.0f, h), 120.0, 1e-6);   // clamped at the contract maximum

  CHECK(sm::batteryPercent(3.0f) == 0);
  CHECK(sm::batteryPercent(4.3f) == 100);
  uint8_t prev = 0;
  for (float v = 3.2f; v <= 4.25f; v += 0.01f) { const uint8_t p = sm::batteryPercent(v); CHECK(p >= prev); prev = p; }
  NEAR(sm::batteryPercent(3.8f), 55, 1);
}

int main() {
  testGoldenFrames();
  testFrameBasics();
  testCommands();
  testOpticsMatchPython();
  testTewl();
  testPh();
  testHydrationAndBattery();
  std::printf("%d checks, %d failures\n", checks, failures);
  return failures ? 1 : 0;
}
