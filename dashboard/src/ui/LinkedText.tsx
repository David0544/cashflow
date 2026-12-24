import { linkParts } from '../format.js';

/** Text whose web addresses are links that open in a new tab, e.g. a bank's login page in an error. */
export function LinkedText({ text }: { text: string }) {
  return (
    <>
      {linkParts(text).map((part, index) =>
        part.url ? (
          <a key={index} href={part.text} target="_blank" rel="noopener noreferrer">
            {part.text}
          </a>
        ) : (
          part.text
        )
      )}
    </>
  );
}
