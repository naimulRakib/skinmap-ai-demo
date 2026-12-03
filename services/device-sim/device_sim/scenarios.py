from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Scenario:
    name: str
    description: str
    hydration_au: float
    ph: float
    tewl: float          # g/m2/h
    sebum: float         # ug/cm2
    melanin: float       # optics parameter, see physics.py
    hemoglobin: float
    skin_temp_c: float
    ambient_temp_c: float
    ambient_rh: float


# Zone multipliers/offsets relative to the scenario's "average face" values.
# T-zone is oilier; cheeks are drier and more vascular.
ZONES = {
    "forehead":   dict(sebum=1.35, hydration=0.95, tewl=1.00, hb=0.95, temp=0.0),
    "nose":       dict(sebum=1.55, hydration=0.90, tewl=1.05, hb=1.15, temp=-0.6),
    "leftCheek":  dict(sebum=0.75, hydration=1.05, tewl=0.95, hb=1.20, temp=0.0),
    "rightCheek": dict(sebum=0.75, hydration=1.05, tewl=0.95, hb=1.20, temp=0.0),
    "chin":       dict(sebum=1.10, hydration=0.98, tewl=1.00, hb=1.00, temp=-0.3),
}

_S = [
    Scenario("balanced", "Healthy, normal skin; air-conditioned room",
             hydration_au=55, ph=5.0, tewl=9, sebum=90, melanin=0.45, hemoglobin=0.20,
             skin_temp_c=32.5, ambient_temp_c=25, ambient_rh=55),
    Scenario("oily_tzone", "Oily T-zone, slightly alkaline, good hydration",
             hydration_au=50, ph=5.3, tewl=11, sebum=150, melanin=0.45, hemoglobin=0.22,
             skin_temp_c=33.0, ambient_temp_c=28, ambient_rh=65),
    Scenario("dehydrated", "Dehydrated, high water loss, weak barrier",
             hydration_au=26, ph=5.7, tewl=24, sebum=45, melanin=0.45, hemoglobin=0.24,
             skin_temp_c=32.0, ambient_temp_c=22, ambient_rh=35),
    Scenario("irritated", "Irritated: erythema up, alkaline pH, high TEWL",
             hydration_au=38, ph=6.3, tewl=30, sebum=70, melanin=0.45, hemoglobin=0.50,
             skin_temp_c=33.6, ambient_temp_c=26, ambient_rh=50),
    Scenario("humid_dhaka", "Hot, humid Dhaka summer afternoon",
             hydration_au=58, ph=5.1, tewl=6, sebum=140, melanin=0.55, hemoglobin=0.22,
             skin_temp_c=34.0, ambient_temp_c=33, ambient_rh=82),
]
SCENARIOS: dict[str, Scenario] = {s.name: s for s in _S}
DEFAULT_SCENARIO = "balanced"
