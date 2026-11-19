import { Statement } from "@/components/live/statement";

export const metadata = { title: "Deftar · Monthly statement" };

/** Printable monthly statement for one customer (?c=<customerId>): Save as PDF or share on WhatsApp. */
export default function Page() {
  return <Statement />;
}
