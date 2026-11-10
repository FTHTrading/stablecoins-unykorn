// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 review, range db2d2dd..b591cdf.
// Run: FOUNDRY_TEST=test-sol-review forge test --skip 'public/contracts/tests/**'
// Tests named test_FINDING_* are expected to FAIL against b591cdf (they assert the property the
// revision claims and show it does not hold). Tests named test_HELD_* are attacks that did not work.

import "forge-std/Test.sol";
import "../public/contracts/InstitutionalSettlementDollar.sol";
import "../public/contracts/HolyGrailStablecoin.sol";

contract ReviewOracle {
    function verifyMintFeasibility(uint256 supply, uint256 amount) external pure returns (bool, uint256) {
        return (supply + amount <= 10_000_000e6, 10_000_000e6);
    }
}

contract IsdHolyGrailReviewTest is Test {
    InstitutionalSettlementDollar isd;
    HolyGrailUSD hg;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);
    address mallory = address(0xBAD);

    function setUp() public {
        isd = new InstitutionalSettlementDollar(owner, mm, address(0xC0), address(0xD0), address(new ReviewOracle()));
        hg = new HolyGrailUSD();
        hg.initialize("HG", "HG", 6, owner, mm, address(0xE0), address(0xD0), address(0xF0));
    }

    // I-2 (ISD). 'owner/masterMinter cannot mint outside quota' only holds until they grant themselves one.
    function test_FINDING_I2c_isdOwnerSelfAssignsQuotaAndMintsToReserveCap() public {
        vm.startPrank(owner);
        isd.configureMinter(owner, type(uint256).max);
        isd.mint(owner, 10_000_000e6);
        vm.stopPrank();
        assertEq(isd.balanceOf(owner), 0, "ISD owner minted the full reserve cap alone");
    }

    function test_HELD_isdReserveGateBindsSelfQuotaMinter() public {
        vm.startPrank(owner);
        isd.configureMinter(owner, type(uint256).max);
        vm.expectRevert();
        isd.mint(owner, 10_000_000e6 + 1);
        vm.stopPrank();
    }

    function test_HELD_isdAndHolyGrailRolesOwnerOnly() public {
        vm.startPrank(mallory);
        vm.expectRevert(); isd.setMasterMinter(mallory);
        vm.expectRevert(); isd.setComplianceOfficer(mallory);
        vm.expectRevert(); isd.setPauser(mallory);
        vm.expectRevert(); isd.transferOwnership(mallory);
        vm.expectRevert(); isd.initiateOracleUpgrade(mallory);
        vm.expectRevert(); hg.setMasterMinter(mallory);
        vm.expectRevert(); hg.setBlacklister(mallory);
        vm.expectRevert(); hg.setPauser(mallory);
        vm.expectRevert(); hg.setRescuer(mallory);
        vm.expectRevert(); hg.transferOwnership(mallory);
        vm.stopPrank();
        vm.startPrank(mm);
        vm.expectRevert(); isd.setPauser(mm);
        vm.expectRevert(); hg.setPauser(mm);
        vm.stopPrank();
    }
}
