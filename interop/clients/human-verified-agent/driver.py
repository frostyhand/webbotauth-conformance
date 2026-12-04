# Signs and sends one request with the repo's request_orchestrator.send_request.
# Key input: the repo loads keys only from a file path (agent_key_manager.py
# get_private_key_ed25519). So that the suite key never lands in a file, the driver
# gives agent_key_manager a module-level `open` that serves the JWK from memory for
# one sentinel path and defers to the real open otherwise. The loader's own code
# (path handling, json.load, jwcrypto JWK import) and the key ID code run unchanged.
import builtins
import io
import json
import os
import sys

import requests

sys.path.insert(0, os.environ["IMPL"])
import agent_key_manager  # noqa: E402
from request_orchestrator import send_request  # noqa: E402

keys = json.load(open(os.environ["KEY"]))
jwk_json = json.dumps(keys["ed"])
SENTINEL = "/wba-interop/suite-ed25519.jwk"  # absolute, so used as-is by the loader


def _open(path, mode="r", *a, **kw):
    if path == SENTINEL:
        return io.BytesIO(jwk_json.encode()) if "b" in mode else io.StringIO(jwk_json)
    return builtins.open(path, mode, *a, **kw)


agent_key_manager.open = _open

req = requests.Request("GET", os.environ["TARGET"])
out = send_request(request=req, key_path=SENTINEL, signature_agent='sig1="%s"' % keys["url"])
print("Response:", out.strip())
