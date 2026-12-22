import { parseAbi } from "viem";
import { GenericContractsDeclaration } from "~~/utils/scaffold-eth/contract";

const poolKey =
  "struct PoolKey { address currency0; address currency1; uint24 fee; int24 tickSpacing; address hooks; }";

const externalContracts = {
  1: {
    FOLD: {
      address: "0xE172e9B6cfBeeB5593bDcE3f077356FDb33af904",
      abi: parseAbi([
        "struct Curve { uint8 anchor; uint64 start; uint64 cliffDuration; uint64 vestDuration; }",
        "struct Policy { uint64 holdUntil; Curve unlock; }",
        "function balanceOf(address account) view returns (uint256)",
        "function transferableBalanceOf(address account) view returns (uint256)",
        "function lockCount(address account) view returns (uint256)",
        "function locks(address account, uint256 index) view returns (bytes32 policyId, uint256 amount)",
        "function lockPolicyOf(bytes32 policyId) view returns (Policy)",
        "function tgeTimestamp() view returns (uint64)",
        "function allowance(address owner, address spender) view returns (uint256)",
        "function approve(address spender, uint256 value) returns (bool)",
        "event Transfer(address indexed from, address indexed to, uint256 value)",
        "error InsufficientUnlockedBalance(address account, uint256 spendable, uint256 value)",
      ]),
    },
    BondingRegistry: {
      address: "0x0ec90465095C21830BEcED07e032809A2Bd2915F",
      abi: parseAbi(["function totalBonded(address account) view returns (uint256)"]),
    },
    VotingEscrow: {
      address: "0x71360F335e4Ec9c010e29bA7171bc62c9B4c1F12",
      abi: parseAbi([
        "struct Locked { uint256 amount; uint256 start; }",
        "function ownedTokens(address account) view returns (uint256[])",
        "function lastLockId() view returns (uint256)",
        "function locked(uint256 tokenId) view returns (Locked)",
        "function isVoting(uint256 tokenId) view returns (bool)",
        "function beginWithdrawal(uint256 tokenId)",
        "function resetVotesAndBeginWithdrawal(uint256 tokenId)",
        "function withdraw(uint256 tokenId)",
        "error CannotExit()",
      ]),
    },
    LockNFT: {
      address: "0xF3eeE0f5E721b8c0073C8d85bf26A3d6EC293A0E",
      abi: parseAbi([
        "function isApprovedForAll(address owner, address operator) view returns (bool)",
        "function setApprovalForAll(address operator, bool approved)",
      ]),
    },
    ExitQueue: {
      address: "0x8095C0B90Be4abCBF5CA7371f588fe1637E02b7f",
      abi: parseAbi([
        "struct Exit { address holder; uint256 queuedAt; }",
        "function queue(uint256 tokenId) view returns (Exit)",
        "function canExit(uint256 tokenId) view returns (bool)",
        "function cooldown() view returns (uint256)",
      ]),
    },
    V4Quoter: {
      address: "0x52F0E24D1c21C8A0cB1e5a5dD6198556BD9E1203",
      // Declared as view so it can be read with eth_call. Onchain it is nonpayable and always reverts its state.
      abi: parseAbi([
        poolKey,
        "struct QuoteParams { PoolKey poolKey; bool zeroForOne; uint128 exactAmount; bytes hookData; }",
        "function quoteExactInputSingle(QuoteParams params) view returns (uint256 amountOut, uint256 gasEstimate)",
      ]),
    },
    UniversalRouter: {
      address: "0x66a9893cC07D91D95644AEDD05D03f95e1dBA8Af",
      abi: parseAbi([
        "function execute(bytes commands, bytes[] inputs, uint256 deadline) payable",
        "error V4TooLittleReceived(uint256 minAmountOutReceived, uint256 amountReceived)",
        "error TransactionDeadlinePassed()",
      ]),
    },
    Permit2: {
      address: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
      abi: parseAbi([
        "function allowance(address owner, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)",
      ]),
    },
  },
} as const;

export default externalContracts satisfies GenericContractsDeclaration;
