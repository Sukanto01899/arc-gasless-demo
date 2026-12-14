// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {PackedUserOperation, IEntryPoint, PostOpMode, VALIDATION_SUCCESS} from "./AccountAbstraction.sol";

/// @title DemoPaymaster — sponsors gas for ANY UserOperation.
/// @notice On Arc the gas token is USDC, so "funding the paymaster" means
///         depositing native USDC (18 decimals) into the EntryPoint on this
///         contract's behalf. 10 USDC = 10 * 10**18, NOT 10 * 10**6.
///
/// @dev ⚠️ TEACHING CONTRACT — it sponsors everybody. A real paymaster must
///      restrict who it pays for, e.g. by requiring an offchain signature from
///      your backend in paymasterData, or an allowlist, or a spend limit.
///      Shipping this as-is means anyone can drain your deposit.
contract DemoPaymaster {
    IEntryPoint public immutable entryPoint;
    address public immutable owner;

    error NotEntryPoint();
    error NotOwner();

    constructor(IEntryPoint _entryPoint) payable {
        entryPoint = _entryPoint;
        owner = msg.sender;
        // Convenience: any USDC sent at deploy time goes straight to the deposit.
        if (msg.value > 0) _entryPoint.depositTo{value: msg.value}(address(this));
    }

    // STEP 1 (onchain): EntryPoint asks "will you pay for this op?"
    // We say yes to everything. `context` is handed back to postOp; we need none.
    function validatePaymasterUserOp(PackedUserOperation calldata, bytes32, uint256)
        external
        view
        returns (bytes memory context, uint256 validationData)
    {
        if (msg.sender != address(entryPoint)) revert NotEntryPoint();
        return ("", VALIDATION_SUCCESS);
    }

    // STEP 2 (onchain): called after the op runs. A real paymaster would charge
    // the user here (e.g. pull an ERC-20 fee). We just eat the cost.
    function postOp(PostOpMode, bytes calldata, uint256, uint256) external view {
        if (msg.sender != address(entryPoint)) revert NotEntryPoint();
    }

    /// Top up the gas tank. Send native USDC (18 decimals).
    function deposit() external payable {
        entryPoint.depositTo{value: msg.value}(address(this));
    }

    /// How much sponsorship is left, in native USDC (18 decimals).
    function depositBalance18() external view returns (uint256) {
        return entryPoint.balanceOf(address(this));
    }

    function withdraw(address payable to, uint256 amount18) external {
        if (msg.sender != owner) revert NotOwner();
        entryPoint.withdrawTo(to, amount18);
    }

    receive() external payable {}
}
