// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {GenesisTrust} from "../src/GenesisTrust.sol";

contract GenesisTrustTest is Test {
    GenesisTrust internal trust;

    address internal founder = address(0xF0);
    address internal agent = address(0xA1);

    function setUp() public {
        trust = new GenesisTrust(founder, agent, address(0x1), address(0x2), 1_000_000, "genesis-agent-001");
    }

    function test_recordsFounderRelationship() public view {
        assertEq(trust.founder(), founder);
        assertEq(trust.agentWallet(), agent);
        assertEq(trust.milestoneTargetUsd(), 1_000_000);
        assertEq(trust.agentSlug(), "genesis-agent-001");
        assertTrue(trust.active());
    }

    function test_onlyFounderUpdates() public {
        vm.prank(agent);
        vm.expectRevert(GenesisTrust.NotFounder.selector);
        trust.setAgentWallet(agent);

        vm.prank(founder);
        trust.setAgentWallet(address(0xA2));
        assertEq(trust.agentWallet(), address(0xA2));
    }

    function test_revokeFreezesUpdates() public {
        vm.startPrank(founder);
        trust.revoke();
        assertFalse(trust.active());

        vm.expectRevert(GenesisTrust.Inactive.selector);
        trust.setAgentWallet(agent);
        vm.stopPrank();
    }

    function test_founderTransfer() public {
        vm.prank(founder);
        trust.transferFounder(address(0xF1));
        assertEq(trust.founder(), address(0xF1));

        vm.prank(founder);
        vm.expectRevert(GenesisTrust.NotFounder.selector);
        trust.revoke();
    }
}
