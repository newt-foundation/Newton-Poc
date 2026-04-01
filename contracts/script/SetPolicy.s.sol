// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {CasinoDeposit} from "../src/CasinoDeposit.sol";
import {INewtonPolicy} from "newton-contracts/src/interfaces/INewtonPolicy.sol";

contract SetPolicyScript is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address casinoAddress = vm.envAddress("CASINO_DEPOSIT_ADDRESS");
        address policyAddress = vm.envAddress("POLICY_ADDRESS");

        vm.startBroadcast(deployerPrivateKey);

        CasinoDeposit casino = CasinoDeposit(payable(casinoAddress));
        casino.setPolicyAddress(policyAddress);
        bytes32 policyId = casino.setPolicy(
            INewtonPolicy.PolicyConfig({
                policyParams: bytes("{}"),
                expireAfter: uint32(365 days)
            })
        );

        vm.stopBroadcast();

        console.log("Policy set on CasinoDeposit:", casinoAddress);
        console.log("Policy address:", policyAddress);
        console.logBytes32(policyId);
    }
}