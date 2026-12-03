"""Validation against the JSON Schemas generated from the zod contracts (npm run contracts:export)."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "schemas"


@lru_cache(maxsize=None)
def validator(name: str) -> Draft202012Validator:
    path = SCHEMA_DIR / f"{name}.schema.json"
    if not path.exists():
        raise FileNotFoundError(f"{path} missing. Run `npm run contracts:export` in the repo root.")
    return Draft202012Validator(json.loads(path.read_text()))


def errors(name: str, instance: object) -> list[str]:
    return [f"{'/'.join(map(str, e.path)) or '<root>'}: {e.message}" for e in validator(name).iter_errors(instance)]
