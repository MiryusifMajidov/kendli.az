#!/usr/bin/env bash
# On Codemagic: finds the App Store profile of this app for the certificate already in the keychain, or creates it.
# Never creates or removes a certificate (Apple allows only a few, and the owner's other apps share this one).
set -euo pipefail
BUNDLE_ID=az.sifte.app
SERIALS=$(security find-certificate -a -c "Distribution" -p | python3 -c "
import re,subprocess,sys
for c in re.findall('-----BEGIN.*?-----END CERTIFICATE-----', sys.stdin.read(), re.S):
    print(subprocess.run(['openssl','x509','-noout','-serial'],input=c,capture_output=True,text=True).stdout.strip().split('=')[1].lstrip('0'))")
CERT=$(app-store-connect certificates list --json | SERIALS="$SERIALS" python3 -c "
import json,os,sys
have={s.upper() for s in os.environ['SERIALS'].split()}
print(next((c['id'] for c in json.load(sys.stdin)
    if c['attributes']['serialNumber'].upper().lstrip('0') in have and 'DISTRIBUTION' in c['attributes']['certificateType']), ''))")
[ -n "$CERT" ] || { echo "No matching distribution certificate in the keychain"; exit 1; }
BUNDLE=$(app-store-connect bundle-ids list --bundle-id-identifier "$BUNDLE_ID" --strict-match-identifier --json |
  python3 -c "import json,sys; print(next((b['id'] for b in json.load(sys.stdin)), ''))")
[ -n "$BUNDLE" ] || { echo "$BUNDLE_ID is not registered at developer.apple.com"; exit 1; }
NAME="Sifte App Store $CERT"
FOUND=$(app-store-connect profiles list --type IOS_APP_STORE --state ACTIVE --name "$NAME" --save --json |
  NAME="$NAME" python3 -c "import json,os,sys; print(sum(p['attributes']['name']==os.environ['NAME'] for p in json.load(sys.stdin)))")
if [ "$FOUND" = 0 ]; then
  app-store-connect profiles create "$BUNDLE" --certificate-ids "$CERT" --type IOS_APP_STORE --name "$NAME" --save >/dev/null
fi
echo "Profile ready"
