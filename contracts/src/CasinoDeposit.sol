// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {NewtonPolicyClient} from "newton-contracts/src/mixins/NewtonPolicyClient.sol";
import {INewtonProverTaskManager} from "newton-contracts/src/interfaces/INewtonProverTaskManager.sol";

contract CasinoDeposit is NewtonPolicyClient {
    address public constant NEWTON_TASK_MANAGER = 0xecb741F4875770f9A5F060cb30F6c9eb5966eD13;
    address public constant TREASURY = 0x80d5E6D947533c7052aAc345837BB3352335e39A;

    event ChipsIssued(address indexed player, uint256 amount);

    error KYCFailed();
    error TransferFailed();

    constructor(address owner) {
        _initNewtonPolicyClient(NEWTON_TASK_MANAGER, owner);
    }

    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == 0xdbdcaa9c || super.supportsInterface(interfaceId);
    }

    function deposit(
        INewtonProverTaskManager.Task calldata task,
        INewtonProverTaskManager.TaskResponse calldata taskResponse,
        bytes calldata signatureData
    ) external payable {
        require(msg.value > 0, "Must deposit ETH");
        if (!_validateAttestationDirect(task, taskResponse, signatureData)) revert KYCFailed();
        (bool success,) = TREASURY.call{value: msg.value}("");
        if (!success) revert TransferFailed();
        emit ChipsIssued(msg.sender, msg.value);
    }
}
