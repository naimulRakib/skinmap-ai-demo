#include "ble_link.h"

#include <Arduino.h>
#include <NimBLEDevice.h>
#include <atomic>

#include "config.h"

namespace sm {
namespace {

NimBLECharacteristic* gData = nullptr;
NimBLECharacteristic* gEvent = nullptr;
BleLink::CommandHandler gOnCommand = nullptr;
std::atomic<bool> gConnected{false};
std::atomic<bool> gSubscribed{false};
std::atomic<uint16_t> gMtu{23};

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer*, NimBLEConnInfo& info) override {
    gConnected = true;
    gMtu = 23;
    Serial.printf("[ble] connected: %s\n", info.getAddress().toString().c_str());
  }
  void onDisconnect(NimBLEServer*, NimBLEConnInfo&, int reason) override {
    gConnected = false;
    Serial.printf("[ble] disconnected (reason %d); advertising again\n", reason);
    NimBLEDevice::startAdvertising();
  }
  void onMTUChange(uint16_t mtu, NimBLEConnInfo&) override {
    gMtu = mtu;
    Serial.printf("[ble] MTU %u (payload %u, frame needs %d)\n", mtu, mtu - 3, SM_FRAME_BYTES);
  }
};

void sendError(uint8_t code) {
  uint8_t b[2];
  encodeEvent(SM_EVT_ERROR, code, b, sizeof(b));
  gEvent->setValue(b, sizeof(b));
  gEvent->notify();
}

class EventCallbacks : public NimBLECharacteristicCallbacks {
  void onSubscribe(NimBLECharacteristic*, NimBLEConnInfo&, uint16_t subValue) override {
    if (subValue & 1) gSubscribed = true;  // notifications enabled
  }
};

class CommandCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo&) override {
    const NimBLEAttValue v = c->getValue();
    Command cmd{};
    switch (parseCommand(v.data(), v.size(), cmd)) {
      case ParseResult::Ok:
        if (gOnCommand) gOnCommand(cmd);
        break;
      case ParseResult::BadArgument:
        sendError(SM_ERR_BAD_ARGUMENT);
        break;
      case ParseResult::BadCommand:
        sendError(SM_ERR_BAD_COMMAND);
        break;
    }
  }
};

ServerCallbacks gServerCb;
CommandCallbacks gCommandCb;
EventCallbacks gEventCb;

}  // namespace

void BleLink::begin(const char* name, CommandHandler onCommand) {
  gOnCommand = onCommand;
  NimBLEDevice::init(name);
  NimBLEDevice::setMTU(247);  // ask for a large ATT MTU so the 50-byte frame fits in one notification

  NimBLEServer* server = NimBLEDevice::createServer();
  server->setCallbacks(&gServerCb);
  NimBLEService* svc = server->createService(SM_SERVICE_UUID);

  gData = svc->createCharacteristic(SM_CHAR_DATA_UUID, NIMBLE_PROPERTY::NOTIFY);
  NimBLECharacteristic* cmd = svc->createCharacteristic(SM_CHAR_COMMAND_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  cmd->setCallbacks(&gCommandCb);
  gEvent = svc->createCharacteristic(SM_CHAR_EVENT_UUID, NIMBLE_PROPERTY::NOTIFY);
  gEvent->setCallbacks(&gEventCb);
  NimBLECharacteristic* info = svc->createCharacteristic(SM_CHAR_INFO_UUID, NIMBLE_PROPERTY::READ);
  info->setValue(std::string("fw=" SKINMAP_FW_VERSION ";proto=" "1" ";frame=50"));

  // NimBLE 2.x starts services together with the server; no explicit service start is needed
  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(svc->getUUID());
  adv->enableScanResponse(true);
  adv->start();
  Serial.printf("[ble] advertising as %s\n", name);
}

bool BleLink::connected() const { return gConnected; }
bool BleLink::takeSubscribed() { return gSubscribed.exchange(false); }
uint16_t BleLink::payloadLimit() const { return gMtu > 3 ? gMtu - 3 : 0; }

void BleLink::notifyFrame(const uint8_t* data, size_t len) {
  if (!gConnected || !gData) return;
  gData->setValue(data, len);
  gData->notify();
}

void BleLink::notifyEvent(uint8_t event, uint8_t arg) {
  if (!gConnected || !gEvent) return;
  uint8_t b[2];
  encodeEvent(event, arg, b, 2);
  gEvent->setValue(b, 2);
  gEvent->notify();
}

}  // namespace sm
