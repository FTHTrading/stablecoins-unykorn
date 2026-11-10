// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 re-review, range b7fa815..e43c72b (HolyGrail, ISD master-minter timelock).
import "forge-std/Test.sol";
import "../public/contracts/HolyGrailStablecoin.sol";
import "../public/contracts/InstitutionalSettlementDollar.sol";
import "../public/contracts/TransparentUpgradeableProxy.sol";

contract Review3Oracle {
    function verifyMintFeasibility(uint256 s, uint256 a) external pure returns (bool, uint256) { return (s + a <= 10_000_000e6, 10_000_000e6); }
}

contract RolesReview3Test is Test {
    HolyGrailUSD hg;
    InstitutionalSettlementDollar isd;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);
    address minter = address(0x111);
    address m2 = address(0xF1);
    address y = address(0xF2);

    function setUp() public {
        HolyGrailUSD logic = new HolyGrailUSD();
        bytes memory init = abi.encodeCall(HolyGrailUSD.initialize, ("HG", "HGUSD", 6, owner, mm, address(0xB1AC), address(0xD0), address(0xE0)));
        hg = HolyGrailUSD(address(new TransparentUpgradeableProxy(address(logic), address(0xAD), init)));
        isd = new InstitutionalSettlementDollar(owner, mm, address(0xC0), address(0xD0), address(new Review3Oracle()));
        vm.startPrank(mm);
        hg.configureMinter(minter, 1e6);
        isd.configureMinter(minter, 1e6);
        vm.stopPrank();
    }

    function test_HELD_ownerKeyCannotMintInside48h_hgAndIsd() public {
        vm.startPrank(owner);
        hg.proposeMasterMinter(m2);
        isd.proposeMasterMinter(m2);
        vm.warp(block.timestamp + 48 hours - 1);
        vm.expectRevert(bytes("Master minter timelock not expired")); hg.executeMasterMinterChange();
        vm.expectRevert(bytes("Master minter timelock not expired")); isd.executeMasterMinterChange();
        vm.stopPrank();
        vm.startPrank(m2);
        vm.expectRevert(); hg.configureMinter(y, 1e30);
        vm.expectRevert(); isd.configureMinter(y, 1e30);
        vm.stopPrank();
    }

    function test_HELD_reproposeAndMinterOrOwnerTargets_hgAndIsd() public {
        vm.startPrank(owner);
        vm.expectRevert(bytes("Master minter cannot be a minter")); hg.proposeMasterMinter(minter);
        vm.expectRevert(bytes("Master minter cannot be a minter")); isd.proposeMasterMinter(minter);
        vm.expectRevert(bytes("Master minter must differ from owner")); hg.proposeMasterMinter(owner);
        vm.expectRevert(bytes("Master minter must differ from owner")); isd.proposeMasterMinter(owner);
        hg.proposeMasterMinter(m2); isd.proposeMasterMinter(m2);
        vm.stopPrank();
        vm.startPrank(mm); // pending master minter made a minter during the window
        hg.configureMinter(m2, 1); isd.configureMinter(m2, 1);
        vm.stopPrank();
        vm.warp(block.timestamp + 48 hours);
        vm.startPrank(owner);
        vm.expectRevert(bytes("Master minter cannot be a minter")); hg.executeMasterMinterChange();
        vm.expectRevert(bytes("Master minter cannot be a minter")); isd.executeMasterMinterChange();
        vm.stopPrank();
        // pending master minter becomes owner during the window
        vm.startPrank(mm); hg.removeMinter(m2); isd.removeMinter(m2); vm.stopPrank();
        vm.startPrank(owner); hg.transferOwnership(m2); isd.transferOwnership(m2); vm.stopPrank();
        vm.startPrank(m2);
        hg.acceptOwnership(); isd.acceptOwnership();
        vm.expectRevert(bytes("Master minter must differ from owner")); hg.executeMasterMinterChange();
        vm.expectRevert(bytes("Master minter must differ from owner")); isd.executeMasterMinterChange();
        vm.stopPrank();
        assertTrue(hg.owner() != hg.masterMinter() && isd.owner() != isd.masterMinter());
    }

    function test_HELD_minterCannotBecomeOwner_hgAndIsd() public {
        vm.startPrank(owner); hg.transferOwnership(minter); isd.transferOwnership(minter); vm.stopPrank();
        vm.startPrank(minter);
        vm.expectRevert(bytes("Owner cannot be a minter")); hg.acceptOwnership();
        vm.expectRevert(bytes("Owner cannot be a minter")); isd.acceptOwnership();
        vm.stopPrank();
    }

    // M: same handover survival as QSD; HolyGrail and ISD also have no emergency override, so a compromised
    // owner's aged proposal is executable by the next owner in one call.
    function test_FINDING_M_pendingProposalSurvivesHandover_hgAndIsd() public {
        vm.startPrank(owner);
        hg.proposeMasterMinter(m2); isd.proposeMasterMinter(m2);
        hg.transferOwnership(y); isd.transferOwnership(y);
        vm.stopPrank();
        vm.startPrank(y); hg.acceptOwnership(); isd.acceptOwnership(); vm.stopPrank();
        assertEq(hg.pendingMasterMinter(), address(0), "HolyGrail: proposal survives handover");
        assertEq(isd.pendingMasterMinter(), address(0), "ISD: proposal survives handover");
    }
}
