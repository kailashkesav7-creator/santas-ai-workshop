/* The personal Secret Santa greeting. FIXED TEXT: never generated, edited or paraphrased by AI.
   Only the placeholder is replaced with the visitor's name (as plain text, never as HTML). */
(function (root) {
  "use strict";
  var PLACEHOLDER = "[THE NAME THEY HAVE ENTERED]";

  // Paragraphs are separated exactly as in the original message (blank line between each).
  var TEMPLATE = [
    "Hello, " + PLACEHOLDER + "!",
    "Wishing you a Merry Christmas! 🎄",
    "I know we don't really know each other, but since you've been assigned as my Secret Santa, I've genuinely enjoyed the opportunity to put together this little surprise for you.",
    "May you always spread kindness and love wherever you go. I hope life brings you endless happiness, beautiful memories, and countless reasons to smile.",
    "Wishing you a wonderful Christmas and a Happy New Year! ❤️"
  ];

  // Owner-configurable attribution line (shown at the bottom of the card).
  var ATTRIBUTION = "Made with ❤️ by your Secret Santa";

  function greetingParagraphs(name) {
    // split/join so characters like "$&" in a nickname are never interpreted specially
    return TEMPLATE.map(function (p) { return p.split(PLACEHOLDER).join(name); });
  }
  function greetingText(name) { return greetingParagraphs(name).join("\n\n"); }

  var api = { PLACEHOLDER: PLACEHOLDER, ATTRIBUTION: ATTRIBUTION, greetingParagraphs: greetingParagraphs, greetingText: greetingText };
  root.Greeting = Object.freeze(api);
})(typeof window !== "undefined" ? window : globalThis);
