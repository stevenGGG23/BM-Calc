import { CircleUser, KeyRound } from "lucide-react";
import { AdminLink, ChangePassword, SignOutButton } from "@/components/account";
import { Card } from "@/components/card";
import { pageMetadata } from "@/lib/metadata";
import { requirePerson } from "@/lib/server/session";

export const metadata = pageMetadata({ title: "Account", description: "Your name and company, a way to change your password, and the sign out button.", path: "/account" });

export default async function AccountPage() {
  const { name, email, company, role } = await requirePerson();
  return (
    <div className="narrow">
      <h1 className="visually-hidden">Account</h1>
      <Card title={name} icon={<CircleUser aria-hidden size={20} />}>
        <dl className="facts">
          <div>
            <dt>Email</dt>
            <dd>{email}</dd>
          </div>
          <div>
            <dt>Company</dt>
            <dd>{company.name}</dd>
          </div>
        </dl>
        <div className="button-row">
          {role === "admin" && <AdminLink />}
          <SignOutButton />
        </div>
      </Card>
      <Card title="Change password" icon={<KeyRound aria-hidden size={20} />}>
        <ChangePassword />
      </Card>
    </div>
  );
}
