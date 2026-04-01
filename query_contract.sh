#!/bin/bash
ALCHEMY_URL="https://eth-sepolia.g.alchemy.com/v2/McETFYKnzekdmkDZyYAVY"
CASINO="0xfc3135491264dcf63095e424eb9eba8130883419"

echo "=== Querying CasinoDeposit at $CASINO ==="

POLICY_ID=$(curl -s -X POST "$ALCHEMY_URL" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"'"$CASINO"'","data":"0x8d8f2adb"},"latest"],"id":1}' \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r.get('result','ERROR'))")
echo "policyId: $POLICY_ID"

POLICY_ADDR=$(curl -s -X POST "$ALCHEMY_URL" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"'"$CASINO"'","data":"0x6f5e5b4b"},"latest"],"id":2}' \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r.get('result','ERROR'))")
echo "policyAddress: $POLICY_ADDR"

OWNER=$(curl -s -X POST "$ALCHEMY_URL" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"'"$CASINO"'","data":"0x893d20e8"},"latest"],"id":3}' \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r.get('result','ERROR'))")
echo "owner: $OWNER"

TASK_MGR=$(curl -s -X POST "$ALCHEMY_URL" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"'"$CASINO"'","data":"0x5c975abb"},"latest"],"id":4}' \
  | python3 -c "import sys,json; r=json.load(sys.stdin); print(r.get('result','ERROR'))")
echo "getNewtonPolicyTaskManager (raw): $TASK_MGR"
