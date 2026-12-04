# Sends one request signed by bot_auth.BotAuth. Reads the suite key at runtime.
import json
import os

import requests
from bot_auth import BotAuth

keys = json.load(open(os.environ["KEY"]))
target = os.environ["TARGET"]
# bot_auth signs with label="sig1" (fixed) and copies signAgent verbatim into the
# Signature-Agent header; give it the draft's dictionary form for that label.
sign_agent = 'sig1="%s"' % keys["url"]
wba = BotAuth([keys["ed"]], signAgent=sign_agent)
headers = wba.get_bot_signature_header(target)
for k, v in headers.items():
    print(f"{k}: {v}")
r = requests.get(target, headers=headers, timeout=10)
print("HTTP", r.status_code, r.text.strip())
