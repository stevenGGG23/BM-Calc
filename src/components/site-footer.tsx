import { Phone } from "lucide-react";
import Link from "next/link";
import { brand, disclaimer } from "@/config/brand";
import { calculators } from "@/config/calculators";
import { InstagramIcon, TikTokIcon } from "./social-icons";

const socialIcons = { Instagram: InstagramIcon, TikTok: TikTokIcon };

export function SiteFooter({ signedIn }: { signedIn: boolean }) {
  return (
    <footer className="site-footer on-navy">
      <div className="wrap">
        <div className="footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files gain nothing from next/image */}
          <img src={brand.logo.horizontalWhite} alt={brand.name} width={brand.logo.width} height={brand.logo.height} loading="lazy" />
          <p>House flip calculators for our students. Only the people in your company can see your houses.</p>
        </div>

        <section className="footer-call">
          <h2>Call us</h2>
          <ul>
            {brand.contacts.map(({ name, phone }) => (
              <li key={name}>
                <a href={`tel:+1${phone.replace(/\D/g, "")}`}>
                  <Phone aria-hidden size={20} />
                  <span>
                    {name} <strong>{phone}</strong>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {signedIn && <nav className="footer-links" aria-label="Footer">
          <h2>Calculators</h2>
          <ul>
            {calculators.map(({ id, path, label, more }) => (
              <li key={id}>
                <Link href={path} prefetch={false}>
                  {label}
                  {more}
                </Link>
              </li>
            ))}
          </ul>
        </nav>}

        <section className="footer-links">
          <h2>Follow us</h2>
          <ul>
            {brand.social.map(({ app, handle, url }) => {
              const Icon = socialIcons[app];
              return (
                <li key={app}>
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${app}, ${handle}`}>
                    <Icon />
                    {app}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="disclaimer">{disclaimer}</p>
      </div>
    </footer>
  );
}
