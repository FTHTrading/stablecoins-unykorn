/**
 * In-Memory EVM Simulation Engine for Stablecoin State Machine
 * Simulates real on-chain ledger state, access control roles, EIP-2612 signatures,
 * sanctions blacklisting, emergency pause, and fund seizure (wipeAccount).
 */
class StablecoinSandbox {
  constructor() {
    this.name = "HolyGrail USD";
    this.symbol = "HGUSD";
    this.decimals = 6;
    this.resetToGenesis();
  }

  resetToGenesis() {
    this.totalSupply = 100000000; // $100M
    this.paused = false;
    
    // Roles
    this.roles = {
      owner: "0xAdmin999999999999999999999999999999999999",
      masterMinter: "0xMinter888888888888888888888888888888888888",
      blacklister: "0xCompliance77777777777777777777777777777777",
      pauser: "0xSentinel66666666666666666666666666666666"
    };

    // Accounts & Balances
    this.accounts = {
      "0xTreasuryReserve1111111111111111111111111111": { label: "Treasury Reserve Vault", balance: 50000000, blacklisted: false },
      "0xMarketMakerAlpha22222222222222222222222222": { label: "Institutional MM Alpha", balance: 25000000, blacklisted: false },
      "0xLiquidityPoolBeta33333333333333333333333333": { label: "DEX Liquidity Pool", balance: 15000000, blacklisted: false },
      "0xRetailFintechUser4444444444444444444444444": { label: "Retail User Wallet", balance: 5000000, blacklisted: false },
      "0xSanctionedActor55555555555555555555555555": { label: "Sanctioned Entity (Flagged)", balance: 5000000, blacklisted: true }
    };

    this.eventLog = [
      {
        id: 1,
        time: new Date().toLocaleTimeString(),
        type: "GENESIS",
        message: "HolyGrail USD contract initialized. Total supply: 100,000,000 HGUSD. Proof of Reserve verified at 100.4%."
      },
      {
        id: 2,
        time: new Date().toLocaleTimeString(),
        type: "BLACKLIST",
        message: "Sanctioned Entity 0xSanctionedActor5555... flagged and blacklisted under OFAC SDN list."
      }
    ];

    this.txCounter = 2;
  }

  logEvent(type, message, data = {}) {
    this.txCounter++;
    const evt = {
      id: this.txCounter,
      time: new Date().toLocaleTimeString(),
      type,
      message,
      data
    };
    this.eventLog.unshift(evt);
    if (this.eventLog.length > 50) this.eventLog.pop();
    return evt;
  }

  transfer(caller, from, to, amount) {
    if (this.paused) {
      throw new Error("REVERT: Contract execution is globally PAUSED by Sentinel");
    }
    if (!this.accounts[from]) {
      throw new Error("REVERT: Sender account does not exist");
    }
    if (this.accounts[from].blacklisted) {
      this.logEvent("REVERTED_TRANSFER", `Transfer failed: Sender ${from} is BLACKLISTED`, { from, to, amount });
      throw new Error(`REVERT: Compliance error — Sender ${from} is on the active sanctions blacklist!`);
    }
    if (this.accounts[to] && this.accounts[to].blacklisted) {
      this.logEvent("REVERTED_TRANSFER", `Transfer failed: Recipient ${to} is BLACKLISTED`, { from, to, amount });
      throw new Error(`REVERT: Compliance error — Recipient ${to} is on the active sanctions blacklist!`);
    }
    if (this.accounts[from].balance < amount) {
      throw new Error(`REVERT: Insufficient funds. Available: ${this.accounts[from].balance} HGUSD, Requested: ${amount} HGUSD`);
    }

    if (!this.accounts[to]) {
      this.accounts[to] = { label: "New Destination Account", balance: 0, blacklisted: false };
    }

    this.accounts[from].balance -= amount;
    this.accounts[to].balance += amount;

    const evt = this.logEvent("TRANSFER", `Transferred ${amount.toLocaleString()} HGUSD from ${this.accounts[from].label} to ${this.accounts[to].label}`, {
      from, to, amount
    });
    return evt;
  }

