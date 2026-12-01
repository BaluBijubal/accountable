"""Write the API's OpenAPI description to frontend/openapi.json, without starting a server.

The frontend's types are generated from it (`npm run types`). `test_openapi.py` fails if the
committed file falls behind the API.
"""

import json
from pathlib import Path

from .app import create_app
from .config import REPO_ROOT

OUTPUT = REPO_ROOT / "frontend" / "openapi.json"


def describe() -> str:
    return json.dumps(create_app().openapi(), indent=2, sort_keys=False) + "\n"


def main(path: Path = OUTPUT) -> None:
    path.write_text(describe(), encoding="utf-8", newline="\n")
    print(f"Wrote {path.relative_to(REPO_ROOT)}")


if __name__ == "__main__":
    main()
