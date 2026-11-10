// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Independent FORGE Phase 4 re-review, range b7fa815..e43c72b.
// Run: FOUNDRY_TEST=test-sol-review3 forge test
// test_FINDING_* assert a property and are expected to FAIL against e43c72b; test_HELD_* are attacks that did not work.

import "forge-std/Test.sol";
import "../public/contracts/QuantumShieldedDollar.sol";
import "../public/contracts/TransparentUpgradeableProxy.sol";

contract QsdReview3Test is Test {
    QuantumShieldedDollar t;
    address owner = address(0xA11CE);
    address mm = address(0xB0B);
    address co = address(0xC0);
    address pauser = address(0xD0);
    address proxyAdmin = address(0xAD);
    address minter = address(0x111);
    address alice = address(0xA1);
    address bob = address(0xB1);
    address mallory = address(0xBAD);
    address relayer = address(0x2E1A);
    address recoverer = address(0x5AFE);

    bytes32 rootPre = keccak256("root-secret");
    bytes32 alicePre = keccak256("alice-one-time-1");
    bytes32 aliceNext = keccak256(abi.encodePacked(keccak256("alice-one-time-2")));
    bytes32 malloryCommit = keccak256(abi.encodePacked(keccak256("mallory-secret")));
    uint256 constant DELAY = 20;

    function setUp() public {
        QuantumShieldedDollar logic = new QuantumShieldedDollar();
        bytes memory init = abi.encodeCall(QuantumShieldedDollar.initialize, ("Q", "QUSD", 6, owner, mm, co, pauser, keccak256(abi.encodePacked(rootPre))));
        t = QuantumShieldedDollar(address(new TransparentUpgradeableProxy(address(logic), proxyAdmin, init)));
        vm.prank(mm);
        t.configureMinter(minter, 1_000_000e6);
        vm.prank(minter);
        t.mint(alice, 1_000e6);
        vm.prank(alice);
        t.registerQuantumCommitment(keccak256(abi.encodePacked(alicePre)));
    }

    function _commitAs(address sender, address from, address to, uint256 amount, bytes32 pre, bytes32 next) internal {
        bytes32 h = t.quantumTransferHash(from, to, amount, pre, next); // compute first: prank binds to the next call
        vm.prank(sender);
        t.commitQuantumTransfer(h);
    }

    // ---------------- R2-A healer: nothing after verification may revert ----------------

    function testFuzz_HELD_verifiedRevealNeverRevertsAndAlwaysConsumesPreimage(address to, uint256 amount, bytes32 next, bool pause, bool blFrom, bool blTo) public {
        vm.assume(next != keccak256(abi.encodePacked(alicePre))); // rotating to the same commitment: see test_FINDING_M_rotationToSameCommitment
        _commitAs(alice, alice, to, amount, alicePre, next);
        if (blTo) { vm.prank(co); t.setBlacklist(to, true); }
        if (blFrom) { vm.prank(co); t.setBlacklist(alice, true); }
        if (pause) { vm.prank(pauser); t.setPaused(true); }
        vm.roll(block.number + DELAY);
        uint256 supply = t.totalSupply();
        vm.prank(relayer);
        t.executeQuantumTransfer(alice, to, amount, alicePre, next); // must not revert
        bytes32 expected = next == bytes32(0) ? t.QUANTUM_LOCKED() : next;
        assertEq(t.accountQuantumCommitments(alice), expected, "pre-image not consumed");
        assertEq(t.totalSupply(), supply, "supply changed");
        // the old pre-image is dead for every follow-up, including an ECDSA attacker's aged commit
        _commitAs(alice, alice, mallory, 1, alicePre, malloryCommit);
        vm.roll(block.number + DELAY);
        vm.expectRevert();
        t.executeQuantumTransfer(alice, mallory, 1, alicePre, malloryCommit);
    }

    // ECDSA attacker (pranks alice) sees the pre-image in a too-early reveal and commits a hostile tuple
    // as alice. Alice's older commitment still wins.
    function test_HELD_ecdsaAttackerHostileCommitAfterLeak_loses() public {
        _commitAs(alice, alice, bob, 10e6, alicePre, aliceNext);
        vm.roll(block.number + DELAY - 1);
        vm.expectRevert(bytes("PQC: transfer commitment too recent"));
        t.executeQuantumTransfer(alice, bob, 10e6, alicePre, aliceNext); // leaks alicePre
        _commitAs(alice, alice, mallory, 990e6, alicePre, malloryCommit); // attacker, signing as alice
        vm.roll(block.number + 1);
        vm.expectRevert(bytes("PQC: transfer commitment too recent"));
        t.executeQuantumTransfer(alice, mallory, 990e6, alicePre, malloryCommit);
        t.executeQuantumTransfer(alice, bob, 10e6, alicePre, aliceNext);
        vm.roll(block.number + DELAY);
        vm.expectRevert(bytes("PQC: Invalid quantum signature pre-image"));
        t.executeQuantumTransfer(alice, mallory, 990e6, alicePre, malloryCommit);
        assertEq(t.balanceOf(mallory), 0);
        assertEq(t.balanceOf(bob), 10e6);
    }

    // ECDSA attacker copies alice's opaque commit tx and lands it first (same sender, same slot): harmless.
    function test_HELD_ecdsaAttackerSquatsSameSlot_harmless() public {
        _commitAs(alice, alice, bob, 10e6, alicePre, aliceNext);
        bytes32 h = t.quantumTransferHash(alice, bob, 10e6, alicePre, aliceNext);
        vm.prank(alice);
        vm.expectRevert(bytes("PQC: commitment exists"));
        t.commitQuantumTransfer(h);
        vm.roll(block.number + DELAY);
        t.executeQuantumTransfer(alice, bob, 10e6, alicePre, aliceNext);
        assertEq(t.balanceOf(bob), 10e6);
    }

    // Commit by `from`, but the reveal names a different `from`: the slot does not match.
    function test_HELD_commitByOneAccountCannotBeSpentAsAnother() public {
        _commitAs(bob, alice, mallory, 1e6, alicePre, malloryCommit); // bob signs a commit about alice
        vm.roll(block.number + DELAY);
        vm.expectRevert(bytes("PQC: no matching transfer commitment"));
        t.executeQuantumTransfer(alice, mallory, 1e6, alicePre, malloryCommit);
    }

    function test_HELD_lockedAccountCannotExecuteEvenWithAgedCommit() public {
        _commitAs(alice, alice, bob, 0, alicePre, bytes32(0));
        vm.roll(block.number + DELAY);
        t.executeQuantumTransfer(alice, bob, 0, alicePre, bytes32(0));
        assertEq(t.accountQuantumCommitments(alice), t.QUANTUM_LOCKED());
        _commitAs(alice, alice, mallory, 1e6, bytes32(0), malloryCommit);
        vm.roll(block.number + DELAY);
        vm.expectRevert(bytes("PQC: no commitment registered"));
        t.executeQuantumTransfer(alice, mallory, 1e6, bytes32(0), malloryCommit);
        vm.prank(alice);
        vm.expectRevert(); // cannot re-register over the lock
        t.registerQuantumCommitment(malloryCommit);
    }

    // M (found by the fuzzer): next == the current commitment is accepted, so a verified reveal leaves the
    // now-public pre-image valid. An ECDSA attacker then commits a hostile tuple as `from` and takes the account.
    function test_FINDING_M_rotationToSameCommitmentLeavesPublicPreimageLive() public {
        bytes32 same = keccak256(abi.encodePacked(alicePre));
        _commitAs(alice, alice, bob, 1e6, alicePre, same); // client bug / user reuse
        vm.roll(block.number + DELAY);
        t.executeQuantumTransfer(alice, bob, 1e6, alicePre, same); // alicePre now public
        _commitAs(alice, alice, mallory, 999e6, alicePre, malloryCommit); // attacker with alice's ECDSA key
        vm.roll(block.number + DELAY);
        try t.executeQuantumTransfer(alice, mallory, 999e6, alicePre, malloryCommit) {} catch {}
        assertEq(t.balanceOf(mallory), 0, "same-commitment rotation left the revealed pre-image usable");
    }

    // M: the sentinel is accepted by registerQuantumCommitment, so a fresh account (or a broken-key attacker
    // on an unprotected account) can lock funds permanently in one call; only compliance seizure (a burn) touches them.
    function test_FINDING_M_registerAcceptsLockSentinel() public {
        vm.prank(minter);
        t.mint(bob, 5e6);
        bytes32 lock = t.QUANTUM_LOCKED();
        vm.prank(bob);
        try t.registerQuantumCommitment(lock) {} catch {}
        assertTrue(t.accountQuantumCommitments(bob) != lock, "QUANTUM_LOCKED accepted as a registration: funds frozen forever");
    }

    // ---------------- R2-C healer: master-minter timelock ----------------

    function test_HELD_reproposeRestartsTimer() public {
        vm.startPrank(owner);
        t.proposeMasterMinter(address(0xA0));
        vm.warp(block.timestamp + 47 hours);
        t.proposeMasterMinter(address(0xBE)); // swap target late
        vm.warp(block.timestamp + 1 hours + 1);
        vm.expectRevert(bytes("Master minter timelock not expired"));
        t.executeMasterMinterChange();
        vm.stopPrank();
        assertEq(t.masterMinter(), mm);
    }

    function test_HELD_overrideInsideWindowKillsAttackerProposal() public {
        vm.prank(owner); // attacker with the owner key
        t.proposeMasterMinter(mallory);
        bytes32 newRoot = keccak256(abi.encodePacked(keccak256("root-2")));
        vm.prank(recoverer);
        t.commitEmergencyOverride(keccak256(abi.encode(rootPre, recoverer, newRoot, recoverer)));
        vm.roll(block.number + DELAY);
        vm.prank(recoverer);
        t.executeEmergencyOverride(rootPre, recoverer, newRoot);
        vm.warp(block.timestamp + 49 hours);
        vm.prank(owner);
        vm.expectRevert(bytes("Unauthorized: not owner"));
        t.executeMasterMinterChange();
        vm.prank(recoverer);
        vm.expectRevert(bytes("No pending master minter"));
        t.executeMasterMinterChange();
        assertEq(t.masterMinter(), address(0));
    }

    function test_HELD_pendingMasterMinterBecomesOwnerOrMinter_executeReverts() public {
        address p = address(0xF3);
        vm.startPrank(owner);
        t.proposeMasterMinter(p);
        t.transferOwnership(p);
        vm.stopPrank();
        vm.prank(p);
        t.acceptOwnership(); // allowed: p is only pending as master minter
        vm.warp(block.timestamp + 48 hours);
        vm.prank(p);
        vm.expectRevert(bytes("Master minter must differ from owner"));
        t.executeMasterMinterChange();

        address q = address(0xF4);
        vm.prank(p);
        t.proposeMasterMinter(q);
        vm.prank(mm);
        t.configureMinter(q, 1); // current master minter makes the pending one a minter
        vm.warp(block.timestamp + 48 hours);
        vm.prank(p);
        vm.expectRevert(bytes("Master minter cannot be a minter"));
        t.executeMasterMinterChange();
        assertTrue(t.owner() != t.masterMinter() && !t.isMinter(t.masterMinter()) && !t.isMinter(t.owner()));
    }

    // M: a proposal made by a (possibly compromised) owner survives the ownership handover meant to evict it;
    // the new owner inherits a live, already-aged proposal that one call executes.
    function test_FINDING_M_pendingProposalSurvivesOwnershipHandover() public {
        vm.prank(owner); // attacker with the owner key
        t.proposeMasterMinter(mallory);
        address fresh = address(0xF5);
        vm.prank(owner); // the legitimate team wins the race and hands ownership to a fresh key
        t.transferOwnership(fresh);
        vm.prank(fresh);
        t.acceptOwnership();
        assertEq(t.pendingMasterMinter(), address(0), "attacker's master-minter proposal still pending after handover");
    }
}
