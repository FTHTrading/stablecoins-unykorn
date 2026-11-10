/**
 * ISO financial standards engine: ISO 20022 (pacs.008, camt.053), ISO 17442 (LEI), ISO 24165 (DTI).
 *
 * Generates well-formed, SIMULATED messages that show how a stablecoin settlement maps onto interbank
 * schemas. Not schema-certified for any market infrastructure: CBPR+ and FedNow publish their own
 * usage guidelines, which a production integration must validate against.
 */
class IsoStandardsEngine {
  constructor() {
    // ILLUSTRATIVE identifiers only. These are NOT registered ISO 24165 DTIs; look up real DTIs in the
    // DTI Foundation registry (https://dtif.org) before using any in a message.
    this.registeredDTIs = {
      "USDT": { dti: "XXDEMO001", name: "Tether USD (illustrative DTI)", network: "Ethereum Mainnet" },
      "USDC": { dti: "XXDEMO002", name: "USD Coin (illustrative DTI)", network: "Ethereum Mainnet" },
      "PYUSD": { dti: "XXDEMO003", name: "PayPal USD (illustrative DTI)", network: "Ethereum Mainnet" },
      "USDS": { dti: "XXDEMO004", name: "Sky Dollar (illustrative DTI)", network: "Ethereum Mainnet" },
      "HGUSD": { dti: "XXDEMO005", name: "HolyGrail USD (reference design, not deployed)", network: "Simulation" }
    };
  }

  /** ISO 7064 MOD 97-10 remainder of an alphanumeric string (letters A=10 … Z=35). */
  static mod97(s) {
    let r = 0;
    for (const ch of String(s).toUpperCase()) {
      const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
      for (const d of digits) r = (r * 10 + Number(d)) % 97;
    }
    return r;
  }

  /** ISO 17442 LEI: 20 alphanumeric characters whose last two digits make the MOD 97-10 remainder 1. */
  validateLEI(lei) {
    if (!lei || typeof lei !== 'string') return false;
    const clean = lei.trim().toUpperCase();
    if (!/^[A-Z0-9]{18}[0-9]{2}$/.test(clean)) return false;
    return IsoStandardsEngine.mod97(clean) === 1;
  }

  /**
   * Builds a checksum-valid LEI for SIMULATED messages: prefix "TEST", "00", a 12-character body,
   * then check digits. Not a registered LEI.
   */
  makeTestLEI(body12) {
    const base = ("TEST00" + String(body12).toUpperCase().replace(/[^A-Z0-9]/g, "").padEnd(12, "0")).slice(0, 18);
    const check = 98 - IsoStandardsEngine.mod97(base + "00");
    return base + String(check).padStart(2, "0");
  }

  static esc(v) {
    return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  static uuid4() {
    const b = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(16)) : Uint8Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  static amount(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v < 0) throw new Error("Amount must be a non-negative number");
    return v.toFixed(2);
  }

