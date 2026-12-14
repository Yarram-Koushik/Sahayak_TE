import React from "react";
import { Phone, ExternalLink } from "lucide-react";

const HELPLINE_NUM_RE = /\b(1930|1915|1947|193|14448|139|112)\b/g;
const URL_RE =
  /((?:https?:\/\/)?(?:www\.)?(?:cybercrime\.gov\.in|sancharsaathi\.gov\.in|consumerhelpline\.gov\.in|myaadhaar\.uidai\.gov\.in|uidai\.gov\.in|cms\.rbi\.org\.in|sachet\.rbi\.org\.in|rtionline\.gov\.in|pmkisan\.gov\.in|epfindia\.gov\.in|jeevanpramaan\.gov\.in|echallan\.parivahan\.gov\.in|bimabharosa\.irdai\.gov\.in|tafcop\.sancharsaathi\.gov\.in|e-daakhil\.nic\.in))/gi;

const COMBINED_CHIP_RE =
  /(\b(?:1930|1915|1947|193|14448|139|112)\b|(?:https?:\/\/)?(?:www\.)?(?:cybercrime\.gov\.in|sancharsaathi\.gov\.in|consumerhelpline\.gov\.in|myaadhaar\.uidai\.gov\.in|uidai\.gov\.in|cms\.rbi\.org\.in|sachet\.rbi\.org\.in|rtionline\.gov\.in|pmkisan\.gov\.in|epfindia\.gov\.in|jeevanpramaan\.gov\.in|echallan\.parivahan\.gov\.in|bimabharosa\.irdai\.gov\.in|tafcop\.sancharsaathi\.gov\.in|e-daakhil\.nic\.in))/gi;

