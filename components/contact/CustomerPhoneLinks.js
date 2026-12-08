import {
  BUSINESS_PHONE, BUSINESS_PHONE_HREF,
} from "@/app/data/businessContact.mjs";
import styles from "./CustomerPhoneLinks.module.scss";

export default function CustomerPhoneLinks({ inline = false }) {
  return (
    <div className={`${styles.phones} ${inline ? styles.inline : ""}`}>
      <a href={BUSINESS_PHONE_HREF}>{BUSINESS_PHONE}</a>
    </div>
  );
}
