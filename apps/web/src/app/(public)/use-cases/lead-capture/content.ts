import type { UseCaseContent } from "@/components/marketing/useCasePage";

export const leadCaptureContent: UseCaseContent = {
  name: "Lead capture",
  tone: "blue",
  title: "Know the job before you call back",
  lead: "Turn “I need a quote” into a scope, a budget and a date. ConvoForm asks the second question for you, while the person is still interested.",
  ctaLabel: "Create an enquiry form",
  heroExchange: {
    messages: [
      { from: "form", text: "What would you like to change in your home?" },
      { from: "person", text: "kitchen" },
      {
        from: "follow-up",
        text: "Lovely. A full redo, or new cabinets and counters in the same layout?",
      },
      { from: "person", text: "full redo, want it open to the living room" },
    ],
    field: "Project details",
    saved: "Full kitchen remodel, opened to the living room",
  },
  problem: {
    title: "“Please call me” is where the work begins",
    paragraphs: [
      "A contact form gives you a name, a number and one vague line. Then come the calls, the missed calls, and the first ten minutes spent on basics.",
      "Adding more required boxes gets you fewer enquiries. One question at a time feels lighter, and it still reaches the details you need to quote.",
    ],
  },
  clarifications: [
    {
      typed: "not sure, what do people spend?",
      asks: "It varies a lot, so a wide range is fine. Closer to ₹5–8 lakh, or ₹10 lakh and above?",
      saved: "₹10–12 lakh",
    },
    {
      typed: "asap",
      asks: "Got it. Is there a date it has to be finished by?",
      saved: "Before 15 March 2027",
    },
    {
      typed: "small shop",
      asks: "Roughly how many square feet, and what do you sell?",
      saved: "400 sq ft saree shop",
    },
  ],
  fields: {
    title: "Enough to quote, no more",
    intro:
      "An example for an interior design studio. Swap the details for your trade.",
    items: [
      {
        name: "Type of space",
        ask: "Home, office, café or shop",
        why: "Send it to the right person",
        example: "Home",
      },
      {
        name: "Project details",
        ask: "What they want changed, and in which rooms",
        why: "Arrive at the call with ideas",
        example: "Kitchen and living room, opened up",
      },
      {
        name: "Budget range",
        ask: "A range in rupees, and whether it includes furniture",
        why: "Suggest something that fits",
        example: "₹10–12 lakh with furniture",
      },
      {
        name: "Start date",
        ask: "When they'd like work to begin",
        why: "Check it against your calendar",
        example: "1 February 2027",
      },
      {
        name: "Photo of the space",
        ask: "A photo from their phone",
        why: "Save a site visit",
        example: "kitchen.jpg",
      },
    ],
    note: "Say in the field description that “not decided” is a fine answer. Then someone without a budget can still send the enquiry.",
  },
  steps: {
    title: "From your website to your sheet",
    items: [
      {
        title: "Describe your enquiry form",
        body: "Tell ConvoForm what you sell and what you need to quote. Edit the draft, pick a theme and add your logo.",
      },
      {
        title: "Put the link where people ask",
        body: "Your website button, Instagram bio, Google profile or WhatsApp reply. A hidden field records which one worked.",
      },
      {
        title: "Call the right person first",
        body: "Get an email when an enquiry is complete. Each one has a summary and a hot, warm or cold label to help you sort.",
      },
    ],
  },
  record: {
    title: "An enquiry you can act on",
    lead: "The scope, the money and the date, plus the question they asked you along the way.",
    items: [
      { key: "Name", value: "Priya Nair" },
      { key: "Type of space", value: "Home" },
      { key: "Project details", value: "Kitchen and living room, opened up" },
      { key: "Budget range", value: "₹10–12 lakh", highlighted: true },
      { key: "Start date", value: "1 February 2027" },
      { key: "They asked", value: "What do people usually spend?" },
      { key: "Came from", value: "Newsletter" },
    ],
  },
  available: [
    "Follow-ups on vague scope, budget and timing.",
    "A photo or a file with the enquiry.",
    "Links that remember the campaign, city or advisor.",
    "A summary and a lead temperature label for each finished conversation.",
    "New rows in Google Sheets, or a webhook to Zapier, Make or n8n.",
  ],
  notIncluded: [
    "ConvoForm doesn't send quotes, take payments, book appointments or message people on WhatsApp.",
    "There's no built-in CRM connection. A webhook can pass the answers to one.",
    "The lead label is a hint based on the conversation. Read the answers before you decide who to call.",
  ],
  faqTitle: "Questions from people who sell",
  faqs: [
    {
      question: "Will people finish a conversation instead of a short form?",
      answer:
        "Some will and some won't, so measure it. ConvoForm shows how many people start, finish, leave early or bounce, and where each unfinished conversation stopped. Keep the form short, and let people decline a sensitive question by saying so in its description.",
    },
    {
      question: "How does ConvoForm decide if a lead is hot, warm or cold?",
      answer:
        "AI reads the finished conversation and adds a label. If it isn't confident, there's no label. It's there to help you sort, and it doesn't filter anyone out.",
    },
    {
      question: "What if the visitor asks a question?",
      answer:
        "The form keeps the conversation on track and asks its question again. It isn't a support bot, so it won't quote prices or make promises. Questions people asked are listed in the response, ready for you to answer.",
    },
    {
      question: "Can I put the form on my website?",
      answer:
        "Link to it from any button or menu. The form opens on its own page with your logo, colours and welcome message.",
    },
    {
      question: "Can I see which campaign a lead came from?",
      answer:
        "Yes. Add a hidden field such as utm_source and include it in the link. The value is saved with the response and included in exports and webhooks.",
    },
  ],
  closing: "What do you need to know before you quote?",
};
