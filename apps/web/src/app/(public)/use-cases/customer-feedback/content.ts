import type { UseCaseContent } from "@/components/marketing/useCasePage";

export const customerFeedbackContent: UseCaseContent = {
  name: "Customer feedback",
  tone: "answer",
  title: "Get past “it was fine”",
  lead: "Ratings tell you something is wrong. A follow-up tells you what. ConvoForm asks it straight away, while people still remember.",
  ctaLabel: "Create a feedback form",
  heroExchange: {
    messages: [
      { from: "form", text: "How was your visit today?" },
      { from: "person", text: "it was ok" },
      {
        from: "follow-up",
        text: "Glad it was ok. What would have made it better?",
      },
      { from: "person", text: "the wait. 25 min for a dosa" },
    ],
    field: "What to improve",
    saved: "Waited 25 minutes for food",
  },
  problem: {
    title: "Three stars won't tell you what to fix",
    paragraphs: [
      "People are polite. They tap a rating, write “good” or “ok”, and leave. You get a chart and no idea what to do on Monday.",
      "Someone standing at the counter would ask one more question. Now your form can.",
    ],
  },
  clarifications: [
    {
      typed: "it was ok",
      asks: "What would have made it better?",
      saved: "Waited 25 minutes for food",
    },
    {
      typed: "app is confusing",
      asks: "Sorry about that. Which screen were you on when you got stuck?",
      saved: "Couldn't find past invoices",
    },
    {
      typed: "staff!!",
      asks: "Would you like to praise someone, or was there a problem?",
      saved: "Praise for Fathima at the counter",
    },
  ],
  fields: {
    title: "Four questions are enough",
    intro:
      "An example for a café. The same shape works for apps, clinics, classes and events.",
    items: [
      {
        name: "Overall rating",
        ask: "Stars, hearts or thumbs",
        why: "One number to follow over time",
        example: "4 of 5",
      },
      {
        name: "What to improve",
        ask: "One specific thing, with enough detail to act on",
        why: "This is where the follow-up earns its place",
        example: "Waited 25 minutes for food",
      },
      {
        name: "What to keep",
        ask: "Something or someone they liked",
        why: "Good news worth passing on",
        example: "The filter coffee",
      },
      {
        name: "Contact",
        ask: "Phone or email, only if they want a reply",
        why: "Put things right with the people who ask",
        example: "No reply needed",
      },
    ],
    note: "Want more than text? Add a photo field, or ask happy customers for a short video.",
  },
  steps: {
    title: "Ask while they still remember",
    items: [
      {
        title: "Pick a tone that fits",
        body: "Friendly for a café, empathetic for a clinic. The questions change their wording and still collect the same answers.",
      },
      {
        title: "Share it on the spot",
        body: "Turn the link into a QR code with any free tool and put it on the bill. Add a hidden field to tell your branches apart.",
      },
      {
        title: "Look for the pattern",
        body: "Read the summaries, then open the conversations labelled negative or mixed. Export to a spreadsheet to sort and count.",
      },
    ],
  },
  record: {
    title: "A complaint with an address on it",
    lead: "Rating, reason and place in one record. You know what to fix, and where.",
    items: [
      { key: "Overall rating", value: "3 of 5" },
      {
        key: "What to improve",
        value: "Waited 25 minutes for food",
        highlighted: true,
      },
      { key: "What to keep", value: "The filter coffee" },
      { key: "Branch", value: "Fort Kochi" },
      { key: "Sentiment", value: "Mixed" },
      { key: "Tone", value: "Casual" },
    ],
  },
  available: [
    "Star, heart and thumb ratings, with a breakdown of the results.",
    "Follow-ups that ask for the reason behind a short answer.",
    "Tone and sentiment labels on finished conversations.",
    "Questions in English and Hindi, with one set of results.",
    "Photo and video answers.",
  ],
  notIncluded: [
    "ConvoForm doesn't calculate NPS, post reviews to Google, or send surveys by email or SMS for you.",
    "It doesn't group feedback into themes across responses. Summaries and labels are for one conversation at a time.",
    "AI can misread sarcasm. Check the conversation before you act on a label.",
  ],
  faqTitle: "Questions about feedback forms",
  faqs: [
    {
      question: "Won't follow-up questions annoy people?",
      answer:
        "They can, so keep the form short. ConvoForm follows up when an answer doesn't meet what you described for that field. If “it was fine” is good enough for a question, say so in its description and the form moves on.",
    },
    {
      question: "Can feedback be anonymous?",
      answer:
        "You don't have to ask for a name or contact details. ConvoForm still records technical details with each response, such as device, browser and country, so tell people if that matters for your survey.",
    },
    {
      question: "Can I collect feedback for several branches?",
      answer:
        "Yes. Use one form and add a hidden field such as branch to each link. The value is saved with every response, so you can sort your export by branch.",
    },
    {
      question: "Can people answer in Hindi?",
      answer:
        "Yes. Turn on Hindi, translate the form with AI, and edit the wording. Ratings and choices land in the same results. Typed answers stay in the language people wrote them in.",
    },
    {
      question: "Can I send answers to a spreadsheet?",
      answer:
        "Yes. Connect Google Sheets and each finished response adds a row, or export everything to CSV.",
    },
  ],
  closing: "What do you wish customers would tell you?",
};
