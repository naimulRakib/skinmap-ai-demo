// Sensor drivers + measurement pipeline. Arduino-only. Build with -DSKINMAP_SYNTHETIC_SENSORS=1 to run
// the whole firmware (BLE included) with no sensors attached.
#pragma once
#include "calibration.h"
#include "packet.h"

namespace sm {

class ProbeSensors {
 public:
  // Initialise buses and drivers. Returns false if a critical sensor is missing (details in lastFault()).
  bool begin();
  void setZone(uint8_t zone);
  // Takes one reading. Called every cfg::kSampleIntervalMs.
  void sample(ProbeSample& out);
  // SM_PROBE_*: runs a calibration step. Returns false on failure (details in lastFault()).
  bool calibrate(uint8_t probe);
  const char* lastFault() const { return fault_; }

 private:
  struct Impl;
  Impl* impl_ = nullptr;
  const char* fault_ = "";
};

}  // namespace sm
