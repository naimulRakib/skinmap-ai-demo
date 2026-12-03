"""Demo-grade optics: skin reflectance from melanin + haemoglobin content.

NOT a clinical model. It only has to be (a) monotonic and (b) shaped like the
AS7341 channels so the app, the fusion layer and the future firmware agree on
how Mexameter-like indices are derived from the spectrum. Firmware must
calibrate against a white reference tile and a reference instrument.
"""
from __future__ import annotations

import math

CHANNELS = ["f415", "f445", "f480", "f515", "f555", "f590", "f630", "f680", "clear", "nir"]

# absorption coefficients per channel (relative units)
MEL_K = dict(f415=1.6, f445=1.35, f480=1.1, f515=0.9, f555=0.75, f590=0.6, f630=0.45, f680=0.35, clear=0.8, nir=0.2)
# haemoglobin: strong Soret band at 415, oxyHb dips near 542/577 (-> f555/f590), almost transparent > 620
HB_K = dict(f415=1.2, f445=0.4, f480=0.3, f515=0.55, f555=0.9, f590=0.8, f630=0.1, f680=0.05, clear=0.35, nir=0.02)

SCATTER = 0.75  # diffuse scattering ceiling of dermis vs white tile
AIR_REFLECTANCE = 0.03  # probe in air, looking into the black shroud


def spectrum(melanin: float, hemoglobin: float) -> dict[str, float]:
    """Reflectance (0..1.5) per channel. melanin ~0.15..1.2, hemoglobin ~0.05..0.6."""
    return {c: SCATTER * math.exp(-(MEL_K[c] * melanin + HB_K[c] * hemoglobin)) for c in CHANNELS}


def air_spectrum() -> dict[str, float]:
    return {c: AIR_REFLECTANCE for c in CHANNELS}


def melanin_index(s: dict[str, float]) -> float:
    """MI = 100 * log10(1 / R680)."""
    return max(0.0, 100.0 * math.log10(1.0 / max(s["f680"], 1e-4)))


def erythema_index(s: dict[str, float]) -> float:
    """EI = 100*log10(R630/R555), minus the melanin cross-talk estimated from MI."""
    raw = 100.0 * math.log10(max(s["f630"], 1e-4) / max(s["f555"], 1e-4))
    cross = (MEL_K["f555"] - MEL_K["f630"]) / MEL_K["f680"] * _melanin_signal(s)
    return max(0.0, raw - cross)


def _melanin_signal(s: dict[str, float]) -> float:
    """MI with the constant scatter offset removed, so it scales with melanin content only."""
    return melanin_index(s) + 100.0 * math.log10(SCATTER)
