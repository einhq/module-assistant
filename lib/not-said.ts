/**
 * Whether an answer says that what was read does not say it: "the document does not explain why",
 * "dokumentet innehåller ingen förklaring". One of a thing that is not there at all ("there are no
 * pictures of Bo", "det finns inga bilder") is another matter, and is not told as one.
 */

const ENGLISH =
  /\b(?:do|does|did)(?: not|n['’]t) (?:\w+ )?(?:say|state|specify|mention|explain|give|show|include|contain|indicate|provide|list)\b|\b(?:is|are|was|were)(?: not|n['’]t) (?:\w+ )?(?:stated|specified|mentioned|explained|given|included|indicated)\b/i;
const SWEDISH =
  /(?<!\p{L})(?:innehåller|anger|nämner|förklarar|säger|visar|framgår|står|anges|nämns|förklaras|specificerar|specificeras)(?: \p{L}+)? (?:inte|ingen|inget|inga)(?!\p{L})/iu;

export const saysNotSaid = (answer: string): boolean => ENGLISH.test(answer) || SWEDISH.test(answer);
