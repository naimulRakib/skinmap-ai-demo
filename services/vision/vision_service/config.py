import json
from pathlib import Path

CONTRACTS = Path(__file__).resolve().parents[3] / "packages" / "contracts"
REGIONS: dict[str, list[int]] = json.loads((CONTRACTS / "face-regions.json").read_text())["regions"]
QUALITY: dict[str, float] = {k: v for k, v in json.loads((CONTRACTS / "scan-quality.json").read_text()).items() if not k.startswith("_")}
SCHEMA_DIR = CONTRACTS / "schemas"

N_LANDMARKS = 478
NORM_FACE_W = 384      # faces are rescaled to this width before any pixel statistic
BLUR_W = 256           # width of the crop used for the blur metric (must match the browser)

SKIN = json.loads((CONTRACTS / "face-regions.json").read_text())["skin"]
