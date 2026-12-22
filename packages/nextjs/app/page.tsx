import { Suspense } from "react";
import type { NextPage } from "next";
import { EarnFees } from "~~/components/fold/EarnFees";
import { Holdings } from "~~/components/fold/Holdings";
import { NetworkSection } from "~~/components/fold/NetworkSection";
import { PriceChart } from "~~/components/fold/PriceChart";
import { SwapCard } from "~~/components/fold/SwapCard";
import { VoteSection } from "~~/components/fold/VoteSection";

const Home: NextPage = () => (
  <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
    <div className="grid gap-10 lg:grid-cols-[1fr_22.5rem] lg:gap-12">
      <PriceChart />
      <SwapCard />
    </div>
    <div className="mt-14">
      <Suspense>
        <Holdings />
      </Suspense>
    </div>
    <div className="mt-14">
      <Suspense>
        <NetworkSection />
      </Suspense>
    </div>
    <div className="mt-14">
      <Suspense>
        <VoteSection />
      </Suspense>
    </div>
    <div className="mt-14">
      <EarnFees />
    </div>
  </div>
);

export default Home;