export function stripDecorations(text) {
  return String(text || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

export function extractActionLinks(text) {
  const raw = stripDecorations(text);
  const phones = Array.from(new Set(raw.match(HELPLINE_NUM_RE) || []));
  const urls = Array.from(
    new Set(
      (raw.match(URL_RE) || []).map((u) =>
        u.startsWith("http") ? u : `https://${u.replace(/^www\./i, "")}`
      )
    )
  );
  return { phones, urls };
}

export function extractCitizenBlocks(text) {
  const cleaned = stripDecorations(text);
  const lines = cleaned.split("\n");
  const intro = [];
  const steps = [];
  const outro = [];
  let seenStep = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-_*]{3,}$/.test(line)) continue;
    const olMatch = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (olMatch) {
      seenStep = true;
      steps.push({ num: olMatch[1], text: olMatch[2] });
    } else if (!seenStep) {
      intro.push(line.replace(/^#{1,4}\s+/, ""));
    } else if (steps.length > 0 && /^[-*•]\s+/.test(line)) {
      steps[steps.length - 1].text += `\n${line}`;
    } else {
      outro.push(line.replace(/^#{1,4}\s+/, ""));
    }
  }
  return { intro, steps, outro };
}

function renderWithChips(str, keyPrefix, enableChips) {
  if (!enableChips) return str;
  const parts = str.split(COMBINED_CHIP_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(1930|1915|1947|193|14448|139|112)$/.test(part)) {
      return (
        <a
          key={`${keyPrefix}-tel-${idx}`}
          href={`tel:${part}`}
          className="inline-flex items-center gap-1 font-mono-num text-[14px] font-medium px-2 py-0.5 mx-0.5 rounded-md bg-[var(--accent-teal-soft)] border border-[#BEDBD7] text-[var(--accent-teal)] hover:bg-[#D8EAE7] align-baseline no-underline"
        >
          <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{part}</span>
        </a>
      );
    }
    if (/^(https?:\/\/)?(www\.)?[a-z0-9.-]+\.(gov\.in|nic\.in)$/i.test(part)) {
      const href = part.startsWith("http") ? part : `https://${part}`;
      return (
        <a
          key={`${keyPrefix}-url-${idx}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono-num text-[13.5px] font-medium px-2 py-0.5 mx-0.5 rounded-md bg-[var(--bg-muted)] border border-[var(--border-hairline)] text-[var(--accent-teal)] hover:bg-[var(--bg-tint)] align-baseline underline decoration-[#8BB8B3] underline-offset-2"
        >
          <span>{part}</span>
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      );
    }
    return <React.Fragment key={`${keyPrefix}-txt-${idx}`}>{part}</React.Fragment>;
  });
}

export function renderInline(text, keyPrefix = "ln", enableChips = true) {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const tokens = String(text || "").split(tokenRe);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith("**") && tok.endsWith("**") && tok.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[var(--text-ink)]">
          {renderWithChips(tok.slice(2, -2), `${keyPrefix}-bi-${i}`, enableChips)}
        </strong>
      );
    }
    if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="font-mono-num text-[14px] px-1.5 py-0.5 rounded bg-[var(--bg-muted)] border border-[var(--border-hairline)] text-[var(--text-ink)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*") && tok.length > 2) {
      return (
        <em key={`${keyPrefix}-e-${i}`} className="italic">
          {renderWithChips(tok.slice(1, -1), `${keyPrefix}-ei-${i}`, enableChips)}
        </em>
      );
    }
    const cleaned = tok.replace(/\*\*/g, "").replace(/(^|\s)\*(?=\s|$)/g, "$1");
    return (
      <React.Fragment key={`${keyPrefix}-r-${i}`}>
        {renderWithChips(cleaned, `${keyPrefix}-ri-${i}`, enableChips)}
      </React.Fragment>
    );
  });
}

export function RichProse({ text, isTelugu = true, enableChips = true, className = "" }) {
  const cleaned = stripDecorations(text);
  if (!cleaned) {
    return <p className="text-[14px] text-[var(--text-meta)]">No response available.</p>;
  }

  const lines = cleaned.split("\n");
  const blocks = [];
  let list = null;

  const flushList = () => {
    if (!list) return;
    if (list.type === "ul") {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="list-disc pl-5 space-y-2 my-3">
          {list.items.map((item, idx) => (
            <li key={idx}>{renderInline(item, `ul-${blocks.length}-${idx}`, enableChips)}</li>
          ))}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${blocks.length}`} className="list-decimal pl-5 space-y-2.5 my-3">
          {list.items.map((item, idx) => (
            <li key={idx} className="pl-1">
              {renderInline(item, `ol-${blocks.length}-${idx}`, enableChips)}
            </li>
          ))}
        </ol>
      );
    }
    list = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[-_*]{3,}$/.test(line)) {
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      flushList();
      blocks.push(
        <h4
          key={`h-${blocks.length}`}
          className="font-semibold text-[var(--text-ink)] mt-4 mb-1.5 first:mt-0"
        >
          {renderInline(headingMatch[1], `h-${blocks.length}`, enableChips)}
        </h4>
      );
      continue;
    }

    const quoteMatch = line.match(/^>\s+(.*)$/);
    if (quoteMatch) {
      flushList();
      blocks.push(
        <blockquote
          key={`q-${blocks.length}`}
          className="border-l-2 border-[var(--border-hairline)] pl-3.5 py-0.5 my-2.5 text-[var(--text-meta)]"
        >
          {renderInline(quoteMatch[1], `q-${blocks.length}`, enableChips)}
        </blockquote>
      );
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    if (ulMatch) {
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(ulMatch[1]);
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (olMatch) {
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(olMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${blocks.length}`} className="mb-3 last:mb-0">
        {renderInline(line, `p-${blocks.length}`, enableChips)}
      </p>
    );
  }
  flushList();

  return (
    <div
      lang={isTelugu ? "te" : undefined}
      className={`${isTelugu ? "telugu-prose" : "text-[14.5px] leading-[1.68]"} ${className}`}
    >
      {blocks}
    </div>
  );
}
