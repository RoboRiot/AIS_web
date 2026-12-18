"use client"
import { useEffect, useState } from "react"
import Subheader from "@/components/subheader/Subheader";
import styles from "./contact.module.scss"
import Image from "next/image";
import phoneIcon from "@/public/assets/images/phoneicon.svg"
import emailIcon from "@/public/assets/images/emailicon.svg"
import locationIcon from "@/public/assets/images/location.svg"
import Testimonial from "../home/testimonial/Testimonial";
import { ensureRecaptchaScript, executeRecaptcha } from '@/components/utils/recaptcha';
import RecaptchaStatus from '@/components/forms/RecaptchaStatus';
import { evaluateBotSignals } from '@/components/utils/antiBot';
import { FORM_LIMITS, sanitizeCallback, sanitizeLeadForm } from '@/components/utils/formSecurity';
import { submitLead } from '@/components/utils/submitLead';
import { announceFormOpen, createLeadId, trackWebsiteEvent } from '@/components/utils/analytics';
import { inferLeadFormType, requiresContactPhone } from '@/app/data/leadIntent.mjs';
import { BUSINESS_PHONE, BUSINESS_PHONE_HREF } from '@/app/data/businessContact.mjs';
import CustomerPhoneLinks from '@/components/contact/CustomerPhoneLinks';
import useLocalFormPreview from '@/components/forms/useLocalFormPreview';

const FORM_COPY = {
  contact_form: {
    title: <>Contact <span>Our Team</span></>,
    intro: "Tell us what you need and we will route your message to the right imaging specialist.",
    messagePlaceholder: "How can we help?",
    submitLabel: "Send Message",
  },
  service_request: {
    title: <>Request <span>Imaging Service</span></>,
    intro: "Remote support is the fastest first step and can often restore operation immediately. Tell us the system, model, and issue below.",
    messagePlaceholder: "System model, current issue, error code, and urgency",
    submitLabel: "Request Service Support",
  },
  trailer_request: {
    title: <>Get <span>Rental Pricing</span></>,
    intro: "Our rental team will call you to discuss pricing, dates and available systems.",
    messagePlaceholder: "Modality, location, target dates, and system preference",
    submitLabel: "Request a Callback",
  },
  part_request: {
    title: <>Request <span>Imaging Parts</span></>,
    intro: "Share the OEM part number, scanner model, and quantity so our parts team can confirm compatibility and availability.",
    messagePlaceholder: "OEM part number, scanner model, quantity, and timing",
    submitLabel: "Request Part Availability",
  },
};

const FORM_OPTIONS = [
  { value: "contact_form", label: "General question" },
  { value: "part_request", label: "Part availability" },
  { value: "service_request", label: "MRI, CT, or PET/CT service" },
  { value: "trailer_request", label: "Mobile imaging trailer" },
];