  mint(caller, to, amount) {
    if (this.paused) throw new Error("REVERT: Contract is PAUSED");
    if (caller !== this.roles.masterMinter && caller !== this.roles.owner) {
      throw new Error("REVERT: Unauthorized — Caller does not have MINTER_ROLE");
    }
    if (!this.accounts[to]) {
      this.accounts[to] = { label: "New Minted Recipient", balance: 0, blacklisted: false };
    }
    if (this.accounts[to].blacklisted) {
      throw new Error("REVERT: Cannot mint directly to a blacklisted address");
    }

    this.accounts[to].balance += amount;
    this.totalSupply += amount;

    return this.logEvent("MINT", `Minted ${amount.toLocaleString()} HGUSD to ${this.accounts[to].label}. New Total Supply: ${this.totalSupply.toLocaleString()} HGUSD`, {
      to, amount
    });
  }

  burn(caller, from, amount) {
    if (this.paused) throw new Error("REVERT: Contract is PAUSED");
    if (!this.accounts[from] || this.accounts[from].balance < amount) {
      throw new Error("REVERT: Insufficient balance to burn");
    }

    this.accounts[from].balance -= amount;
    this.totalSupply -= amount;

    return this.logEvent("BURN", `Burned ${amount.toLocaleString()} HGUSD from ${this.accounts[from].label}. New Total Supply: ${this.totalSupply.toLocaleString()} HGUSD`, {
      from, amount
    });
  }

  setBlacklist(caller, target, status) {
    if (caller !== this.roles.blacklister && caller !== this.roles.owner) {
      throw new Error("REVERT: Caller lacks BLACKLISTER_ROLE");
    }
    if (!this.accounts[target]) {
      this.accounts[target] = { label: "Unknown Address", balance: 0, blacklisted: status };
    } else {
      this.accounts[target].blacklisted = status;
    }

    const type = status ? "BLACKLIST_ADDED" : "BLACKLIST_REMOVED";
    const msg = status
      ? `LAW ENFORCEMENT ACTION: Address ${target} (${this.accounts[target].label}) has been FROZEN on-chain.`
      : `Address ${target} removed from blacklist.`;
    return this.logEvent(type, msg, { target, status });
  }

  wipeBlacklistedAccount(caller, target) {
    if (caller !== this.roles.blacklister && caller !== this.roles.owner) {
      throw new Error("REVERT: Caller lacks authorization to execute Law Enforcement seizure");
    }
    if (!this.accounts[target] || !this.accounts[target].blacklisted) {
      throw new Error("REVERT: Account must be affirmatively blacklisted before seizure");
    }

    const confiscatedBalance = this.accounts[target].balance;
    if (confiscatedBalance === 0) {
      throw new Error("Target account balance is already zero");
    }

    this.accounts[target].balance = 0;
    this.totalSupply -= confiscatedBalance;

    return this.logEvent(
      "CONFISCATION_WIPE",
      `CRITICAL COMPLIANCE ACTION: Seized & wiped ${confiscatedBalance.toLocaleString()} HGUSD from ${target}. Tokens burned. Par cash transferred to legal forfeiture escrow.`,
      { target, amount: confiscatedBalance }
    );
  }

  togglePause(caller) {
    if (caller !== this.roles.pauser && caller !== this.roles.owner) {
      throw new Error("REVERT: Caller lacks PAUSER_ROLE");
    }
    this.paused = !this.paused;
    const msg = this.paused
      ? "CIRCUIT BREAKER: Global contract transfers PAUSED. All transactions frozen."
      : "Circuit breaker lifted: Contract transfers resumed.";
    return this.logEvent("PAUSE_TOGGLE", msg, { paused: this.paused });
  }

  simulatePermit(owner, spender, value, deadlineSeconds = 3600) {
    const deadline = Math.floor(Date.now() / 1000) + deadlineSeconds;
    const nonce = Math.floor(Math.random() * 10000);
    const domainSeparator = "0x7b58c2c62c93836371c6670e303b7ddb069d30c5e7b2ff92e105e60d03541c40";
    const digest = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const v = 28;
    const r = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const s = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

    this.logEvent("EIP2612_PERMIT", `Permit signature generated for ${value.toLocaleString()} HGUSD. Spender: ${spender}, Nonce: ${nonce}.`, {
      owner, spender, value, deadline, nonce, v, r, s
    });

    return {
      owner,
      spender,
      value,
      deadline,
      nonce,
      domainSeparator,
      digest,
      v,
      r,
      s
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { StablecoinSandbox };
}
