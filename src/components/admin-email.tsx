"use client";

import { useState, useTransition } from "react";
import {
  type EmailActionState,
  retryCampaignAction,
  sendCampaignAction,
  sendTestAction,
} from "@/app/admin/email/actions";
import { Select } from "@/components/ui/select";
import { CAMPAIGN_LIMITS, parseCampaignContent, renderCampaignEmail } from "@/lib/campaign-email";

type Audience = { id: string; label: string; hint: string; count: number };

const fieldClass =
  "w-full rounded-xl border border-mg-line bg-white px-4 text-base text-mg-navy placeholder:text-[#7D89A3] focus:border-mg-blue";
const primary =
  "min-h-12 cursor-pointer rounded-xl border-0 bg-mg-blue px-6 font-semibold text-base text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60";
const secondary =
  "min-h-12 cursor-pointer rounded-xl border border-mg-line bg-white px-5 font-semibold text-base text-mg-navy transition hover:border-mg-blue disabled:cursor-not-allowed disabled:opacity-60";

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium text-sm">
        {label}
      </label>
      {children}
      {hint && <span className="text-mg-muted text-xs">{hint}</span>}
    </div>
  );
}

function Notice({ state }: { state: EmailActionState }) {
  return (
    <p aria-live="polite" className="m-0 text-sm empty:hidden">
      {state.error && <span className="text-[#B32600]">{state.error}</span>}
      {state.done && <span className="font-semibold text-mg-mint-text">{state.done}</span>}
    </p>
  );
}

const IDLE: EmailActionState = { error: null, done: null };

