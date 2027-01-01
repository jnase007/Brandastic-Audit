import { engineStatus, mentionsBrand, questionsFor, validateInput } from "../netlify/functions/lib/visibility.mjs";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const school = questionsFor("Private school", "Irvine");
assert(school.length >= 5 && school.length <= 10, "school questions should be 5-10");
assert(school.every((q) => q.includes("Irvine")), "school questions should include the city");

const senior = questionsFor("Senior living", "Costa Mesa");
assert(senior.some((q) => /senior living|families|parent/i.test(q)), "senior questions should be family-oriented");

assert(mentionsBrand("Families often choose Harbor Day School in Irvine.", "Harbor Day School"), "brand mention");
assert(!mentionsBrand("Families often choose Oak Academy.", "Harbor Day School"), "non-mention");

const bad = validateInput({ name: "A", city: "", category: "school" });
assert(bad.error, "short name should fail");

const good = validateInput({ name: "Harbor Day School", city: "Irvine", category: "Private school", website: "harborday.example" });
assert(good.input.website === "https://harborday.example", "website should be normalized");

const none = engineStatus();
assert(none.perplexity === false, "perplexity stays off without its key");

console.log("visibility helpers ok");
