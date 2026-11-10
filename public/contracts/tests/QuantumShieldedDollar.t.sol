// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../public/contracts/QuantumShieldedDollar.sol";

/// Failure-path tests for the 2026-11-09 review findings on QuantumShieldedDollar.
contract QuantumShieldedDollarTest is Test {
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

    function setUp() public {
        rootCommit = keccak256(abi.encodePacked(rootPre));
        aliceCommit = keccak256(abi.encodePacked(alicePre));
        t = new QuantumShieldedDollar();
        t.initialize("Quantum Shielded Dollar", "QUSD", 6, owner, mm, co, pauser, rootCommit);
        vm.prank(mm);
        t.configureMinter(mm, 1_000_000e6);
        vm.prank(mm);
        t.mint(alice, 1_000e6);
    }

    // --- Finding 1: the post-quantum check could be skipped via transfer()/transferFrom() ---

    function test_protectedAccount_plainTransferReverts() public {
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        vm.prank(alice); // attacker holding alice's broken ECDSA key
        vm.expectRevert(bytes("PQC: account requires transferWithQuantumProof"));
        t.transfer(mallory, 1_000e6);
    }

    function test_protectedAccount_preExistingAllowanceCannotDrain() public {
        vm.prank(alice);
        t.approve(bob, 1_000e6);
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        vm.prank(bob);
        vm.expectRevert(bytes("PQC: account requires transferWithQuantumProof"));
        t.transferFrom(alice, mallory, 1_000e6);
    }

    function test_protectedAccount_cannotApprove() public {
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        vm.prank(alice);
        vm.expectRevert(bytes("PQC: account requires transferWithQuantumProof"));
        t.approve(mallory, 1_000e6);
    }

    function test_protectedAccount_quantumProofTransferWorksAndRotates() public {
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        bytes32 next = keccak256(abi.encodePacked(keccak256("alice-one-time-2")));
        vm.prank(alice);
        t.transferWithQuantumProof(bob, 10e6, alicePre, next);
        assertEq(t.balanceOf(bob), 10e6);
        assertEq(t.accountQuantumCommitments(alice), next);
        vm.prank(alice); // the used pre-image is now public and must not work again
        vm.expectRevert(bytes("PQC: Invalid quantum signature pre-image"));
        t.transferWithQuantumProof(bob, 10e6, alicePre, next);
    }

    function test_unprotectedAccount_plainTransferStillWorks() public {
        vm.prank(alice);
        t.transfer(bob, 5e6);
        assertEq(t.balanceOf(bob), 5e6);
    }

    // --- Found in this review: commitment could be overwritten without the pre-image ---

    function test_commitmentCannotBeOverwrittenWithoutPreimage() public {
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        vm.prank(alice); // attacker with the ECDSA key tries to install their own commitment
        vm.expectRevert(bytes("PQC: commitment already registered; rotate with pre-image"));
        t.registerQuantumCommitment(keccak256(abi.encodePacked(keccak256("mallory"))));
    }

    function test_commitmentRotationNeedsPreimage() public {
        vm.prank(alice);
        t.registerQuantumCommitment(aliceCommit);
        bytes32 next = keccak256(abi.encodePacked(keccak256("alice-one-time-2")));
        vm.prank(alice);
        vm.expectRevert(bytes("PQC: Invalid quantum signature pre-image"));
        t.rotateQuantumCommitment(bytes32(uint256(1)), next);
        vm.prank(alice);
        t.rotateQuantumCommitment(alicePre, next);
        assertEq(t.accountQuantumCommitments(alice), next);
    }

    // --- Finding 2: emergency override could be front-run from the mempool ---

    function _commitHash(bytes32 pre, address newOwner, bytes32 newCommit, address caller) internal pure returns (bytes32) {
        return keccak256(abi.encode(pre, newOwner, newCommit, caller));
    }

    function test_override_revealWithoutCommitReverts() public {
        vm.prank(mallory); // mallory copies the pre-image seen in the mempool
        vm.expectRevert(bytes("PQC: no matching override commitment"));
        t.executeEmergencyOverride(rootPre, mallory, bytes32(0));
    }

    function test_override_frontRunnerCannotUseCopiedParams() public {
        bytes32 newCommit = keccak256(abi.encodePacked(keccak256("root-2")));
        vm.prank(recoverer);
        t.commitEmergencyOverride(_commitHash(rootPre, recoverer, newCommit, recoverer));
        vm.roll(block.number + t.OVERRIDE_DELAY_BLOCKS());
        // mallory sees the reveal and replays it with her own address: commitment is bound to the caller
        vm.prank(mallory);
        vm.expectRevert(bytes("PQC: no matching override commitment"));
        t.executeEmergencyOverride(rootPre, recoverer, newCommit);
        // mallory commits her own takeover after seeing the pre-image: blocked by the delay
        vm.prank(mallory);
        t.commitEmergencyOverride(_commitHash(rootPre, mallory, bytes32(0), mallory));
        vm.prank(mallory);
        vm.expectRevert(bytes("PQC: override commitment too recent"));
        t.executeEmergencyOverride(rootPre, mallory, bytes32(0));
        // the legitimate recovery goes through and rotates the root
        vm.prank(recoverer);
        t.executeEmergencyOverride(rootPre, recoverer, newCommit);
        assertEq(t.owner(), recoverer);
        assertEq(t.quantumRootCommitment(), newCommit);
        // after the delay, mallory's commitment is useless because the root has rotated
        vm.roll(block.number + t.OVERRIDE_DELAY_BLOCKS());
        vm.prank(mallory);
        vm.expectRevert(bytes("PQC: Root pre-image mismatch"));
        t.executeEmergencyOverride(rootPre, mallory, bytes32(0));
    }

    function test_override_oneShotLegacyEntryPointRemoved() public {
        (bool ok,) = address(t).call(abi.encodeWithSignature("quantumEmergencyOverride(bytes32,address,bytes32)", rootPre, mallory, bytes32(0)));
        assertFalse(ok, "unguarded one-step override must not exist");
        assertEq(t.owner(), owner);
    }

    // --- Finding 3: owner could mint without a quota ---

    function test_ownerCannotMintWithoutQuota() public {
        vm.prank(owner);
        vm.expectRevert(bytes("Not authorized minter"));
        t.mint(owner, 1e6);
    }

    function test_minterQuotaEnforcedAndRemovable() public {
        vm.prank(mm);
        t.configureMinter(bob, 5e6);
        vm.prank(bob);
        vm.expectRevert(bytes("Quota exceeded"));
        t.mint(bob, 6e6);
        vm.prank(mm);
        t.removeMinter(bob);
        vm.prank(bob);
        vm.expectRevert(bytes("Not authorized minter"));
        t.mint(bob, 1e6);
    }

    // --- Roles must be rotatable (a compromised key can be replaced) ---

    function test_twoStepOwnershipAndRoleRotation() public {
        vm.prank(mallory);
        vm.expectRevert(bytes("Unauthorized: not owner"));
        t.setComplianceOfficer(mallory);
        vm.prank(owner);
        t.setComplianceOfficer(bob);
        assertEq(t.complianceOfficer(), bob);
        vm.prank(owner);
        t.setMasterMinter(bob);
        assertEq(t.masterMinter(), bob);
        vm.prank(owner);
        t.setPauser(bob);
        assertEq(t.pauser(), bob);
        vm.prank(owner);
        t.transferOwnership(bob);
        assertEq(t.owner(), owner);
        vm.prank(mallory);
        vm.expectRevert(bytes("Caller is not pending owner"));
        t.acceptOwnership();
        vm.prank(bob);
        t.acceptOwnership();
        assertEq(t.owner(), bob);
    }
}
