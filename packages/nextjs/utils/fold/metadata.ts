const GATEWAY = "https://gateway.pinata.cloud/ipfs/";

/** Anyone with enough votes can write this link, so accept a bare IPFS id and nothing else. */
export const metadataUrl = (uri: string) => {
  const cid = /^ipfs:\/\/([a-zA-Z0-9]{46,100})$/.exec(uri)?.[1];
  return cid && GATEWAY + cid;
};

export type Phase = "soon" | "open" | "closed";
export const phaseOf = (state: number, startsAt: number, endsAt: number, now: number): Phase =>
  state !== 0 || now >= endsAt ? "closed" : now < startsAt ? "soon" : "open";
