const { createPublicClient, http, keccak256, toHex, toBytes } = require('viem');
const { sepolia } = require('viem/chains');

const CASINO_ADDRESS = '0xfc3135491264dcf63095e424eb9eba8130883419';
const RPC_URL = 'https://eth-sepolia.g.alchemy.com/v2/lnkxjj_rKFZRHqrrIvoerSJtzIdt2ElK';

function selector(sig) {
  return keccak256(toHex(sig, { size: undefined })).slice(0, 10);
}

function selectorFromStr(sig) {
  const bytes = Buffer.from(sig, 'utf8');
  const hex = '0x' + bytes.toString('hex');
  return keccak256(hex).slice(0, 10);
}

const sigs = ['getPolicyId()', 'policyId()', 'getPolicy()', 'getPolicyConfig()'];
for (const s of sigs) {
  console.log(s, '->', selectorFromStr(s));
}

async function main() {
  const client = createPublicClient({ chain: sepolia, transport: http(RPC_URL) });
  
  for (const s of sigs) {
    const sel = selectorFromStr(s);
    try {
      const result = await client.call({ to: CASINO_ADDRESS, data: sel });
      console.log(s, 'result:', result.data);
    } catch (e) {
      console.log(s, 'error:', e.message?.slice(0, 100));
    }
  }
}

main().catch(console.error);