  /** ISO 20022 pacs.008.001.10 FI-to-FI customer credit transfer (SIMULATED). */
  generatePacs008({
    msgId = "STBL-PACS008-" + Date.now(),
    // Simulated 32-byte settlement transaction hash (a real one comes from the settlement transaction).
    txId = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join(''),
    amount = 5000000,
    currency = "USD",
    tokenSymbol = "AET-USD",
    debtorName = "Example Debtor Corp (Simulated)",
    debtorLEI = this.makeTestLEI("DEMODEBTOR01"),
    debtorAgentLEI = this.makeTestLEI("DEMOAGENTDB1"),
    creditorName = "Example Creditor Corp (Simulated)",
    creditorLEI = this.makeTestLEI("DEMOCREDIT01"),
    creditorAgentLEI = this.makeTestLEI("DEMOAGENTCR1"),
    dti = "XXDEMO005"
  } = {}) {
    const e = IsoStandardsEngine.esc;
    const ts = new Date().toISOString();
    return `<?xml version="1.0" encoding="UTF-8"?>
<!-- SIMULATED message for illustration. Not submitted to any payment system. -->
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>${e(msgId)}</MsgId>
      <CreDtTm>${ts}</CreDtTm>
      <NbOfTxs>1</NbOfTxs>
      <SttlmInf>
        <SttlmMtd>CLRG</SttlmMtd>
        <ClrSys>
          <Prtry>ONCHAIN-STABLECOIN-SIMULATED</Prtry>
        </ClrSys>
      </SttlmInf>
    </GrpHdr>
    <CdtTrfTxInf>
      <PmtId>
        <EndToEndId>E2E-${Date.now()}</EndToEndId>
        <UETR>${IsoStandardsEngine.uuid4()}</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="${e(currency)}">${IsoStandardsEngine.amount(amount)}</IntrBkSttlmAmt>
      <IntrBkSttlmDt>${ts.split('T')[0]}</IntrBkSttlmDt>
      <ChrgBr>SHAR</ChrgBr>
      <Dbtr>
        <Nm>${e(debtorName)}</Nm>
        <Id><OrgId><LEI>${e(debtorLEI)}</LEI></OrgId></Id>
      </Dbtr>
      <DbtrAgt>
        <FinInstnId><LEI>${e(debtorAgentLEI)}</LEI></FinInstnId>
      </DbtrAgt>
      <CdtrAgt>
        <FinInstnId><LEI>${e(creditorAgentLEI)}</LEI></FinInstnId>
      </CdtrAgt>
      <Cdtr>
        <Nm>${e(creditorName)}</Nm>
        <Id><OrgId><LEI>${e(creditorLEI)}</LEI></OrgId></Id>
      </Cdtr>
      <RmtInf>
        <Strd>
          <CdtrRefInf>
            <Tp><CdOrPrtry><Prtry>ISO24165-DTI</Prtry></CdOrPrtry></Tp>
            <Ref>${e(dti)}</Ref>
          </CdtrRefInf>
          <AddtlRmtInf>SIMULATED: no on-chain transaction was executed. Settlement token ${e(tokenSymbol)}; on-chain transaction hash ${e(txId)}.</AddtlRmtInf>
        </Strd>
      </RmtInf>
    </CdtTrfTxInf>
  </FIToFICstmrCdtTrf>
</Document>`;
  }

  /** ISO 20022 camt.053.001.10 bank-to-customer statement for reserve reconciliation (SIMULATED). */
  generateCamt053({
    statementId = "CAMT053-" + Date.now(),
    bankName = "Example Reserve Bank (Simulated)",
    bankLEI = this.makeTestLEI("DEMORESBANK1"),
    issuerName = "Example Stablecoin Issuer (Simulated)",
    issuerLEI = this.makeTestLEI("DEMOISSUER01"),
    accountId = "RESERVE-ACCT-DEMO-0001",
    totalReservesUSD = 100400000,
    onChainSupplyUSD = 100000000
  } = {}) {
    const e = IsoStandardsEngine.esc;
    const ts = new Date().toISOString();
    const ratio = onChainSupplyUSD > 0 ? ((totalReservesUSD / onChainSupplyUSD) * 100).toFixed(2) : "n/a";
    return `<?xml version="1.0" encoding="UTF-8"?>
<!-- SIMULATED statement for illustration. Not an attestation or audit. -->
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.10">
  <BkToCstmrStmt>
    <GrpHdr>
      <MsgId>${e(statementId)}</MsgId>
      <CreDtTm>${ts}</CreDtTm>
    </GrpHdr>
    <Stmt>
      <Id>STMT-${Date.now()}</Id>
      <CreDtTm>${ts}</CreDtTm>
      <Acct>
        <Id><Othr><Id>${e(accountId)}</Id></Othr></Id>
        <Ccy>USD</Ccy>
        <Ownr>
          <Nm>${e(issuerName)}</Nm>
          <Id><OrgId><LEI>${e(issuerLEI)}</LEI></OrgId></Id>
        </Ownr>
        <Svcr>
          <FinInstnId>
            <LEI>${e(bankLEI)}</LEI>
            <Nm>${e(bankName)}</Nm>
          </FinInstnId>
        </Svcr>
      </Acct>
      <Bal>
        <Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp>
        <Amt Ccy="USD">${IsoStandardsEngine.amount(totalReservesUSD)}</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Dt><DtTm>${ts}</DtTm></Dt>
      </Bal>
      <AddtlStmtInf>SIMULATED reserve reconciliation (not an attestation): reserves ${IsoStandardsEngine.amount(totalReservesUSD)} USD; on-chain supply ${IsoStandardsEngine.amount(onChainSupplyUSD)}; ratio ${ratio}%. Basel classification not assessed.</AddtlStmtInf>
    </Stmt>
  </BkToCstmrStmt>
</Document>`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IsoStandardsEngine };
}
