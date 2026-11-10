// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 re-review, range e7efe52..b7fa815 (Forge template output, all features on).
import "forge-std/Test.sol";
import "../test-sol/generated/ForgeAllOn.sol";
import "../public/contracts/TransparentUpgradeableProxy.sol";

contract ForgeTemplateReview2Test is Test {
    RIDXToken t;
    address owner = address(0xA11CE);

    function setUp() public {
        RIDXToken logic = new RIDXToken();
        bytes memory init = abi.encodeCall(RIDXToken.initialize, ("R", "RIDX", 6, owner, address(0xB0B), address(0xB1AC), address(0xD0), address(0xE0)));
        t = RIDXToken(address(new TransparentUpgradeableProxy(address(logic), address(0xAD), init)));
    }

    // R2-I-C (Forge template): the owner key alone reaches unlimited supply via a fresh master minter.
    function test_FINDING_R2C_forgeOwnerKeyAloneMintsUnbounded() public {
        address m2 = address(0xF1);
        address y = address(0xF2);
        vm.prank(owner);
        t.setMasterMinter(m2);
        vm.prank(m2);
        t.configureMinter(y, 1e30);
        vm.prank(y);
        t.mint(y, 1e30);
        assertEq(t.balanceOf(y), 0, "generated token: owner key alone minted 1e30");
    }
}
