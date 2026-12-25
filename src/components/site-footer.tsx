import { Phone } from "lucide-react";
import { brand, disclaimer } from "@/config/brand";
import { InstagramIcon, TikTokIcon } from "./social-icons";

const socialIcons = { Instagram: InstagramIcon, TikTok: TikTokIcon };

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="site-footer-row">
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files gain nothing from next/image */}
          <img src={brand.logo.horizontal} alt={brand.name} width={188} height={40} loading="lazy" />
          <ul className="contact-list" aria-label="Call us">
            {brand.contacts.map(({ name, phone }) => (
              <li key={name}>
                <a href={`tel:+1${phone.replace(/\D/g, "")}`}>
                  <Phone aria-hidden size={20} />
                  <span>
                    <strong>{name}</strong> <span className="nowrap">{phone}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <ul className="contact-list" aria-label="Follow us">
            {brand.social.map(({ app, handle, url }) => {
              const Icon = socialIcons[app];
              return (
                <li key={app}>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <Icon />
                    <span>
                      <strong>{app}</strong> <span className="nowrap">{handle}</span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="disclaimer">{disclaimer}</p>
      </div>
    </footer>
  );
}
