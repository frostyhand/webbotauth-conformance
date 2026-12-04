#!/usr/bin/env bash
# Creates a throwaway local CA and a certificate for dir.wbac.test (the scripted
# key directory), and copies the public key sets the directory serves.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p pki && cd pki
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 365 -subj "/CN=wbac test CA" -keyout ca.key -out ca.crt 2>/dev/null
openssl req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=dir.wbac.test" -keyout dir.key -out dir.csr 2>/dev/null
printf "subjectAltName=DNS:dir.wbac.test,DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\n" > ext.cnf
openssl x509 -req -in dir.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 365 -extfile ext.cnf -out dir.crt 2>/dev/null
cd ..
curl -sf "$(node -p "require('../keys/a.private.json').url")" > directory/a.json
curl -sf "$(node -p "require('../keys/b.private.json').url")" > directory/b.json
echo "PKI in interop/pki, key sets in interop/directory/{a,b}.json"
