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
      abi: parseAbi([
        "function totalBonded(address account) view returns (uint256)",
        "function bondOwnerOf(address operator) view returns (address)",
        "function isRegistered(address operator) view returns (bool)",
        "function isActive(address operator) view returns (bool)",
        "function availableTickets(address operator) view returns (uint256)",
        "function ticketPrice() view returns (uint256)",
        "function requiredCiphernodeBond() view returns (uint256)",
        "function pendingExits(address operator) view returns (uint256 ticket, uint256 ciphernodeBond)",
        "function previewClaimable(address operator) view returns (uint256 ticket, uint256 ciphernodeBond)",
        "function addTicketBalanceFor(address operator, uint256 amount)",
        "function claimExitsFor(address operator, uint256 maxTicketAmount, uint256 maxCiphernodeBondAmount)",
      ]),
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
        "function cancelWithdrawalRequest(uint256 tokenId)",
        "function createLock(uint256 value) returns (uint256)",
        "function totalLocked() view returns (uint256)",
        "error CannotExit()",
      ]),
    },
    LockVotes: {
      address: "0x8f141B4D294d39e7D1530916A3eD65B3970C6FEc",
      abi: parseAbi([
        "function delegates(address account) view returns (address)",
        "function getVotes(address account) view returns (uint256)",
        "function delegate(address delegatee)",
      ]),
    },
    Votes: {
      address: "0x6Cd2976AD3d908E503c6D93A5E010392E25DcFB6",
      abi: parseAbi([
        "function getVotes(address account) view returns (uint256)",
        "function getPastVotes(address account, uint256 timepoint) view returns (uint256)",
      ]),
    },
    Proposals: {
      address: "0xc19635aD8De0a0D6430025fC5ed212CA8216bab3",
      abi: parseAbi([
        "struct Action { address to; uint256 value; bytes data; }",
        "event ProposalCreated(uint256 indexed proposalId, address indexed creator, uint64 startDate, uint64 endDate, bytes metadata, Action[] actions, uint256 allowFailureMap)",
        "function state(uint256 proposalId) view returns (uint8)",
        "function getBodyProposalId(uint256 proposalId, uint16 stageId, address body) view returns (uint256)",
      ]),
    },
    SecretBallot: {
      address: "0xf101fB197E38f6b3Ca110D619D845634CD88098c",
      abi: parseAbi([
        "struct Action { address to; uint256 value; bytes data; }",
        "struct Parameters { uint256 numOptions; uint64 startDate; uint64 endDate; uint256 snapshotBlock; uint256 minVotingPower; uint256 minParticipation; uint256 supportThreshold; uint8 creditMode; }",
        "struct Tally { uint256[] counts; }",
        "struct TargetConfig { address target; uint8 operation; }",
        "struct Proposal { bool executed; Parameters parameters; Tally tally; Action[] actions; uint256 allowFailureMap; TargetConfig targetConfig; uint256 e3Id; }",
        "function getProposal(uint256 proposalId) view returns (Proposal)",
      ]),
    },
    NodeRegistry: {
      address: "0xC927A5B2d8F68697bC28C0670df05178c93df2d7",
      abi: parseAbi([
        "event CiphernodeAdded(address indexed node, uint256 index, uint256 numNodes, uint256 size)",
        "function getCommitteeNodes(uint256 e3Id) view returns (address[])",
      ]),
    },
    Interfold: {
      address: "0x28cF63B459e6218C69EA97ea7D90541cf648c715",
      abi: parseAbi([
        "event E3StageChanged(uint256 indexed e3Id, uint8 previousStage, uint8 newStage)",
        "event RewardCredited(uint256 indexed e3Id, address indexed account, address indexed token, uint256 amount)",
        "function nexte3Id() view returns (uint256)",
        "function pendingReward(uint256 e3Id, address account) view returns (uint256)",
        "function claimRewards(uint256[] e3Ids)",
      ]),
    },
    TicketToken: {
      address: "0xC0B5b49a3949eC4B520eF21BaCFE16e3695F3B5D",
      abi: parseAbi(["function totalSupply() view returns (uint256)"]),
    },
    SUSDS: {
      address: "0xa3931d71877C0E7a3148CB7Eb4463524FEc27fbD",
      abi: parseAbi([
        "function balanceOf(address account) view returns (uint256)",
        "function allowance(address owner, address spender) view returns (uint256)",
        "function approve(address spender, uint256 value) returns (bool)",
        "function convertToAssets(uint256 shares) view returns (uint256)",
      ]),
    },
    USDC: {
      address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      abi: parseAbi([
        "function balanceOf(address account) view returns (uint256)",
        "function allowance(address owner, address spender) view returns (uint256)",
        "function approve(address spender, uint256 value) returns (bool)",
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
    PositionManager: {
      address: "0xbD216513d74C8cf14cf4747E6AaA6420FF64ee9e",
      abi: parseAbi([
        poolKey,
        "struct PermitDetails { address token; uint160 amount; uint48 expiration; uint48 nonce; }",
        "struct PermitSingle { PermitDetails details; address spender; uint256 sigDeadline; }",
        "function multicall(bytes[] data) payable returns (bytes[] results)",
        "function permit(address owner, PermitSingle permitSingle, bytes signature) payable returns (bytes err)",
        "function modifyLiquidities(bytes unlockData, uint256 deadline) payable",
        "function ownerOf(uint256 tokenId) view returns (address)",
        "function getPoolAndPositionInfo(uint256 tokenId) view returns (PoolKey key, uint256 info)",
        "event Transfer(address indexed from, address indexed to, uint256 indexed id)",
        "error MaximumAmountExceeded(uint128 maximumAmount, uint128 amountRequested)",
        "error MinimumAmountInsufficient(uint128 minimumAmount, uint128 amountReceived)",
        "error DeadlinePassed(uint256 deadline)",
      ]),
    },
    StateView: {
      address: "0x7fFE42C4a5DEeA5b0feC41C94C136Cf115597227",
      abi: parseAbi([
        "function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)",
        "function getLiquidity(bytes32 poolId) view returns (uint128)",
        "function getFeeGrowthGlobals(bytes32 poolId) view returns (uint256 feeGrowthGlobal0, uint256 feeGrowthGlobal1)",
        "function getFeeGrowthInside(bytes32 poolId, int24 tickLower, int24 tickUpper) view returns (uint256 feeGrowthInside0X128, uint256 feeGrowthInside1X128)",
        "function getPositionInfo(bytes32 poolId, address owner, int24 tickLower, int24 tickUpper, bytes32 salt) view returns (uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128)",
        "function getTickBitmap(bytes32 poolId, int16 tick) view returns (uint256)",
        "function getTickLiquidity(bytes32 poolId, int24 tick) view returns (uint128 liquidityGross, int128 liquidityNet)",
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
