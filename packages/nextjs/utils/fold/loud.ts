import { getParsedError, notification } from "~~/utils/scaffold-eth";

/** Shows why a read, estimate or signature failed. useScaffoldWriteContract only reports its own errors. */
export const loud = <T>(step: Promise<T>) =>
  step.catch(e => {
    notification.error(getParsedError(e));
    throw e;
  });
