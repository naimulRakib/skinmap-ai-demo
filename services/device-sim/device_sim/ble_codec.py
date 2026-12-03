"""Reference codec for the probe's BLE frame. Table-driven from packages/contracts/ble-protocol.json.

Quantisation: round half AWAY from zero (matches C++ lroundf; the TS codec does the same).
"""
from __future__ import annotations

import json
import math
import struct
from functools import lru_cache
from pathlib import Path
from typing import Any

PROTOCOL_PATH = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "ble-protocol.json"
_FMT = {"u8": "B", "i16": "h", "u16": "H", "u32": "I"}
_LIMITS = {"u8": (0, 255), "i16": (-32768, 32767), "u16": (0, 65535), "u32": (0, 2**32 - 1)}


@lru_cache(maxsize=1)
def protocol() -> dict[str, Any]:
    return json.loads(PROTOCOL_PATH.read_text())


def frame_size() -> int:
    return sum(struct.calcsize("<" + _FMT[f["type"]]) for f in protocol()["fields"])


def _round(x: float) -> int:
    return int(math.copysign(math.floor(abs(x) + 0.5), x))


def _get(d: dict, dotted: str):
    cur: Any = d
    for part in dotted.split("."):
        if not isinstance(cur, dict) or part not in cur or cur[part] is None:
            return None
        cur = cur[part]
    return cur


def _set(d: dict, dotted: str, value) -> None:
    parts = dotted.split(".")
    for p in parts[:-1]:
        d = d.setdefault(p, {})
    d[parts[-1]] = value


def encode(pkt: dict[str, Any], uptime_ms: int) -> bytes:
    """SensorPacket dict (+ device uptime) -> frame bytes."""
    p = protocol()
    zones = p["zones"]
    flag_bits = p["flags"]
    flags = 0
    if pkt.get("contact"):
        flags |= 1 << flag_bits["contact"]
    for f in p["fields"]:
        if "flag" in f and _get(pkt, f["name"]) is not None:
            flags |= 1 << flag_bits[f["flag"]]
    out = bytearray()
    for f in p["fields"]:
        name, typ = f["name"], f["type"]
        if name == "flags":
            raw = flags
        elif name == "zone":
            raw = zones.index(pkt["zone"])
        elif name == "uptimeMs":
            raw = uptime_ms
        else:
            v = _get(pkt, name)
            if v is None and "flag" not in f and name != "v":
                raise ValueError(f"missing required field {name}")
            if name == "v":
                v = pkt.get("v", 1)
            raw = 0 if v is None else _round(v * f.get("scale", 1))
        lo, hi = _LIMITS[typ]
        if not lo <= raw <= hi:
            raise ValueError(f"{name}={raw} out of range for {typ}")
        out += struct.pack("<" + _FMT[typ], raw)
    return bytes(out)


def decode(frame: bytes) -> dict[str, Any]:
    """Frame bytes -> SensorPacket-shaped dict (without deviceId/ts/source) plus uptimeMs."""
    p = protocol()
    if len(frame) != frame_size():
        raise ValueError(f"expected {frame_size()} bytes, got {len(frame)}")
    flag_bits = p["flags"]
    out: dict[str, Any] = {}
    off = 0
    raws: dict[str, int] = {}
    for f in p["fields"]:
        fmt = "<" + _FMT[f["type"]]
        raws[f["name"]] = struct.unpack_from(fmt, frame, off)[0]
        off += struct.calcsize(fmt)
    flags = raws["flags"]
    for f in p["fields"]:
        name = f["name"]
        if name == "flags":
            continue
        if "flag" in f and not flags & (1 << flag_bits[f["flag"]]):
            continue
        raw = raws[name]
        if name == "zone":
            _set(out, name, p["zones"][raw])
        elif "scale" in f:
            _set(out, name, raw / f["scale"])
        else:
            _set(out, name, raw)
    out["contact"] = bool(flags & (1 << flag_bits["contact"]))
    return out


def encode_command(cmd: dict[str, Any]) -> bytes | None:
    """DeviceCommand dict -> 2 command bytes, or None if BLE can't carry it (e.g. setScenario)."""
    p = protocol()
    c = cmd["cmd"]
    if c not in p["commands"]:
        return None
    arg = 0
    if c == "setZone":
        arg = p["zones"].index(cmd["zone"])
    elif c == "calibrate":
        arg = p["calibrateProbes"].index(cmd["probe"])
    return bytes([p["commands"][c], arg])
