import { SwitchTheme } from "~~/components/SwitchTheme";
import externalContracts from "~~/contracts/externalContracts";

const c = externalContracts[1];
const links = [
  ["FOLD token", c.FOLD.address],
  ["Vote locks", c.VotingEscrow.address],
  ["Uniswap router", c.UniversalRouter.address],
];

export const Footer = () => (
  <footer className="border-t border-line">
    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
      <p className="m-0">
        Independent tool, not run by Interfold. No added fees. Trades use Uniswap. Chart from GeckoTerminal.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        {links.map(([label, address]) => (
          <a
            key={label}
            className="link"
            href={`https://etherscan.io/address/${address}`}
            target="_blank"
            rel="noreferrer"
          >
            {label}
          </a>
        ))}
        <SwitchTheme />
      </div>
    </div>
  </footer>
);
