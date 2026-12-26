import { Contacts } from "@/components/contacts";
import { pageMetadata } from "@/lib/metadata";
import { getContacts } from "@/lib/server/contacts";
import { requirePerson } from "@/lib/server/session";

export const metadata = pageMetadata({ title: "Subs and lenders", description: "Everyone who works on your houses or lends for them, with what each sub was paid.", path: "/contacts" });

export default async function ContactsPage() {
  await requirePerson();
  return <Contacts first={await getContacts()} />;
}
