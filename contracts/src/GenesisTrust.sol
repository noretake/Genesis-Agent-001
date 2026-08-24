// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/**
 * @title GenesisTrust
 * @notice The founder↔agent relationship of record: who created the agent, which
 *         addresses it operates, and the treasury milestone it works toward.
 *         Purely declarative — value moves through GenesisTreasury only.
 */
contract GenesisTrust {
    address public founder;
    address public agentWallet;
    address public treasury;
    address public policy;
    uint256 public milestoneTargetUsd;
    uint256 public immutable createdAt;
    bool public active;
    string public agentSlug;

    event TrustEstablished(address indexed founder, address indexed agentWallet, string slug);
    event AgentWalletUpdated(address indexed agentWallet);
    event ContractsUpdated(address indexed treasury, address indexed policy);
    event MilestoneUpdated(uint256 targetUsd);
    event TrustRevoked(address indexed founder);
    event FounderTransferred(address indexed previous, address indexed next);

    error NotFounder();
    error ZeroAddress();
    error Inactive();

    modifier onlyFounder() {
        if (msg.sender != founder) revert NotFounder();
        _;
    }

    constructor(
        address founder_,
        address agentWallet_,
        address treasury_,
        address policy_,
        uint256 milestoneTargetUsd_,
        string memory agentSlug_
    ) {
        if (founder_ == address(0)) revert ZeroAddress();
        founder = founder_;
        agentWallet = agentWallet_;
        treasury = treasury_;
        policy = policy_;
        milestoneTargetUsd = milestoneTargetUsd_;
        agentSlug = agentSlug_;
        createdAt = block.timestamp;
        active = true;
        emit TrustEstablished(founder_, agentWallet_, agentSlug_);
    }

    function setAgentWallet(address agentWallet_) external onlyFounder {
        if (!active) revert Inactive();
        if (agentWallet_ == address(0)) revert ZeroAddress();
        agentWallet = agentWallet_;
        emit AgentWalletUpdated(agentWallet_);
    }

    function setContracts(address treasury_, address policy_) external onlyFounder {
        if (!active) revert Inactive();
        treasury = treasury_;
        policy = policy_;
        emit ContractsUpdated(treasury_, policy_);
    }

    function setMilestoneTargetUsd(uint256 targetUsd) external onlyFounder {
        if (!active) revert Inactive();
        milestoneTargetUsd = targetUsd;
        emit MilestoneUpdated(targetUsd);
    }

    /// @notice Ends the trust relationship. Irreversible.
    function revoke() external onlyFounder {
        active = false;
        emit TrustRevoked(founder);
    }

    function transferFounder(address next) external onlyFounder {
        if (next == address(0)) revert ZeroAddress();
        emit FounderTransferred(founder, next);
        founder = next;
    }
}
