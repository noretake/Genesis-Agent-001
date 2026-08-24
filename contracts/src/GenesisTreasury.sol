// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {GenesisPolicy} from "./GenesisPolicy.sol";
import {IERC20} from "./interfaces/IERC20.sol";

/**
 * @title GenesisTreasury
 * @notice Holds the agent's capital. The agent may only move funds through
 *         requests that pass GenesisPolicy; anything above the approval
 *         threshold waits for the founder. The founder retains an emergency
 *         withdrawal path so a compromised agent cannot trap funds.
 */
contract GenesisTreasury {
    enum RequestStatus {
        NONE,
        PENDING,
        EXECUTED,
        REJECTED
    }

    struct SpendRequest {
        address asset;
        address destination;
        uint256 amount;
        string memo;
        RequestStatus status;
        uint256 createdAt;
    }

    address public immutable founder;
    GenesisPolicy public immutable policy;

    SpendRequest[] private _requests;

    event Deposited(address indexed from, address indexed asset, uint256 amount);
    event SpendRequested(uint256 indexed id, address indexed asset, address indexed destination, uint256 amount);
    event SpendExecuted(uint256 indexed id, address indexed asset, address indexed destination, uint256 amount);
    event SpendRejected(uint256 indexed id, string reason);
    event EmergencyWithdrawal(address indexed asset, address indexed to, uint256 amount);

    error NotFounder();
    error NotAgent();
    error PolicyDenied(string reason);
    error UnknownRequest();
    error RequestNotPending();
    error TransferFailed();

    modifier onlyFounder() {
        if (msg.sender != founder) revert NotFounder();
        _;
    }

    modifier onlyAgent() {
        if (msg.sender != policy.agent()) revert NotAgent();
        _;
    }

    constructor(address founder_, GenesisPolicy policy_) {
        founder = founder_;
        policy = policy_;
    }

    receive() external payable {
        emit Deposited(msg.sender, address(0), msg.value);
    }

    /// @notice Records an ERC-20 deposit for accounting. Tokens must already be transferred in.
    function noteTokenDeposit(address asset, uint256 amount) external {
        emit Deposited(msg.sender, asset, amount);
    }

    function requestCount() external view returns (uint256) {
        return _requests.length;
    }

    function request(uint256 id) external view returns (SpendRequest memory) {
        if (id >= _requests.length) revert UnknownRequest();
        return _requests[id];
    }

    function balanceOf(address asset) public view returns (uint256) {
        return asset == address(0) ? address(this).balance : IERC20(asset).balanceOf(address(this));
    }

    /**
     * @notice Agent-initiated spend. Executes immediately when policy allows it
     *         autonomously; otherwise it is queued for founder approval.
     * @return id           the request identifier
     * @return executed     whether funds moved in this call
     */
    function requestSpend(address asset, address destination, uint256 amount, string calldata memo)
        external
        onlyAgent
        returns (uint256 id, bool executed)
    {
        (bool allowed, bool needsApproval, string memory reason) =
            policy.check(asset, destination, amount, balanceOf(asset));
        if (!allowed) revert PolicyDenied(reason);

        _requests.push(
            SpendRequest({
                asset: asset,
                destination: destination,
                amount: amount,
                memo: memo,
                status: RequestStatus.PENDING,
                createdAt: block.timestamp
            })
        );
        id = _requests.length - 1;
        emit SpendRequested(id, asset, destination, amount);

        if (!needsApproval) {
            _execute(id);
            executed = true;
        }
    }

    /// @notice Founder approval for a queued spend. Policy is re-checked at execution time.
    function approve(uint256 id) external onlyFounder {
        _execute(id);
    }

    function reject(uint256 id, string calldata reason) external onlyFounder {
        if (id >= _requests.length) revert UnknownRequest();
        SpendRequest storage req = _requests[id];
        if (req.status != RequestStatus.PENDING) revert RequestNotPending();
        req.status = RequestStatus.REJECTED;
        emit SpendRejected(id, reason);
    }

    /// @notice Emergency exit for the founder. Bypasses agent control, not ownership.
    function emergencyWithdraw(address asset, address to, uint256 amount) external onlyFounder {
        _transfer(asset, to, amount);
        emit EmergencyWithdrawal(asset, to, amount);
    }

    function _execute(uint256 id) private {
        if (id >= _requests.length) revert UnknownRequest();
        SpendRequest storage req = _requests[id];
        if (req.status != RequestStatus.PENDING) revert RequestNotPending();

        (bool allowed,, string memory reason) =
            policy.check(req.asset, req.destination, req.amount, balanceOf(req.asset));
        if (!allowed) revert PolicyDenied(reason);

        req.status = RequestStatus.EXECUTED;
        policy.recordSpend(req.asset, req.amount);
        _transfer(req.asset, req.destination, req.amount);
        emit SpendExecuted(id, req.asset, req.destination, req.amount);
    }

    function _transfer(address asset, address to, uint256 amount) private {
        if (asset == address(0)) {
            (bool ok,) = payable(to).call{value: amount}("");
            if (!ok) revert TransferFailed();
            return;
        }
        if (!IERC20(asset).transfer(to, amount)) revert TransferFailed();
    }
}
