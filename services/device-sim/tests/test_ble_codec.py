import json
import math
from pathlib import Path

import pytest

from device_sim import ble_codec, physics, schema
from device_sim.ble_golden import document
from device_sim.generator import ProbeSimulator
from device_sim.scenarios import SCENARIOS, ZONES

GOLDEN = Path(ble_codec.PROTOCOL_PATH).with_name("ble-golden.json")


def strip(pkt):
    return {k: v for k, v in pkt.items() if k not in ("deviceId", "ts", "source", "fw")}


def close(a, b, tol):
    return abs(a - b) <= tol + 1e-9


def assert_roundtrip(pkt, uptime):
    frame = ble_codec.encode(pkt, uptime)
    assert len(frame) == ble_codec.frame_size() == 50
    out = ble_codec.decode(frame)
    assert out["uptimeMs"] == uptime and out["zone"] == pkt["zone"] and out["contact"] == pkt["contact"]
    # every present field survives within half a quantisation step
    for f in ble_codec.protocol()["fields"]:
        n = f["name"]
        want = ble_codec._get(pkt, n)
        if n in ("flags", "zone", "uptimeMs") or want is None:
            continue
        got = ble_codec._get(out, n)
        assert got is not None, n
        assert close(got, want, 0.5 / f.get("scale", 1)), (n, got, want)
    # optional fields that were absent stay absent
    for n in ("tewl", "ph", "sebumUgCm2", "melaninIndex", "erythemaIndex"):
        assert (ble_codec._get(pkt, n) is None) == (ble_codec._get(out, n) is None), n


@pytest.mark.parametrize("scenario", sorted(SCENARIOS))
@pytest.mark.parametrize("zone", sorted(ZONES))
def test_simulator_frames_round_trip_and_still_satisfy_the_contract(scenario, zone):
    sim = ProbeSimulator(scenario=scenario, zone=zone)
    for i in range(40):
        pkt = sim.next_packet(i / 5, 0)   # includes the in-air phase (no optionals)
        assert_roundtrip(strip(pkt), i * 200)
        decoded = ble_codec.decode(ble_codec.encode(strip(pkt), i * 200))
        full = dict(decoded, deviceId="x", ts=1, source="ble", v=1)
        full.pop("uptimeMs")
        assert schema.errors("sensor-packet", full) == [], full


def test_optional_fields_are_flagged_not_zero_filled():
    pkt = strip(ProbeSimulator(always_contact=True).next_packet(5.0, 0))
    air = {k: v for k, v in pkt.items() if k not in ("tewl", "ph", "sebumUgCm2", "melaninIndex", "erythemaIndex")} | {"contact": False}
    out = ble_codec.decode(ble_codec.encode(air, 0))
    assert "ph" not in out and "tewl" not in out and out["contact"] is False


def test_out_of_range_and_missing_required_fields_are_rejected():
    pkt = strip(ProbeSimulator(always_contact=True).next_packet(5.0, 0))
    with pytest.raises(ValueError):
        ble_codec.encode(pkt | {"hydrationAU": 7000.0}, 0)    # u16 overflow
    with pytest.raises(ValueError):
        ble_codec.encode({k: v for k, v in pkt.items() if k != "skinTempC"}, 0)
    with pytest.raises(ValueError):
        ble_codec.decode(b"\x01\x00")


def test_rounding_is_half_away_from_zero():
    assert [ble_codec._round(x) for x in (0.5, 1.5, -0.5, -1.5, 2.4, -2.4)] == [1, 2, -1, -2, 2, -2]


def test_commands_encode_to_two_bytes_and_unsupported_ones_to_none():
    assert ble_codec.encode_command({"cmd": "start"}) == bytes([1, 0])
    assert ble_codec.encode_command({"cmd": "stop"}) == bytes([2, 0])
    assert ble_codec.encode_command({"cmd": "setZone", "zone": "chin"}) == bytes([3, 4])
    assert ble_codec.encode_command({"cmd": "calibrate", "probe": "whiteTile"}) == bytes([4, 2])
    assert ble_codec.encode_command({"cmd": "setScenario", "scenario": "x"}) is None


def test_protocol_matches_the_zod_contract():
    p = ble_codec.protocol()
    sensor_schema = json.loads((ble_codec.PROTOCOL_PATH.parent / "schemas" / "sensor-packet.schema.json").read_text())
    assert p["zones"] == sensor_schema["properties"]["zone"]["enum"]
    cmd_schema = json.loads((ble_codec.PROTOCOL_PATH.parent / "schemas" / "device-command.schema.json").read_text())
    probes = next(o for o in cmd_schema["oneOf"] if o["properties"]["cmd"].get("const") == "calibrate")["properties"]["probe"]["enum"]
    assert p["calibrateProbes"] == probes
    spectral = [f["name"].split(".")[1] for f in p["fields"] if f["name"].startswith("spectral.")]
    assert spectral == list(sensor_schema["properties"]["spectral"]["properties"])


def test_firmware_optics_constants_equal_the_simulator_physics():
    o = ble_codec.protocol()["optics"]
    assert o["scatter"] == physics.SCATTER
    for ch in ("f555", "f630", "f680"):
        assert o["melK"][ch] == physics.MEL_K[ch]


def test_golden_file_is_up_to_date():
    stored = json.loads(GOLDEN.read_text())
    assert stored == json.loads(json.dumps(document())), \
        "run: .venv/bin/python -m device_sim.ble_golden > ../../packages/contracts/ble-golden.json"
