// BLE GATT peripheral: streams frames, accepts commands. Arduino-only (NimBLE-Arduino 2.x).
#pragma once
#include <stddef.h>
#include <stdint.h>

#include "packet.h"

namespace sm {

class BleLink {
 public:
  using CommandHandler = void (*)(const Command&);
  // Starts advertising `name` with the SkinMap service UUID.
  void begin(const char* name, CommandHandler onCommand);
  bool connected() const;
  // True once after the app enables notifications on the event characteristic, i.e. the moment it can
  // actually receive a hello (an event sent at connection time is lost: the app has not subscribed yet).
  bool takeSubscribed();
  void notifyFrame(const uint8_t* data, size_t len);
  void notifyEvent(uint8_t event, uint8_t arg);
  // ATT payload size negotiated with the central, in bytes (23-3=20 means the frame will NOT fit).
  uint16_t payloadLimit() const;
};

}  // namespace sm