const humanizeContext = (value) =>
  (value || "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function Contact() {
  const localPreview = useLocalFormPreview();
//   useEffect(() => {
//     // Load reCAPTCHA script dynamically when the component mounts
//     const script = document.createElement('script');
//     script.src = `https://www.google.com/recaptcha/api.js?render=6LcmZyIqAAAAAIztRJsHyudfi22qgQzTvkSVm82X`; // Replace with your site key
//     script.async = true;
//     script.defer = true;
//     document.head.appendChild(script);

//     return () => {
//         document.head.removeChild(script);
//     };
// }, []);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [partNumber, setPartNumber] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [formStartedAt, setFormStartedAt] = useState(() => Date.now());
  const [leadId, setLeadId] = useState(createLeadId);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmationId, setConfirmationId] = useState("");
  const [formType, setFormType] = useState("contact_form");
  const [formContext, setFormContext] = useState("");
  const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

  useEffect(() => {
    ensureRecaptchaScript(recaptchaSiteKey);
  }, [recaptchaSiteKey]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inquiry = params.get("inquiry");
    const nextFormType = inquiry === "service"
      ? "service_request"
      : inquiry === "trailer"
        ? "trailer_request"
        : inquiry === "parts" || inquiry === "part"
          ? "part_request"
        : "contact_form";
    const context = params.get("source") || "contact_page";
    setFormType(nextFormType);
    setFormContext(context);
    setPartNumber((params.get("pn") || "").slice(0, FORM_LIMITS.partNumber));
    setMessage((params.get("message") || "").slice(0, FORM_LIMITS.message));
  }, []);

  useEffect(() => {
    if (!formContext) return;
    announceFormOpen(formType, formContext || "contact_page", leadId);
  }, [formType, formContext, leadId]);

  const copy = FORM_COPY[formType] || FORM_COPY.contact_form;
  const rental = formType === "trailer_request";
  const recordError = (stage, reason = "") => {
    trackWebsiteEvent("form_error", {
      form_type: formType,
      error_stage: stage,
      error_reason: reason,
      lead_id: leadId,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || localPreview) return;

    const submissionFormType = inferLeadFormType(formType, message);

    const botSignals = evaluateBotSignals({
      honeypotValue: honeypot,
      startedAt: formStartedAt,
    });
    if (botSignals.blocked) {
      setIsError(true);
      setFeedbackMessage("Submission blocked. Please try again.");
      recordError("bot_check", botSignals.reason);
      return;
    }

    const specializedRequest = requiresContactPhone(formType);
    if (!rental && specializedRequest && phone.replace(/\D/g, "").length < 7) {
      setIsError(true);
      setFeedbackMessage("Please enter a valid phone number.");
      recordError("validation", "phone");
      return;
    }
    const messageWithPhone = phone
      ? [`Phone: ${phone}`, "", message].join("\n")
      : message;
    const { sanitized, errors } = rental
      ? sanitizeCallback({ name, callbackPhone: phone, email, message })
      : sanitizeLeadForm({
          name,
          email,
          message: messageWithPhone,
          ...(submissionFormType === "part_request" ? { partNumber } : {}),
        });
    if (errors.length) {
      setIsError(true);
      setFeedbackMessage(errors[0]);
      recordError("validation");
      return;
    }

    setIsSubmitting(true);

    try {
      const token = await executeRecaptcha(recaptchaSiteKey, submissionFormType);
      if (!token) {
        const error = new Error(`Verification is temporarily unavailable. Please try again or call ${BUSINESS_PHONE}.`);
        error.code = "recaptcha_token";
        throw error;
      }
      const result = await submitLead({
        ...sanitized,
        ...(rental && { requestMode: "callback" }),
        token,
        action: submissionFormType,
        formType: submissionFormType,
        selectedFormType: formType,
        startedAt: formStartedAt,
        website: honeypot,
        context: formContext,
        leadId,
      });
      setConfirmationId(
        String(result.leadId || "").split("-").pop().slice(0, 10).toUpperCase()
      );
      setIsError(false);
      setFeedbackMessage(
        submissionFormType === "service_request"
          ? "Service request received. Our team will review the issue and follow up as quickly as possible."
          : submissionFormType === "trailer_request"
            ? rental ? "Callback requested. Our rental team will call you about pricing and availability."
              : "Trailer request received. Our team will review availability and timing with you."
            : submissionFormType === "part_request"
              ? "Part request received. Our team will review compatibility and availability with you."
            : "Message received. Our team will follow up with you soon."
      );
      setName("");
      setEmail("");
      setPhone("");
      setPartNumber("");
      setMessage("");
      setLeadId(createLeadId());
      setFormStartedAt(Date.now());
    } catch (error) {
      console.error("Error sending email: ", error);
      recordError(error?.code === "recaptcha_token" ? "recaptcha_token" : "lead_request",
        String(error?.code || error?.status || "request_failed"));
      setIsError(true);
      setFeedbackMessage(error?.message || "We could not send your request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const emailField = (
    <li className={styles.field}>
      <label htmlFor="contact-email">Email{rental && " (optional)"}</label>
      <input id="contact-email" placeholder="you@company.com" type="email"
        value={email}
        maxLength={FORM_LIMITS.email}
        autoComplete="email"
        onChange={(e) => setEmail(e.target.value)}
        required={!rental} />
    </li>
  );

  return (
    <>
      <Subheader
        title={['Contact ', <span key="1">Us</span>]}
        extraClass="contact_bg"
      />
      <div className={`${styles.contact_wrapper} flex direction-column`}>
        <div className={styles.section_title}>
          {formContext && formContext !== "contact_page" && (
            <span className={styles.inquiry_context}>Inquiry: {humanizeContext(formContext)}</span>
          )}
          <h2>{copy.title}</h2>
          <p>{copy.intro}</p>
          {formType === "service_request" && (
            <p className={styles.urgent_note}>
              Scanner down now? Call <a href={BUSINESS_PHONE_HREF}>{BUSINESS_PHONE}</a> for immediate remote support.
            </p>
          )}
        </div>
        <div className="container flex">
          <form
            onSubmit={handleSubmit}
            data-form-type={formType}
            data-form-source={formContext || "contact_page"}
            data-lead-id={leadId}
            data-form-open-tracking="manual"
          >
            <ul className="list-none flex direction-column">
              <li className="bot-field" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  name="website"
                  type="text"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </li>
              <li className={styles.field}>
                <label htmlFor="contact-request-type">How can we help?</label>
                <select
                  id="contact-request-type"
                  value={formType}
                  onChange={(event) => {
                    setFormType(event.target.value);
                    setFeedbackMessage("");
                    setConfirmationId("");
                  }}
                >
                  {FORM_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </li>
              <li className={styles.field}>
                <label htmlFor="contact-name">Name</label>
                <input id="contact-name" placeholder="Your name" type="text"
                value={name}
                maxLength={FORM_LIMITS.name}
                minLength={rental ? 1 : 3}
                autoComplete="name"
                onChange={(e) => setName(e.target.value)}
                required />
              </li>
              {!rental && emailField}
                <li className={styles.field}>
                  <label htmlFor="contact-phone">
                    Phone{requiresContactPhone(formType) ? "" : " (optional)"}
                  </label>
                  <input
                    id="contact-phone"
                    placeholder="Your phone number"
                    type="tel"
                    value={phone}
                    maxLength={rental ? FORM_LIMITS.callbackPhone : 30}
                    autoComplete="tel"
                    onChange={(e) => setPhone(e.target.value)}
                    required={requiresContactPhone(formType)}
                  />
                </li>
              {rental && emailField}
              {formType === "part_request" && (
                <li className={styles.field}>
                  <label htmlFor="contact-part-number">OEM part number</label>
                  <input
                    id="contact-part-number"
                    placeholder="Enter the OEM part number"
                    type="text"
                    value={partNumber}
                    maxLength={FORM_LIMITS.partNumber}
                    autoComplete="off"
                    onChange={(event) => setPartNumber(event.target.value)}
                    required
                  />
                </li>
              )}
              <li className={styles.field}>
                <label htmlFor="contact-message">Request details{rental && " (optional)"}</label>
                <textarea id="contact-message" placeholder={copy.messagePlaceholder}
                value={message}
                maxLength={FORM_LIMITS.message}
                onChange={(e) => setMessage(e.target.value)}
                required={!rental}></textarea>
              </li>
              <li><RecaptchaStatus /></li>
              <li>
                <button
                  className="simple-btn"
                  type="submit"
                  disabled={isSubmitting || localPreview}
                  data-analytics="contact-form-submit"
                  data-analytics-label={copy.submitLabel}
                >
                  {isSubmitting ? "Sending..." : copy.submitLabel}
                </button>
              </li>
            </ul>
            {feedbackMessage && 
                <div className={isError ? 'response error' : 'response'} role="status" aria-live="polite">
                    {
                        isError ?
                        <svg width="800px" height="800px" viewBox="-0.5 0 25 25" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 21.5C17.1086 21.5 21.25 17.3586 21.25 12.25C21.25 7.14137 17.1086 3 12 3C6.89137 3 2.75 7.14137 2.75 12.25C2.75 17.3586 6.89137 21.5 12 21.5Z" stroke="#000000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path id="inner" d="M12.9309 8.15005C12.9256 8.39231 12.825 8.62272 12.6509 8.79123C12.4767 8.95974 12.2431 9.05271 12.0008 9.05002C11.8242 9.04413 11.6533 8.98641 11.5093 8.884C11.3652 8.7816 11.2546 8.63903 11.1911 8.47415C11.1275 8.30927 11.1139 8.12932 11.152 7.95675C11.19 7.78419 11.278 7.6267 11.405 7.50381C11.532 7.38093 11.6923 7.29814 11.866 7.26578C12.0397 7.23341 12.2192 7.25289 12.3819 7.32181C12.5446 7.39072 12.6834 7.506 12.781 7.65329C12.8787 7.80057 12.9308 7.97335 12.9309 8.15005ZM11.2909 16.5301V11.1501C11.2882 11.0556 11.3046 10.9615 11.3392 10.8736C11.3738 10.7857 11.4258 10.7057 11.4922 10.6385C11.5585 10.5712 11.6378 10.518 11.7252 10.4822C11.8126 10.4464 11.9064 10.4286 12.0008 10.43C12.094 10.4299 12.1863 10.4487 12.272 10.4853C12.3577 10.5218 12.4352 10.5753 12.4997 10.6426C12.5642 10.7099 12.6143 10.7895 12.6472 10.8767C12.6801 10.9639 12.6949 11.0569 12.6908 11.1501V16.5301C12.6908 16.622 12.6727 16.713 12.6376 16.7979C12.6024 16.8828 12.5508 16.96 12.4858 17.025C12.4208 17.09 12.3437 17.1415 12.2588 17.1767C12.1738 17.2119 12.0828 17.23 11.9909 17.23C11.899 17.23 11.8079 17.2119 11.723 17.1767C11.6381 17.1415 11.5609 17.09 11.4959 17.025C11.4309 16.96 11.3793 16.8828 11.3442 16.7979C11.309 16.713 11.2909 16.622 11.2909 16.5301Z" fill="#000000"/></svg>:
                        <svg width="800px" height="800px" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 12.6111L8.92308 17.5L20 6.5" stroke="#000000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    }
                    <span>
                      {feedbackMessage}
                      {!isError && confirmationId ? (
                        <small className={styles.confirmation_reference}>
                          Reference {confirmationId}
                        </small>
                      ) : null}
                    </span>
                </div>
            }
          </form>
          <div className={styles.contact_info}>
            <h3>Contact Info</h3>
            <ul className={`list-none flex direction-column ${styles.contact_info_list}`}>
              <li><Image src={phoneIcon} alt="icon" /><CustomerPhoneLinks /></li>
              <li><Image src={emailIcon} alt="icon" /><a href="mailto:info@advancedimagingparts.com">info@advancedimagingparts.com</a></li>
              <li><Image src={locationIcon} alt="icon" /><span>17410 Murphy Pkwy. Lathrop, CA 95330</span></li>
            </ul>
          </div>
        </div>
        <div className={`contact_map ${styles.contact_map}`}>
          <Testimonial />
        </div>
      </div>
    </>
  );
}
