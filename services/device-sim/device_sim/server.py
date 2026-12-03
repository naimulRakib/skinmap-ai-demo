"""WebSocket transport. One simulator per connection; JSON text frames both ways."""
from __future__ import annotations

import asyncio
import json
import logging
import time

import websockets

from . import schema
from .generator import ProbeSimulator
from .scenarios import SCENARIOS

log = logging.getLogger("device_sim")


async def _send(ws, obj: dict) -> None:
    await ws.send(json.dumps(obj, separators=(",", ":")))


def _event(sim: ProbeSimulator, event: str, detail: str | None = None) -> dict:
    e = dict(event=event, deviceId=sim.device_id, scenario=sim.scenario.name)
    if detail:
        e["detail"] = detail
    return e


def apply_command(sim: ProbeSimulator, cmd: dict, t: float) -> dict:
    """Mutates the simulator; returns the event to send back."""
    c = cmd["cmd"]
    if c == "start":
        sim.start(t)
    elif c == "stop":
        sim.stop()
    elif c == "setZone":
        sim.set_zone(cmd["zone"], t)
    elif c == "calibrate":
        sim.calibrate(cmd["probe"])
        return _event(sim, "calibrated", cmd["probe"])
    elif c == "setScenario":
        sim.set_scenario(cmd["scenario"])
        sim.start(t)
    return _event(sim, "ack", c)


def make_handler(rate_hz: float, scenario: str, always_contact: bool, seed: int):
    async def handler(ws):
        sim = ProbeSimulator(scenario=scenario, always_contact=always_contact, seed=seed)
        t0 = time.monotonic()
        hello = _event(sim, "hello", "virtual probe")
        hello["scenarios"] = sorted(SCENARIOS)
        await _send(ws, hello)
        log.info("client connected (%s)", scenario)

        async def sender():
            period = 1.0 / rate_hz
            while True:
                await asyncio.sleep(period)
                if sim.running:
                    await _send(ws, sim.next_packet(time.monotonic() - t0, int(time.time() * 1000)))

        async def receiver():
            async for raw in ws:
                try:
                    cmd = json.loads(raw)
                    errs = schema.errors("device-command", cmd)
                    if errs:
                        await _send(ws, _event(sim, "error", "; ".join(errs)[:200]))
                        continue
                    await _send(ws, apply_command(sim, cmd, time.monotonic() - t0))
                except (ValueError, json.JSONDecodeError) as e:
                    await _send(ws, _event(sim, "error", str(e)[:200]))

        try:
            async with asyncio.TaskGroup() as tg:
                tg.create_task(sender())
                tg.create_task(receiver())
        except* websockets.ConnectionClosed:
            log.info("client disconnected")

    return handler


async def serve(host: str, port: int, rate_hz: float, scenario: str, always_contact: bool, seed: int):
    async with websockets.serve(make_handler(rate_hz, scenario, always_contact, seed), host, port):
        log.info("virtual probe on ws://%s:%d  (%.0f Hz, scenario=%s)", host, port, rate_hz, scenario)
        await asyncio.Future()
