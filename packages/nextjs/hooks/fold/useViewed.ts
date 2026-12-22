import { useSearchParams } from "next/navigation";
import { isAddress } from "viem";
import { useAccount } from "wagmi";

/** Whose FOLD the page shows: the looked-up address, or the connected wallet. */
export const useViewed = () => {
  const lookup = useSearchParams().get("a") ?? "";
  const { address: connected } = useAccount();
  const viewed = isAddress(lookup, { strict: false }) ? lookup : connected;
  const isMine = !!connected && viewed?.toLowerCase() === connected.toLowerCase();
  return { viewed, connected, isMine, lookup };
};
