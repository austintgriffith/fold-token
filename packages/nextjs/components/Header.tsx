"use client";

import Image from "next/image";
import Link from "next/link";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";

export const Header = () => (
  <header className="border-b border-line bg-base-100">
    <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold">
        <Image alt="" width={28} height={28} src="/logo.svg" />
        FOLD desk
      </Link>
      <div className="flex items-center">
        <RainbowKitCustomConnectButton />
      </div>
    </div>
  </header>
);
