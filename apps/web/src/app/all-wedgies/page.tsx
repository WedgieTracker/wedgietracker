import { AllWedgiesBody } from "./AllWedgiesBody";
import { ALL_WEDGIES } from "./metadata";

// Static: filters are read from the URL in the browser. A link to one wedgie, which needs its own
// title, is rewritten to /all-wedgies/w/[start]/[end]/[number] by next.config.js.
export const metadata = ALL_WEDGIES;

export default function Page() {
  return <AllWedgiesBody />;
}
