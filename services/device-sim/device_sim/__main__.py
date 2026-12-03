import argparse
import asyncio
import json
import logging
import sys
import time

from .generator import ProbeSimulator
from .scenarios import DEFAULT_SCENARIO, SCENARIOS, ZONES
from .server import serve


def main() -> None:
    ap = argparse.ArgumentParser(prog="device_sim", description="Virtual SkinMap skin probe")
    ap.add_argument("--scenario", default=DEFAULT_SCENARIO, choices=sorted(SCENARIOS))
    ap.add_argument("--zone", default="leftCheek", choices=sorted(ZONES))
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--rate", type=float, default=5.0, help="packets per second")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--always-contact", action="store_true", help="skip the approach phase")
    ap.add_argument("--stdout", type=float, metavar="SECONDS",
                    help="print NDJSON for SECONDS of simulated time and exit (no server)")
    a = ap.parse_args()

    if a.stdout is not None:
        sim = ProbeSimulator(scenario=a.scenario, zone=a.zone, seed=a.seed, always_contact=a.always_contact)
        now = int(time.time() * 1000)
        for i in range(int(a.stdout * a.rate)):
            t = i / a.rate
            print(json.dumps(sim.next_packet(t, now + int(t * 1000)), separators=(",", ":")))
        return

    logging.basicConfig(level=logging.INFO, format="%(message)s", stream=sys.stderr)
    try:
        asyncio.run(serve(a.host, a.port, a.rate, a.scenario, a.always_contact, a.seed))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
