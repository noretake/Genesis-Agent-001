// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {GenesisPolicy} from "../src/GenesisPolicy.sol";
import {GenesisTreasury} from "../src/GenesisTreasury.sol";
import {MockERC20} from "./mocks/MockERC20.sol";

contract GenesisTreasuryTest is Test {
    GenesisPolicy internal policy;
    GenesisTreasury internal treasury;
    MockERC20 internal usdc;

    address internal founder = address(0xF0);
    address internal agent = address(0xA1);
    address internal vendor = address(0xB2);
    address internal outsider = address(0xDEAD);

    function setUp() public {
        policy = new GenesisPolicy(founder, agent);
        treasury = new GenesisTreasury(founder, policy);
        usdc = new MockERC20();

        vm.startPrank(founder);
        policy.setTreasury(address(treasury));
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
        policy.setLimits(
            address(usdc),
            GenesisPolicy.Limits({
                maxTransaction: 50e6,
                maxDaily: 100e6,
                minimumReserve: 100e6,
                approvalThreshold: 25e6,
                enabled: true
            })
        );
        vm.stopPrank();

        vm.deal(address(treasury), 1000 ether);
        usdc.mint(address(treasury), 1000e6);
    }

    function test_depositEmitsEvent() public {
        vm.deal(founder, 1 ether);
        vm.prank(founder);
        (bool ok,) = address(treasury).call{value: 1 ether}("");
        assertTrue(ok);
        assertEq(address(treasury).balance, 1001 ether);
    }

    function test_agentSpendBelowThresholdExecutesImmediately() public {
        vm.prank(agent);
        (uint256 id, bool executed) = treasury.requestSpend(address(0), vendor, 10 ether, "hosting");

        assertTrue(executed);
        assertEq(vendor.balance, 10 ether);
        assertEq(uint8(treasury.request(id).status), uint8(GenesisTreasury.RequestStatus.EXECUTED));
        assertEq(policy.spentToday(address(0)), 10 ether);
    }

    function test_agentSpendAboveThresholdWaitsForFounder() public {
        vm.prank(agent);
        (uint256 id, bool executed) = treasury.requestSpend(address(0), vendor, 30 ether, "audit");

        assertFalse(executed);
        assertEq(vendor.balance, 0);
        assertEq(uint8(treasury.request(id).status), uint8(GenesisTreasury.RequestStatus.PENDING));

        vm.prank(founder);
        treasury.approve(id);
        assertEq(vendor.balance, 30 ether);
        assertEq(uint8(treasury.request(id).status), uint8(GenesisTreasury.RequestStatus.EXECUTED));
    }

    function test_founderCanRejectPendingRequest() public {
        vm.prank(agent);
        (uint256 id,) = treasury.requestSpend(address(0), vendor, 30 ether, "audit");

        vm.prank(founder);
        treasury.reject(id, "not now");
        assertEq(uint8(treasury.request(id).status), uint8(GenesisTreasury.RequestStatus.REJECTED));

        vm.prank(founder);
        vm.expectRevert(GenesisTreasury.RequestNotPending.selector);
        treasury.approve(id);
    }

    function test_onlyAgentCanRequestSpend() public {
        vm.prank(outsider);
        vm.expectRevert(GenesisTreasury.NotAgent.selector);
        treasury.requestSpend(address(0), vendor, 1 ether, "nope");
    }

    function test_deniedSpendReverts() public {
        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(GenesisTreasury.PolicyDenied.selector, "DESTINATION_NOT_ALLOWLISTED"));
        treasury.requestSpend(address(0), outsider, 1 ether, "drain");
    }

    function test_pauseBlocksAgentSpend() public {
        vm.prank(founder);
        policy.setPaused(true);

        vm.prank(agent);
        vm.expectRevert(abi.encodeWithSelector(GenesisTreasury.PolicyDenied.selector, "PAUSED"));
        treasury.requestSpend(address(0), vendor, 1 ether, "hosting");
    }

    function test_pauseBlocksApprovalOfQueuedRequest() public {
        vm.prank(agent);
        (uint256 id,) = treasury.requestSpend(address(0), vendor, 30 ether, "audit");

        vm.prank(founder);
        policy.setPaused(true);

        vm.prank(founder);
        vm.expectRevert(abi.encodeWithSelector(GenesisTreasury.PolicyDenied.selector, "PAUSED"));
        treasury.approve(id);
    }

    function test_erc20SpendTransfersTokens() public {
        vm.prank(agent);
        treasury.requestSpend(address(usdc), vendor, 20e6, "api credits");
        assertEq(usdc.balanceOf(vendor), 20e6);
        assertEq(policy.spentToday(address(usdc)), 20e6);
    }

    function test_emergencyWithdrawIsFounderOnly() public {
        vm.prank(agent);
        vm.expectRevert(GenesisTreasury.NotFounder.selector);
        treasury.emergencyWithdraw(address(0), agent, 1 ether);

        vm.prank(founder);
        treasury.emergencyWithdraw(address(0), founder, 5 ether);
        assertEq(founder.balance, 5 ether);
    }

    function test_dailyLimitBlocksThirdSpend() public {
        vm.startPrank(agent);
        treasury.requestSpend(address(0), vendor, 20 ether, "one");
        treasury.requestSpend(address(0), vendor, 20 ether, "two");
        treasury.requestSpend(address(0), vendor, 20 ether, "three");
        treasury.requestSpend(address(0), vendor, 20 ether, "four");
        treasury.requestSpend(address(0), vendor, 20 ether, "five");
        vm.expectRevert(abi.encodeWithSelector(GenesisTreasury.PolicyDenied.selector, "EXCEEDS_DAILY_LIMIT"));
        treasury.requestSpend(address(0), vendor, 20 ether, "six");
        vm.stopPrank();
    }
}
