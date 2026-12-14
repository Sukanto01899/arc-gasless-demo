// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {PackedUserOperation, VALIDATION_SUCCESS, SIG_VALIDATION_FAILED} from "./AccountAbstraction.sol";

/// @title Demo7702Account — turns a plain EOA into an ERC-4337 smart account.
/// @notice This contract is never deployed *per user*. It is deployed ONCE and
///         then every demo EOA points at it with an EIP-7702 authorization.
///         Arc docs confirm EIP-7702 set-code transactions work, and that
///         paymasters accept UserOperations from 7702-delegated accounts.
///
/// WHY 7702 instead of SimpleAccount: no factory, no counterfactual address, no
/// initCode. The smart account address IS the user's EOA address — so the
/// balance table shows the same wallet in all four demo flows.
///
/// @dev Because the code runs at the EOA's address, `address(this)` IS the
///      owner. That is the whole access-control model.
contract Demo7702Account {
    address public constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;

    error NotEntryPoint();
    error ExecuteFailed(bytes returnData);

    // STEP 1 (onchain): EntryPoint asks "is this op really from you, and can you
    // pay?". We check the signature, then forward any missing prefund.
    function validateUserOp(PackedUserOperation calldata userOp, bytes32 userOpHash, uint256 missingAccountFunds)
        external
        returns (uint256 validationData)
    {
        if (msg.sender != ENTRY_POINT) revert NotEntryPoint();

        // The user signs with personal_sign, so re-add the EIP-191 prefix.
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", userOpHash));
        if (_recover(digest, userOp.signature) != address(this)) return SIG_VALIDATION_FAILED;

        // WHY this line decides flow 3 vs flow 4: when NO paymaster sponsors the
        // op, EntryPoint needs a prefund and asks the account for it. The USDC
        // leaves the user's own balance — that is "gas paid by: USER".
        // With a paymaster, missingAccountFunds is 0 and this block never runs.
        if (missingAccountFunds > 0) {
            (bool ok,) = ENTRY_POINT.call{value: missingAccountFunds}("");
            ok; // EntryPoint reverts on its own if the prefund is short (AA21).
        }
        return VALIDATION_SUCCESS;
    }

    // STEP 2 (onchain): the actual thing the user wanted to do.
    function execute(address target, uint256 value, bytes calldata data) external {
        if (msg.sender != ENTRY_POINT && msg.sender != address(this)) revert NotEntryPoint();
        (bool ok, bytes memory ret) = target.call{value: value}(data);
        if (!ok) revert ExecuteFailed(ret);
    }

    // ⚠️ THE TRAP THAT BIT THIS DEMO: once an EOA delegates with EIP-7702 it HAS
    // CODE, so contracts stop calling ecrecover on its signatures and start
    // asking it to validate them itself (ERC-1271). USDC's FiatToken uses
    // OpenZeppelin's SignatureChecker, so without this function every EIP-3009
    // authorization from a delegated account is rejected with
    // "FiatTokenV2: invalid signature" — flow 2 breaks the moment you have run
    // flow 3 or 4. Delegating is not free: you inherit a contract's duties.
    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4) {
        // ERC-1271 passes the raw digest, with no "\x19Ethereum Signed Message" prefix.
        if (_recover(hash, signature) == address(this)) return 0x1626ba7e; // magic value
        return 0xffffffff;
    }

    function _recover(bytes32 digest, bytes calldata sig) private pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        return ecrecover(digest, v, r, s);
    }

    receive() external payable {}
}
