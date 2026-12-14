// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {Script, console} from "forge-std/Script.sol";
import {IEntryPoint} from "../src/AccountAbstraction.sol";
import {DemoPaymaster} from "../src/DemoPaymaster.sol";
import {Demo7702Account} from "../src/Demo7702Account.sol";

/// Deploys both demo contracts and pre-funds the paymaster's gas tank.
///
/// Run:
///   forge script script/Deploy.s.sol --rpc-url arc_testnet --broadcast \
///     --private-key $PAYMASTER_OWNER_PRIVATE_KEY --with-gas-price 25gwei
///
/// WHY --with-gas-price: Arc's minimum base fee is 20 Gwei and the mempool
/// silently drops anything cheaper. A dropped deploy looks like a hang.
contract Deploy is Script {
    // Verified live on Arc testnet with `cast code`.
    address constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;

    // Native USDC is 18-decimal on Arc, so 2 USDC of sponsorship = 2e18.
    uint256 constant INITIAL_DEPOSIT_18 = 2 ether;

    function run() external {
        vm.startBroadcast();

        // STEP 1: the shared EIP-7702 delegate. Deployed once, used by every
        // demo EOA. No per-user factory, no counterfactual addresses.
        Demo7702Account account = new Demo7702Account();

        // STEP 2: the paymaster. msg.value goes straight into its EntryPoint
        // deposit, which is the balance EntryPoint actually charges for gas.
        DemoPaymaster paymaster =
            new DemoPaymaster{value: INITIAL_DEPOSIT_18}(IEntryPoint(ENTRY_POINT));

        vm.stopBroadcast();

        console.log("VITE_DEMO_ACCOUNT_ADDRESS=%s", address(account));
        console.log("VITE_PAYMASTER_ADDRESS=%s", address(paymaster));
        console.log("paymaster deposit (18dp): %s", paymaster.depositBalance18());
    }
}
