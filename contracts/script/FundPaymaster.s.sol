// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import {Script, console} from "forge-std/Script.sol";
import {IEntryPoint} from "../src/AccountAbstraction.sol";
import {DemoPaymaster} from "../src/DemoPaymaster.sol";

/// Tops up the paymaster's gas tank mid-demo (it is just USDC, and it runs out).
///
/// Run:
///   PAYMASTER_ADDRESS=0x... TOP_UP_USDC=5 \
///   forge script script/FundPaymaster.s.sol --rpc-url arc_testnet --broadcast \
///     --private-key $PAYMASTER_OWNER_PRIVATE_KEY --with-gas-price 25gwei
contract FundPaymaster is Script {
    address constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;

    function run() external {
        address paymasterAddress = vm.envAddress("PAYMASTER_ADDRESS");
        // Whole USDC in, 18-decimal native out. Mixing up 10**6 and 10**18 here
        // is THE classic Arc bug: you under-fund by a factor of a trillion.
        uint256 amount18 = vm.envOr("TOP_UP_USDC", uint256(5)) * 1e18;

        vm.startBroadcast();
        DemoPaymaster(payable(paymasterAddress)).deposit{value: amount18}();
        vm.stopBroadcast();

        console.log("deposit now (18dp): %s", IEntryPoint(ENTRY_POINT).balanceOf(paymasterAddress));
    }
}
