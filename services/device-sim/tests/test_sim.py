import statistics as st

import pytest

from device_sim import physics, schema
from device_sim.generator import APPROACH_DELAY_S, ProbeSimulator
from device_sim.scenarios import SCENARIOS, ZONES
from device_sim.server import apply_command

HZ = 5


def run(sim: ProbeSimulator, seconds: float, t0: float = 0.0):
    return [sim.next_packet(t0 + i / HZ, 1_700_000_000_000 + int((t0 + i / HZ) * 1000))
            for i in range(int(seconds * HZ))]


def settled(pkts, after=6.0):
    return [p for p in pkts if p["contact"]][int(after * HZ):]


@pytest.mark.parametrize("scenario", sorted(SCENARIOS))
@pytest.mark.parametrize("zone", sorted(ZONES))
def test_every_packet_matches_contract_schema(scenario, zone):
    sim = ProbeSimulator(scenario=scenario, zone=zone)
    for p in run(sim, 15):
        assert schema.errors("sensor-packet", p) == [], p


def test_deterministic_for_same_seed():
    a = run(ProbeSimulator(seed=3), 5)
    b = run(ProbeSimulator(seed=3), 5)
    assert a == b


def test_approach_phase_then_contact():
    pk = run(ProbeSimulator(), 6)
    for p in pk:
        t = p["seq"] / HZ
        if t < APPROACH_DELAY_S:
            assert not p["contact"] and "ph" not in p and "tewl" not in p and "melaninIndex" not in p
        elif t > APPROACH_DELAY_S + 0.5:
            assert p["contact"] and "ph" in p and "tewl" in p and "erythemaIndex" in p


def test_ph_electrode_settles_slowly_from_neutral():
    pk = [p for p in run(ProbeSimulator(scenario="balanced"), 15) if p["contact"]]
    assert pk[0]["ph"] > 5.8          # starts near neutral
    assert abs(st.mean(p["ph"] for p in pk[-10:]) - 5.0) < 0.2


def test_scenarios_order_physiology_as_expected():
    def mean(scn, key, zone="leftCheek"):
        pk = settled(run(ProbeSimulator(scenario=scn, zone=zone), 20))
        return st.mean(p[key] for p in pk)

    assert mean("dehydrated", "hydrationAU") < mean("balanced", "hydrationAU") - 15
    assert mean("dehydrated", "tewl") > mean("balanced", "tewl") + 8
    assert mean("irritated", "ph") > mean("balanced", "ph") + 0.8
    assert mean("irritated", "erythemaIndex") > mean("balanced", "erythemaIndex") + 8
    assert mean("oily_tzone", "sebumUgCm2") > mean("balanced", "sebumUgCm2")
    assert mean("balanced", "sebumUgCm2", "nose") > mean("balanced", "sebumUgCm2", "leftCheek")


def test_healthy_skin_ph_in_literature_range():
    pk = settled(run(ProbeSimulator(scenario="balanced"), 20))
    assert 4.5 <= st.mean(p["ph"] for p in pk) <= 5.5   # Lambers 2006


def test_spectral_indices_are_monotonic():
    base = physics.spectrum(0.4, 0.2)
    darker = physics.spectrum(0.8, 0.2)
    redder = physics.spectrum(0.4, 0.5)
    assert physics.melanin_index(darker) > physics.melanin_index(base) + 4
    assert physics.erythema_index(redder) > physics.erythema_index(base) + 5
    # melanin cross-talk is removed from erythema
    assert abs(physics.erythema_index(darker) - physics.erythema_index(base)) < 2.5
    # more haemoglobin must not look like more melanin
    assert abs(physics.melanin_index(redder) - physics.melanin_index(base)) < 4


def test_zone_change_lifts_probe():
    sim = ProbeSimulator()
    run(sim, 6)
    sim.set_zone("chin", 6.0)
    after = run(sim, 4, t0=6.0)
    assert sim.zone == "chin"
    assert not after[0]["contact"] and after[-1]["contact"]
    assert after[0]["zone"] == "chin"


def test_always_contact_skips_approach():
    assert run(ProbeSimulator(always_contact=True), 1)[0]["contact"]


def test_commands_via_apply_command():
    sim = ProbeSimulator()
    assert apply_command(sim, {"cmd": "setScenario", "scenario": "irritated"}, 1.0)["event"] == "ack"
    assert sim.scenario.name == "irritated"
    assert apply_command(sim, {"cmd": "calibrate", "probe": "ph7"}, 1.0)["event"] == "calibrated"
    apply_command(sim, {"cmd": "stop"}, 2.0)
    assert sim.running is False
    with pytest.raises(ValueError):
        apply_command(sim, {"cmd": "setScenario", "scenario": "nope"}, 2.0)


def test_command_schema_rejects_bad_input():
    assert schema.errors("device-command", {"cmd": "setZone", "zone": "toe"})
    assert not schema.errors("device-command", {"cmd": "setZone", "zone": "chin"})
