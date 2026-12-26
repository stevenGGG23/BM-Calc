import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { temporaryPassword } from "@/lib/admin";
import { newPasswordProblem } from "@/lib/server/new-password";
import { nextStep, passwordProblem, safePath, type Person } from "@/lib/person";

const files = readdirSync("src", { recursive: true, encoding: "utf8" });
const read = (file: string) => readFileSync(`src/${file}`, "utf8");

it("every page and request asks who it is for", () => {
  // Signing out has to work for someone whose sign-in already ended. The cleanup has its own password.
  const free = ["app/sign-in/page.tsx", "app/api/sign-in/route.ts", "app/api/sign-out/route.ts", "app/api/cleanup/route.ts"];
  const doors = files.filter((file) => /^app\/.*(page\.tsx|route\.ts)$/.test(file) && !free.includes(file));
  // Exact, so a new one cannot be added without coming past here.
  expect(doors).toHaveLength(18);
  for (const file of doors) expect(read(file), file).toMatch(/requirePerson\(|requireAdmin\(|CalculatorPage|forPerson\(|forAdmin\(/);
  for (const file of doors.filter((name) => name.includes("admin"))) expect(read(file), file).toMatch(/requireAdmin\(|forAdmin\(/);
});

it("the secret key is only used by files that can never reach the browser", () => {
  for (const file of files.filter((name) => /\.tsx?$/.test(name) && !name.endsWith("route.ts"))) {
    const text = read(file);
    if (/SUPABASE_|secretKey|asSite\(/.test(text)) expect(text, file).toContain('import "server-only"');
    expect(text, file).not.toMatch(/sb_(secret|publishable)_\w|https:\/\/[a-z]{20}\.supabase\.co/);
  }
});

const person: Person = {
  id: "1", name: "A", email: "a@example.com", role: "student", company: { id: "2", name: "B" }, mustChoosePassword: false,
};

it("works out what is left before someone is signed in", () => {
  expect(nextStep(null)).toBe("sign-in");
  expect(nextStep(person)).toBe("ready");
  expect(nextStep({ ...person, mustChoosePassword: true })).toBe("password");
  const admin = { ...person, role: "admin" as const };
  expect(nextStep(admin)).toBe("ready");
  expect(nextStep({ ...admin, mustChoosePassword: true })).toBe("password");
});

it("only sends people to pages on this site", () => {
  for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "/sign-in", "/api/admin", "", null, ["/x"]]) expect(safePath(bad)).toBe("/");
  expect(safePath("/rehab?house=1")).toBe("/rehab?house=1");
});

it("makes temporary passwords that pass and never repeat", () => {
  const made = Array.from({ length: 200 }, temporaryPassword);
  expect(new Set(made).size).toBe(200);
  for (const password of made) {
    expect(password).toMatch(/^[a-hjkmnp-z2-9]{4}(-[a-hjkmnp-z2-9]{4}){2}$/);
    expect(passwordProblem(password)).toBeNull();
    expect(newPasswordProblem(password, { name: "Ann Lee", email: "ann@example.com" })).toBeNull();
  }
});

describe("a new password", () => {
  const maria = { name: "Maria Del Lopez", email: "mlopez77@example.com" };
  const problem = (password: string) => newPasswordProblem(password, maria);

  it("has at least 12 characters", () => {
    expect(problem("tulip-crane")).toMatch(/at least 12/);
    expect(problem("tulip-cranes")).toBeNull();
  });

  it("is not a common one, also with numbers, signs or look-alike letters", () => {
    for (const password of ["password1234", "P@ssw0rd2026!", "Football-2024", "qwertyuiop12", "1qaz2wsx3edc", "Welcome12345!", "123456789012", "615-555-0199-22", "sunshine!!!!", "tulip9tulip9", "Unbelievable"])
      expect(problem(password), password).toMatch(/too common|Mix in/);
  });

  it("does not have the person's name or email in it", () => {
    for (const password of ["maria-tulip-crane", "TulipLopez2026", "mlopez77-tulips", "M4ria-tulip-crane", "tulip-del-crane-9", "maria.del.lopez"])
      expect(problem(password), password).toMatch(/name or email/);
    // Short names only count alone, so an ordinary word with the same letters is fine.
    expect(problem("delta-tulip-crane")).toBeNull();
  });

  it("can be a few words that do not belong together", () => {
    for (const password of ["quiet-harbor-52", "green ladder 81", "correct horse lamp", "Tulip7crane!roof"]) expect(problem(password), password).toBeNull();
  });
});
