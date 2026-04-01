from Crypto.Hash import keccak

def keccak256(s):
    k = keccak.new(digest_bits=256)
    k.update(s.encode())
    return k.hexdigest()

sigs = ['getPolicyId()', 'getPolicyAddress()', 'getOwner()', 'getNewtonPolicyTaskManager()']
for s in sigs:
    h = keccak256(s)
    print(f"{s} -> 0x{h[:8]}")
