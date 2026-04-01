// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {NewtonPolicyClient} from "newton-contracts/src/mixins/NewtonPolicyClient.sol";
import {INewtonProverTaskManager} from "newton-contracts/src/interfaces/INewtonProverTaskManager.sol";

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract CasinoDeposit is NewtonPolicyClient {
    address public constant NEWTON_TASK_MANAGER = 0xecb741F4875770f9A5F060cb30F6c9eb5966eD13;
    address public constant TREASURY = 0x80d5E6D947533c7052aAc345837BB3352335e39A;
    address public constant USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;

    event ChipsIssued(address indexed player, uint256 amount, address token);

    error KYCFailed();
    error TransferFailed();
    error InvalidAmount();

    constructor(address owner) {
        _initNewtonPolicyClient(NEWTON_TASK_MANAGER, owner);
    }

    function supportsInterface(bytes4 interfaceId) public view override returns (bool) {
        return interfaceId == 0xdbdcaa9c || super.supportsInterface(interfaceId);
    }

    /// @notice Deposit ETH in exchange for chips (Newton-attested)
    function deposit(
        INewtonProverTaskManager.Task calldata task,
        INewtonProverTaskManager.TaskResponse calldata taskResponse,
        bytes calldata signatureData
    ) external payable {
        if (msg.value == 0) revert InvalidAmount();
        if (!_validateAttestationDirect(task, taskResponse, signatureData)) revert KYCFailed();
        (bool success,) = TREASURY.call{value: msg.value}("");
        if (!success) revert TransferFailed();
        emit ChipsIssued(msg.sender, msg.value, address(0));
    }

    /// @notice Deposit USDC in exchange for chips (Newton-attested)
    /// @param usdcAmount Amount of USDC in 6-decimal units (e.g. 10000000 = 10 USDC)
    function depositUSDC(
        uint256 usdcAmount,
        INewtonProverTaskManager.Task calldata task,
        INewtonProverTaskManager.TaskResponse calldata taskResponse,
        bytes calldata signatureData
    ) external {
        if (usdcAmount == 0) revert InvalidAmount();
        if (!_validateAttestationDirect(task, taskResponse, signatureData)) revert KYCFailed();
        bool success = IERC20(USDC).transferFrom(msg.sender, TREASURY, usdcAmount);
        if (!success) revert TransferFailed();
        emit ChipsIssued(msg.sender, usdcAmount, USDC);
    }
}

