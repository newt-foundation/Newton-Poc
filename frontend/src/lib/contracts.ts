// ABI for CasinoDeposit.sol
// Structs are derived from INewtonProverTaskManager and NewtonMessage

// Intent: (address from, address to, uint256 value, bytes data, uint256 chainId, bytes functionSignature)
const INTENT_COMPONENTS = [
  { name: "from", type: "address" },
  { name: "to", type: "address" },
  { name: "value", type: "uint256" },
  { name: "data", type: "bytes" },
  { name: "chainId", type: "uint256" },
  { name: "functionSignature", type: "bytes" },
] as const;

// PolicyData: (bytes wasmArgs, bytes data, bytes attestation, address policyDataAddress, uint32 expireBlock)
const POLICY_DATA_COMPONENTS = [
  { name: "wasmArgs", type: "bytes" },
  { name: "data", type: "bytes" },
  { name: "attestation", type: "bytes" },
  { name: "policyDataAddress", type: "address" },
  { name: "expireBlock", type: "uint32" },
] as const;

// PolicyTaskData: (bytes32 policyId, address policyAddress, bytes policy, PolicyData[] policyData)
const POLICY_TASK_DATA_COMPONENTS = [
  { name: "policyId", type: "bytes32" },
  { name: "policyAddress", type: "address" },
  { name: "policy", type: "bytes" },
  {
    name: "policyData",
    type: "tuple[]",
    components: POLICY_DATA_COMPONENTS,
  },
] as const;

// PolicyConfig: (bytes policyParams, uint32 expireAfter)
const POLICY_CONFIG_COMPONENTS = [
  { name: "policyParams", type: "bytes" },
  { name: "expireAfter", type: "uint32" },
] as const;

// Task struct
const TASK_COMPONENTS = [
  { name: "taskId", type: "bytes32" },
  { name: "policyClient", type: "address" },
  { name: "taskCreatedBlock", type: "uint32" },
  { name: "quorumThresholdPercentage", type: "uint32" },
  { name: "intent", type: "tuple", components: INTENT_COMPONENTS },
  { name: "intentSignature", type: "bytes" },
  { name: "wasmArgs", type: "bytes" },
  { name: "quorumNumbers", type: "bytes" },
  { name: "initializationTimestamp", type: "uint256" },
] as const;

// TaskResponse struct
const TASK_RESPONSE_COMPONENTS = [
  { name: "taskId", type: "bytes32" },
  { name: "policyClient", type: "address" },
  { name: "policyId", type: "bytes32" },
  { name: "policyAddress", type: "address" },
  { name: "intent", type: "tuple", components: INTENT_COMPONENTS },
  { name: "intentSignature", type: "bytes" },
  { name: "evaluationResult", type: "bytes" },
  {
    name: "policyTaskData",
    type: "tuple",
    components: POLICY_TASK_DATA_COMPONENTS,
  },
  {
    name: "policyConfig",
    type: "tuple",
    components: POLICY_CONFIG_COMPONENTS,
  },
  { name: "initializationTimestamp", type: "uint256" },
] as const;

export const CASINO_DEPOSIT_ABI = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "payable",
    inputs: [
      { name: "task", type: "tuple", components: TASK_COMPONENTS },
      {
        name: "taskResponse",
        type: "tuple",
        components: TASK_RESPONSE_COMPONENTS,
      },
      { name: "signatureData", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "depositUSDC",
    stateMutability: "nonpayable",
    inputs: [
      { name: "usdcAmount", type: "uint256" },
      { name: "task", type: "tuple", components: TASK_COMPONENTS },
      {
        name: "taskResponse",
        type: "tuple",
        components: TASK_RESPONSE_COMPONENTS,
      },
      { name: "signatureData", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "event",
    name: "ChipsIssued",
    inputs: [
      { name: "player", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "token", type: "address", indexed: false },
    ],
  },
] as const;
