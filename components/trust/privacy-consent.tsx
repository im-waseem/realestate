import Link from "next/link";
import { LEGAL_VERSION } from "@/lib/site-config";
import styles from "./trust.module.css";

export function PrivacyConsent({
  id = "privacy-consent",
  name = "consent",
  checked,
  onChange,
  error,
  labelPrefix = "I agree to the",
}: {
  id?: string;
  name?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  error?: string;
  labelPrefix?: string;
}) {
  return (
    <div className={styles.consentWrap}>
      <label className={styles.consentLabel} htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          name={name}
          value="yes"
          data-version={LEGAL_VERSION}
          defaultChecked={checked === undefined ? false : undefined}
          checked={checked}
          onChange={onChange ? (event) => onChange(event.target.checked) : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <span>
          {labelPrefix}{" "}
          <Link href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">
            Terms &amp; Conditions
          </Link>{" "}
          and acknowledge the{" "}
          <Link href="/privacy-policy" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      {error && (
        <span className={styles.fieldError} id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
