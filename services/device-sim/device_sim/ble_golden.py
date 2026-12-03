"""Writes packages/contracts/ble-golden.json: input packets + the exact frame bytes (hex).

The TS decoder and the C++ encoder must both reproduce these. Regenerate with
`.venv/bin/python -m device_sim.ble_golden > ../../packages/contracts/ble-golden.json`
"""
import json

from . import ble_codec, physics
from .generator import ProbeSimulator

SPECTRAL = dict(f415=0.1234, f445=0.2345, f480=0.3456, f515=0.4567, f555=0.5, f590=0.6, f630=0.7, f680=0.8, clear=0.9, nir=1.25)


def vectors() -> list[dict]:
    out = []

    def add(name: str, pkt: dict, uptime: int):
        frame = ble_codec.encode(pkt, uptime)
        out.append({"name": name, "uptimeMs": uptime, "packet": pkt, "hex": frame.hex()})

    base = dict(v=1, seq=7, zone="nose", contact=True, batteryPct=87, skinTempC=32.45, ambientTempC=28.1, ambientRH=71.3,
                hydrationAU=55.4, tewl=9.6, ph=5.08, sebumUgCm2=123.4, spectral=SPECTRAL, melaninIndex=19.2, erythemaIndex=8.7)
    add("all_fields", base, 123456)
    add("probe_in_air_no_optionals", {k: v for k, v in base.items() if k not in ("tewl", "ph", "sebumUgCm2", "melaninIndex", "erythemaIndex")} | {"contact": False}, 4_000_000_000)
    add("only_ph", {k: v for k, v in base.items() if k not in ("tewl", "sebumUgCm2", "melaninIndex", "erythemaIndex")}, 1)
    add("negative_ambient_max_values", base | {"ambientTempC": -9.87, "zone": "chin", "seq": 2**32 - 1, "batteryPct": 100, "hydrationAU": 119.9, "ambientRH": 100.0}, 0)
    # two real simulator frames
    for scenario in ("balanced", "irritated"):
        sim = ProbeSimulator(scenario=scenario, always_contact=True)
        pkt = None
        for i in range(30):
            pkt = sim.next_packet(i / 5, 0)
        pkt = {k: v for k, v in pkt.items() if k not in ("deviceId", "ts", "source", "fw")}
        add(f"sim_{scenario}", pkt, 6000)
    return out


def optics_vectors() -> list[dict]:
    """Reflectance spectra and the indices the simulator's physics derives from them (firmware must agree)."""
    out = []
    for mel, hb in ((0.4, 0.2), (0.8, 0.2), (0.4, 0.5), (0.15, 0.05)):
        s = physics.spectrum(mel, hb)
        out.append({
            "melanin": mel, "hemoglobin": hb,
            "reflectance": [round(s[c], 6) for c in physics.CHANNELS],
            "melaninIndex": round(physics.melanin_index({c: round(s[c], 6) for c in physics.CHANNELS}), 4),
            "erythemaIndex": round(physics.erythema_index({c: round(s[c], 6) for c in physics.CHANNELS}), 4),
        })
    return out


def document() -> dict:
    return {"frameBytes": ble_codec.frame_size(), "vectors": vectors(), "optics": optics_vectors()}


if __name__ == "__main__":
    print(json.dumps(document(), indent=2))
