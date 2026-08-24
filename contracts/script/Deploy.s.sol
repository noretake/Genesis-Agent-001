// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {GenesisPolicy} from "../src/GenesisPolicy.sol";
import {GenesisTreasury} from "../src/GenesisTreasury.sol";
import {GenesisTrust} from "../src/GenesisTrust.sol";

/**
 * @notice Deploys the Genesis Agent #001 contract set to a testnet.
 *
 * Required env: DEPLOYER_PRIVATE_KEY, FOUNDER_ADDRESS, AGENT_ADDRESS
 * Optional env: USDC_ADDRESS, MILESTONE_TARGET_USD, MAX_TRANSACTION_USD,
 *               MAX_DAILY_SPEND_USD, MINIMUM_RESERVE_USD, REQUIRE_APPROVAL_ABOVE_USD
 */
contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address founder = vm.envAddress("FOUNDER_ADDRESS");
        address agent = vm.envAddress("AGENT_ADDRESS");
        uint256 milestone = vm.envOr("MILESTONE_TARGET_USD", uint256(1_000_000));

        // USD policy figures are converted to USDC units (6 decimals).
        uint256 maxTx = vm.envOr("MAX_TRANSACTION_USD", uint256(50)) * 1e6;
        uint256 maxDaily = vm.envOr("MAX_DAILY_SPEND_USD", uint256(100)) * 1e6;
        uint256 minReserve = vm.envOr("MINIMUM_RESERVE_USD", uint256(100)) * 1e6;
        uint256 approvalAbove = vm.envOr("REQUIRE_APPROVAL_ABOVE_USD", uint256(25)) * 1e6;
        address usdc = vm.envOr("USDC_ADDRESS", address(0x036CbD53842c5426634e7929541eC2318f3dCF7e));

        vm.startBroadcast(deployerKey);

        GenesisPolicy policy = new GenesisPolicy(founder, agent);
        GenesisTreasury treasury = new GenesisTreasury(founder, policy);
        GenesisTrust trust =
            new GenesisTrust(founder, agent, address(treasury), address(policy), milestone, "genesis-agent-001");

        // The deployer can only configure the policy if it is also the founder;
        // otherwise the founder must run these calls themselves.
        if (vm.addr(deployerKey) == founder) {
            policy.setTreasury(address(treasury));
            policy.setLimits(
                usdc,
                GenesisPolicy.Limits({
                    maxTransaction: maxTx,
                    maxDaily: maxDaily,
                    minimumReserve: minReserve,
                    approvalThreshold: approvalAbove,
                    enabled: true
                })
            );
        }

        vm.stopBroadcast();

        console.log("GenesisPolicy  :", address(policy));
        console.log("GenesisTreasury:", address(treasury));
        console.log("GenesisTrust   :", address(trust));
    }
}
