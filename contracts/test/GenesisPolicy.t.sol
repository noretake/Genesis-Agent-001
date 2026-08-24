// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {GenesisPolicy} from "../src/GenesisPolicy.sol";

contract GenesisPolicyTest is Test {
    GenesisPolicy internal policy;

    address internal founder = address(0xF0);
    address internal agent = address(0xA1);
    address internal vendor = address(0xB2);
    address internal treasury = address(0xC3);

    function setUp() public {
        policy = new GenesisPolicy(founder, agent);
        vm.startPrank(founder);
        policy.setTreasury(treasury);
        policy.setDestination(vendor, true);
        policy.setLimits(
            address(0),
            GenesisPolicy.Limits({
                maxTransaction: 50 ether,
                maxDaily: 100 ether,
                minimumReserve: 100 ether,
                approvalThreshold: 25 ether,
                enabled: true
            })
        );
        vm.stopPrank();
    }

    function test_allowsSmallSpendWithinLimits() public view {
        (bool allowed, bool needsApproval, string memory reason) = policy.check(address(0), vendor, 10 ether, 1000 ether);
        assertTrue(allowed);
        assertFalse(needsApproval);
        assertEq(reason, "ALLOWED");
    }

    function test_requiresApprovalAboveThreshold() public view {
        (bool allowed, bool needsApproval, string memory reason) = policy.check(address(0), vendor, 30 ether, 1000 ether);
        assertTrue(allowed);
        assertTrue(needsApproval);
        assertEq(reason, "REQUIRES_APPROVAL");
    }

    function test_deniesAboveMaxTransaction() public view {
        (bool allowed,, string memory reason) = policy.check(address(0), vendor, 60 ether, 1000 ether);
        assertFalse(allowed);
        assertEq(reason, "EXCEEDS_MAX_TRANSACTION");
    }

    function test_deniesUnknownDestination() public view {
        (bool allowed,, string memory reason) = policy.check(address(0), address(0xDEAD), 1 ether, 1000 ether);
        assertFalse(allowed);
        assertEq(reason, "DESTINATION_NOT_ALLOWLISTED");
    }

    function test_deniesDisabledAsset() public view {
        (bool allowed,, string memory reason) = policy.check(address(0x1234), vendor, 1 ether, 1000 ether);
        assertFalse(allowed);
        assertEq(reason, "ASSET_NOT_ALLOWED");
    }

    function test_deniesReserveBreach() public view {
        (bool allowed,, string memory reason) = policy.check(address(0), vendor, 10 ether, 105 ether);
        assertFalse(allowed);
        assertEq(reason, "BREACHES_MINIMUM_RESERVE");
    }

    function test_deniesWhenPaused() public {
        vm.prank(founder);
        policy.setPaused(true);
        (bool allowed,, string memory reason) = policy.check(address(0), vendor, 1 ether, 1000 ether);
        assertFalse(allowed);
        assertEq(reason, "PAUSED");
    }

    function test_dailyLimitAccumulates() public {
        vm.startPrank(treasury);
        policy.recordSpend(address(0), 60 ether);
        policy.recordSpend(address(0), 30 ether);
        vm.stopPrank();

        assertEq(policy.spentToday(address(0)), 90 ether);
        (bool allowed,, string memory reason) = policy.check(address(0), vendor, 20 ether, 1000 ether);
        assertFalse(allowed);
        assertEq(reason, "EXCEEDS_DAILY_LIMIT");

        // A new day resets the budget.
        vm.warp(block.timestamp + 1 days);
        (allowed,,) = policy.check(address(0), vendor, 20 ether, 1000 ether);
        assertTrue(allowed);
    }

    function test_onlyTreasuryRecordsSpend() public {
        vm.prank(agent);
        vm.expectRevert(GenesisPolicy.NotTreasury.selector);
        policy.recordSpend(address(0), 1 ether);
    }

    function test_onlyFounderConfigures() public {
        vm.prank(agent);
        vm.expectRevert(GenesisPolicy.NotFounder.selector);
        policy.setPaused(true);

        vm.prank(agent);
        vm.expectRevert(GenesisPolicy.NotFounder.selector);
        policy.setDestination(address(0xBEEF), true);
    }
}
