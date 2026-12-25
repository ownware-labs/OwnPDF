/** Finds a bundled font that looks like a font of the document. */

export type LikeFont = 'sans' | 'serif' | 'mono';

const MONO = /courier|mono|consol|typewriter|menlo|andale|cmtt|sftt/i;
const SANS = /sans|arial|helvet|verdana|calibri|tahoma|gothic|grotesk/i;
const SERIF = /times|serif|roman|georgia|garamond|cambria|palatin|bookman|century|minion|caslon|didot|baskerville|charter|tinos|nimbus ?rom|song|sun|ming|\b(cm|sf)(r|bx|ti|sl)\d/i;

export const likeFont = (name: string): LikeFont => (MONO.test(name) ? 'mono' : SANS.test(name) ? 'sans' : SERIF.test(name) ? 'serif' : 'sans');
