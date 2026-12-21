/**
 * Which images a text shows. Texts may come from someone else (an imported protocol, a README,
 * a concept set's description from a repository): an image is shown only when it needs no
 * request, embedded in the text (`data:image/…`) or attached in this browser. An image on the web
 * is written as a link to it instead, loaded by no one until the reader opens it.
 */

/** An image embedded in the text, shown with no request. */
export const isEmbeddedImage = (src: string | undefined | null): src is string => !!src && /^data:image\/[a-z0-9.+-]+[;,]/i.test(src.trim());

/** An address on the web, which a link may open in a tab of its own. */
export const isWebAddress = (url: string | undefined | null): url is string => !!url && /^https?:\/\//i.test(url.trim());
