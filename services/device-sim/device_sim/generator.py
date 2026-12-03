"""Deterministic probe simulator. No wall-clock inside: callers pass session time `t` (seconds)."""
from __future__ import annotations

import math
import random
from typing import Any

from . import physics
from .scenarios import DEFAULT_SCENARIO, SCENARIOS, ZONES

APPROACH_DELAY_S = 1.5   # probe is in air for this long after start / zone change
TAU = dict(hydration=0.8, skin_temp=2.0, ph=3.0, tewl=4.0, sebum=1.5)  # settling time constants (s)
FW = "sim-0.1"


class _Drift:
    """Slow AR(1) wander so values are not stationary noise."""

    def __init__(self, rng: random.Random, sigma: float, rho: float = 0.97):
        self.rng, self.sigma, self.rho, self.x = rng, sigma, rho, 0.0

    def step(self) -> float:
        self.x = self.rho * self.x + self.rng.gauss(0, self.sigma * math.sqrt(1 - self.rho**2))
        return self.x


class ProbeSimulator:
    def __init__(self, device_id: str = "sim-001", scenario: str = DEFAULT_SCENARIO,
                 zone: str = "leftCheek", seed: int = 7, always_contact: bool = False):
        self.device_id = device_id
        self.rng = random.Random(seed)
        self.seq = 0
        self.zone = zone
        self.running = True
        self.always_contact = always_contact
        self.scenario = SCENARIOS[scenario]
        self.contact_since: float | None = None   # session time when probe touched skin
        self._pending_since: float | None = 0.0   # time the probe started approaching
        self.ph_offset = 0.0                      # simulated electrode calibration error
        self.battery = 92.0
        self._d = {k: _Drift(self.rng, s) for k, s in dict(
            hydration=2.0, ph=0.06, tewl=1.0, sebum=6.0, hb=0.015, mel=0.01, temp=0.15).items()}

    # ---- commands -------------------------------------------------------
    def set_scenario(self, name: str) -> None:
        if name not in SCENARIOS:
            raise ValueError(f"unknown scenario {name!r}; have {sorted(SCENARIOS)}")
        self.scenario = SCENARIOS[name]
        self._lift(None)

    def set_zone(self, zone: str, t: float) -> None:
        if zone not in ZONES:
            raise ValueError(f"unknown zone {zone!r}")
        self.zone = zone
        self._lift(t)

    def start(self, t: float) -> None:
        self.running = True
        self._lift(t)

    def stop(self) -> None:
        self.running = False

    def calibrate(self, probe: str) -> None:
        if probe in ("ph4", "ph7"):
            self.ph_offset = 0.0

    def _lift(self, t: float | None) -> None:
        self.contact_since = None
        self._pending_since = t if t is not None else self._pending_since

    # ---- sampling -------------------------------------------------------
    def _in_contact(self, t: float) -> bool:
        if self.always_contact:
            if self.contact_since is None:
                self.contact_since = t
            return True
        if self.contact_since is None and self._pending_since is not None \
                and t - self._pending_since >= APPROACH_DELAY_S:
            self.contact_since = t
        return self.contact_since is not None

    def next_packet(self, t: float, now_ms: int) -> dict[str, Any]:
        sc, z = self.scenario, ZONES[self.zone]
        d = {k: v.step() for k, v in self._d.items()}
        contact = self._in_contact(t)
        age = (t - self.contact_since) if contact else 0.0

        def settle(target: float, start: float, key: str) -> float:
            return target + (start - target) * math.exp(-age / TAU[key])

        amb_t = sc.ambient_temp_c + d["temp"]
        amb_rh = min(100.0, max(0.0, sc.ambient_rh + d["temp"] * 2))
        pkt: dict[str, Any] = dict(
            v=1, deviceId=self.device_id, seq=self.seq, ts=now_ms, source="sim",
            zone=self.zone, contact=contact, ambientTempC=round(amb_t, 2), ambientRH=round(amb_rh, 1),
            batteryPct=round(self.battery, 1), fw=FW,
        )
        n = lambda s: self.rng.gauss(0, s)  # measurement noise

        if contact:
            skin_t = settle(sc.skin_temp_c + z["temp"] + d["temp"], amb_t, "skin_temp")
            hyd = settle(sc.hydration_au * z["hydration"] + d["hydration"], 2.0, "hydration") + n(0.6)
            ph = settle(sc.ph + d["ph"] + self.ph_offset, 7.0, "ph") + n(0.02)
            tewl = settle(sc.tewl * z["tewl"] + d["tewl"], 0.0, "tewl") + n(0.3)
            sebum = settle(sc.sebum * z["sebum"] + d["sebum"], 0.0, "sebum") + n(2.0)
            spec = physics.spectrum(max(0.05, sc.melanin + d["mel"]), max(0.02, sc.hemoglobin * z["hb"] + d["hb"]))
            spec = {k: min(1.5, max(0.0, v + n(0.004))) for k, v in spec.items()}
            pkt.update(
                skinTempC=round(min(45, max(15, skin_t + n(0.05))), 2),
                hydrationAU=round(min(120, max(0, hyd)), 1),
                ph=round(min(9, max(3, ph)), 2),
                tewl=round(min(150, max(0, tewl)), 1),
                sebumUgCm2=round(min(400, max(0, sebum)), 1),
            )
        else:
            spec = {k: min(1.5, max(0.0, v + n(0.002))) for k, v in physics.air_spectrum().items()}
            pkt.update(skinTempC=round(min(45, max(15, amb_t + 1.0 + n(0.05))), 2),
                       hydrationAU=round(max(0.0, 1.5 + n(0.4)), 1))

        pkt["spectral"] = {k: round(v, 4) for k, v in spec.items()}
        if contact:
            pkt["melaninIndex"] = round(min(999, physics.melanin_index(spec)), 1)
            pkt["erythemaIndex"] = round(min(999, physics.erythema_index(spec)), 1)

        self.seq += 1
        self.battery = max(0.0, self.battery - 0.0005)
        return pkt
