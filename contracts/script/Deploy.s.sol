// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console} from "forge-std/Script.sol";
import {CasinoDeposit} from "../src/CasinoDeposit.sol";

contract DeployScript is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);
        CasinoDeposit casino = new CasinoDeposit(deployer);
        vm.stopBroadcast();

        console.log("CasinoDeposit deployed at:", address(casino));
        console.log("Owner:", deployer);
        console.log("Treasury:", casino.TREASURY());
    }
}
