import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { temporaryPassword } from "@/lib/admin";
import { nextStep, passwordProblem, safePath, type Person } from "@/lib/person";

const files = readdirSync("src", { recursive: true, encoding: "utf8" });
const read = (file: string) => readFileSync(`src/${file}`, "utf8");

it("every page and request asks who it is for", () => {
  // Signing out has to work for someone whose sign-in already ended. The cleanup has its own password.
  const free = ["app/sign-in/page.tsx", "app/api/sign-in/route.ts", "app/api/sign-out/route.ts", "app/api/cleanup/route.ts"];
  const doors = files.filter((file) => /^app\/.*(page\.tsx|route\.ts)$/.test(file) && !free.includes(file));
  expect(doors.length).toBeGreaterThan(12);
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
  id: "1", name: "A", email: "a@example.com", role: "student", company: { id: "2", name: "B" }, mustChoosePassword: false, hasAuthenticator: false, gaveCode: false,
};

it("works out what is left before someone is signed in", () => {
  expect(nextStep(null)).toBe("sign-in");
  expect(nextStep(person)).toBe("ready");
  expect(nextStep({ ...person, mustChoosePassword: true })).toBe("password");
  const admin = { ...person, role: "admin" as const };
  expect(nextStep(admin)).toBe("authenticator");
  expect(nextStep({ ...admin, mustChoosePassword: true })).toBe("password");
  expect(nextStep({ ...admin, hasAuthenticator: true, mustChoosePassword: true })).toBe("code");
  expect(nextStep({ ...admin, hasAuthenticator: true, gaveCode: true })).toBe("ready");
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
  }
});
