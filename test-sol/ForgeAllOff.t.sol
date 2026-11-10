// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "./generated/ForgeAllOff.sol";

/// Forge output (scripts/gen-forge-samples.mjs): every role must be rotatable and ownership two-step.
contract ForgeAllOffTest is Test {
    RMDXToken t;
    address owner = address(0xA11CE);
    address mallory = address(0xBAD);
    address fresh = address(0xF4E5);

    function setUp() public {
        t = new RMDXToken();
        t.initialize("Ref", "REF", 6, owner, address(0xB0B), address(0xB1AC), address(0xD0), address(0xE0));
    }

    function test_rolesRotatableOnlyByOwner() public {
        vm.startPrank(mallory);
        vm.expectRevert(bytes("Ownable: caller is not the owner"));
        t.setBlacklister(mallory);
        vm.expectRevert(bytes("Ownable: caller is not the owner"));
        t.setMasterMinter(mallory);
        vm.stopPrank();
        vm.startPrank(owner);
        t.setBlacklister(fresh);
        t.setPauser(fresh);
        t.setRescuer(fresh);
        t.setMasterMinter(fresh);
        vm.stopPrank();
        assertEq(t.blacklister(), fresh);
        assertEq(t.pauser(), fresh);
        assertEq(t.rescuer(), fresh);
        assertEq(t.masterMinter(), fresh);
    }

    function test_twoStepOwnership() public {
        vm.prank(owner);
        t.transferOwnership(fresh);
        assertEq(t.owner(), owner);
        vm.prank(mallory);
        vm.expectRevert(bytes("Caller is not pending owner"));
        t.acceptOwnership();
        vm.prank(fresh);
        t.acceptOwnership();
        assertEq(t.owner(), fresh);
    }

    function test_minterQuotaEnforced() public {
        vm.prank(address(0xB0B));
        t.configureMinter(fresh, 5e6);
        vm.prank(fresh);
        t.mint(fresh, 5e6);
        vm.prank(fresh);
        vm.expectRevert();
        t.mint(fresh, 1);
        vm.prank(owner);
        vm.expectRevert();
        t.mint(owner, 1);
    }
}
