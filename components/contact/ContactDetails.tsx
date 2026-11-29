import { SOCIAL_LINKS } from "@/components/layout/nav";
import { ChatWithMila } from "./ChatWithMila";
import type { ContactInfo } from "./contact-info";

const headingClass = "text-h4-compact font-semibold sm:text-h4";
const textClass = "mt-2 text-body text-ink-warm-muted";
const linkClass =
  "rounded-sm text-body text-ink-warm underline decoration-1 underline-offset-4 transition-colors duration-200 hover:text-ink-warm-muted";

/**
 * Contact section 2, left column (owner screenshot): email, Mila, wholesale
 * note (UI-rules A11) and social links as underlined text.
 */
export function ContactDetails({ contact }: { contact: ContactInfo }) {
  return (
    <div className="flex flex-col gap-10">
      <div>
        <h2 className={headingClass}>Email us</h2>
        <p className="mt-2">
          <a href={`mailto:${contact.email}`} className={`${linkClass} break-all`}>
            {contact.email}
          </a>
        </p>
        <p className="mt-1 text-small text-ink-warm-muted">We reply {contact.responseTime}.</p>
      </div>

      <div>
        <h2 className={headingClass}>Chat with us</h2>
        <p className={textClass}>
          Mila, our coffee assistant, can help you pick a coffee, fix your brew or check shipping
          times, any time of day.
        </p>
        <ChatWithMila className={`${linkClass} mt-2 cursor-pointer`} />
      </div>

      <div>
        <h2 className={headingClass}>Wholesale</h2>
        <p className={textClass}>
          Running a café or stocking an office? Choose Wholesale in the form and tell us roughly
          how much coffee you go through each month.
        </p>
      </div>

      <div>
        <h2 className={headingClass}>Follow us</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {SOCIAL_LINKS.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {link.label}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
