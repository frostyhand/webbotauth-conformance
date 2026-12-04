# Signing script from https://zenn.dev/oymk/articles/944069e5eddc27 ("example.py",
# article published 2025-05-20), copied verbatim; the only edits are the four lines
# marked "CHANGED (interop)". Everything else, including comments, is the article's.
import requests
import json
import base64
import time
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from cryptography.hazmat.primitives import serialization

# ローカルの鍵一覧
# https://www.rfc-editor.org/rfc/rfc9421.html#name-example-ed25519-test-key
# test-key の kid をサンプルサイト用に変更
# CHANGED (interop): key = suite Ed25519 JWK, read at runtime from keys/a.private.json
import os
_suite = json.load(open(os.environ["KEY"]))
local_key_store = [_suite["ed"]]

# ヘルパー
def b64url_decode(val):
    return base64.urlsafe_b64decode(val + '=' * (-len(val) % 4))

def b64_encode_bytes(b):
    return base64.b64encode(b).decode("ascii")

def jwk_to_private_key(jwk):
    return Ed25519PrivateKey.from_private_bytes(b64url_decode(jwk['d']))

def jwk_to_public_key_bytes(jwk):
    private_key = jwk_to_private_key(jwk)
    public_key = private_key.public_key()
    return public_key.public_bytes(Encoding.Raw, PublicFormat.Raw)

# .well-known で公開鍵取得
# オリジンも同じ公開鍵で検証することを期待
res = requests.get(
    _suite["url"],  # CHANGED (interop): suite JWK Set URL, so the kid/x match below finds the suite key
    headers={"Accept": "application/json"}
)
res.raise_for_status()
remote_keys = res.json()

# Key ID と公開鍵にマッチするローカル鍵を探す
# https://datatracker.ietf.org/doc/html/rfc7517#section-4.5
# https://datatracker.ietf.org/doc/html/rfc7518#section-6.2.1.2
selected_key = None
for remote in remote_keys.get("keys", []):
    for local in local_key_store:
        if remote.get("kid") == local.get("kid") and remote.get("x") == local.get("x"):
            selected_key = local
            break
    if selected_key:
        break

if not selected_key:
    raise ValueError("No matching key found between remote directory and local key store")

# マッチした秘密鍵で必要事項に署名
# https://datatracker.ietf.org/doc/html/rfc7518#section-6.2.2.1
private_key = jwk_to_private_key(selected_key)
url = os.environ["TARGET"]  # CHANGED (interop): capture server
url_obj = requests.utils.urlparse(url)
authority = url_obj.netloc
signature_agent = 'sig="%s"' % _suite["url"]  # CHANGED (interop): draft dictionary form, keyed to this script's label "sig"
now = int(time.time())
created = now
expires = now + 3600

param = f'("@authority" "signature-agent");created={created};expires={expires};keyid="{selected_key["kid"]}";tag="web-bot-auth"'
base = f"\"@authority\": {authority}\n\"signature-agent\": {signature_agent}\n\"@signature-params\": {param}"

signature_bytes = private_key.sign(base.encode("utf-8"))
signature_b64 = b64_encode_bytes(signature_bytes)

headers = {
    "User-Agent": "Python/requests Bot/1.0",
    "Signature-Agent": signature_agent,
    "Signature-Input": f"sig={param}",
    "Signature": f"sig=:{signature_b64}:"
}

# リクエスト送信
response = requests.get(url, headers=headers)
print(response.text)
