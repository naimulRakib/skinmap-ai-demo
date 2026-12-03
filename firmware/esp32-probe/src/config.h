// Board wiring and tuning. Pins are for an ESP32-S3-DevKitC-1; override any of them with -D in platformio.ini.
#pragma once
#include <stdint.h>

#define SKINMAP_FW_VERSION "0.1.0"

#ifndef PIN_I2C0_SDA
#define PIN_I2C0_SDA 8   // bus 0: ambient SHT45, MLX90614, AS7341, FDC1004, ADS1115
#endif
#ifndef PIN_I2C0_SCL
#define PIN_I2C0_SCL 9
#endif
#ifndef PIN_I2C1_SDA
#define PIN_I2C1_SDA 17  // bus 1: chamber SHT45 (second sensor with the same 0x44 address)
#endif
#ifndef PIN_I2C1_SCL
#define PIN_I2C1_SCL 18
#endif
#ifndef PIN_AS7341_LED
#define PIN_AS7341_LED 4  // white illumination LED through a MOSFET; HIGH = on
#endif
#ifndef PIN_VBAT_ADC
#define PIN_VBAT_ADC 1    // LiPo through a 1:2 divider
#endif

namespace cfg {
constexpr uint32_t kSampleIntervalMs = 200;     // 5 Hz stream
constexpr float kChamberHeightM = 0.01f;        // TEWL chamber volume / skin area (1 cm tall chamber)
constexpr int kChamberWindow = 25;              // samples used for the humidity slope (5 s)
constexpr int kTewlMinPoints = 15;              // wait this long on skin before reporting TEWL (3 s)
constexpr float kContactOnPf = 1.5f;            // capacitance rise over "dry" that means skin contact
constexpr float kContactOffPf = 0.8f;           // lower threshold for release (hysteresis)
constexpr uint8_t kFdcChannel = 0;              // FDC1004 CIN1: the interdigitated hydration electrode
constexpr float kBatteryDividerRatio = 2.0f;
constexpr float kDefaultAuPerPf = 4.0f;         // placeholder gain until calibrated against a reference
}  // namespace cfg