/** Writes an admin email, previews it, sends a test, then sends it to an audience. */
export function CampaignForm({
  audiences,
  adminName,
  adminEmail,
  canSend,
}: {
  audiences: Audience[];
  adminName: string;
  adminEmail: string;
  canSend: boolean;
}) {
  const [draft, setDraft] = useState({
    audience: audiences[0]?.id ?? "",
    subject: "",
    eyebrow: "",
    heading: "",
    body: "",
    buttonText: "",
    buttonUrl: "",
  });
  const [state, setState] = useState(IDLE);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const set = (key: keyof typeof draft) => (e: { target: { value: string } }) => {
    setDraft((d) => ({ ...d, [key]: e.target.value }));
    setConfirming(false);
  };

  const audience = audiences.find((a) => a.id === draft.audience);
  const parsed = parseCampaignContent(draft);
  const preview = renderCampaignEmail(
    parsed.content ?? {
      subject: draft.subject || "Имэйлийн гарчиг",
      eyebrow: draft.eyebrow || null,
      heading: draft.heading || "Том гарчиг",
      body: draft.body || "Үндсэн текст энд харагдана.",
      buttonText: null,
      buttonUrl: null,
    },
    { name: adminName, unsubscribeUrl: "#" },
  );

  function run(action: () => Promise<EmailActionState>, after?: (s: EmailActionState) => void) {
    setState(IDLE);
    startTransition(async () => {
      const result = await action();
      setState(result);
      after?.(result);
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        className="flex flex-col gap-5 rounded-[20px] border border-mg-line bg-white p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (parsed.error !== null) {
            setState({ error: parsed.error, done: null });
            return;
          }
          setState(IDLE);
          setConfirming(true);
        }}
      >
        <Field id="email-audience" label="Хэнд илгээх" hint={audience?.hint}>
          <Select
            id="email-audience"
            tone="light"
            value={draft.audience}
            onChange={set("audience")}
          >
            {audiences.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} — {a.count} хүн
              </option>
            ))}
          </Select>
        </Field>
        <Field id="email-subject" label="Имэйлийн гарчиг" hint="Имэйлийн жагсаалтад харагдана.">
          <input
            id="email-subject"
            value={draft.subject}
            onChange={set("subject")}
            maxLength={CAMPAIGN_LIMITS.subject}
            required
            className={`${fieldClass} min-h-12`}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-[1fr_2fr]">
          <Field id="email-eyebrow" label="Жижиг гарчиг (заавал биш)">
            <input
              id="email-eyebrow"
              value={draft.eyebrow}
              onChange={set("eyebrow")}
              maxLength={CAMPAIGN_LIMITS.eyebrow}
              placeholder="Trading Lab"
              className={`${fieldClass} min-h-12`}
            />
          </Field>
          <Field id="email-heading" label="Том гарчиг">
            <input
              id="email-heading"
              value={draft.heading}
              onChange={set("heading")}
              maxLength={CAMPAIGN_LIMITS.heading}
              required
              className={`${fieldClass} min-h-12`}
            />
          </Field>
        </div>
        <Field
          id="email-body"
          label="Үндсэн текст"
          hint="Хоосон мөрөөр шинэ догол мөр эхэлнэ. Мэндчилгээг (Сайн байна уу, нэр!) автоматаар нэмнэ."
        >
          <textarea
            id="email-body"
            value={draft.body}
            onChange={set("body")}
            maxLength={CAMPAIGN_LIMITS.body}
            required
            rows={9}
            className={`${fieldClass} py-3 leading-relaxed`}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="email-button-text" label="Товчны текст (заавал биш)">
            <input
              id="email-button-text"
              value={draft.buttonText}
              onChange={set("buttonText")}
              maxLength={CAMPAIGN_LIMITS.buttonText}
              placeholder="Суудал сонгох"
              className={`${fieldClass} min-h-12`}
            />
          </Field>
          <Field id="email-button-url" label="Товчны холбоос" hint="/lab эсвэл https://…">
            <input
              id="email-button-url"
              value={draft.buttonUrl}
              onChange={set("buttonUrl")}
              maxLength={CAMPAIGN_LIMITS.buttonUrl}
              placeholder="/lab"
              className={`${fieldClass} min-h-12`}
            />
          </Field>
        </div>

        {!canSend && (
          <p className="m-0 rounded-xl bg-[#FFF4DB] p-4 text-[#8A5A00] text-sm">
            Энэ орчинд WESEND_API_KEY тохируулаагүй тул имэйл илгээх боломжгүй. Урьдчилан харах
            ажиллана.
          </p>
        )}

        {confirming ? (
          <div
            role="alertdialog"
            aria-labelledby="email-confirm"
            className="flex flex-col gap-3 rounded-xl border-2 border-mg-orange bg-[#FFF4F0] p-4"
          >
            <p id="email-confirm" className="m-0 font-semibold text-mg-navy">
              “{draft.subject}” имэйлийг {audience?.count} хүнд ({audience?.label}) илгээх үү?
              Илгээсний дараа буцаах боломжгүй.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                className={primary}
                onClick={() =>
                  run(
                    () => sendCampaignAction(draft),
                    (r) => {
                      setConfirming(false);
                      if (!r.error) {
                        setDraft((d) => ({
                          ...d,
                          subject: "",
                          eyebrow: "",
                          heading: "",
                          body: "",
                          buttonText: "",
                          buttonUrl: "",
                        }));
                      }
                    },
                  )
                }
              >
                {pending ? "Илгээж байна…" : `Тийм, ${audience?.count ?? 0} хүнд илгээх`}
              </button>
              <button
                type="button"
                disabled={pending}
                className={secondary}
                onClick={() => setConfirming(false)}
              >
                Болих
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={pending || !canSend}
              className={secondary}
              onClick={() =>
                parsed.error !== null
                  ? setState({ error: parsed.error, done: null })
                  : run(() => sendTestAction(draft))
              }
            >
              {pending ? "Түр хүлээнэ үү…" : "Өөртөө туршиж илгээх"}
            </button>
            <button
              type="submit"
              disabled={pending || !canSend || !audience?.count}
              className={primary}
            >
              Илгээх…
            </button>
          </div>
        )}
        <span className="text-mg-muted text-xs">Туршилт {adminEmail} руу очно.</span>
        <Notice state={state} />
      </form>

      <section aria-label="Урьдчилан харах" className="flex flex-col gap-2 lg:sticky lg:top-6">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-semibold text-mg-navy">Урьдчилан харах</span>
          <span className="truncate text-mg-muted">{preview.subject}</span>
        </div>
        <iframe
          title="Имэйлийн урьдчилсан харагдац"
          srcDoc={preview.html}
          sandbox=""
          className="h-[720px] w-full rounded-[20px] border border-mg-line bg-mg-surface"
        />
      </section>
    </div>
  );
}

/** Sends a campaign again to those it did not reach. */
export function RetryCampaignButton({ campaignId, count }: { campaignId: string; count: number }) {
  const [state, setState] = useState(IDLE);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        className="min-h-9 cursor-pointer rounded-lg border border-mg-line bg-white px-3 font-semibold text-mg-navy text-sm hover:border-mg-blue disabled:opacity-60"
        onClick={() => {
          if (!window.confirm(`Хүрээгүй ${count} хүнд дахин илгээх үү?`)) return;
          startTransition(async () => setState(await retryCampaignAction(campaignId)));
        }}
      >
        {pending ? "Илгээж байна…" : `${count} хүнд дахин илгээх`}
      </button>
      <Notice state={state} />
    </div>
  );
}
