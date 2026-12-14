// Tiny hand-written ABIs — only the functions this demo actually calls.
// Kept small on purpose so they fit on a slide.

/** USDC on Arc: standard ERC-20 plus the EIP-3009 gasless-transfer entrypoint. */
export const usdcAbi = [
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'transfer', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'value', type: 'uint256' }], outputs: [{ type: 'bool' }] },
  // EIP-3009. The USER signs these fields offchain; ANYONE may submit them.
  {
    type: 'function', name: 'transferWithAuthorization', stateMutability: 'nonpayable',
    inputs: [
      { name: 'from', type: 'address' }, { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
      { name: 'v', type: 'uint8' }, { name: 'r', type: 'bytes32' }, { name: 's', type: 'bytes32' },
    ],
    outputs: [],
  },
] as const

/** The PackedUserOperation struct, exactly as EntryPoint v0.7 expects it. */
const packedUserOp = {
  type: 'tuple',
  components: [
    { name: 'sender', type: 'address' },
    { name: 'nonce', type: 'uint256' },
    { name: 'initCode', type: 'bytes' },
    { name: 'callData', type: 'bytes' },
    { name: 'accountGasLimits', type: 'bytes32' }, // verificationGasLimit | callGasLimit
    { name: 'preVerificationGas', type: 'uint256' },
    { name: 'gasFees', type: 'bytes32' },          // maxPriorityFeePerGas | maxFeePerGas
    { name: 'paymasterAndData', type: 'bytes' },
    { name: 'signature', type: 'bytes' },
  ],
} as const

export const entryPointAbi = [
  { type: 'function', name: 'getUserOpHash', stateMutability: 'view', inputs: [{ ...packedUserOp, name: 'userOp' }], outputs: [{ type: 'bytes32' }] },
  { type: 'function', name: 'getNonce', stateMutability: 'view', inputs: [{ name: 'sender', type: 'address' }, { name: 'key', type: 'uint192' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'depositTo', stateMutability: 'payable', inputs: [{ name: 'account', type: 'address' }], outputs: [] },
  // WHY these events matter: handleOps SUCCEEDS even when the inner call
  // reverts. The op was paid for either way, so the only way to know whether
  // the user's transfer actually happened is to read success from this event.
  { type: 'event', name: 'UserOperationEvent', inputs: [
    { name: 'userOpHash', type: 'bytes32', indexed: true },
    { name: 'sender', type: 'address', indexed: true },
    { name: 'paymaster', type: 'address', indexed: true },
    { name: 'nonce', type: 'uint256', indexed: false },
    { name: 'success', type: 'bool', indexed: false },
    { name: 'actualGasCost', type: 'uint256', indexed: false },
    { name: 'actualGasUsed', type: 'uint256', indexed: false },
  ] },
  { type: 'event', name: 'UserOperationRevertReason', inputs: [
    { name: 'userOpHash', type: 'bytes32', indexed: true },
    { name: 'sender', type: 'address', indexed: true },
    { name: 'nonce', type: 'uint256', indexed: false },
    { name: 'revertReason', type: 'bytes', indexed: false },
  ] },
  { type: 'function', name: 'handleOps', stateMutability: 'nonpayable', inputs: [{ ...packedUserOp, name: 'ops', type: 'tuple[]' }, { name: 'beneficiary', type: 'address' }], outputs: [] },
] as const

/** Our EIP-7702 delegate contract: one call-forwarding function. */
export const demoAccountAbi = [
  { type: 'function', name: 'execute', stateMutability: 'nonpayable', inputs: [{ name: 'target', type: 'address' }, { name: 'value', type: 'uint256' }, { name: 'data', type: 'bytes' }], outputs: [] },
] as const
