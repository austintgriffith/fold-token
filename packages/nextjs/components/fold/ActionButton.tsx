"use client";

import { ReactNode } from "react";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useAccount, useSwitchChain } from "wagmi";
import { useTargetNetwork } from "~~/hooks/scaffold-eth/useTargetNetwork";

type Props = {
  children: ReactNode;
  onClick: () => void;
  busy?: string;
  disabled?: boolean;
  className?: string;
};

/** One primary action at a time: connect, then switch network, then the action itself. */
export const ActionButton = ({ children, onClick, busy, disabled, className = "btn-primary w-full" }: Props) => {
  const { isConnected, chainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { targetNetwork } = useTargetNetwork();
  const { switchChain, isPending } = useSwitchChain();

  if (!isConnected)
    return (
      <button className={`btn ${className}`} onClick={openConnectModal}>
        Connect wallet
      </button>
    );
  if (chainId !== targetNetwork.id)
    return (
      <button
        className={`btn ${className}`}
        disabled={isPending}
        onClick={() => switchChain({ chainId: targetNetwork.id })}
      >
        Switch to {targetNetwork.name}
      </button>
    );
  return (
    <button className={`btn ${className}`} disabled={disabled || !!busy} onClick={onClick}>
      {busy && <span className="loading loading-spinner loading-sm" />}
      {busy ?? children}
    </button>
  );
};
