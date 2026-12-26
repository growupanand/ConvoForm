"use client";

import "../scenes.css";
import { useId, useState } from "react";

const clean = (value: string) => value.trim().slice(0, 24);

/** Edit a link parameter and see the welcome screen change with it. */
export function PersonalLink() {
  const [city, setCity] = useState("Kochi");
  const inputId = useId();
  const value = clean(city);

  return (
    <div className="grid gap-5 rounded-3xl bg-marketing-paper p-6 text-marketing-ink sm:p-9">
      <div>
        <label
          htmlFor={inputId}
          className="font-body text-sm text-marketing-text"
        >
          Hidden field: city
        </label>
        <input
          id={inputId}
          value={city}
          maxLength={24}
          onChange={(event) => setCity(event.target.value)}
          placeholder="Leave it empty to see the fallback"
          autoComplete="off"
          className="mt-2 block min-h-12 w-full rounded-lg border border-marketing-hair bg-marketing-paper px-4 font-body text-base placeholder:text-marketing-text focus:border-marketing-blue-600 focus:outline-2 focus:outline-marketing-blue-600"
        />
      </div>
      <p className="[overflow-wrap:anywhere] rounded-lg bg-marketing-mist px-4 py-3 font-body text-[0.9375rem] leading-normal">
        convoform.com/view/studio
        <wbr />
        {value ? (
          <mark className="inline-block rounded bg-marketing-answer-soft px-1 text-marketing-blue-700">
            ?city={encodeURIComponent(value)}
          </mark>
        ) : null}
      </p>
      <div
        className="rounded-2xl bg-[#F0F9FF] px-6 py-9 text-center text-[#082F49]"
        aria-live="polite"
      >
        <p className="font-body text-2xl font-semibold leading-tight">
          Planning a new home in {value || "your city"}?
        </p>
        <p className="mt-2 font-body">A few short questions, two minutes.</p>
        <span className="mt-5 inline-block rounded-full bg-[#075985] px-6 py-3 font-body font-medium text-white">
          Start
        </span>
      </div>
      <p className="font-body text-sm text-marketing-text">
        The title is written as{" "}
        <code className="rounded bg-marketing-mist px-1.5 py-0.5 mk-mono text-[0.8125rem] text-marketing-ink">
          {"{{city|your city}}"}
        </code>
        . The value is saved with the response.
      </p>
    </div>
  );
}
