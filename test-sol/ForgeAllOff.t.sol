// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../public/contracts/TransparentUpgradeableProxy.sol";
import "./generated/ForgeAllOff.sol";

/// Forge output (scripts/gen-forge-samples.mjs): roles rotatable by owner only, two-step ownership,
/// no key can grant itself a quota, implementation locked (proxy-only).
contract ForgeAllOffTest is Test {
    RMDXToken t;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);
    address mallory = address(0xBAD);
    address fresh = address(0xF4E5);

    function setUp() public {
        RMDXToken logic = new RMDXToken();
        bytes memory init = abi.encodeCall(RMDXToken.initialize, ("Ref", "REF", 6, owner, mm, address(0xB1AC), address(0xD0), address(0xE0)));
        t = RMDXToken(address(new TransparentUpgradeableProxy(address(logic), address(0xAD), init)));
    }

    function test_rolesRotatableOnlyByOwner() public {
        vm.prank(mallory);
        vm.expectRevert(bytes("Ownable: caller is not the owner"));
        t.proposeMasterMinter(mallory);
        vm.startPrank(owner);
        t.proposeMasterMinter(fresh);
        vm.expectRevert(bytes("Master minter timelock not expired"));
        t.executeMasterMinterChange();
        vm.warp(block.timestamp + t.ROLE_TIMELOCK());
        t.executeMasterMinterChange();
        vm.stopPrank();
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

    function test_minterQuotaEnforcedAndNoSelfGrant() public {
        vm.prank(mm);
        t.configureMinter(fresh, 5e6);
        vm.prank(fresh);
        t.mint(fresh, 5e6);
        vm.prank(fresh);
        vm.expectRevert();
        t.mint(fresh, 1);
        vm.prank(mm);
        vm.expectRevert(bytes("Minter must be a separate key"));
        t.configureMinter(mm, 1e30);
        vm.prank(owner);
        vm.expectRevert();
        t.configureMinter(owner, 1e30);
    }

    function test_implementationLocked() public {
        RMDXToken logic = new RMDXToken();
        vm.expectRevert(bytes("Initializable: contract is already initialized"));
        logic.initialize("X", "X", 6, mallory, fresh, mallory, mallory, mallory);
    }
}
