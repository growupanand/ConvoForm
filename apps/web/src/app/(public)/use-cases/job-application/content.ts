import type { UseCaseContent } from "@/components/marketing/useCasePage";
import { betaLimitsSentence } from "@/lib/marketingLimits";
import { jobApplicationArticlePath } from "@/lib/marketingPaths";

export const jobApplicationContent: UseCaseContent = {
  name: "Job applications",
  tone: "night",
  title: "Start the screening call knowing the basics",
  lead: "Collect role, experience, CTC, notice period and location in one conversation. Candidates answer from their phone, and unclear answers get a follow-up.",
  ctaLabel: "Create a job application form",
  heroExchange: {
    messages: [
      {
        from: "form",
        text: "What's your current CTC, and what are you expecting?",
      },
      { from: "person", text: "6" },
      {
        from: "follow-up",
        text: "Is ₹6 LPA your current CTC, or what you're expecting?",
      },
      { from: "person", text: "current. expecting 8" },
    ],
    field: "CTC",
    saved: "₹6 LPA current, ₹8 LPA expected",
  },
  problem: {
    title: "A CV doesn't answer your screening questions",
    paragraphs: [
      "Applications arrive as a name, a phone number and a CV. Experience, pay, notice period and relocation still come out on a call, one candidate at a time.",
      "A standard form can ask, but “6” doesn't say whether it's current or expected, and “can join soon” isn't a notice period.",
    ],
  },
  clarifications: [
    {
      typed: "6",
      asks: "Is ₹6 LPA your current CTC, or what you're expecting?",
      saved: "₹6 LPA current, ₹8 LPA expected",
    },
    {
      typed: "soon",
      asks: "Are you serving notice now? If so, what's your last working day?",
      saved: "Immediate",
    },
    {
      typed: "3-4",
      asks: "Closer to 3 or 4? And mostly in which stack?",
      saved: "4 years, React",
    },
  ],
  fields: {
    title: "Six fields to begin with",
    intro:
      "They suit most openings, from store staff to engineers. Rename, drop or add fields for your role.",
    items: [
      {
        name: "Role",
        ask: "The opening they're applying for",
        why: "Keep applications for different openings apart",
        example: "Frontend Developer",
      },
      {
        name: "Experience",
        ask: "Total and relevant experience, in years",
        why: "Compare candidates on the same scale",
        example: "4 years, React",
      },
      {
        name: "CTC",
        ask: "Current and expected CTC, in LPA",
        why: "Know early whether the budget fits",
        example: "₹6 LPA current, ₹8 LPA expected",
      },
      {
        name: "Notice period",
        ask: "Days, “Immediate”, or the last working day if already serving",
        why: "Plan a realistic joining date",
        example: "30 days",
      },
      {
        name: "Location",
        ask: "Current city, and whether they can relocate or come on-site",
        why: "Avoid calls that end on this question",
        example: "Pune, open to Bengaluru",
      },
      {
        name: "Links",
        ask: "LinkedIn, portfolio or GitHub",
        why: "See work before the call",
        example: "LinkedIn and GitHub",
      },
    ],
    note: "Need a CV? Add a file upload. Candidates can attach one PDF or JPG up to 5 MB, and files are kept for 30 days in the beta. Add name, phone and email fields too.",
  },
  steps: {
    title: "Keep your screening questions. Change how you ask.",
    items: [
      {
        title: "Describe the role",
        body: "Say what a complete answer looks like: years, LPA, days of notice. Or import the Google Form you use now and edit it.",
      },
      {
        title: "Share it with the job post",
        body: "One link works on LinkedIn, your careers page and WhatsApp groups. Add a hidden field to see which one brought each candidate.",
      },
      {
        title: "Read before you call",
        body: "See each answer with the full conversation, then decide who to call. Your team verifies details and makes every hiring decision.",
      },
    ],
  },
  record: {
    title: "What your recruiter opens",
    lead: "The same six answers, in the same units, for every candidate.",
    items: [
      { key: "Role", value: "Frontend Developer" },
      { key: "Experience", value: "4 years, React" },
      {
        key: "CTC",
        value: "₹6 LPA current, ₹8 LPA expected",
        highlighted: true,
      },
      { key: "Notice period", value: "Immediate" },
      { key: "Location", value: "Pune, open to Bengaluru" },
      { key: "Links", value: "LinkedIn, GitHub" },
    ],
  },
  available: [
    "Describe what each answer should contain, or import an existing Google Form.",
    "Share one link anywhere. When an answer is unclear, ConvoForm can ask a follow-up.",
    "Collect a CV: one PDF or JPG up to 5 MB per response.",
    "Ask for a short recorded video introduction.",
    "Review answers with the conversation, export to CSV, or send them to Google Sheets or a webhook.",
  ],
  notIncluded: [
    "ConvoForm doesn't rank, shortlist or reject candidates, read CVs, schedule interviews or message candidates on WhatsApp. There's no built-in ATS connection.",
    "AI can misunderstand an answer. Saved answers aren't verified salary, employment or background checks. Confirm important details with the candidate.",
  ],
  article: {
    title: "What a follow-up asks that a branch cannot",
    body: "A candidate types “6”. A branch saves it, and a follow-up asks whether it's current or expected pay. The article also covers when scripted branching is still the right tool.",
    quote: "A branch routes the answer. A follow-up asks what it means.",
    href: jobApplicationArticlePath,
  },
  faqTitle: "Questions from hiring teams",
  faqs: [
    {
      question: "What should a job application form ask?",
      answer:
        "Start with role, experience, current and expected CTC, notice period, location and a LinkedIn or portfolio link, plus contact details. Add role-specific questions, such as shifts for store staff or a portfolio for designers. Ask only for what you'll use.",
    },
    {
      question: "How is this different from a Google Form?",
      answer:
        "A Google Form saves whatever the candidate types. With ConvoForm you describe what each answer needs, like CTC in LPA or notice period in days, and it can ask a follow-up before moving on. You can import an existing Google Form to start.",
    },
    {
      question: "Does ConvoForm screen or reject candidates?",
      answer:
        "No. It collects answers and asks follow-ups. It adds labels for tone, sentiment and lead temperature to finished conversations, but those aren't a hiring decision and it doesn't rank, shortlist or reject anyone. Your team does that.",
    },
    {
      question: "Can candidates upload a CV?",
      answer:
        "Yes. Add a file upload field. In the beta, candidates can attach one PDF or JPG up to 5 MB per response, and files are kept for 30 days. Word files aren't supported, and ConvoForm doesn't read or parse CVs.",
    },
    {
      question: "Can I share it on WhatsApp or LinkedIn?",
      answer:
        "Yes. Share the link in a job post, a WhatsApp group, LinkedIn or Instagram. Candidates open it in their browser. ConvoForm doesn't run inside WhatsApp and doesn't send WhatsApp messages.",
    },
    {
      question: "Can I use one form for several openings?",
      answer:
        "Yes. Add a role field with your open positions as choices, or create one form per role if the questions differ.",
    },
    {
      question: "Does it replace our ATS or job portal?",
      answer:
        "No. ConvoForm gives you a link and clear answers. Export to CSV, send to Google Sheets or use a webhook, then move candidates into the tools you already use.",
    },
    {
      question: "Is it free?",
      answer: `Yes. ConvoForm is in beta, and every feature is free while we're in beta. ${betaLimitsSentence}`,
    },
  ],
  closing: "Who are you hiring next?",
};
