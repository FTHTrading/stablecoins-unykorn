// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 review, range db2d2dd..b591cdf.
// Run: FOUNDRY_TEST=test-sol-review forge test --skip 'public/contracts/tests/**'
// Tests named test_FINDING_* are expected to FAIL against b591cdf (they assert the property the
// revision claims and show it does not hold). Tests named test_HELD_* are attacks that did not work.

import "forge-std/Test.sol";
import "../public/contracts/QuantumShieldedDollar.sol";

contract QsdReviewTest is Test {
    QuantumShieldedDollar t;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);
    address co = address(0xC0);
    address pauser = address(0xD0);
    address alice = address(0xA1);
    address bob = address(0xB1);
    address mallory = address(0xBAD);
    address recoverer = address(0x5AFE);

    bytes32 rootPre = keccak256("root-secret");
    bytes32 rootCommit;
    bytes32 alicePre = keccak256("alice-one-time-1");
    bytes32 aliceCommit;
    bytes32 aliceNext = keccak256(abi.encodePacked(keccak256("alice-one-time-2")));
    bytes32 malloryCommit = keccak256(abi.encodePacked(keccak256("mallory-secret")));

    function setUp() public {
        rootCommit = keccak256(abi.encodePacked(rootPre));
        aliceCommit = keccak256(abi.encodePacked(alicePre));
        t = new QuantumShieldedDollar();
        t.initialize("Quantum Shielded Dollar", "QUSD", 6, owner, mm, co, pauser, rootCommit);
        vm.prank(mm);
        t.configureMinter(mm, 1_000_000e6);
        vm.prank(mm);
        t.mint(alice, 1_000e6);
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
    }

    function _commitHash(bytes32 pre, address newOwner, bytes32 nextRoot, address sender) internal pure returns (bytes32) {
        return keccak256(abi.encode(pre, newOwner, nextRoot, sender));
    }

    // C-1. Threat model of the contract: the attacker holds alice's broken ECDSA key.
    // Alice broadcasts transferWithQuantumProof(bob, 10, alicePre, aliceNext). The pre-image is now in
    // the mempool and is not bound to (to, amount, nextCommitment). The attacker signs a replacement
    // tx from alice's address (same nonce, higher fee) using the observed pre-image.
    function test_FINDING_C1_brokenEcdsaAttackerReusesMempoolPreimage_drainsProtectedAccount() public {
        vm.prank(alice); // attacker, with alice's key, lands first
        t.transferWithQuantumProof(mallory, 1_000e6, alicePre, malloryCommit);

        // alice's own tx now reverts (her pre-image no longer matches) ...
        vm.prank(alice);
        vm.expectRevert(bytes("PQC: Invalid quantum signature pre-image"));
        t.transferWithQuantumProof(bob, 10e6, alicePre, aliceNext);

        // ... and the PQ layer was supposed to make this impossible:
        assertEq(t.balanceOf(mallory), 0, "attacker with broken ECDSA key drained a PQ-protected account");
    }

    // C-1b. Same class via rotateQuantumCommitment: the reveal is front-run and the attacker installs
    // their own commitment, locking alice out of her account permanently.
    function test_FINDING_C1b_rotationRevealFrontRun_permanentAccountTakeover() public {
        vm.prank(alice); // attacker with alice's key replaces alice's rotate tx
        t.rotateQuantumCommitment(alicePre, malloryCommit);
        assertEq(t.accountQuantumCommitments(alice), aliceNext, "attacker now controls alice's PQ commitment");
    }

    // I-1. burn() has no notQuantumProtected guard: an attacker holding a protected account's ECDSA key
    // destroys the whole balance, which claim (a) says can only move via transferWithQuantumProof.
    function test_FINDING_I1_protectedAccountBalanceCanBeBurnedWithoutPreimage() public {
        vm.prank(alice); // attacker, ECDSA only, no pre-image
        try t.burn(1_000e6) {} catch {}
        assertEq(t.balanceOf(alice), 1_000e6, "PQ-protected balance destroyed without the pre-image");
    }

    // I-2. Claim (d) 'no address mints outside a quota, including owner' is cosmetic: the owner (or the
    // master minter) grants itself any quota and mints in the next call. The v1 exploit
    // (ownerMintsWithoutQuota) still works with one extra line.
    function test_FINDING_I2_ownerSelfAssignsQuotaAndMintsUnbounded() public {
        vm.startPrank(owner);
        try t.configureMinter(owner, type(uint128).max) {} catch {}
        try t.mint(owner, 1e30) {} catch {}
        vm.stopPrank();
        assertEq(t.balanceOf(owner), 0, "owner minted 1e30 alone, with a self-granted quota");
    }

    function test_FINDING_I2b_masterMinterSelfAssignsQuota() public {
        vm.startPrank(mm);
        t.configureMinter(mm, type(uint128).max);
        t.mint(mm, 1e30);
        vm.stopPrank();
        assertEq(t.balanceOf(mm), 0, "master minter minted 1e30 alone");
    }

    // M. transferWithQuantumProof accepts nextCommitment == 0 and silently drops protection
    // (rotateQuantumCommitment rejects 0).
    function test_FINDING_M_proofTransferWithZeroNextCommitmentDropsProtection() public {
        vm.prank(alice);
        t.transferWithQuantumProof(bob, 1e6, alicePre, bytes32(0));
        assertTrue(t.accountQuantumCommitments(alice) != bytes32(0), "protection silently removed");
    }

    // M. initialize() is unguarded; a directly deployed instance (or a proxy deployed without init data)
    // can be initialized by anyone who gets there first, including the quantum root.
    function test_FINDING_M_initializeFrontRun() public {
        QuantumShieldedDollar fresh = new QuantumShieldedDollar();
        vm.prank(mallory);
        fresh.initialize("Q", "Q", 6, mallory, mallory, mallory, mallory, malloryCommit);
        assertTrue(fresh.owner() != mallory, "first caller of initialize() owns the token");
    }

    // M. The emergency override replaces the owner but leaves every role and minter the compromised
    // owner installed.
    function test_FINDING_M_overrideLeavesAttackerInstalledRolesAndMinters() public {
        vm.startPrank(owner); // attacker with the broken owner key
        t.setMasterMinter(mallory);
        t.setComplianceOfficer(mallory);
        t.configureMinter(mallory, 1_000_000e6);
        vm.stopPrank();
        bytes32 newRoot = keccak256(abi.encodePacked(keccak256("root-2")));
        vm.prank(recoverer);
        t.commitEmergencyOverride(_commitHash(rootPre, recoverer, newRoot, recoverer));
        vm.roll(block.number + 20);
        vm.prank(recoverer);
        t.executeEmergencyOverride(rootPre, recoverer, newRoot);
        assertTrue(!t.isAuthorizedMinter(mallory) && t.masterMinter() != mallory, "attacker roles survive recovery");
    }

    // ---------------- attacks that did not work ----------------

    function test_HELD_noCommitment_proofTransferIsPlainTransfer() public {
        vm.prank(mm);
        t.mint(bob, 5e6);
        vm.prank(bob);
        t.transferWithQuantumProof(mallory, 5e6, bytes32(0), malloryCommit);
        assertEq(t.accountQuantumCommitments(bob), bytes32(0)); // nextCommitment ignored, no lock-in by third party
        assertEq(t.balanceOf(mallory), 5e6);
    }

    function test_HELD_registerCannotOverwriteAndRequiresNonZero() public {
        vm.prank(alice);
        vm.expectRevert();
        t.registerQuantumCommitment(malloryCommit);
        vm.prank(bob);
        vm.expectRevert(bytes("PQC: empty commitment"));
        t.registerQuantumCommitment(bytes32(0));
    }

    function test_HELD_copiedCommitTxDoesNotBlockLegitRecovery() public {
        bytes32 newRoot = keccak256(abi.encodePacked(keccak256("root-2")));
        bytes32 h = _commitHash(rootPre, recoverer, newRoot, recoverer);
        vm.prank(mallory); // front-runs the commit tx with the same hash
        t.commitEmergencyOverride(h);
        vm.prank(recoverer);
        vm.expectRevert(bytes("PQC: commitment exists"));
        t.commitEmergencyOverride(h);
        vm.roll(block.number + 20);
        vm.prank(recoverer);
        t.executeEmergencyOverride(rootPre, recoverer, newRoot);
        assertEq(t.owner(), recoverer);
    }

    function test_HELD_revealedInRevertedTx_attackerStillLosesRace() public {
        bytes32 newRoot = keccak256(abi.encodePacked(keccak256("root-2")));
        vm.prank(recoverer);
        t.commitEmergencyOverride(_commitHash(rootPre, recoverer, newRoot, recoverer));
        vm.roll(block.number + 19);
        vm.prank(recoverer); // too early: reverts, but the pre-image is now public
        vm.expectRevert(bytes("PQC: override commitment too recent"));
        t.executeEmergencyOverride(rootPre, recoverer, newRoot);
        vm.prank(mallory);
        t.commitEmergencyOverride(_commitHash(rootPre, mallory, malloryCommit, mallory));
        vm.roll(block.number + 1);
        vm.prank(mallory);
        vm.expectRevert(bytes("PQC: override commitment too recent"));
        t.executeEmergencyOverride(rootPre, mallory, malloryCommit);
        vm.prank(recoverer);
        t.executeEmergencyOverride(rootPre, recoverer, newRoot);
        vm.roll(block.number + 40);
        vm.prank(mallory); // stale commit after rotation is dead
        vm.expectRevert(bytes("PQC: Root pre-image mismatch"));
        t.executeEmergencyOverride(rootPre, mallory, malloryCommit);
        assertEq(t.owner(), recoverer);
    }

    function test_HELD_ownerCannotRotateRootOrAccountCommitments() public {
        // no setter exists for quantumRootCommitment or another account's commitment
        (bool ok1,) = address(t).call(abi.encodeWithSignature("setQuantumRootCommitment(bytes32)", malloryCommit));
        assertFalse(ok1);
        vm.prank(owner);
        t.registerQuantumCommitment(malloryCommit); // only affects owner's own account
        assertEq(t.accountQuantumCommitments(alice), aliceCommit);
    }

    function test_HELD_rolesOnlyOwner_twoStep() public {
        vm.startPrank(mallory);
        vm.expectRevert(); t.setMasterMinter(mallory);
        vm.expectRevert(); t.setComplianceOfficer(mallory);
        vm.expectRevert(); t.setPauser(mallory);
        vm.expectRevert(); t.transferOwnership(mallory);
        vm.expectRevert(); t.acceptOwnership();
        vm.stopPrank();
        vm.prank(mm);
        vm.expectRevert(); t.setPauser(mm);
        vm.prank(owner);
        t.transferOwnership(bob);
        assertEq(t.owner(), owner);
        vm.prank(bob);
        t.acceptOwnership();
        assertEq(t.owner(), bob);
    }

    function test_HELD_seizeOnProtectedAccountIsComplianceOnly() public {
        vm.prank(co);
        t.setBlacklist(alice, true);
        vm.prank(mallory);
        vm.expectRevert(); t.seizeBlacklistedFunds(alice);
        vm.prank(alice);
        vm.expectRevert(bytes("Compliance: blacklisted"));
        t.transferWithQuantumProof(bob, 1e6, alicePre, aliceNext);
    }
}

