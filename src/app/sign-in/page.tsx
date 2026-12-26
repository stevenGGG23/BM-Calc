import { redirect } from "next/navigation";
import { SignIn } from "@/components/sign-in";
import { SiteFrame } from "@/components/site-frame";
import { brand } from "@/config/brand";
import { pageMetadata } from "@/lib/metadata";
import { nextStep, safePath } from "@/lib/person";
import { getPerson } from "@/lib/server/session";
import { isSetUp } from "@/lib/server/settings";

// This is what people see when the site is sent as a link, so it says what the site is.
export const metadata = pageMetadata({ title: "House flip calculators", description: brand.description });

/** The only page that works without signing in. It walks through whatever is left: password, code, new password. */
export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  if (!isSetUp()) {
    return (
      <SiteFrame person={null}>
        <div className="shell message-page">
          <h1>Almost ready</h1>
          <p>This site is not connected to its database yet. SETUP.md has the steps.</p>
        </div>
      </SiteFrame>
    );
  }
  const { next, ended } = await searchParams;
  const person = await getPerson();
  const step = nextStep(person);
  if (step === "ready") redirect(safePath(next));
  return (
    <SiteFrame person={null}>
      <SignIn step={step} next={safePath(next)} ended={ended === "1"} name={person?.name} />
    </SiteFrame>
  );
}
