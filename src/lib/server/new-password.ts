import "server-only";
import { createHash } from "node:crypto";
import { passwordProblem } from "@/lib/person";
import { commonPasswords } from "./common-passwords";

const common = new Set(commonPasswords.match(/[0-9a-f]{8}/g));
const isListed = (text: string) => common.has(createHash("sha256").update(text).digest("hex").slice(0, 8));

/** "P@ssw0rd" is read as "password". */
const swaps: Record<string, string> = { "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "0": "o", $: "s", "5": "s", "7": "t" };
const spelled = (text: string) => text.replace(/[@431!0$57]/g, (sign) => swaps[sign]);

const lettersOnly = (text: string) => text.toLowerCase().normalize("NFKD").replace(/[^\p{L}]/gu, "");
const words = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").split(/[^\p{L}]+/u).filter(Boolean);

/** On the list, or a common word with numbers and signs around it, or the same few letters over and over. */
function isCommon(password: string): boolean {
  const small = password.toLowerCase();
  const trimmed = small.replace(/^[^a-z]+|[^a-z]+$/g, "");
  if (!/\p{L}/u.test(small) || /^(.+?)\1+$/.test(small)) return true;
  return [small, spelled(small), trimmed, spelled(trimmed), spelled(small).replace(/^[^a-z]+|[^a-z]+$/g, ""), lettersOnly(small)].some(isListed);
}

/** True when the password has the person's name in it, or the part of their email before the @. */
function isAbout(password: string, { name, email }: { name: string; email: string }): boolean {
  const mailbox = email.split("@")[0];
  const inside = [lettersOnly(password), lettersOnly(spelled(password.toLowerCase()))];
  // Short names are part of many ordinary words, so those only count when they stand alone.
  const alone = words(password);
  if (mailbox.length >= 4 && password.toLowerCase().includes(mailbox.toLowerCase())) return true;
  const whole = [lettersOnly(name), lettersOnly(mailbox)].filter((part) => part.length >= 4);
  return [...whole, ...words(name), ...words(mailbox)].some((part) => (part.length >= 4 ? inside.some((text) => text.includes(part)) : part.length > 1 && alone.includes(part)));
}

/** What is wrong with a new password for this person, or null. The password is the only lock, so this is strict. */
export function newPasswordProblem(password: string, person: { name: string; email: string }): string | null {
  const problem = passwordProblem(password);
  if (problem) return problem;
  if (isAbout(password, person)) return "Do not use a name or email address in the password.";
  if (isCommon(password)) return "That password is too common and easy to guess. Three or four words that do not belong together work well.";
  return null;
}
