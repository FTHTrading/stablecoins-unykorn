// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 re-review, range b7fa815..e43c72b (Forge template, all features on).
import "forge-std/Test.sol";
import "../test-sol/generated/ForgeAllOn.sol";
import "../public/contracts/TransparentUpgradeableProxy.sol";

contract ForgeTemplateReview3Test is Test {
    RIDXToken t;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);

    function setUp() public {
        RIDXToken logic = new RIDXToken();
        bytes memory init = abi.encodeCall(RIDXToken.initialize, ("R", "RIDX", 6, owner, mm, address(0xB1AC), address(0xD0), address(0xE0)));
        t = RIDXToken(address(new TransparentUpgradeableProxy(address(logic), address(0xAD), init)));
    }

    function test_HELD_forgeOwnerKeyCannotMintInside48h() public {
        vm.prank(owner);
        t.proposeMasterMinter(address(0xF1));
        vm.warp(block.timestamp + 48 hours - 1);
        vm.prank(owner);
        vm.expectRevert(bytes("Master minter timelock not expired"));
        t.executeMasterMinterChange();
        vm.prank(address(0xF1));
        vm.expectRevert();
        t.configureMinter(address(0xF2), 1e30);
    }

    function test_FINDING_M_forgePendingProposalSurvivesHandover() public {
        vm.startPrank(owner);
        t.proposeMasterMinter(address(0xF1));
        t.transferOwnership(address(0xF2));
        vm.stopPrank();
        vm.prank(address(0xF2));
        t.acceptOwnership();
        assertEq(t.pendingMasterMinter(), address(0), "generated token: proposal survives handover");
    }
}
