// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/**
 * @title GenesisPolicy
 * @notice On-chain spending rules for an autonomous agent. The agent's
 *         reasoning layer can propose anything; this contract decides what is
 *         permissible. Limits are per asset (address(0) = native ETH) and
 *         denominated in that asset's smallest unit.
 *
 *         "The AI decides. Smart contracts enforce."
 */
contract GenesisPolicy {
    struct Limits {
        uint256 maxTransaction;
        uint256 maxDaily;
        uint256 minimumReserve;
        uint256 approvalThreshold;
        bool enabled;
    }

    address public founder;
    address public agent;
    address public treasury;
    bool public paused;

    mapping(address asset => Limits) private _limits;
    mapping(address destination => bool allowed) public destinationAllowed;
    /// asset => day index (unix day) => amount spent
    mapping(address asset => mapping(uint256 day => uint256 spent)) public dailySpend;

    event FounderTransferred(address indexed previous, address indexed next);
    event AgentUpdated(address indexed agent);
    event TreasuryUpdated(address indexed treasury);
    event LimitsUpdated(address indexed asset, Limits limits);
    event DestinationUpdated(address indexed destination, bool allowed);
    event PausedSet(bool paused);
    event SpendRecorded(address indexed asset, uint256 amount, uint256 day);

    error NotFounder();
    error NotTreasury();
    error ZeroAddress();

    modifier onlyFounder() {
        if (msg.sender != founder) revert NotFounder();
        _;
    }

    constructor(address founder_, address agent_) {
        if (founder_ == address(0)) revert ZeroAddress();
        founder = founder_;
        agent = agent_;
        emit FounderTransferred(address(0), founder_);
        emit AgentUpdated(agent_);
    }

    function limits(address asset) external view returns (Limits memory) {
        return _limits[asset];
    }

    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function spentToday(address asset) public view returns (uint256) {
        return dailySpend[asset][currentDay()];
    }

    /**
     * @notice Deterministic policy check. Reverts nothing: callers decide what
     *         to do with the verdict.
     * @return allowed        whether the spend is permitted at all
     * @return needsApproval  whether a founder approval is required first
     * @return reason         machine-readable denial/approval reason
     */
    function check(address asset, address destination, uint256 amount, uint256 treasuryBalance)
        public
        view
        returns (bool allowed, bool needsApproval, string memory reason)
    {
        if (paused) return (false, false, "PAUSED");

        Limits memory assetLimits = _limits[asset];
        if (!assetLimits.enabled) return (false, false, "ASSET_NOT_ALLOWED");
        if (destination == address(0)) return (false, false, "DESTINATION_REQUIRED");
        if (!destinationAllowed[destination]) return (false, false, "DESTINATION_NOT_ALLOWLISTED");
        if (amount == 0) return (false, false, "ZERO_AMOUNT");
        if (amount > assetLimits.maxTransaction) return (false, false, "EXCEEDS_MAX_TRANSACTION");
        if (spentToday(asset) + amount > assetLimits.maxDaily) return (false, false, "EXCEEDS_DAILY_LIMIT");
        if (treasuryBalance < amount) return (false, false, "INSUFFICIENT_BALANCE");
        if (treasuryBalance - amount < assetLimits.minimumReserve) {
            return (false, false, "BREACHES_MINIMUM_RESERVE");
        }

        if (amount > assetLimits.approvalThreshold) return (true, true, "REQUIRES_APPROVAL");
        return (true, false, "ALLOWED");
    }

    /// @notice Records a spend against the daily budget. Treasury-only.
    function recordSpend(address asset, uint256 amount) external {
        if (msg.sender != treasury) revert NotTreasury();
        uint256 day = currentDay();
        dailySpend[asset][day] += amount;
        emit SpendRecorded(asset, amount, day);
    }

    function setLimits(address asset, Limits calldata newLimits) external onlyFounder {
        _limits[asset] = newLimits;
        emit LimitsUpdated(asset, newLimits);
    }

    function setDestination(address destination, bool allowed_) external onlyFounder {
        if (destination == address(0)) revert ZeroAddress();
        destinationAllowed[destination] = allowed_;
        emit DestinationUpdated(destination, allowed_);
    }

    /// @notice Emergency stop. Only the founder can pause or resume.
    function setPaused(bool paused_) external onlyFounder {
        paused = paused_;
        emit PausedSet(paused_);
    }

    function setAgent(address agent_) external onlyFounder {
        agent = agent_;
        emit AgentUpdated(agent_);
    }

    function setTreasury(address treasury_) external onlyFounder {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
    }

    function transferFounder(address next) external onlyFounder {
        if (next == address(0)) revert ZeroAddress();
        emit FounderTransferred(founder, next);
        founder = next;
    }
}
