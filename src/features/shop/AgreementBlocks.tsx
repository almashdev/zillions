import type { Block } from "@almash/kit/esign";

/** The text of an agreement as the signer reads it: on the page to sign, and in the preview of an Admin. */
export function AgreementBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <article className="font-body mb-8 flex flex-col gap-3 bg-white border border-brand-grey-dark p-5">
      {blocks.filter((b) => b.t !== "title").map((b, i) => b.t === "h" ? <h2 key={i} className="text-2xl mt-2">{b.text}</h2> : b.t === "li" ? <p key={i} className="pl-4 border-l-4 border-brand-red break-words">{b.text}</p> : <p key={i} className="break-words">{b.text}</p>)}
    </article>
  );
}
