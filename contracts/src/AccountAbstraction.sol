// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

// ─────────────────────────────────────────────────────────────────────────────
// The only ERC-4337 v0.7 types this demo needs. Hand-written and vendored so
// the Foundry project builds with ZERO dependencies — nothing to `forge install`
// before the talk, and the whole interface fits on one screen.
// ─────────────────────────────────────────────────────────────────────────────

/// @dev v0.7 "packs" two uint128 gas values into each bytes32 to save calldata.
///      accountGasLimits = verificationGasLimit (high 128) | callGasLimit (low 128)
///      gasFees          = maxPriorityFeePerGas (high 128) | maxFeePerGas (low 128)
struct PackedUserOperation {
    address sender;
    uint256 nonce;
    bytes initCode;
    bytes callData;
    bytes32 accountGasLimits;
    uint256 preVerificationGas;
    bytes32 gasFees;
    bytes paymasterAndData;
    bytes signature;
}

interface IEntryPoint {
    function depositTo(address account) external payable;
    function balanceOf(address account) external view returns (uint256);
    function withdrawTo(address payable to, uint256 amount) external;
}

/// @dev EntryPoint calls postOp with one of these after execution.
enum PostOpMode {
    opSucceeded,
    opReverted,
    postOpReverted
}

// Return 0 from validation to mean "valid, no time range". Return 1 to mean
// "bad signature" — EntryPoint turns that into AA24, without burning the op.
uint256 constant VALIDATION_SUCCESS = 0;
uint256 constant SIG_VALIDATION_FAILED = 1;
